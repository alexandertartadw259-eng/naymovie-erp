-- Naymovie ERP — RM que já saiu: só a Gestão edita ou cancela.
-- Pode ser rodado mais de uma vez sem erro.
--
-- "Saiu": a reserva está ALUGADO ou DEVOLVIDO, ou uma expedição dela está em EM_CAMPO, CONFERINDO_RETORNO ou ENCERRADA.
-- Para quem não é Gestão (nem o servidor), depois da saída ficam bloqueados:
--   reservas:      apagar; mudar rm, job, vendedor, carregamento, devolucao, motivo_cancel; status, menos RESERVADO → ALUGADO e → DEVOLVIDO;
--   reserva_itens: entrar, sair, mudar equipamento, qtd, origem, fornecedor ou trocar de reserva;
--   expedicoes:    apagar; mudar rm, job, cliente, saida_prevista, retorno_previsto, reserva_id (vale também a fase da própria expedição;
--                  ligar a uma reserva a expedição que ainda não tinha passa: o aparelho liga depois que a reserva nova é gravada);
--   exp_itens:     sair, mudar equipamento ou unidade, aumentar qtd; baixar qtd só na conferência de retorno (CONFERINDO_RETORNO);
--                  entrar só em expedição sem conferência de saída (nenhuma linha 's'): "iniciar retorno" de uma reserva já alugada.
-- Continuam livres: a fase andando para frente (0009), retirou_*/devolveu_*, itinerario, as colunas de retorno de exp_itens,
-- exp_linhas, retornos e bos. Reserva CANCELADO segue a regra da 0014.
--
-- Como o aparelho grava: aplicar_reservas faz upsert da reserva e dos itens (o "insert" de uma linha que já existe vira update,
-- que é conferido coluna a coluna) e depois renova a versão com "set job = job" (update sem mudança: passa).
-- Reserva nova (id que ainda não existe) gravada já ALUGADO leva os itens na mesma transação: fica marcada em naymovie.saindo.
-- O aparelho grava cada tabela numa transação; num envio que junta mudanças de antes da saída e a própria saída, o store
-- manda o ALUGADO/DEVOLVIDO e a fase nova por último, depois dos itens e linhas (store/index.js, adiarSaida).

create or replace function public.rm_saiu_reserva(reserva_id uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from reservas r where r.id = $1 and r.status in ('ALUGADO','DEVOLVIDO'))
      or exists (select 1 from expedicoes x where x.reserva_id = $1 and x.fase in ('EM_CAMPO','CONFERINDO_RETORNO','ENCERRADA'))
$$;
revoke execute on function public.rm_saiu_reserva(uuid) from public, anon;
grant execute on function public.rm_saiu_reserva(uuid) to authenticated;

-- reserva marcada nesta transação (criada agora): os itens dela passam
create or replace function public.saindo_agora(rid uuid) returns boolean
  language sql stable set search_path = public as $$
  select rid is not null and position(rid::text || ',' in coalesce(current_setting('naymovie.saindo', true), '')) > 0
$$;

-- expedição que já saiu: pela fase dela ou pela reserva ligada
create or replace function public.exp_saiu(xid uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from expedicoes x where x.id = xid
                  and (x.fase in ('EM_CAMPO','CONFERINDO_RETORNO','ENCERRADA')
                       or (x.reserva_id is not null and public.rm_saiu_reserva(x.reserva_id))))
$$;

-- a expedição já teve conferência de saída (alguma linha 's')
create or replace function public.exp_conferiu_saida(xid uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from exp_linhas l join exp_itens i on i.id = l.exp_item_id where i.expedicao_id = xid and l.fase = 's')
$$;

revoke execute on function public.saindo_agora(uuid), public.exp_saiu(uuid), public.exp_conferiu_saida(uuid) from public, anon;

