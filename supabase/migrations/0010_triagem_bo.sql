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
  end if;
  if new.tipo = 'Outra' and coalesce(btrim(new.titulo), '') = '' then
    raise exception 'Informe o que é a frente' using errcode = '23514';
  end if;
  if new.pessoa is not null and not exists (select 1 from perfis p where p.id = new.pessoa and p.ativo and p.setor = new.setor) then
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

  if not ges and (new.parecer, new.motivo_fechamento, new.status, new.liberado_em)
                 is distinct from (old.parecer, old.motivo_fechamento, old.status, old.liberado_em) then
    raise exception 'Só a Gestão muda parecer, liberação ou situação do BO' using errcode = '42501';
  end if;

  -- quem e quando: sempre do servidor
  new.fechado_em := old.fechado_em; new.fechado_por := old.fechado_por; new.liberado_por := old.liberado_por;
  if new.liberado_em is distinct from old.liberado_em then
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
