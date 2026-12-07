-- Naymovie ERP — Etapa 6: expedição, ocorrências (BO), faltas, checklists e fotos no banco.
-- Pode ser rodado mais de uma vez sem erro.

-- ---------- códigos do aparelho e campos extras (voltam iguais para a tela) ----------
alter table public.expedicoes        add column if not exists codigo text;
alter table public.expedicoes        add column if not exists extra jsonb not null default '{}';
alter table public.exp_itens         add column if not exists codigo text;
alter table public.exp_itens         add column if not exists extra jsonb not null default '{}';
alter table public.exp_linhas        add column if not exists extra jsonb not null default '{}';
alter table public.retornos          add column if not exists codigo text;
alter table public.retornos          add column if not exists extra jsonb not null default '{}';
alter table public.bos               add column if not exists extra jsonb not null default '{}';
alter table public.faltas_conhecidas add column if not exists codigo text;
alter table public.faltas_conhecidas add column if not exists extra jsonb not null default '{}';
alter table public.arquivamentos     add column if not exists extra jsonb not null default '{}';
alter table public.fotos             add column if not exists por_nome text;

create unique index if not exists expedicoes_codigo_unico on public.expedicoes (codigo);
create unique index if not exists retornos_codigo_unico on public.retornos (codigo);
create unique index if not exists faltas_codigo_unico on public.faltas_conhecidas (codigo);

-- ---------- fotos: também de manutenção; nome de quem enviou vem do servidor ----------
alter table public.fotos drop constraint if exists fotos_contexto_check;
alter table public.fotos add constraint fotos_contexto_check check (contexto in ('exp','bo','po','eq','mt'));

create or replace function public.tg_foto_nome() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then new.por_nome := public.meu_nome(); end if;
  return new;
end $$;
drop trigger if exists fotos_nome on public.fotos;
create trigger fotos_nome before insert or update on public.fotos
  for each row execute function public.tg_foto_nome();

-- ---------- checklists: uma linha por item marcado de cada período ----------
create table if not exists public.checklist_marcas (
  id text primary key,                       -- chave + '|' + posição do item
  chave text not null,                       -- lista + período (ex.: 'Diário2026-12-07')
  idx int not null,
  feito boolean not null default true,
  por uuid default auth.uid(),
  em timestamptz not null default now()
);
alter table public.checklist_marcas enable row level security;
drop policy if exists checklist_marcas_ler on public.checklist_marcas;
drop policy if exists checklist_marcas_criar on public.checklist_marcas;
drop policy if exists checklist_marcas_alterar on public.checklist_marcas;
drop policy if exists checklist_marcas_apagar on public.checklist_marcas;
create policy checklist_marcas_ler on public.checklist_marcas for select to authenticated using (public.ativo());
create policy checklist_marcas_criar on public.checklist_marcas for insert to authenticated with check (public.ativo());
create policy checklist_marcas_alterar on public.checklist_marcas for update to authenticated using (public.ativo()) with check (public.ativo());
create policy checklist_marcas_apagar on public.checklist_marcas for delete to authenticated using (public.ativo());
grant select, insert, update, delete on public.checklist_marcas to authenticated;
drop trigger if exists checklist_marcas_carimbo on public.checklist_marcas;
create trigger checklist_marcas_carimbo before insert or update on public.checklist_marcas
  for each row execute function public.tg_carimbo();

-- ---------- expedição: a fase anda uma de cada vez ----------
create or replace function public.tg_exp_fase() returns trigger
  language plpgsql as $$
declare ok boolean;
begin
  if auth.uid() is null then return new; end if;     -- carga/servidor
  if tg_op = 'INSERT' then
    ok := new.fase in ('SEPARACAO', 'EM_CAMPO');
    if not ok then
      raise exception 'Mudança de fase não permitida: (nova) → %', new.fase using errcode = '42501';
    end if;
    return new;
  end if;
  if new.fase is not distinct from old.fase then return new; end if;
  ok := (old.fase, new.fase) in (('SEPARACAO', 'CONFERINDO_SAIDA'), ('CONFERINDO_SAIDA', 'EM_CAMPO'),
                                 ('EM_CAMPO', 'CONFERINDO_RETORNO'), ('CONFERINDO_RETORNO', 'ENCERRADA'));
  if not ok then
    raise exception 'Mudança de fase não permitida: % → %', old.fase, new.fase using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists expedicoes_fase on public.expedicoes;
create trigger expedicoes_fase before insert or update on public.expedicoes
  for each row execute function public.tg_exp_fase();

-- ---------- tempo real das tabelas da etapa 6 ----------
do $$
declare t text;
begin
  foreach t in array array['expedicoes','exp_itens','exp_linhas','retornos','bos','faltas_conhecidas','fotos','checklist_marcas','arquivamentos'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
