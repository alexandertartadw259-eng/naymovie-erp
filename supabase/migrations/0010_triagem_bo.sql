-- Naymovie ERP — Triagem de BO: parecer da Gestão, frentes de trabalho com setor responsável,
-- liberação do equipamento e fechamento só com tudo concluído.
-- Pode ser rodado mais de uma vez sem erro.

-- ---------- BO: só Aberto ou Fechado; parecer, fechamento e liberação ----------
alter table public.bos add column if not exists parecer text;
alter table public.bos add column if not exists motivo_fechamento text;
alter table public.bos add column if not exists fechado_em timestamptz;
alter table public.bos add column if not exists fechado_por uuid;
alter table public.bos add column if not exists liberado_em timestamptz;
alter table public.bos add column if not exists liberado_por uuid;

alter table public.bos drop constraint if exists bos_status_check;
update public.bos set status = 'Aberto' where status not in ('Aberto','Fechado');
alter table public.bos add constraint bos_status_check check (status in ('Aberto','Fechado'));

-- o código vai para botões da tela: só letras, números, hífen e sublinhado (vale para BOs novos)
alter table public.bos drop constraint if exists bos_codigo_formato;
alter table public.bos add constraint bos_codigo_formato check (codigo ~ '^[A-Za-z0-9_-]{1,60}$') not valid;

-- apagar um BO leva as frentes junto: só a Gestão
drop policy if exists bos_apagar on public.bos;
create policy bos_apagar on public.bos for delete to authenticated using (public.sou_gestao());

-- ---------- frentes de trabalho do BO ----------
create table if not exists public.bo_frentes (
  id uuid primary key default gen_random_uuid(),
  bo_id uuid not null references public.bos(id) on delete cascade,
  tipo text not null check (tipo in ('Manutenção','Compras','Reposição de peças','Análise com fornecedor','Garantia','Cobrar do cliente','Outra')),
  titulo text,
  setor text not null check (setor in ('Gestão','Locação','Expedição','Estoque','Manutenção','Compras','Diretoria','Financeiro','Comercial','Outro')),
  pessoa uuid references public.perfis(id) on delete set null,
  status text not null default 'Aberta' check (status in ('Aberta','Em andamento','Concluída','Cancelada')),
  valor numeric(12,2),
  manutencao_id uuid references public.manutencoes(id) on delete set null,
  pedido_id uuid references public.pedidos_compra(id) on delete set null,
  extra jsonb not null default '{}',
  criado_em timestamptz not null default now(), criado_por uuid default auth.uid(),
  atualizado_em timestamptz not null default now()
);
create index if not exists bo_frentes_bo on public.bo_frentes (bo_id);

alter table public.bo_frentes enable row level security;
drop policy if exists bo_frentes_ler on public.bo_frentes;
drop policy if exists bo_frentes_criar on public.bo_frentes;
drop policy if exists bo_frentes_alterar on public.bo_frentes;
drop policy if exists bo_frentes_apagar on public.bo_frentes;
create policy bo_frentes_ler on public.bo_frentes for select to authenticated using (public.ativo());
create policy bo_frentes_criar on public.bo_frentes for insert to authenticated with check (public.sou_gestao());
create policy bo_frentes_alterar on public.bo_frentes for update to authenticated
  using (public.sou_gestao() or setor = public.meu_setor()) with check (public.sou_gestao() or setor = public.meu_setor());
create policy bo_frentes_apagar on public.bo_frentes for delete to authenticated using (public.sou_gestao());
grant select, insert, update, delete on public.bo_frentes to authenticated;

drop trigger if exists bo_frentes_atualizado_em on public.bo_frentes;
create trigger bo_frentes_atualizado_em before update on public.bo_frentes
  for each row execute function public.tg_atualizado_em();
drop trigger if exists bo_frentes_carimbo on public.bo_frentes;
create trigger bo_frentes_carimbo before insert or update on public.bo_frentes
  for each row execute function public.tg_carimbo();

-- ---------- situação efetiva: frente ligada segue a manutenção ou o pedido ----------
create or replace function public.frente_status(f public.bo_frentes) returns text
  language sql stable security definer set search_path = public as $$
  select case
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
revoke execute on function public.frente_status(public.bo_frentes) from public, anon;
grant execute on function public.frente_status(public.bo_frentes) to authenticated;

