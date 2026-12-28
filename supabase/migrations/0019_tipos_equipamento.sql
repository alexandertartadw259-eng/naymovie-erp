-- Naymovie ERP — tipos de equipamento editáveis (pedido do dono, 2026-12-28).
-- Gestão, Diretoria e administradores criam e apagam tipos; todos leem. Acessório e tipo em uso não podem ser apagados.
-- Pode ser rodado mais de uma vez sem erro.
create table if not exists public.tipos_equipamento (
  id uuid primary key default gen_random_uuid(),
  chave text not null unique check (chave ~ '^[a-z0-9-]{1,40}$'),
  nome text not null check (btrim(nome) <> '' and length(nome) <= 60),     -- o que fica gravado no equipamento (tipo)
  rotulo text not null check (btrim(rotulo) <> '' and length(rotulo) <= 60), -- como aparece nos filtros
  ordem int not null default 0,
  em timestamptz not null default now(),
  criado_por uuid default auth.uid()
);

insert into public.tipos_equipamento(chave, rotulo, nome, ordem) values
  ('painel', 'Painéis', 'Painel', 0), ('focal', 'Focais', 'Focal', 1), ('fresnel', 'Fresnéis', 'Fresnel', 2),
  ('hmi', 'HMIs', 'HMI', 3), ('tubular', 'Tubulares', 'Tubular', 4), ('tapete', 'Tapetes LED', 'Tapete LED', 5),
  ('acessorio', 'Acessórios', 'Acessório', 6), ('energia', 'Energia', 'Geradores', 7), ('efeito', 'Máquinas de efeito', 'Maquinas', 8),
  ('movimento', 'Movimento', 'MOVIMENTO', 9), ('controle', 'Controle e DMX', 'Controle e DMX', 10),
  ('lampada', 'Tungstênio, lâmpadas e ribaltas', 'Lâmpadas e ribaltas', 11), ('tecido', 'Tecidos e grip', 'Tecidos e grip', 12)
on conflict (chave) do nothing;

create or replace function public.pode_gerir_tipos() returns boolean
  language sql stable security definer set search_path = public as $$
  select public.sou_gestao() or coalesce(public.meu_setor() = 'Diretoria', false)
$$;
revoke execute on function public.pode_gerir_tipos() from public, anon;
grant execute on function public.pode_gerir_tipos() to authenticated;

create or replace function public.tg_tipo_apagar() returns trigger
  language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if old.chave = 'acessorio' then
    raise exception 'O tipo Acessório é fixo e não pode ser excluído.' using errcode = '23514';
  end if;
  select count(*) into n from equipamentos e where e.tipo = old.nome or coalesce(e.extra -> 'tp', '[]'::jsonb) ? old.chave;
  if n > 0 then
    raise exception 'Tipo em uso: % equipamento(s) ainda são %. Troque o tipo deles antes de excluir.', n, old.nome using errcode = '23514';
  end if;
  return old;
end $$;
drop trigger if exists tipo_apagar on public.tipos_equipamento;
create trigger tipo_apagar before delete on public.tipos_equipamento for each row execute function public.tg_tipo_apagar();

alter table public.tipos_equipamento enable row level security;
drop policy if exists tipos_ler on public.tipos_equipamento;
drop policy if exists tipos_criar on public.tipos_equipamento;
drop policy if exists tipos_apagar on public.tipos_equipamento;
create policy tipos_ler on public.tipos_equipamento for select to authenticated using (public.ativo());
create policy tipos_criar on public.tipos_equipamento for insert to authenticated with check (public.pode_gerir_tipos());
create policy tipos_apagar on public.tipos_equipamento for delete to authenticated using (public.pode_gerir_tipos());
revoke all on public.tipos_equipamento from anon;
grant select, insert, delete on public.tipos_equipamento to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tipos_equipamento') then
    alter publication supabase_realtime add table public.tipos_equipamento;
  end if;
end $$;
