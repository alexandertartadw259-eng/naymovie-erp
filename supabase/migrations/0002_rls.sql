-- Naymovie ERP — funções de perfil e regras de acesso (RLS).
-- Princípio: sem perfil ativo, nada. Anônimo não tem nenhuma política.

-- ---------- funções auxiliares (leem perfis ignorando a RLS) ----------
create or replace function public.ativo() returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfis where id = auth.uid() and ativo)
$$;

create or replace function public.meu_setor() returns text
  language sql stable security definer set search_path = public as $$
  select setor from perfis where id = auth.uid() and ativo
$$;

create or replace function public.sou_admin() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select admin from perfis where id = auth.uid() and ativo), false)
$$;

create or replace function public.sou_gestao() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select admin or setor = 'Gestão' from perfis where id = auth.uid() and ativo), false)
$$;

create or replace function public.pode_expedir() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select admin or setor in ('Gestão','Expedição') from perfis where id = auth.uid() and ativo), false)
$$;

revoke execute on function public.ativo(), public.meu_setor(), public.sou_admin(), public.sou_gestao(), public.pode_expedir() from anon;

-- ---------- tabelas operacionais: qualquer perfil ativo lê e grava ----------
do $$
declare t text;
begin
  foreach t in array array['equipamentos','kit_itens','unidades','reservas','reserva_itens','bos','faltas_conhecidas',
                           'manutencoes','indisponiveis','pedidos_compra','demanda_perdida','orcamentos','fotos'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.ativo())', t || '_ler', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.ativo())', t || '_criar', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.ativo()) with check (public.ativo())', t || '_alterar', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.ativo())', t || '_apagar', t);
  end loop;
end $$;

-- ---------- expedição: todos leem; só Expedição ou gestão gravam ----------
do $$
declare t text;
begin
  foreach t in array array['expedicoes','exp_itens','exp_linhas','retornos'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.ativo())', t || '_ler', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.pode_expedir())', t || '_criar', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.pode_expedir()) with check (public.pode_expedir())', t || '_alterar', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.pode_expedir())', t || '_apagar', t);
  end loop;
end $$;

-- ---------- perfis: todos leem nome/setor; alterações só pela Edge Function (service_role) ----------
create policy perfis_ler on public.perfis for select to authenticated using (public.ativo());

-- ---------- empresa e kits da planilha: todos leem, admin altera ----------
create policy empresa_ler on public.empresa for select to authenticated using (public.ativo());
create policy empresa_alterar on public.empresa for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy kits_sv_ler on public.kits_sem_vinculo for select to authenticated using (public.ativo());
create policy kits_sv_alterar on public.kits_sem_vinculo for update to authenticated using (public.sou_admin()) with check (public.sou_admin());

-- ---------- auditoria: todos registram e leem; ninguém altera ----------
create policy eventos_ler on public.eventos for select to authenticated using (public.ativo());
create policy eventos_criar on public.eventos for insert to authenticated with check (public.ativo() and autor = auth.uid());

-- ---------- arquivamentos (backup trimestral) ----------
create policy arq_ler on public.arquivamentos for select to authenticated using (public.sou_gestao());
create policy arq_criar on public.arquivamentos for insert to authenticated with check (public.sou_admin());

-- ---------- mensagens por setor ----------
create policy msg_ler on public.mensagens for select to authenticated using (
  public.ativo() and (
    public.sou_gestao()
    or rm is not null
    or setor_origem = public.meu_setor()
    or setor_destino = public.meu_setor()
    or (par is not null and public.meu_setor() = any (string_to_array(par, '|')))
  )
);
create policy msg_criar on public.mensagens for insert to authenticated with check (
  public.ativo() and (
    (sistema and setor_origem is null and par is null)
    or (not sistema and autor = auth.uid() and setor_origem = public.meu_setor() and (par is null or public.sou_gestao()))
  )
);
create policy msg_apagar on public.mensagens for delete to authenticated using (public.sou_admin());

-- ---------- compras: quem pode mudar cada etapa ----------
create or replace function public.tg_pedido_etapa() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  setor text := public.meu_setor();
  adm boolean := public.sou_admin();
  ok boolean;
begin
  if new.etapa is not distinct from old.etapa then return new; end if;
  if auth.uid() is null then new.etapa_desde := now(); return new; end if;   -- carga/servidor
  ok := case
    when old.etapa = 'Solicitado' and new.etapa = 'Em análise' then adm or setor = 'Compras'
    when old.etapa = 'Em análise' and new.etapa = 'Aguardando aprovação' then adm or setor = 'Compras'
    when old.etapa = 'Aguardando aprovação' and new.etapa in ('Aprovado','Recusado') then adm or setor = 'Diretoria'
    when old.etapa = 'Aprovado' and new.etapa = 'Cartão liberado' then adm or setor = 'Diretoria'
    when old.etapa = 'Cartão liberado' and new.etapa = 'Comprado' then adm or setor = 'Compras'
    when old.etapa = 'Comprado' and new.etapa = 'Recebido' then true
    else false
  end;
  if not ok then
    raise exception 'Mudança de etapa não permitida: % → % (setor %)', old.etapa, new.etapa, coalesce(setor, '—')
      using errcode = '42501';
  end if;
  new.etapa_desde := now();
  return new;
end $$;

create trigger pedidos_compra_etapa before update on public.pedidos_compra
  for each row execute function public.tg_pedido_etapa();
