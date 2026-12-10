-- Naymovie ERP — renomear equipamento: o nome é texto em várias tabelas, então a troca roda numa transação só.
-- Gestão, administradores e Estoque (pode_cadastrar). Pode ser rodado mais de uma vez sem erro.

-- Gatilhos de BO: durante a troca de nome (naymovie.renomeando = 1, ligado só dentro da função, na transação) deixam passar.
-- Sem isso o Estoque seria barrado em BO fechado (tg_bo_fechado) e em mudar bos.equipamento (tg_bo_regras).
-- A marca sozinha não basta: precisa ser quem cadastra e a linha só pode mudar o equipamento (e o carimbo de atualizado_em).
create or replace function public.bo_so_renomeia(n public.bos, o public.bos) returns boolean
  language sql stable security definer set search_path = public as $$
  select current_setting('naymovie.renomeando', true) = '1' and public.pode_cadastrar()
     and (to_jsonb(n) - 'equipamento' - 'atualizado_em') = (to_jsonb(o) - 'equipamento' - 'atualizado_em')
$$;
revoke execute on function public.bo_so_renomeia(public.bos, public.bos) from public, anon;

create or replace function public.tg_bo_fechado() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.sou_gestao() then return new; end if;
  if public.bo_so_renomeia(new, old) then return new; end if;
  if old.status = 'Fechado' then
    raise exception 'Este BO está fechado: só a Gestão altera' using errcode = '42501';
  end if;
  if new.codigo is distinct from old.codigo then
    raise exception 'O código do BO não muda' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.tg_bo_regras() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  ges boolean := public.sou_gestao();
  lib_mudou boolean;
begin
  if auth.uid() is null then return new; end if;                -- servidor
  if tg_op = 'UPDATE' and public.bo_so_renomeia(new, old) then return new; end if;   -- troca de nome do equipamento
  if tg_op = 'INSERT' then
    if new.status <> 'Aberto' or new.liberado_em is not null or coalesce(new.parecer, '') <> '' then
      if not ges then raise exception 'BO novo nasce aberto' using errcode = '42501'; end if;
    end if;
    new.fechado_em := null; new.fechado_por := null; new.liberado_por := case when new.liberado_em is null then null else auth.uid() end;
    if new.status = 'Fechado' then new.fechado_em := now(); new.fechado_por := auth.uid(); end if;
    return new;
  end if;

  -- o aparelho devolve liberado_em em milissegundos: só conta como mudança liberar ou desfazer a liberação
  lib_mudou := (new.liberado_em is null) <> (old.liberado_em is null);
  if not lib_mudou then new.liberado_em := old.liberado_em; end if;
  if not ges and (lib_mudou or (new.parecer, new.motivo_fechamento, new.status, new.lembrete, new.qtd, new.equipamento)
                 is distinct from (old.parecer, old.motivo_fechamento, old.status, old.lembrete, old.qtd, old.equipamento)) then
    raise exception 'Só a Gestão muda parecer, liberação, situação, quantidade ou equipamento do BO' using errcode = '42501';
  end if;

  -- quem e quando: sempre do servidor
  new.fechado_em := old.fechado_em; new.fechado_por := old.fechado_por; new.liberado_por := old.liberado_por;
  if lib_mudou then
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

-- Ficha técnica liga/desliga (extra.ft) também é cadastro: recria o gatilho da 0011 com ela no conjunto guardado.
create or replace function public.tg_equip_cadastro() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.pode_cadastrar() then return new; end if;
  if (new.nome, new.patrimonio, new.tipo, new.qtd, new.extra->'ft') is distinct from (old.nome, old.patrimonio, old.tipo, old.qtd, old.extra->'ft') then
    raise exception 'Só a Gestão ou o Estoque mudam nome, patrimônio, tipo, quantidade ou ficha técnica do equipamento' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists equipamentos_cadastro on public.equipamentos;
create trigger equipamentos_cadastro before update on public.equipamentos
  for each row execute function public.tg_equip_cadastro();

create or replace function public.renomear_equipamento(eid uuid, novo text) returns text
  language plpgsql security definer set search_path = public as $$
declare
  velho text;
  final text;
begin
  if not public.pode_cadastrar() then
    raise exception 'Só a Gestão ou o Estoque renomeiam equipamento' using errcode = '42501';
  end if;
  select e.nome into velho from equipamentos e where e.id = eid for update;
  if not found then
    raise exception 'Equipamento não encontrado' using errcode = 'P0002';
  end if;

  perform set_config('naymovie.renomeando', '1', true);
  -- o gatilho tg_equip_nome normaliza os espaços e recusa nome vazio ou repetido
  update equipamentos set nome = coalesce(novo, '') where id = eid returning nome into final;

  if final is distinct from velho then
    update reserva_itens set equipamento = final where equipamento = velho;
    -- renova a versão das reservas com o item: quem tinha a reserva aberta com o nome velho cai em 'conflito' ao salvar
    update reservas set job = job where id in (select reserva_id from reserva_itens where equipamento = final);
    update exp_itens set equipamento = final where equipamento = velho;
    update bos set equipamento = final where equipamento = velho;
    update faltas_conhecidas set equipamento = final where equipamento = velho;
    update faltas_conhecidas set peca = final where peca = velho;
    update manutencoes set equipamento = final where equipamento = velho;
    update indisponiveis set equipamento = final where equipamento = velho;
    update pedidos_compra set equipamento = final where equipamento = velho;
    update pedidos_compra set peca = final where peca = velho;
    update demanda_perdida set equipamento = final where equipamento = velho;
    update eventos set equipamento = final where equipamento = velho;
    update kit_itens set peca = final where peca = velho;
    insert into eventos (tipo, ref_id, equipamento, texto)
      values ('geral', eid::text, final, 'Nome alterado de ' || velho || ' para ' || final);
  end if;
  perform set_config('naymovie.renomeando', '', true);
  return final;
end $$;

revoke execute on function public.renomear_equipamento(uuid, text) from public, anon;
grant execute on function public.renomear_equipamento(uuid, text) to authenticated;