-- ---------- reservas ----------
create or replace function public.tg_reserva_trava() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    -- id novo: a reserva nasce agora (mesmo já ALUGADO) e os itens dela entram nesta transação.
    -- id que já existe: é o upsert de aplicar_reservas, conferido no update.
    if not exists (select 1 from public.reservas x where x.id = new.id) then
      perform set_config('naymovie.saindo', coalesce(current_setting('naymovie.saindo', true), '') || new.id::text || ',', true);
    end if;
    return new;
  end if;
  if auth.uid() is null or public.sou_gestao() or old.status = 'CANCELADO' or not public.rm_saiu_reserva(old.id) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'UPDATE'
     and (new.rm, new.job, new.vendedor, new.carregamento, new.devolucao, new.motivo_cancel)
         is not distinct from (old.rm, old.job, old.vendedor, old.carregamento, old.devolucao, old.motivo_cancel)
     and (new.status = old.status or new.status = 'DEVOLVIDO' or (old.status = 'RESERVADO' and new.status = 'ALUGADO')) then
    return new;
  end if;
  raise exception 'RM já saiu: só a Gestão edita ou cancela' using errcode = '42501';
end $$;

drop trigger if exists reservas_trava on public.reservas;
create trigger reservas_trava before insert or update or delete on public.reservas
  for each row execute function public.tg_reserva_trava();

-- ---------- itens da reserva ----------
create or replace function public.tg_item_reserva_trava() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  travada boolean;
begin
  if auth.uid() is null or public.sou_gestao() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'INSERT' and exists (select 1 from public.reserva_itens x where x.id = new.id) then
    return new;                                              -- upsert de item que já existe: conferido no update
  end if;
  if tg_op = 'UPDATE' and (
       to_jsonb(new) = to_jsonb(old)
       or (new.reserva_id = old.reserva_id
           and (new.equipamento, new.qtd, new.origem, new.fornecedor) is not distinct from (old.equipamento, old.qtd, old.origem, old.fornecedor))
       or (current_setting('naymovie.renomeando', true) = '1' and public.pode_cadastrar()
           and new.reserva_id = old.reserva_id
           and (new.qtd, new.origem, new.fornecedor) is not distinct from (old.qtd, old.origem, old.fornecedor))) then
    return new;
  end if;
  -- a reserva antiga e a nova (o item que troca de reserva sai de uma e entra na outra)
  select exists (select 1 from public.reservas r
                  where r.id in (case when tg_op <> 'INSERT' then old.reserva_id end, case when tg_op <> 'DELETE' then new.reserva_id end)
                    and r.status <> 'CANCELADO'
                    and not public.saindo_agora(r.id)
                    and public.rm_saiu_reserva(r.id)) into travada;
  if travada then
    raise exception 'RM já saiu: só a Gestão edita ou cancela' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists reserva_itens_trava on public.reserva_itens;
create trigger reserva_itens_trava before insert or update or delete on public.reserva_itens
  for each row execute function public.tg_item_reserva_trava();

-- ---------- expedições ----------
create or replace function public.tg_expedicao_trava() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or auth.uid() is null or public.sou_gestao() or not public.exp_saiu(old.id) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'UPDATE'
     and (new.rm, new.job, new.cliente, new.saida_prevista, new.retorno_previsto)
         is not distinct from (old.rm, old.job, old.cliente, old.saida_prevista, old.retorno_previsto)
     and (new.reserva_id is not distinct from old.reserva_id or old.reserva_id is null) then
    return new;
  end if;
  raise exception 'RM já saiu: só a Gestão edita ou cancela' using errcode = '42501';
end $$;

drop trigger if exists expedicoes_trava on public.expedicoes;
create trigger expedicoes_trava before insert or update or delete on public.expedicoes
  for each row execute function public.tg_expedicao_trava();

