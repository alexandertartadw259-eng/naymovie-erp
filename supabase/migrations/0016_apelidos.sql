-- Naymovie ERP — orçamento por arquivo: memória dos nomes que os clientes usam.
-- Cada linha liga um nome do pedido (chave: sem acento, caixa ou pontuação) a um equipamento. Vale a mais nova.
-- Pode ser rodado mais de uma vez sem erro.
create table if not exists public.pedido_apelidos (
  id uuid primary key default gen_random_uuid(),
  chave text not null check (btrim(chave) <> '' and length(chave) <= 200),
  equipamento_id uuid not null references public.equipamentos(id) on delete cascade,
  em timestamptz not null default now(),
  criado_por uuid default auth.uid()
);
create index if not exists pedido_apelidos_equipamento on public.pedido_apelidos(equipamento_id);

alter table public.pedido_apelidos enable row level security;
drop policy if exists pedido_apelidos_ler on public.pedido_apelidos;
drop policy if exists pedido_apelidos_criar on public.pedido_apelidos;
drop policy if exists pedido_apelidos_apagar on public.pedido_apelidos;
create policy pedido_apelidos_ler on public.pedido_apelidos for select to authenticated using (public.ativo());
create policy pedido_apelidos_criar on public.pedido_apelidos for insert to authenticated with check (public.pode_operar());
create policy pedido_apelidos_apagar on public.pedido_apelidos for delete to authenticated using (public.sou_gestao());
revoke all on public.pedido_apelidos from anon;
grant select, insert, delete on public.pedido_apelidos to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pedido_apelidos') then
    alter publication supabase_realtime add table public.pedido_apelidos;
  end if;
end $$;