-- ---------- regras da frente ----------
create or replace function public.tg_frente_regras() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  ges boolean := public.sou_gestao();
  bo record;
begin
  if auth.uid() is null then return new; end if;                -- servidor
  -- manutenção ou pedido ligado foi apagado (chave estrangeira põe nulo): sempre aceito
  if tg_op = 'UPDATE' and pg_trigger_depth() > 1 then return new; end if;
  select * into bo from bos where id = new.bo_id;
  if bo.status = 'Fechado' then
    raise exception 'Este BO está fechado' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and not ges then
    if (new.bo_id, new.tipo, new.titulo, new.setor, new.pessoa, new.valor, new.manutencao_id, new.pedido_id, new.extra)
       is distinct from (old.bo_id, old.tipo, old.titulo, old.setor, old.pessoa, old.valor, old.manutencao_id, old.pedido_id, old.extra) then
      raise exception 'Só a Gestão muda tipo, setor, pessoa ou valor da frente' using errcode = '42501';
    end if;
    if new.status = 'Cancelada' and old.status is distinct from 'Cancelada' then
      raise exception 'Só a Gestão cancela uma frente' using errcode = '42501';
    end if;
    if old.status = 'Cancelada' and new.status is distinct from 'Cancelada' then
      raise exception 'Só a Gestão reabre uma frente cancelada' using errcode = '42501';
    end if;
  end if;
  if new.tipo = 'Outra' and coalesce(btrim(new.titulo), '') = '' then
    raise exception 'Informe o que é a frente' using errcode = '23514';
  end if;
  if new.pessoa is not null and (tg_op = 'INSERT' or new.pessoa is distinct from old.pessoa or new.setor is distinct from old.setor)
     and not exists (select 1 from perfis p where p.id = new.pessoa and p.ativo and p.setor = new.setor) then
    raise exception 'A pessoa escolhida não é do setor %', new.setor using errcode = '23514';
  end if;
  if new.manutencao_id is not null and (tg_op = 'INSERT' or new.manutencao_id is distinct from old.manutencao_id)
     and not exists (select 1 from manutencoes m where m.id = new.manutencao_id and m.equipamento = bo.equipamento
                     and (m.bo_id = bo.id or m.bo_ref = bo.codigo)) then
    raise exception 'A manutenção ligada não é deste BO' using errcode = '23514';
  end if;
  if new.pedido_id is not null and (tg_op = 'INSERT' or new.pedido_id is distinct from old.pedido_id)
     and not exists (select 1 from pedidos_compra p where p.id = new.pedido_id and p.equipamento = bo.equipamento) then
    raise exception 'O pedido ligado não é deste equipamento' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists bo_frentes_regras on public.bo_frentes;
create trigger bo_frentes_regras before insert or update on public.bo_frentes
  for each row execute function public.tg_frente_regras();

-- ---------- regras do BO: parecer, liberação e fechamento são da Gestão ----------
create or replace function public.tg_bo_regras() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  ges boolean := public.sou_gestao();
  lib_mudou boolean;
