-- Naymovie ERP — campanha final: permissões por setor, estoque blindado, chat e funções auxiliares.
-- Regras (decididas para a operação; Gestão e administradores podem tudo):
--   • Setores operacionais (Locação, Comercial, Expedição, Estoque, Manutenção, Compras) gravam o dia a dia.
--   • Diretoria, Financeiro e Outro leem; gravam só onde têm papel (compras, frentes do próprio setor, chat).
--   • Cadastro do catálogo (criar/apagar equipamento e unidade, mudar nome/patrimônio/tipo/quantidade): Gestão e Estoque.
--   • Reservas só mudam pela função aplicar_reservas (que confere o estoque).
-- Pode ser rodado mais de uma vez sem erro.

-- ---------- quem é quem ----------
create or replace function public.pode_operar() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select admin or setor in ('Gestão','Locação','Comercial','Expedição','Estoque','Manutenção','Compras')
                     from perfis where id = auth.uid() and ativo), false)
$$;

create or replace function public.pode_cadastrar() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select admin or setor in ('Gestão','Estoque') from perfis where id = auth.uid() and ativo), false)
$$;

-- troca as 4 políticas de escrita de uma tabela
create or replace function pg_temp.politicas(t text, criar text, alterar text, apagar text) returns void
  language plpgsql as $$
begin
  execute format('drop policy if exists %I on public.%I', t || '_criar', t);
  execute format('drop policy if exists %I on public.%I', t || '_alterar', t);
  execute format('drop policy if exists %I on public.%I', t || '_apagar', t);
  if criar is not null then
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)', t || '_criar', t, criar);
  end if;
  if alterar is not null then
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', t || '_alterar', t, alterar, alterar);
  end if;
  if apagar is not null then
    execute format('create policy %I on public.%I for delete to authenticated using (%s)', t || '_apagar', t, apagar);
  end if;
end $$;

-- ---------- catálogo ----------
select pg_temp.politicas('equipamentos', 'public.pode_cadastrar()', 'public.pode_operar()', 'public.pode_cadastrar()');
select pg_temp.politicas('kit_itens', 'public.pode_operar()', 'public.pode_operar()', 'public.pode_operar()');
select pg_temp.politicas('unidades', 'public.pode_operar()', 'public.pode_operar()', 'public.pode_cadastrar()');

-- ficha técnica, foto e rastreio: setores operacionais; nome, patrimônio, tipo e quantidade: só o cadastro
create or replace function public.tg_equip_cadastro() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.pode_cadastrar() then return new; end if;
  if (new.nome, new.patrimonio, new.tipo, new.qtd) is distinct from (old.nome, old.patrimonio, old.tipo, old.qtd) then
    raise exception 'Só a Gestão ou o Estoque mudam nome, patrimônio, tipo ou quantidade do equipamento' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists equipamentos_cadastro on public.equipamentos;
create trigger equipamentos_cadastro before update on public.equipamentos
  for each row execute function public.tg_equip_cadastro();

-- nome novo ou trocado: sem espaços sobrando e sem repetir outro equipamento (maiúsculas e espaços não contam)
create or replace function public.tg_equip_nome() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;                 -- carga da planilha
  if tg_op = 'UPDATE' and new.nome is not distinct from old.nome then return new; end if;
  new.nome := btrim(regexp_replace(new.nome, '\s+', ' ', 'g'));
  if new.nome = '' then raise exception 'Informe o nome do equipamento' using errcode = '23514'; end if;
  perform pg_advisory_xact_lock(hashtext('naymovie-eqnome:' || lower(new.nome)));
  if exists (select 1 from equipamentos e where lower(btrim(regexp_replace(e.nome, '\s+', ' ', 'g'))) = lower(new.nome) and e.id <> new.id) then
    raise exception 'Já existe um equipamento chamado %', new.nome using errcode = '23505';
  end if;
  return new;
end $$;
drop trigger if exists equipamentos_nome on public.equipamentos;
create trigger equipamentos_nome before insert or update on public.equipamentos
  for each row execute function public.tg_equip_nome();

