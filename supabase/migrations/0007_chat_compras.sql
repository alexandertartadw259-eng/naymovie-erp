-- Naymovie ERP — Etapa 5: chat e compras no Supabase.
-- Pode ser rodado mais de uma vez sem erro.

-- ---------- compras: campos do aparelho sem coluna própria (quem pediu, quem viu, chave do alerta) ----------
alter table public.pedidos_compra add column if not exists extra jsonb not null default '{}';

-- ---------- chat: o admin conversa como "Gestão" mesmo cadastrado em outro setor ----------
drop policy if exists msg_criar on public.mensagens;
create policy msg_criar on public.mensagens for insert to authenticated with check (
  public.ativo() and autor = auth.uid() and (
    (sistema and setor_origem is null and par is null
      and (chave_unica is null or chave_unica like ('%|' || setor_destino)))
    or (not sistema and chave_unica is null
      and (setor_origem = public.meu_setor() or (public.sou_gestao() and setor_origem = 'Gestão'))
      and (par is null or public.sou_gestao()))
  )
);

-- ---------- desfazer um cancelamento na conferência apaga os avisos que ele gerou ----------
-- manter_setor: avisos desse setor ficam (ex.: Manutenção, quando a entrada na manutenção já andou).
create or replace function public.apagar_avisos(ref text, manter_setor text default null) returns int
  language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.pode_expedir() then
    raise exception 'Sem permissão: só a Expedição ou a Gestão desfazem avisos da conferência' using errcode = '42501';
  end if;
  delete from mensagens
   where sistema and ref_linha = ref
     and (manter_setor is null or setor_destino is distinct from manter_setor);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.apagar_avisos(text, text) from public, anon;
grant execute on function public.apagar_avisos(text, text) to authenticated;

-- ---------- tempo real (já publicado na 0003; garante caso falte) ----------
do $$
declare t text;
begin
  foreach t in array array['mensagens','pedidos_compra'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
