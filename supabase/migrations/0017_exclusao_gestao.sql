-- Naymovie ERP — tirar equipamento de uma expedição: só a Gestão ou a Diretoria (decisão do dono, 2026-12-23).
-- Pode ser rodado mais de uma vez sem erro.
--
-- Vale antes da saída (SEPARACAO e CONFERINDO_SAIDA); depois da saída a 0015 já deixa só a Gestão.
-- Para quem não é Gestão, Diretoria nem administrador (nem o servidor), ficam bloqueados:
--   exp_itens:  apagar o item; baixar a quantidade; marcar o item como retirado (extra.ret vira objeto);
--   exp_linhas: decidir "Cancelado" (status canc, menos motivo Faltante) ou baixar a quantidade (status qtd com qtd < qtd_prevista).
-- Continuam livres:
--   - "Guardei na prateleira" de um item que a Gestão ou a Diretoria já retirou (apaga item com extra.ret objeto);
--   - "Não encontrei" (quantidade menor com motivo Faltante): é registro de falta, não exclusão;
--   - a decisão copiada de uma fase anterior (veio_de), quando a de origem já era a mesma;
--   - itens apagados junto com a expedição inteira (cancelar a RM tem a sua própria regra);
--   - acrescentar item, aumentar a quantidade e tudo do retorno.
-- No app, quem não pode usa "Pedir exclusão": a Gestão ou a Diretoria analisa e exclui em 2 passos, com explicação obrigatória.

create or replace function public.pode_excluir_item() returns boolean
  language sql stable security definer set search_path = public as $$
  select public.sou_gestao() or coalesce(public.meu_setor() = 'Diretoria', false)
$$;
revoke execute on function public.pode_excluir_item() from public, anon;
grant execute on function public.pode_excluir_item() to authenticated;

create or replace function public.exp_antes_saida(xid uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from expedicoes x where x.id = xid and x.fase in ('SEPARACAO','CONFERINDO_SAIDA'))
$$;
revoke execute on function public.exp_antes_saida(uuid) from public, anon;

-- ---------- itens da expedição ----------
create or replace function public.tg_exp_item_exclusao() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.pode_excluir_item() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if not exists (select 1 from expedicoes x where x.id = old.expedicao_id)      -- a expedição inteira está sendo apagada
       or jsonb_typeof(old.extra -> 'ret') = 'object'                             -- já retirado pela Gestão/Diretoria: guardar na prateleira
       or not public.exp_antes_saida(old.expedicao_id) then                        -- depois da saída vale a 0015
      return old;
    end if;
    raise exception 'Só a Gestão ou a Diretoria tiram item da expedição: use Pedir exclusão' using errcode = '42501';
  end if;
  -- update
  if new.expedicao_id = old.expedicao_id and public.exp_antes_saida(old.expedicao_id)
     and (new.qtd < old.qtd
          or (jsonb_typeof(new.extra -> 'ret') = 'object' and jsonb_typeof(old.extra -> 'ret') is distinct from 'object')) then
    raise exception 'Só a Gestão ou a Diretoria tiram item da expedição: use Pedir exclusão' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists exp_itens_exclusao on public.exp_itens;
create trigger exp_itens_exclusao before update or delete on public.exp_itens
  for each row execute function public.tg_exp_item_exclusao();

-- ---------- linhas da conferência ----------
create or replace function public.tg_exp_linha_exclusao() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  xid uuid;
  tira boolean;
begin
  if auth.uid() is null or public.pode_excluir_item() or new.fase = 'r' then return new; end if;
  select i.expedicao_id into xid from exp_itens i where i.id = new.exp_item_id;
  if xid is null or not public.exp_antes_saida(xid) then return new; end if;
  tira := (new.status = 'canc' and new.motivo is distinct from 'Faltante')   -- "Não encontrei" de 1 unidade grava canc + Faltante: é falta, não exclusão
          or (new.status = 'qtd' and new.qtd is not null and new.qtd_prevista is not null and new.qtd < new.qtd_prevista
              and new.motivo is distinct from 'Faltante');
  if not tira then return new; end if;
  -- a mesma decisão que já estava gravada (o aparelho regrava a linha sem mudar)
  if tg_op = 'UPDATE' and (new.status, new.qtd, new.qtd_prevista, new.motivo) is not distinct from (old.status, old.qtd, old.qtd_prevista, old.motivo) then
    return new;
  end if;
  -- copiada da fase anterior, onde a mesma decisão já existe
  if new.veio_de is not null and exists (select 1 from exp_linhas l where l.exp_item_id = new.exp_item_id and l.idx = new.idx and l.fase = new.veio_de
                                           and l.status = new.status and l.qtd is not distinct from new.qtd) then
    return new;
  end if;
  raise exception 'Só a Gestão ou a Diretoria tiram item da expedição: use Pedir exclusão' using errcode = '42501';
end $$;
drop trigger if exists exp_linhas_exclusao on public.exp_linhas;
create trigger exp_linhas_exclusao before insert or update on public.exp_linhas
  for each row execute function public.tg_exp_linha_exclusao();

-- ---------- a Diretoria grava o que a exclusão mexe ----------
-- Pela 0011 a Diretoria só lê a expedição; para excluir item ela precisa gravar o item, a linha, o histórico da RM
-- (extra da expedição) e soltar a reserva. As travas acima e a 0015 continuam valendo por cima.
drop policy if exists exp_itens_diretoria_alterar on public.exp_itens;
create policy exp_itens_diretoria_alterar on public.exp_itens for update to authenticated
  using (public.pode_excluir_item()) with check (public.pode_excluir_item());
drop policy if exists exp_itens_diretoria_apagar on public.exp_itens;
create policy exp_itens_diretoria_apagar on public.exp_itens for delete to authenticated using (public.pode_excluir_item());
drop policy if exists exp_linhas_diretoria_criar on public.exp_linhas;
create policy exp_linhas_diretoria_criar on public.exp_linhas for insert to authenticated with check (public.pode_excluir_item());
drop policy if exists exp_linhas_diretoria_alterar on public.exp_linhas;
create policy exp_linhas_diretoria_alterar on public.exp_linhas for update to authenticated
  using (public.pode_excluir_item()) with check (public.pode_excluir_item());
drop policy if exists expedicoes_diretoria_alterar on public.expedicoes;
create policy expedicoes_diretoria_alterar on public.expedicoes for update to authenticated
  using (public.pode_excluir_item()) with check (public.pode_excluir_item());

-- reservas: a mesma função da 0011, só a permissão de entrada inclui a Diretoria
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
  if not (public.pode_operar() or public.pode_excluir_item()) then   -- 0017: a Diretoria também, para soltar a reserva ao excluir item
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