-- ---------- itens da expedição ----------
create or replace function public.tg_exp_item_trava() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.sou_gestao() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if public.exp_saiu(old.expedicao_id) then
      raise exception 'RM já saiu: só a Gestão edita ou cancela' using errcode = '42501';
    end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if public.exp_saiu(new.expedicao_id) and public.exp_conferiu_saida(new.expedicao_id) then
      raise exception 'RM já saiu: só a Gestão edita ou cancela' using errcode = '42501';
    end if;
    return new;
  end if;
  -- update
  if new.expedicao_id is distinct from old.expedicao_id then
    if public.exp_saiu(old.expedicao_id) or public.exp_saiu(new.expedicao_id) then
      raise exception 'RM já saiu: só a Gestão edita ou cancela' using errcode = '42501';
    end if;
    return new;
  end if;
  if not public.exp_saiu(old.expedicao_id) then return new; end if;
  if new.equipamento is distinct from old.equipamento
     and not (current_setting('naymovie.renomeando', true) = '1' and public.pode_cadastrar()) then
    raise exception 'RM já saiu: só a Gestão edita ou cancela' using errcode = '42501';
  end if;
  -- unidade: só some quando a própria unidade é apagada (on delete set null)
  if new.unidade_id is distinct from old.unidade_id
     and not (new.unidade_id is null and not exists (select 1 from public.unidades u where u.id = old.unidade_id)) then
    raise exception 'RM já saiu: só a Gestão edita ou cancela' using errcode = '42501';
  end if;
  -- quantidade: só baixa, e só na conferência de retorno
  if new.qtd <> old.qtd
     and not (new.qtd < old.qtd and exists (select 1 from public.expedicoes x where x.id = old.expedicao_id and x.fase = 'CONFERINDO_RETORNO')) then
    raise exception 'RM já saiu: só a Gestão edita ou cancela' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists exp_itens_trava on public.exp_itens;
create trigger exp_itens_trava before insert or update or delete on public.exp_itens
  for each row execute function public.tg_exp_item_trava();

revoke execute on function public.tg_reserva_trava(), public.tg_item_reserva_trava(), public.tg_expedicao_trava(), public.tg_exp_item_trava() from public, anon;

-- ---------- Locação e Comercial acrescentam, retiram e aprovam parceiro ----------
-- (A trava só vale para quem entra pela política acima, isto é, Locação e Comercial; as outras mudanças vêm de funções do servidor, como renomear, ou de cascatas.)
-- Quem não é Gestão nem Expedição só mexe no que o app grava nessas ações:
--   expedicoes: só extra (pedidos de parceiro em x.pend) — o histórico vai para a tabela de eventos;
--   exp_itens:  entrar item novo (com a marca extra.add), gravar a marca de retirada (só extra) e apagar item que ainda não tem conferência (nenhuma linha).
-- Nada em exp_linhas, retornos nem apagar expedição. A trava depois da saída (acima) continua valendo por cima.
create or replace function public.pode_acrescentar() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select admin or setor in ('Gestão','Expedição','Locação','Comercial') from perfis where id = auth.uid() and ativo), false)
$$;
revoke execute on function public.pode_acrescentar() from public, anon;
grant execute on function public.pode_acrescentar() to authenticated;

drop policy if exists expedicoes_acrescentar_alterar on public.expedicoes;
create policy expedicoes_acrescentar_alterar on public.expedicoes for update to authenticated
  using (public.pode_acrescentar()) with check (public.pode_acrescentar());
drop policy if exists exp_itens_acrescentar_criar on public.exp_itens;
create policy exp_itens_acrescentar_criar on public.exp_itens for insert to authenticated with check (public.pode_acrescentar());
drop policy if exists exp_itens_acrescentar_alterar on public.exp_itens;
create policy exp_itens_acrescentar_alterar on public.exp_itens for update to authenticated
  using (public.pode_acrescentar()) with check (public.pode_acrescentar());
drop policy if exists exp_itens_acrescentar_apagar on public.exp_itens;
create policy exp_itens_acrescentar_apagar on public.exp_itens for delete to authenticated using (public.pode_acrescentar());

-- pedidos de parceiro (extra.pend): lista de objetos {eq: texto, q: número > 0, ...}
create or replace function public.pend_valido(p jsonb) returns boolean
  language sql immutable set search_path = public as $$
  select jsonb_typeof(p) = 'array'
     and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) e
                      where jsonb_typeof(e) <> 'object'
                         or jsonb_typeof(e -> 'eq') is distinct from 'string'
                         or jsonb_typeof(e -> 'q') is distinct from 'number'
                         or (case when jsonb_typeof(e -> 'q') = 'number' then (e ->> 'q')::numeric <= 0 else true end))