-- (uma expedição em andamento por reserva: o índice único da 0001 já garante; o app agora grava reserva_id)

-- ---------- reservas: só pela função (estoque conferido) ----------
select pg_temp.politicas('reservas', null, null, null);
select pg_temp.politicas('reserva_itens', null, null, null);
revoke insert, update on public.reservas, public.reserva_itens from anon, authenticated;

-- ---------- dia a dia ----------
select pg_temp.politicas('manutencoes', 'public.pode_operar()', 'public.pode_operar()',
  'public.pode_expedir() or public.meu_setor() = ''Manutenção''');
select pg_temp.politicas('indisponiveis', 'public.pode_operar()', 'public.pode_operar()', 'public.pode_operar()');
select pg_temp.politicas('demanda_perdida', 'public.pode_operar()', 'public.pode_operar()', 'public.pode_operar()');
select pg_temp.politicas('faltas_conhecidas', 'public.pode_operar()', 'public.pode_operar()', 'public.pode_operar()');
select pg_temp.politicas('orcamentos', 'public.pode_operar()', 'public.pode_operar()', 'public.sou_gestao() or criado_por = auth.uid()');
select pg_temp.politicas('pedidos_compra', 'public.pode_operar()', 'public.ativo()', 'public.sou_gestao()');
select pg_temp.politicas('bos', 'public.pode_operar()', 'public.ativo()', 'public.sou_gestao()');
-- fotos e anexos (provas): só quem enviou ou a Gestão troca ou apaga
select pg_temp.politicas('fotos', 'public.ativo()', 'public.sou_gestao() or por = auth.uid()', 'public.sou_gestao() or por = auth.uid()');

-- manutenção ligada a frente de BO ainda aberta: só a Gestão apaga (senão a frente perderia o vínculo)
create or replace function public.tg_manut_apagar() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.sou_gestao() then return old; end if;
  if exists (select 1 from bo_frentes f where f.manutencao_id = old.id and f.status not in ('Concluída','Cancelada')) then
    raise exception 'Esta manutenção é uma frente de BO: peça à Gestão' using errcode = '42501';
  end if;
  return old;
end $$;
drop trigger if exists manutencoes_apagar on public.manutencoes;
create trigger manutencoes_apagar before delete on public.manutencoes
  for each row execute function public.tg_manut_apagar();

-- ---------- BO fechado: só a Gestão mexe ----------
create or replace function public.tg_bo_fechado() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.sou_gestao() then return new; end if;
  if old.status = 'Fechado' then
    raise exception 'Este BO está fechado: só a Gestão altera' using errcode = '42501';
  end if;
  if new.codigo is distinct from old.codigo then
    raise exception 'O código do BO não muda' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists bos_fechado on public.bos;
create trigger bos_fechado before update on public.bos
  for each row execute function public.tg_bo_fechado();

-- ---------- chat: aviso do sistema ----------
-- só para setor que existe; chave do alerta termina exatamente em "|setor"; Diretoria, Financeiro e Outro só recebem aviso da Gestão
drop policy if exists msg_criar on public.mensagens;
create policy msg_criar on public.mensagens for insert to authenticated with check (
  public.ativo() and autor = auth.uid() and (
    (sistema and setor_origem is null and par is null
      and setor_destino in ('Gestão','Locação','Expedição','Estoque','Manutenção','Compras','Diretoria','Financeiro','Comercial','Outro')
      and (public.sou_gestao() or setor_destino in ('Gestão','Locação','Expedição','Estoque','Manutenção','Compras','Comercial'))
      and (chave_unica is null or right(chave_unica, char_length(setor_destino) + 1) = '|' || setor_destino))
    or (not sistema and chave_unica is null
      and (setor_origem = public.meu_setor() or (public.sou_gestao() and setor_origem = 'Gestão'))
      and (par is null or public.sou_gestao()))
  )
);

