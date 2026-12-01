-- Naymovie ERP — correções da revisão de segurança da Etapa 2.
-- Regra geral: quem fez e quando fez vêm sempre do servidor, nunca do aparelho.

-- ---------- nome de quem está logado (para carimbar registros) ----------
create or replace function public.meu_nome() returns text
  language sql stable security definer set search_path = public as $$
  select nome from perfis where id = auth.uid() and ativo
$$;

-- ---------- perfil completo só do próprio usuário ----------
create or replace function public.meu_perfil() returns setof public.perfis
  language sql stable security definer set search_path = public as $$
  select * from perfis where id = auth.uid()
$$;
revoke execute on function public.meu_perfil(), public.meu_nome() from public, anon;
grant execute on function public.meu_perfil(), public.meu_nome() to authenticated;

-- Colegas veem só id, login, nome e setor (admin, ativo, must_change e abas ficam ocultos).
revoke select on public.perfis from anon, authenticated;
grant select (id, login, nome, setor) on public.perfis to authenticated;

-- ---------- carimbo de autoria e hora em todas as tabelas ----------
create or replace function public.tg_carimbo() returns trigger
  language plpgsql as $$
declare
  j jsonb := to_jsonb(new);
  o jsonb := '{}';
  k text;
begin
  if auth.uid() is null then return new; end if;   -- carga da planilha / servidor
  if tg_op = 'INSERT' then
    foreach k in array array['criado_por','por','autor','autorizado_por'] loop
      if j ? k then o := o || jsonb_build_object(k, auth.uid()); end if;
    end loop;
    foreach k in array array['criado_em','em'] loop
      if j ? k then o := o || jsonb_build_object(k, now()); end if;
    end loop;
    if tg_table_name = 'eventos' then
      o := o || jsonb_build_object('setor', public.meu_setor(), 'autor_nome', public.meu_nome());
    elsif tg_table_name = 'mensagens' then
      o := o || jsonb_build_object('autor_nome', case when new.sistema then 'Sistema' else public.meu_nome() end);
    end if;
  else
    foreach k in array array['criado_por','criado_em','autor','autorizado_por'] loop
      if j ? k then o := o || jsonb_build_object(k, to_jsonb(old) -> k); end if;
    end loop;
    if j ? 'por' then                                -- registros de "quem fez por último" (linhas, retornos, fotos)
      o := o || jsonb_build_object('por', auth.uid());
      if j ? 'em' then o := o || jsonb_build_object('em', now()); end if;
    elsif j ? 'em' then
      o := o || jsonb_build_object('em', to_jsonb(old) -> 'em');
    end if;
  end if;
  new := jsonb_populate_record(new, o);
  return new;
end $$;

do $$
declare t text;
begin
  for t in select distinct table_name from information_schema.columns
           where table_schema = 'public' and column_name in ('criado_por','por','autor','autorizado_por')
  loop
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.tg_carimbo()', t || '_carimbo', t);
  end loop;
end $$;

-- ---------- compras: pedido nasce em Solicitado; visto, parecer e prazo vêm do servidor ----------
create or replace function public.tg_pedido_etapa() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  setor text := public.meu_setor();
  adm boolean := public.sou_admin();
  ok boolean;
begin
  if auth.uid() is null then                          -- carga/servidor
    if tg_op = 'UPDATE' and new.etapa is distinct from old.etapa then new.etapa_desde := now(); end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.etapa := 'Solicitado'; new.etapa_desde := now();
    new.visto := null; new.visto_por := null; new.visto_em := null; new.parecer := null; new.alerta_dia := null;
    return new;
  end if;

  if new.codigo is distinct from old.codigo then
    raise exception 'O código do pedido não pode mudar' using errcode = '42501';
  end if;
  if new.alerta_dia is distinct from old.alerta_dia and new.alerta_dia > current_date + 1 then
    raise exception 'Data de alerta inválida' using errcode = '42501';
  end if;

  if new.visto is distinct from old.visto then         -- "Visualizado": quem marcou e quando
    new.visto_por := auth.uid(); new.visto_em := now();
  else
    new.visto_por := old.visto_por; new.visto_em := old.visto_em; new.parecer := old.parecer;
  end if;

  if new.etapa is not distinct from old.etapa then
    new.etapa_desde := old.etapa_desde;
    return new;
  end if;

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

drop trigger pedidos_compra_etapa on public.pedidos_compra;
create trigger pedidos_compra_etapa before insert or update on public.pedidos_compra
  for each row execute function public.tg_pedido_etapa();

drop policy pedidos_compra_apagar on public.pedidos_compra;
create policy pedidos_compra_apagar on public.pedidos_compra for delete to authenticated using (public.sou_gestao());

-- ---------- chat: só aviso do sistema usa chave, e a chave tem de ser do setor que recebe ----------
drop policy msg_criar on public.mensagens;
create policy msg_criar on public.mensagens for insert to authenticated with check (
  public.ativo() and autor = auth.uid() and (
    (sistema and setor_origem is null and par is null
      and (chave_unica is null or chave_unica like ('%|' || setor_destino)))
    or (not sistema and chave_unica is null and setor_origem = public.meu_setor() and (par is null or public.sou_gestao()))
  )
);

-- ---------- fotos: só quem enviou (ou a gestão) substitui ----------
drop policy arquivos_substituir on storage.objects;
create policy arquivos_substituir on storage.objects for update to authenticated
  using (bucket_id in ('fotos','equipamentos') and public.ativo() and (public.sou_gestao() or owner_id = auth.uid()::text))
  with check (bucket_id in ('fotos','equipamentos') and public.ativo() and (public.sou_gestao() or owner_id = auth.uid()::text));
