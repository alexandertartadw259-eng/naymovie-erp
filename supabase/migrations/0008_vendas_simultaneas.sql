-- Naymovie ERP — Vendas simultâneas: o banco não deixa duas reservas passarem do estoque,
-- e só usuários ativos entram no canal "quem está online".
-- Pode ser rodado mais de uma vez sem erro.

-- ---------- reservas: grava e confere o estoque na mesma transação ----------
-- Igual à 0006, mais a conferência do passo 4. Quem salvar primeiro garante; o segundo recebe
-- "estoque: Só há N de X no período" (detail = X, hint = N). Só confere o que aumentou o uso
-- (item novo, mais quantidade, outras datas ou status que antes não segurava): reservas antigas
-- já estouradas não travam edições que não pedem mais nada.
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
    select coalesce((select sum(m.qtd) from manutencoes m where m.equipamento = chk.eq and m.status <> 'Concluído'), 0)
         + coalesce((select count(*) from unidades u join equipamentos e on e.id = u.equipamento_id where e.nome = chk.eq and u.estado = 'quar'), 0)
         + coalesce((select sum(i.qtd) from indisponiveis i where i.equipamento = chk.eq), 0)
      into fora;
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

-- ---------- "quem está online": canal privado, só para usuários ativos ----------
do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists presenca_ler on realtime.messages';
    execute $p$create policy presenca_ler on realtime.messages for select to authenticated
      using (realtime.topic() = 'presenca-vendas' and public.ativo())$p$;
    execute 'drop policy if exists presenca_enviar on realtime.messages';
    execute $p$create policy presenca_enviar on realtime.messages for insert to authenticated
      with check (realtime.topic() = 'presenca-vendas' and public.ativo())$p$;
  end if;
end $$;