begin
  if auth.uid() is null then return new; end if;                -- servidor
  if tg_op = 'INSERT' then
    if new.status <> 'Aberto' or new.liberado_em is not null or coalesce(new.parecer, '') <> '' then
      if not ges then raise exception 'BO novo nasce aberto' using errcode = '42501'; end if;
    end if;
    new.fechado_em := null; new.fechado_por := null; new.liberado_por := case when new.liberado_em is null then null else auth.uid() end;
    if new.status = 'Fechado' then new.fechado_em := now(); new.fechado_por := auth.uid(); end if;
    return new;
  end if;

  -- o aparelho devolve liberado_em em milissegundos: só conta como mudança liberar ou desfazer a liberação
  lib_mudou := (new.liberado_em is null) <> (old.liberado_em is null);
  if not lib_mudou then new.liberado_em := old.liberado_em; end if;
  if not ges and (lib_mudou or (new.parecer, new.motivo_fechamento, new.status, new.lembrete, new.qtd, new.equipamento)
                 is distinct from (old.parecer, old.motivo_fechamento, old.status, old.lembrete, old.qtd, old.equipamento)) then
    raise exception 'Só a Gestão muda parecer, liberação, situação, quantidade ou equipamento do BO' using errcode = '42501';
  end if;

  -- quem e quando: sempre do servidor
  new.fechado_em := old.fechado_em; new.fechado_por := old.fechado_por; new.liberado_por := old.liberado_por;
  if lib_mudou then
    new.liberado_por := case when new.liberado_em is null then null else auth.uid() end;
    if new.liberado_em is not null then new.liberado_em := now(); end if;
  end if;

  if new.status = 'Fechado' and old.status = 'Aberto' then
    if exists (select 1 from bo_frentes f where f.bo_id = new.id and public.frente_status(f) not in ('Concluída','Cancelada')) then
      raise exception 'Há frentes em aberto neste BO' using errcode = '42501';
    end if;
    if not exists (select 1 from bo_frentes f where f.bo_id = new.id and public.frente_status(f) = 'Concluída')
       and coalesce(btrim(new.motivo_fechamento), '') = '' then
      raise exception 'Informe o motivo para fechar sem frentes concluídas' using errcode = '23514';
    end if;
    new.fechado_em := now(); new.fechado_por := auth.uid();
    if new.liberado_em is null then new.liberado_em := now(); new.liberado_por := auth.uid(); end if;
  elsif new.status = 'Aberto' and old.status = 'Fechado' then
    new.fechado_em := null; new.fechado_por := null;
  end if;
  return new;
end $$;
drop trigger if exists bos_regras on public.bos;
create trigger bos_regras before insert or update on public.bos
  for each row execute function public.tg_bo_regras();

-- ---------- quem pode ser responsável: nomes e setores dos perfis ativos ----------
create or replace function public.pessoas_ativas() returns table (id uuid, nome text, setor text)
  language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.setor from perfis p where p.ativo and public.ativo() order by p.nome
$$;
revoke execute on function public.pessoas_ativas() from public, anon;
grant execute on function public.pessoas_ativas() to authenticated;

-- ---------- anexos: fotos e PDFs de frentes ----------
alter table public.fotos drop constraint if exists fotos_contexto_check;
alter table public.fotos add constraint fotos_contexto_check check (contexto in ('exp','bo','po','eq','mt','bf'));
update storage.buckets set file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf'] where id = 'fotos';

-- ---------- tempo real ----------
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bo_frentes') then
    alter publication supabase_realtime add table public.bo_frentes;
  end if;
end $$;

-- ---------- estoque: BO aberto e não liberado tira o equipamento de uso ----------
-- Hoje o bloqueio vinha da entrada automática na manutenção; agora o próprio BO bloqueia.
-- Manutenção ligada a BO aberto não liberado não conta de novo (o BO já conta).
create or replace function public.fora_de_uso(eq text) returns int
  language sql stable security definer set search_path = public as $$
  select (
    coalesce((select sum(m.qtd) from manutencoes m
               where m.equipamento = eq and m.status <> 'Concluído'
                 and not exists (select 1 from bos b where (b.id = m.bo_id or b.codigo = m.bo_ref)
                                  and b.status = 'Aberto' and b.liberado_em is null and not b.lembrete)), 0)
    + coalesce((select sum(b.qtd) from bos b where b.equipamento = eq and b.status = 'Aberto' and b.liberado_em is null and not b.lembrete), 0)
    + coalesce((select count(*) from unidades u join equipamentos e on e.id = u.equipamento_id where e.nome = eq and u.estado = 'quar'), 0)
    + coalesce((select sum(i.qtd) from indisponiveis i where i.equipamento = eq), 0)
  )::int
$$;
revoke execute on function public.fora_de_uso(text) from public, anon;
grant execute on function public.fora_de_uso(text) to authenticated;

-- aplicar_reservas (0008) com a conta de fora de uso acima
create or replace function public.aplicar_reservas(plano jsonb)
  returns table(id uuid, atualizado_em timestamptz)
  language plpgsql security invoker set search_path = public as $$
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

  select coalesce(array_agg((r->>'id')::uuid), '{}') into apagar from jsonb_array_elements(coalesce(plano->'apagar_reservas', '[]')) r;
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
    fora := public.fora_de_uso(chk.eq);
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

revoke execute on function public.aplicar_reservas(jsonb) from public, anon;
grant execute on function public.aplicar_reservas(jsonb) to authenticated;