$$;
revoke execute on function public.pend_valido(jsonb) from public, anon;

create or replace function public.tg_expedicao_acrescenta() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.pode_expedir() or not public.pode_acrescentar()
     or (current_setting('naymovie.renomeando', true) = '1' and public.pode_cadastrar()) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  -- só o pedido de parceiro (extra.pend), e só antes da saída; cada pedido é {eq: texto, q: número > 0, ...}
  if tg_op = 'UPDATE' and not public.exp_saiu(old.id)
     and (to_jsonb(new) - 'extra' - 'atualizado_em') = (to_jsonb(old) - 'extra' - 'atualizado_em')
     and (new.extra - 'pend') = (old.extra - 'pend')
     and (new.extra -> 'pend' is null or public.pend_valido(new.extra -> 'pend')) then
    return new;
  end if;
  raise exception 'Só o setor Expedição (ou a Gestão) altera a expedição' using errcode = '42501';
end $$;
drop trigger if exists expedicoes_acrescenta on public.expedicoes;
create trigger expedicoes_acrescenta before insert or update or delete on public.expedicoes
  for each row execute function public.tg_expedicao_acrescenta();

create or replace function public.tg_exp_item_acrescenta() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.pode_expedir() or not public.pode_acrescentar()
     or (current_setting('naymovie.renomeando', true) = '1' and public.pode_cadastrar()) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and new.unidade_id is null and old.unidade_id is not null and not exists (select 1 from public.unidades u where u.id = old.unidade_id) then return new; end if;
  if public.exp_saiu(case when tg_op = 'DELETE' then old.expedicao_id else new.expedicao_id end) then
    raise exception 'Só o setor Expedição (ou a Gestão) altera os itens da expedição' using errcode = '42501';
  end if;
  -- item novo: extra só com a marca do acréscimo (objeto)
  if tg_op = 'INSERT' and (new.extra - 'add') = '{}'::jsonb and jsonb_typeof(new.extra -> 'add') = 'object' then return new; end if;
  -- marca de retirada (objeto em extra.ret); ordem muda quando um item do meio sai
  if tg_op = 'UPDATE' and (to_jsonb(new) - 'extra' - 'atualizado_em' - 'ordem') = (to_jsonb(old) - 'extra' - 'atualizado_em' - 'ordem')
     and (new.extra - 'ret') = (old.extra - 'ret')
     and (new.extra -> 'ret' is null or jsonb_typeof(new.extra -> 'ret') = 'object') then return new; end if;
  if tg_op = 'DELETE' and not exists (select 1 from exp_linhas l where l.exp_item_id = old.id) then return old; end if;
  raise exception 'Só o setor Expedição (ou a Gestão) altera os itens da expedição' using errcode = '42501';
end $$;
drop trigger if exists exp_itens_acrescenta on public.exp_itens;
create trigger exp_itens_acrescenta before insert or update or delete on public.exp_itens
  for each row execute function public.tg_exp_item_acrescenta();

revoke execute on function public.tg_expedicao_acrescenta(), public.tg_exp_item_acrescenta() from public, anon;

-- RM de complemento (<N>/B a <N>/Z) é única (a planilha repete <N>/A, por isso só B a Z): duas pessoas não criam a mesma letra.
-- Cancelada também conta (a letra não volta), igual ao que a tela considera ocupado.
-- Se a planilha já trouxe RM com sufixo repetida, o índice não é criado (aviso) para a migration não falhar.
do $$
begin
  if exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'reservas_rm_complemento_uq') then return; end if;
  if exists (select 1 from public.reservas where rm ~ '/[B-Z]$' group by rm having count(*) > 1) then
    raise notice 'reservas_rm_complemento_uq não criado: há RM com sufixo repetida em reservas';
  else
    create unique index reservas_rm_complemento_uq on public.reservas (rm) where rm ~ '/[B-Z]$';
  end if;
end $$;