-- ---------- fora de uso: só para perfil ativo; não conta duas vezes a mesma RM ----------
-- BO ou manutenção de uma RM que ainda está RESERVADO/ALUGADO no período já é contado pela própria reserva.
create or replace function public.fora_de_uso(eq text, ini date, fim date) returns int
  language sql stable security definer set search_path = public as $$
  with rms as (
    select distinct r.rm from reservas r join reserva_itens ri on ri.reserva_id = r.id
     where ini is not null and r.rm is not null and ri.equipamento = eq and ri.origem = 'PRÓPRIO'
       and r.status in ('RESERVADO','ALUGADO') and r.carregamento is not null
       and r.carregamento <= fim and coalesce(r.devolucao, r.carregamento) >= ini
  )
  select case when auth.uid() is not null and not public.ativo() then 0 else (
    coalesce((select sum(m.qtd) from manutencoes m
               where m.equipamento = eq and m.status <> 'Concluído'
                 and (m.rm is null or m.rm not in (select rm from rms))
                 and not exists (select 1 from bos b where (b.id = m.bo_id or b.codigo = m.bo_ref)
                                  and b.status = 'Aberto' and b.liberado_em is null and not b.lembrete)), 0)
    + coalesce((select sum(b.qtd) from bos b where b.equipamento = eq and b.status = 'Aberto' and b.liberado_em is null and not b.lembrete
                 and (b.rm is null or b.rm not in (select rm from rms))), 0)
    + coalesce((select count(*) from unidades u join equipamentos e on e.id = u.equipamento_id where e.nome = eq and u.estado = 'quar'), 0)
    + coalesce((select sum(i.qtd) from indisponiveis i where i.equipamento = eq), 0)
  )::int end
$$;
create or replace function public.fora_de_uso(eq text) returns int
  language sql stable security definer set search_path = public as $$
  select public.fora_de_uso(eq, null, null)
$$;

create or replace function public.frente_status(f public.bo_frentes) returns text
  language sql stable security definer set search_path = public as $$
  select case
    when auth.uid() is not null and not public.ativo() then null
    when f.status = 'Cancelada' then 'Cancelada'
    when f.manutencao_id is not null then coalesce((select case m.status
        when 'Entrada' then 'Aberta' when 'Concluído' then 'Concluída' else 'Em andamento' end
      from manutencoes m where m.id = f.manutencao_id), f.status)
    when f.pedido_id is not null then coalesce((select case p.etapa
        when 'Solicitado' then 'Aberta' when 'Recebido' then 'Concluída' when 'Recusado' then 'Pedido recusado' else 'Em andamento' end
      from pedidos_compra p where p.id = f.pedido_id), f.status)
    else f.status
  end
$$;

-- ---------- reservas: a função grava com os próprios direitos e confere quem chama ----------
create or replace function public.aplicar_reservas(plano jsonb)
  returns table(id uuid, atualizado_em timestamptz)
  language plpgsql security definer set search_path = public as $$
declare
  chk record;
  atual timestamptz;
  tocar uuid[] := '{}';
  apagar uuid[] := '{}';
  envolvidas uuid[] := '{}';
  antes jsonb;
  eqn text;
  total int; usado int; fora int; livre int;
