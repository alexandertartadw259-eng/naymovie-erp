-- Naymovie ERP — Etapa 4: dados das telas no banco.
-- Colunas para campos do protótipo sem coluna própria, gravação atômica de reservas e kits, tempo real.

-- ---------- campos extras (voltam iguais para a tela) ----------
alter table public.equipamentos    add column if not exists extra jsonb not null default '{}';
alter table public.unidades        add column if not exists extra jsonb not null default '{}';
alter table public.reserva_itens   add column if not exists extra jsonb not null default '{}';
alter table public.manutencoes     add column if not exists extra jsonb not null default '{}';
alter table public.indisponiveis   add column if not exists extra jsonb not null default '{}';
alter table public.demanda_perdida add column if not exists extra jsonb not null default '{}';
alter table public.manutencoes     add column if not exists bo_ref text;   -- id local do BO até a etapa 6
alter table public.eventos         add column if not exists dados jsonb;   -- entrada original do histórico (unidade/manutenção)

-- ---------- reservas: grava um plano inteiro numa transação, com checagem de versão ----------
-- plano = {reservas:[{id, base, rm, job, vendedor, carregamento, devolucao, status, motivo_cancel}],
--          itens:[{id, reserva_id, equipamento, qtd, origem, fornecedor, extra}],
--          apagar_itens:[uuid], apagar_reservas:[{id, base}], bases:{reserva_id: atualizado_em}}
-- base = atualizado_em que o aparelho viu; diferente do atual → 'conflito' (alguém alterou antes).
create or replace function public.aplicar_reservas(plano jsonb)
  returns table(id uuid, atualizado_em timestamptz)
  language plpgsql security invoker set search_path = public as $$
declare
  chk record;
  atual timestamptz;
  tocar uuid[] := '{}';
  apagar uuid[] := '{}';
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

  -- 4) renova a versão de toda reserva tocada e devolve as versões novas
  update reservas x set job = x.job where x.id = any (tocar) and not (x.id = any (apagar));
  return query select x.id, x.atualizado_em from reservas x where x.id = any (tocar) and not (x.id = any (apagar));
end $$;

-- ---------- kit de um equipamento: troca a lista inteira ----------
create or replace function public.salvar_kit(eq uuid, pecas jsonb) returns void
  language plpgsql security invoker set search_path = public as $$
begin
  delete from kit_itens where equipamento_id = eq;
  insert into kit_itens (equipamento_id, peca, qtd, ordem)
  select eq, p.e->>0, greatest(1, coalesce(nullif(p.e->>1, '')::numeric::int, 1)), (p.n - 1)::int
    from jsonb_array_elements(coalesce(pecas, '[]')) with ordinality as p(e, n)
   where coalesce(trim(p.e->>0), '') <> '';
end $$;

revoke execute on function public.aplicar_reservas(jsonb), public.salvar_kit(uuid, jsonb) from public, anon;
grant execute on function public.aplicar_reservas(jsonb), public.salvar_kit(uuid, jsonb) to authenticated;

-- ---------- tempo real das tabelas das telas da etapa 4 ----------
-- (só as que ainda não estão: o arquivo pode ser rodado de novo sem erro)
do $$
declare t text;
begin
  foreach t in array array['equipamentos','kit_itens','kits_sem_vinculo','unidades','indisponiveis','orcamentos','empresa','demanda_perdida','eventos'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
