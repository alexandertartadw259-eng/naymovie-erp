-- Naymovie ERP — reserva cancelada: só a Gestão edita, reabre ou apaga.
-- Pode ser rodado mais de uma vez sem erro.

-- Reserva: com status CANCELADO, só a Gestão muda ou apaga.
-- Passa (servidor / Gestão / reserva que ainda não estava cancelada) e passa a atualização que não muda nada além da versão:
-- aplicar_reservas (passo 5) e renomear_equipamento renovam a versão com "set job = job", qualquer que seja o setor.
-- A comparação tira só atualizado_em (carimbado por tg_atualizado_em); tg_carimbo devolve criado_*/autor dos valores antigos,
-- então não altera nada numa atualização vazia, e a conta vale em qualquer ordem dos gatilhos.
create or replace function public.tg_reserva_cancelada() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    -- reserva nova já cancelada (ex.: cancelar pelo formulário mudando datas ou job grava uma reserva nova): não mexe no estoque,
    -- então os itens dela passam nesta transação. Só vale para id que ainda não existe: o upsert de uma reserva cancelada que já existe não libera nada.
    if new.status = 'CANCELADO' and not exists (select 1 from public.reservas x where x.id = new.id) then
      perform set_config('naymovie.cancelando', coalesce(current_setting('naymovie.cancelando', true), '') || new.id::text || ',', true);
    end if;
    return new;
  end if;
  if auth.uid() is null or public.sou_gestao() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if old.status <> 'CANCELADO' then
    if tg_op = 'DELETE' then return old; end if;
    -- cancelando agora: marca a reserva na transação, para o plano poder regravar os itens no mesmo salvamento
    if new.status = 'CANCELADO' then
      perform set_config('naymovie.cancelando', coalesce(current_setting('naymovie.cancelando', true), '') || new.id::text || ',', true);
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and (to_jsonb(new) - 'atualizado_em') = (to_jsonb(old) - 'atualizado_em') then
    return new;
  end if;
  raise exception 'Reserva cancelada: só a Gestão edita ou reabre' using errcode = '42501';
end $$;

drop trigger if exists reservas_cancelada on public.reservas;
create trigger reservas_cancelada before insert or update or delete on public.reservas
  for each row execute function public.tg_reserva_cancelada();

-- Itens: não entram, mudam nem saem de reserva cancelada (confere a reserva antiga e a nova).
-- Passam a troca de nome do equipamento (renomear_equipamento liga naymovie.renomeando, só vale para quem cadastra)
-- e a reserva que acaba de ser cancelada na mesma transação (naymovie.cancelando, posto por tg_reserva_cancelada):
-- aplicar_reservas grava as reservas e depois os itens, e o item não pode ser barrado por um cancelamento que a própria pessoa podia fazer.
create or replace function public.tg_item_reserva_cancelada() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.sou_gestao() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if (current_setting('naymovie.renomeando', true) = '1' and public.pode_cadastrar())
     or (tg_op = 'UPDATE' and to_jsonb(new) = to_jsonb(old)) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if exists (select 1 from public.reservas r
              where r.status = 'CANCELADO'
                and position(r.id::text || ',' in coalesce(current_setting('naymovie.cancelando', true), '')) = 0
                and r.id in (coalesce(new.reserva_id, old.reserva_id), coalesce(old.reserva_id, new.reserva_id))) then
    raise exception 'Reserva cancelada: só a Gestão edita ou reabre' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists reserva_itens_cancelada on public.reserva_itens;
create trigger reserva_itens_cancelada before insert or update or delete on public.reserva_itens
  for each row execute function public.tg_item_reserva_cancelada();

revoke execute on function public.tg_reserva_cancelada() from public, anon;
revoke execute on function public.tg_item_reserva_cancelada() from public, anon;