begin
  if not public.pode_operar() then
    raise exception 'Sem permissão para alterar reservas' using errcode = '42501';
  end if;
  -- período invertido não entra como reserva firme (a própria reserva não cruzaria o período e escaparia da conta)
  if exists (select 1 from jsonb_array_elements(coalesce(plano->'reservas', '[]')) r
              where r->>'status' in ('RESERVADO','ALUGADO')
                and nullif(r->>'devolucao', '')::date < nullif(r->>'carregamento', '')::date) then
    raise exception 'A devolução vem antes do carregamento' using errcode = '22007';
  end if;

  -- 1) versões esperadas
  for chk in
    select (r->>'id')::uuid rid, (r->>'base')::timestamptz base from jsonb_array_elements(coalesce(plano->'reservas', '[]')) r where r->>'base' is not null
    union all
    select (r->>'id')::uuid, (r->>'base')::timestamptz from jsonb_array_elements(coalesce(plano->'apagar_reservas', '[]')) r where r->>'base' is not null
    union all
    select k::uuid, v::timestamptz from jsonb_each_text(coalesce(plano->'bases', '{}')) as b(k, v) where v is not null
  loop
    select x.atualizado_em into atual from reservas x where x.id = chk.rid for update;
    if not found or date_trunc('milliseconds', atual) <> date_trunc('milliseconds', chk.base) then
      raise exception 'conflito' using errcode = 'P0001';
    end if;
  end loop;

  -- reserva com expedição em andamento: só quem expede apaga
  select coalesce(array_agg((r->>'id')::uuid), '{}') into apagar from jsonb_array_elements(coalesce(plano->'apagar_reservas', '[]')) r;
  if not public.pode_expedir() and exists (select 1 from expedicoes x where x.reserva_id = any (apagar) and x.fase <> 'ENCERRADA') then
    raise exception 'Esta reserva tem expedição em andamento' using errcode = '42501';
  end if;

  -- como as reservas envolvidas estavam antes (para saber o que aumentou)
  select coalesce(array_agg(distinct v), '{}') into envolvidas from (
    select (r->>'id')::uuid v from jsonb_array_elements(coalesce(plano->'reservas', '[]')) r
    union all select (i->>'reserva_id')::uuid from jsonb_array_elements(coalesce(plano->'itens', '[]')) i
    union all select ri.reserva_id from reserva_itens ri
     where ri.id in (select (i->>'id')::uuid from jsonb_array_elements(coalesce(plano->'itens', '[]')) i)
  ) s;
  select coalesce(jsonb_agg(jsonb_build_object('rid', a.rid, 'eq', a.eq, 'q', a.q, 'c', a.c, 'd', a.d, 's', a.s)), '[]') into antes
    from (select ri.reserva_id rid, ri.equipamento eq, sum(ri.qtd)::int q, r.carregamento c, coalesce(r.devolucao, r.carregamento) d, r.status s
            from reserva_itens ri join reservas r on r.id = ri.reserva_id
           where ri.reserva_id = any (envolvidas) and ri.origem = 'PRÓPRIO'
           group by 1, 2, 4, 5, 6) a;

  -- 2) reservas novas ou alteradas (da_planilha fica como está)
  insert into reservas as x (id, rm, job, vendedor, carregamento, devolucao, status, motivo_cancel)
  select (r->>'id')::uuid, nullif(r->>'rm', ''), coalesce(nullif(r->>'job', ''), '(sem job)'), nullif(r->>'vendedor', ''),
         nullif(r->>'carregamento', '')::date, nullif(r->>'devolucao', '')::date, r->>'status', nullif(r->>'motivo_cancel', '')
    from jsonb_array_elements(coalesce(plano->'reservas', '[]')) r
  on conflict on constraint reservas_pkey do update set rm = excluded.rm, job = excluded.job, vendedor = excluded.vendedor,
    carregamento = excluded.carregamento, devolucao = excluded.devolucao, status = excluded.status, motivo_cancel = excluded.motivo_cancel;
  select coalesce(array_agg((r->>'id')::uuid), '{}') into tocar from jsonb_array_elements(coalesce(plano->'reservas', '[]')) r;

  -- 3) itens: reservas de origem e destino são renovadas
  select tocar || coalesce(array_agg(distinct ri.reserva_id), '{}') into tocar
    from reserva_itens ri
   where ri.id in (select (i->>'id')::uuid from jsonb_array_elements(coalesce(plano->'itens', '[]')) i)
      or ri.id in (select v::uuid from jsonb_array_elements_text(coalesce(plano->'apagar_itens', '[]')) v);
  select tocar || coalesce(array_agg(distinct (i->>'reserva_id')::uuid), '{}') into tocar
    from jsonb_array_elements(coalesce(plano->'itens', '[]')) i;

  insert into reserva_itens as x (id, reserva_id, equipamento, equipamento_id, qtd, origem, fornecedor, extra)
  select (i->>'id')::uuid, (i->>'reserva_id')::uuid, i->>'equipamento',
         (select e.id from equipamentos e where e.nome = i->>'equipamento'),
         (i->>'qtd')::int, coalesce(nullif(i->>'origem', ''), 'PRÓPRIO'), nullif(i->>'fornecedor', ''), coalesce(i->'extra', '{}')
    from jsonb_array_elements(coalesce(plano->'itens', '[]')) i
  on conflict on constraint reserva_itens_pkey do update set reserva_id = excluded.reserva_id, equipamento = excluded.equipamento,
    equipamento_id = excluded.equipamento_id, qtd = excluded.qtd, origem = excluded.origem, fornecedor = excluded.fornecedor, extra = excluded.extra;

  delete from reserva_itens x where x.id in (select v::uuid from jsonb_array_elements_text(coalesce(plano->'apagar_itens', '[]')) v);
  delete from reservas x where x.id = any (apagar);

  -- 4) estoque: tranca cada equipamento (sempre na mesma ordem) e confere o que aumentou
  for eqn in
    select distinct ri.equipamento from reserva_itens ri join reservas r on r.id = ri.reserva_id
     where ri.reserva_id = any (tocar) and ri.origem = 'PRÓPRIO' and r.status in ('RESERVADO', 'ALUGADO')
     order by 1
  loop
    perform pg_advisory_xact_lock(hashtext('naymovie-estoque:' || eqn));
  end loop;

  for chk in
    select ri.reserva_id rid, ri.equipamento eq, sum(ri.qtd)::int q, r.carregamento c, coalesce(r.devolucao, r.carregamento) d, r.status s
      from reserva_itens ri join reservas r on r.id = ri.reserva_id
     where ri.reserva_id = any (tocar) and ri.origem = 'PRÓPRIO' and r.status in ('RESERVADO', 'ALUGADO') and r.carregamento is not null
     group by 1, 2, 4, 5, 6
     order by 2
  loop
    if exists (select 1 from jsonb_to_recordset(antes) a(rid uuid, eq text, q int, c date, d date, s text)
                where a.rid = chk.rid and a.eq = chk.eq and a.q >= chk.q and a.c = chk.c and a.d = chk.d
                  and a.s in ('RESERVADO', 'ALUGADO')) then
      continue;
    end if;
    select e.qtd into total from equipamentos e where e.nome = chk.eq;
    if not found then continue; end if;
    select coalesce(sum(ri.qtd), 0)::int into usado
      from reserva_itens ri join reservas r on r.id = ri.reserva_id
     where ri.equipamento = chk.eq and ri.origem = 'PRÓPRIO' and r.status in ('RESERVADO', 'ALUGADO')
       and r.carregamento is not null and r.carregamento <= chk.d and coalesce(r.devolucao, r.carregamento) >= chk.c;
    fora := public.fora_de_uso(chk.eq, chk.c, chk.d);
    if total - usado - fora < 0 then
      livre := greatest(0, total - usado - fora + chk.q);
      raise exception 'estoque: Só há % de % no período', livre, chk.eq
        using errcode = 'P0001', detail = chk.eq, hint = livre::text;
    end if;
  end loop;

  -- 5) renova a versão de toda reserva tocada e devolve as versões novas
  update reservas x set job = x.job where x.id = any (tocar) and not (x.id = any (apagar));
  return query select x.id, x.atualizado_em from reservas x where x.id = any (tocar) and not (x.id = any (apagar));
end $$;

-- ---------- histórico: chave feita no aparelho, para o reenvio (resposta perdida) não duplicar ----------
alter table public.eventos add column if not exists chave uuid;
create unique index if not exists eventos_chave on public.eventos (chave);

-- ---------- funções: nada para anônimo; só usuário logado executa ----------
do $$
declare f record;
begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prorettype <> 'trigger'::regtype loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;
