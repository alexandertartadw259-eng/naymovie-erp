-- Naymovie ERP — 0018: registro de acessos e liberação de acesso remoto (trava de rede).
-- Decisões do dono (24/12/2026):
--   D1 começa SÓ REGISTRANDO: ninguém é barrado. O bloqueio já está pronto, mas só liga quando o admin
--      tocar em "Ligar o bloqueio…" (config_acesso.modo = 'bloquear').
--   D2 rede da empresa = IP fixo cadastrado (botão "Esta rede é da empresa" grava o IP lido pelo servidor).
--   D3 admins nunca são barrados. D4 Gestão e Diretoria liberam; ninguém libera a si mesmo (só o admin);
--      cada liberação avisa o chat da Gestão. D6 Gestão e Diretoria veem todos os acessos; cada um vê os seus.
--   D7 guarda 12 meses (limpar_acessos(), chamada pela função "acesso" e, se existir, pelo pg_cron).
-- Pode rodar mais de uma vez: tudo é "if not exists" / "create or replace" / "drop policy if exists".
-- Quem grava o histórico é a Edge Function "acesso" (chave de serviço). O app só lê e chama as funções abaixo.

-- ---------- configuração (uma linha só) ----------
create table if not exists public.config_acesso (
  id int primary key default 1 check (id = 1),
  modo text not null default 'registrar' check (modo in ('registrar','bloquear')),
  pulso_min int not null default 5 check (pulso_min between 2 and 60),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid
);
insert into public.config_acesso (id) values (1) on conflict do nothing;

-- ---------- redes da empresa (IPv4 como /32; IPv6 como a faixa /56) ----------
create table if not exists public.redes_empresa (
  id uuid primary key default gen_random_uuid(),
  faixa cidr not null unique,
  descricao text not null default 'Rede da empresa',
  ativa boolean not null default true,
  criado_por uuid,
  criado_em timestamptz not null default now()
);

-- ---------- histórico de acessos ----------
create table if not exists public.acessos (
  id bigint generated always as identity primary key,
  em timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete set null,
  login text, nome text, setor text,          -- cópia: o histórico continua legível se o usuário for excluído
  evento text not null check (evento in ('entrou','saiu','falhou','barrado','mudou_rede','sessao_parou','pediu',
                                         'liberou','revogou','rede_cadastrada','rede_removida','trava')),
  ip inet,
  dentro_rede boolean,
  regra text check (regra in ('rede','liberacao','isento','fora')),
  aparelho_id text,                           -- número aleatório guardado no aparelho (só ajuda a ler o histórico)
  aparelho text, navegador text, sistema text, -- "Celular", "Chrome 131", "Android 14" (lido do user-agent no servidor)
  user_agent text,
  sessao_id uuid,
  alvo_id uuid,                               -- em liberou/revogou: quem recebeu
  detalhe text
);
create index if not exists acessos_em on public.acessos (em desc);
create index if not exists acessos_user on public.acessos (user_id, em desc);
create index if not exists acessos_login on public.acessos (login, em desc);
create index if not exists acessos_ip_falhou on public.acessos (ip, em desc) where evento = 'falhou';

-- ---------- liberações de acesso remoto ----------
create table if not exists public.liberacoes_remotas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.perfis(id) on delete cascade,
  de timestamptz not null default now(),
  ate timestamptz,                            -- null = permanente
  motivo text not null check (char_length(motivo) between 3 and 300),
  criado_por uuid not null,
  criado_em timestamptz not null default now(),
  revogada_em timestamptz,
  revogada_por uuid,
  check (ate is null or ate > de)
);
create index if not exists liberacoes_validas on public.liberacoes_remotas (user_id) where revogada_em is null;

-- ---------- sinal de vida de cada sessão ----------
create table if not exists public.sessoes_rede (
  sessao_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  ip inet,
  dentro_rede boolean not null default false,
  liberado boolean not null default true,
  aparelho text, navegador text, sistema text,
  inicio timestamptz not null default now(),
  visto_em timestamptz not null default now()
);

alter table public.config_acesso enable row level security;
alter table public.redes_empresa enable row level security;
alter table public.acessos enable row level security;
alter table public.liberacoes_remotas enable row level security;
alter table public.sessoes_rede enable row level security;

-- ---------- quem administra os acessos (NÃO passa pela trava, de propósito) ----------
create or replace function public.pode_liberar() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select admin or setor in ('Gestão','Diretoria') from perfis where id = auth.uid() and ativo), false)
$$;

-- ---------- IP da requisição (API de dados). Conferir no teste de cabeçalhos antes de ligar o bloqueio ----------
create or replace function public.ip_da_requisicao() returns inet
  language plpgsql stable security definer set search_path = public as $$
declare h json; v text;
begin
  h := nullif(current_setting('request.headers', true), '')::json;
  if h is null then return null; end if;                    -- Storage, Realtime, SQL Editor: sem cabeçalho
  v := coalesce(h->>'cf-connecting-ip', h->>'x-real-ip', split_part(h->>'x-forwarded-for', ',', 1));
  return nullif(btrim(v), '')::inet;
exception when others then
  return null;
end $$;

-- sessão do token (o Supabase põe "session_id" no token de acesso)
create or replace function public.sessao_atual() returns uuid
  language plpgsql stable security definer set search_path = public as $$
begin
  return nullif(nullif(current_setting('request.jwt.claims', true), '')::json->>'session_id', '')::uuid;
exception when others then
  return null;
end $$;

-- liberação remota válida agora (a mais longa, se houver)
create or replace function public.liberacao_valida(uid uuid) returns public.liberacoes_remotas
  language sql stable security definer set search_path = public as $$
  select l.* from liberacoes_remotas l
   where l.user_id = uid and l.revogada_em is null and l.de <= now() and (l.ate is null or l.ate > now())
   order by l.ate desc nulls first limit 1
$$;

-- ---------- a regra da trava ----------
-- Com o modo 'registrar' (o padrão), devolve sempre verdadeiro: nada muda para ninguém.
create or replace function public.acesso_liberado() returns boolean
  language plpgsql stable security definer set search_path = public as $$
declare
  c config_acesso;
  ip inet;
begin
  select * into c from config_acesso where id = 1;
  if c.modo is distinct from 'bloquear' then return true; end if;       -- só registrando: não barra
  if auth.uid() is null then return true; end if;                       -- servidor (chave de serviço, carga)
  if exists (select 1 from perfis where id = auth.uid() and admin and ativo) then return true; end if;   -- D3
  if (public.liberacao_valida(auth.uid())).id is not null then return true; end if;
  ip := public.ip_da_requisicao();
  if ip is not null and exists (select 1 from redes_empresa r where r.ativa and ip <<= r.faixa) then return true; end if;
  -- sem IP na requisição (Storage, tempo real) ou IP diferente do visto pela função: vale o último sinal de vida desta sessão
  return exists (select 1 from sessoes_rede s
                  where s.sessao_id = public.sessao_atual() and s.user_id = auth.uid() and s.dentro_rede
                    and s.visto_em > now() - make_interval(mins => c.pulso_min * 3));
end $$;

-- ---------- as funções que todas as políticas já usam passam a respeitar a trava ----------
-- (mesmo corpo de antes + "and public.acesso_liberado()"). meu_perfil() NÃO muda: o app precisa saber quem é a pessoa.
create or replace function public.ativo() returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfis where id = auth.uid() and ativo) and public.acesso_liberado()
$$;
create or replace function public.meu_setor() returns text
  language sql stable security definer set search_path = public as $$
  select setor from perfis where id = auth.uid() and ativo and public.acesso_liberado()
$$;
create or replace function public.meu_nome() returns text
  language sql stable security definer set search_path = public as $$
  select nome from perfis where id = auth.uid() and ativo and public.acesso_liberado()
$$;
create or replace function public.sou_admin() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select admin from perfis where id = auth.uid() and ativo), false) and public.acesso_liberado()
$$;
create or replace function public.sou_gestao() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select admin or setor = 'Gestão' from perfis where id = auth.uid() and ativo), false) and public.acesso_liberado()
$$;
create or replace function public.pode_expedir() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select admin or setor in ('Gestão','Expedição') from perfis where id = auth.uid() and ativo), false) and public.acesso_liberado()
$$;
create or replace function public.pode_operar() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select admin or setor in ('Gestão','Locação','Comercial','Expedição','Estoque','Manutenção','Compras')
                     from perfis where id = auth.uid() and ativo), false) and public.acesso_liberado()
$$;
create or replace function public.pode_cadastrar() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select admin or setor in ('Gestão','Estoque') from perfis where id = auth.uid() and ativo), false) and public.acesso_liberado()
$$;
create or replace function public.pode_acrescentar() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select admin or setor in ('Gestão','Expedição','Locação','Comercial') from perfis where id = auth.uid() and ativo), false) and public.acesso_liberado()
$$;
-- pode_excluir_item() (0017) já passa por sou_gestao()/meu_setor().

-- quem administra e está liberado agora (para ver tudo e para liberar)
create or replace function public.gere_acessos() returns boolean
  language sql stable security definer set search_path = public as $$
  select public.pode_liberar() and public.acesso_liberado()
$$;

-- ---------- o que o app pergunta para montar a tela ----------
create or replace function public.minha_situacao_acesso()
  returns table (liberado boolean, modo text, regra text, ip text, ate timestamptz, permanente boolean, por_nome text, motivo text)
  language plpgsql stable security definer set search_path = public as $$
declare c config_acesso; l liberacoes_remotas; r text; meu_ip inet := public.ip_da_requisicao();
begin
  if auth.uid() is null then return; end if;
  select * into c from config_acesso where id = 1;
  l := public.liberacao_valida(auth.uid());
  r := case when exists (select 1 from perfis where id = auth.uid() and admin and ativo) then 'isento'
            when l.id is not null then 'liberacao'
            when meu_ip is not null and exists (select 1 from redes_empresa x where x.ativa and meu_ip <<= x.faixa) then 'rede'
            when exists (select 1 from sessoes_rede s where s.sessao_id = public.sessao_atual() and s.user_id = auth.uid()
                          and s.dentro_rede and s.visto_em > now() - make_interval(mins => c.pulso_min * 3)) then 'rede'
            else 'fora' end;
  return query select public.acesso_liberado(), c.modo, r, host(meu_ip), l.ate, (l.id is not null and l.ate is null),
                      (select p.nome from perfis p where p.id = l.criado_por), l.motivo;
end $$;

-- ---------- tela Acessos: quem está usando agora ----------
create or replace function public.acessos_agora()
  returns table (sessao_id uuid, user_id uuid, nome text, setor text, ip text, dentro_rede boolean, liberado boolean,
                 aparelho text, navegador text, sistema text, inicio timestamptz, visto_em timestamptz,
                 lib_ate timestamptz, lib_permanente boolean, lib_por text)
  language sql stable security definer set search_path = public as $$
  select s.sessao_id, s.user_id, p.nome, p.setor, host(s.ip), s.dentro_rede, s.liberado, s.aparelho, s.navegador, s.sistema,
         s.inicio, s.visto_em, l.ate, (l.id is not null and l.ate is null), (select q.nome from perfis q where q.id = l.criado_por)
    from sessoes_rede s
    join perfis p on p.id = s.user_id
    left join lateral (select * from public.liberacao_valida(s.user_id) v where v.id is not null) l on true
   where public.gere_acessos()
     and s.visto_em > now() - make_interval(mins => (select c.pulso_min * 4 from config_acesso c where c.id = 1))
   order by s.visto_em desc
$$;

-- ---------- histórico com busca e filtros (Gestão/Diretoria/admin: todos; os outros: só os seus) ----------
create or replace function public.historico_acessos(busca text default null, desde timestamptz default null,
                                                    mostrar text default 'tudo', lim int default 50, so_meus boolean default false)
  returns table (id bigint, em timestamptz, evento text, user_id uuid, login text, nome text, setor text, ip text,
                 dentro_rede boolean, regra text, aparelho text, navegador text, sistema text, detalhe text,
                 alvo_id uuid, alvo_nome text)
  language sql stable security definer set search_path = public as $$
  select a.id, a.em, a.evento, a.user_id, a.login, a.nome, a.setor, host(a.ip), a.dentro_rede, a.regra,
         a.aparelho, a.navegador, a.sistema, a.detalhe, a.alvo_id, (select p.nome from perfis p where p.id = a.alvo_id)
    from acessos a
   where auth.uid() is not null
     and (case when so_meus or not public.gere_acessos()
               then a.user_id = auth.uid() or a.alvo_id = auth.uid() else true end)
     and (desde is null or a.em >= desde)
     and (case coalesce(mostrar, 'tudo')
            when 'falhas' then a.evento = 'falhou'
            when 'barrados' then a.evento = 'barrado'
            when 'fora' then a.dentro_rede is false and a.evento in ('entrou','barrado','mudou_rede','falhou','pediu')
            else true end)
     and (coalesce(btrim(busca), '') = ''
          or a.nome ilike '%' || btrim(busca) || '%' or a.login ilike '%' || btrim(busca) || '%'
          or host(a.ip) like btrim(busca) || '%' or a.detalhe ilike '%' || btrim(busca) || '%')
   order by a.em desc, a.id desc
   limit greatest(1, least(coalesce(lim, 50), 1000))
$$;

-- ---------- liberações válidas (Gestão/Diretoria/admin: todas; os outros: só a sua) ----------
create or replace function public.liberacoes_ativas()
  returns table (id uuid, user_id uuid, nome text, setor text, de timestamptz, ate timestamptz, motivo text, por_nome text)
  language sql stable security definer set search_path = public as $$
  select l.id, l.user_id, p.nome, p.setor, l.de, l.ate, l.motivo, (select q.nome from perfis q where q.id = l.criado_por)
    from liberacoes_remotas l join perfis p on p.id = l.user_id
   where l.revogada_em is null and (l.ate is null or l.ate > now())
     and (public.gere_acessos() or l.user_id = auth.uid())
   order by l.ate nulls first, p.nome
$$;

-- texto do prazo nos avisos ("até 24/12 23:59" ou "permanente")
create or replace function public.prazo_txt(ate timestamptz) returns text
  language sql immutable set search_path = public as $$
  select coalesce('até ' || to_char(ate at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI'), 'permanente')
$$;

-- ---------- liberar / encerrar (o botão) ----------
create or replace function public.liberar_remoto(alvo uuid, ate timestamptz, motivo text) returns uuid
  language plpgsql security definer set search_path = public as $$
declare novo uuid; quem perfis; eu perfis; m text := btrim(coalesce(motivo, ''));
begin
  if not public.gere_acessos() then
    raise exception 'Só a Gestão ou a Diretoria liberam acesso remoto' using errcode = '42501';
  end if;
  select * into eu from perfis where id = auth.uid();
  if alvo = auth.uid() and not eu.admin then
    raise exception 'Peça a outra pessoa da Gestão ou da Diretoria para liberar o seu acesso' using errcode = '42501';
  end if;
  select * into quem from perfis where id = alvo and ativo;
  if not found then raise exception 'Usuário não encontrado ou bloqueado' using errcode = 'P0002'; end if;
  if char_length(m) < 3 then raise exception 'Escreva o motivo da liberação' using errcode = '22023'; end if;
  if ate is not null and ate <= now() then raise exception 'Escolha um horário no futuro' using errcode = '22023'; end if;
  -- uma liberação válida por pessoa: a nova substitui a anterior
  update liberacoes_remotas set revogada_em = now(), revogada_por = auth.uid()
   where user_id = alvo and revogada_em is null;
  insert into liberacoes_remotas (user_id, ate, motivo, criado_por) values (alvo, ate, left(m, 300), auth.uid()) returning id into novo;
  insert into acessos (user_id, login, nome, setor, evento, alvo_id, detalhe)
    values (auth.uid(), eu.login, eu.nome, eu.setor, 'liberou', alvo,
            quem.nome || ' · ' || public.prazo_txt(ate) || ' · ' || left(m, 300));
  -- aviso no chat da Gestão (transparência, D4)
  insert into mensagens (setor_destino, texto, sistema, autor_nome, chave_unica)
    values ('Gestão', 'ACESSO REMOTO LIBERADO: ' || eu.nome || ' liberou o acesso remoto de ' || quem.nome || ' (' || quem.setor || ') · '
            || public.prazo_txt(ate) || ' · motivo: ' || left(m, 300), true, 'Sistema', 'lib-' || novo || '|Gestão');
  return novo;
end $$;

create or replace function public.revogar_remoto(lib uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare l liberacoes_remotas; eu perfis; quem perfis;
begin
  if not public.gere_acessos() then
    raise exception 'Só a Gestão ou a Diretoria encerram acesso remoto' using errcode = '42501';
  end if;
  update liberacoes_remotas set revogada_em = now(), revogada_por = auth.uid()
   where id = lib and revogada_em is null returning * into l;
  if not found then return; end if;
  select * into eu from perfis where id = auth.uid();
  select * into quem from perfis where id = l.user_id;
  insert into acessos (user_id, login, nome, setor, evento, alvo_id, detalhe)
    values (auth.uid(), eu.login, eu.nome, eu.setor, 'revogou', l.user_id, coalesce(quem.nome, '') || ' · acesso remoto encerrado antes do prazo');
  insert into mensagens (setor_destino, texto, sistema, autor_nome, chave_unica)
    values ('Gestão', 'ACESSO REMOTO ENCERRADO: ' || eu.nome || ' encerrou o acesso remoto de ' || coalesce(quem.nome, 'um colaborador'),
            true, 'Sistema', 'rev-' || l.id || '|Gestão');
end $$;

-- ---------- ligar / desligar o bloqueio (só admin) ----------
create or replace function public.definir_trava(ligar boolean) returns text
  language plpgsql security definer set search_path = public as $$
declare eu perfis; novo text := case when ligar then 'bloquear' else 'registrar' end;
begin
  if not public.sou_admin() then raise exception 'Só o administrador liga ou desliga o bloqueio' using errcode = '42501'; end if;
  if ligar and not exists (select 1 from redes_empresa where ativa) then
    raise exception 'Cadastre a rede da empresa antes de ligar o bloqueio' using errcode = '22023';
  end if;
  select * into eu from perfis where id = auth.uid();
  update config_acesso set modo = novo, atualizado_em = now(), atualizado_por = auth.uid() where id = 1;
  insert into acessos (user_id, login, nome, setor, evento, detalhe)
    values (auth.uid(), eu.login, eu.nome, eu.setor, 'trava', case when ligar then 'bloqueio ligado' else 'bloqueio desligado: só registrando' end);
  insert into mensagens (setor_destino, texto, sistema, autor_nome)
    values ('Gestão', case when ligar then 'TRAVA DE REDE LIGADA por ' || eu.nome || ': fora da rede da empresa, só entra quem tiver acesso remoto liberado.'
                      else 'TRAVA DE REDE DESLIGADA por ' || eu.nome || ': o sistema volta a só registrar os acessos (ninguém é barrado).' end,
            true, 'Sistema');
  return novo;
end $$;

-- ---------- redes da empresa (só admin) ----------
create or replace function public.cadastrar_rede(faixa text, descricao text default null) returns cidr
  language plpgsql security definer set search_path = public as $$
declare eu perfis; f cidr; i inet;
begin
  if not public.sou_admin() then raise exception 'Só o administrador cadastra a rede da empresa' using errcode = '42501'; end if;
  begin
    i := btrim(faixa)::inet;
  exception when others then
    raise exception 'Endereço inválido. Exemplo: 203.0.113.10' using errcode = '22023';
  end;
  f := network(i);
  if family(f) = 4 and masklen(f) < 24 or family(f) = 6 and masklen(f) < 48 then
    raise exception 'Faixa grande demais para a rede de uma empresa' using errcode = '22023';
  end if;
  select * into eu from perfis where id = auth.uid();
  insert into redes_empresa (faixa, descricao, criado_por) values (f, coalesce(nullif(btrim(descricao), ''), 'Rede da empresa'), auth.uid())
    on conflict on constraint redes_empresa_faixa_key do update set ativa = true, descricao = excluded.descricao;
  insert into acessos (user_id, login, nome, setor, evento, detalhe)
    values (auth.uid(), eu.login, eu.nome, eu.setor, 'rede_cadastrada', host(f) || '/' || masklen(f));
  return f;
end $$;

create or replace function public.remover_rede(rede uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare eu perfis; r redes_empresa;
begin
  if not public.sou_admin() then raise exception 'Só o administrador remove a rede da empresa' using errcode = '42501'; end if;
  delete from redes_empresa where id = rede returning * into r;
  if not found then return; end if;
  select * into eu from perfis where id = auth.uid();
  insert into acessos (user_id, login, nome, setor, evento, detalhe)
    values (auth.uid(), eu.login, eu.nome, eu.setor, 'rede_removida', host(r.faixa) || '/' || masklen(r.faixa));
end $$;

-- ---------- funções só da Edge Function "acesso" (chave de serviço) ----------
create or replace function public.so_servidor() returns void
  language plpgsql stable set search_path = public as $$
begin
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::json->>'role', '') in ('anon', 'authenticated') then
    raise exception 'Só o servidor' using errcode = '42501';
  end if;
end $$;

-- situação de uma pessoa vindo deste IP (a mesma regra da trava, para a Edge Function decidir e registrar)
create or replace function public.acesso_situacao(uid uuid, ip_txt text)
  returns table (modo text, regra text, liberado boolean, dentro_rede boolean, ate timestamptz)
  language plpgsql stable security definer set search_path = public as $$
declare c config_acesso; l liberacoes_remotas; ip inet; dentro boolean; adm boolean; r text;
begin
  perform public.so_servidor();
  select * into c from config_acesso where id = 1;
  begin ip := nullif(btrim(ip_txt), '')::inet; exception when others then ip := null; end;
  dentro := ip is not null and exists (select 1 from redes_empresa x where x.ativa and ip <<= x.faixa);
  adm := exists (select 1 from perfis where id = uid and admin and ativo);
  l := public.liberacao_valida(uid);
  r := case when dentro then 'rede' when adm then 'isento' when l.id is not null then 'liberacao' else 'fora' end;
  return query select c.modo, r, (c.modo <> 'bloquear' or r <> 'fora'), dentro, l.ate;
end $$;

-- "Esta rede é da empresa": a Edge Function manda o IP que ela leu (IPv4 vira /32, IPv6 vira a faixa /56)
create or replace function public.cadastrar_rede_ip(ip_txt text, descricao text, por uuid) returns cidr
  language plpgsql security definer set search_path = public as $$
declare i inet; f cidr; eu perfis;
begin
  perform public.so_servidor();
  i := btrim(ip_txt)::inet;
  f := case when family(i) = 4 then set_masklen(i, 32)::cidr else network(set_masklen(i, 56)) end;
  insert into redes_empresa (faixa, descricao, criado_por) values (f, coalesce(nullif(btrim(descricao), ''), 'Rede da empresa'), por)
    on conflict on constraint redes_empresa_faixa_key do update set ativa = true, descricao = excluded.descricao;
  select * into eu from perfis where id = por;
  insert into acessos (user_id, login, nome, setor, evento, ip, dentro_rede, detalhe)
    values (por, eu.login, eu.nome, eu.setor, 'rede_cadastrada', i, true, host(f) || '/' || masklen(f) || ' · lido pelo servidor');
  return f;
end $$;

-- limpeza (D7): apaga o que tem mais de 12 meses e fecha as sessões sem sinal de vida há mais de 2 horas
create or replace function public.limpar_acessos() returns int
  language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public.so_servidor();
  insert into acessos (user_id, login, nome, setor, evento, ip, dentro_rede, aparelho, navegador, sistema, sessao_id, detalhe)
    select s.user_id, p.login, p.nome, p.setor, 'sessao_parou', s.ip, s.dentro_rede, s.aparelho, s.navegador, s.sistema, s.sessao_id,
           'sem sinal de vida desde ' || to_char(s.visto_em at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI')
      from sessoes_rede s left join perfis p on p.id = s.user_id
     where s.visto_em < now() - interval '2 hours';
  delete from sessoes_rede where visto_em < now() - interval '2 hours';
  delete from acessos where em < now() - interval '12 months';
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- políticas (D6) ----------
drop policy if exists config_acesso_ler on public.config_acesso;
create policy config_acesso_ler on public.config_acesso for select to authenticated using (auth.uid() is not null);
drop policy if exists redes_ler on public.redes_empresa;
create policy redes_ler on public.redes_empresa for select to authenticated using (public.pode_liberar());
drop policy if exists acessos_ler on public.acessos;
create policy acessos_ler on public.acessos for select to authenticated
  using (user_id = auth.uid() or alvo_id = auth.uid() or public.gere_acessos());
drop policy if exists liberacoes_ler on public.liberacoes_remotas;
create policy liberacoes_ler on public.liberacoes_remotas for select to authenticated
  using (user_id = auth.uid() or public.gere_acessos());
-- Sem políticas de insert/update/delete: ninguém grava nem apaga pelo app; só as funções acima e a chave de serviço.

revoke all on public.acessos, public.liberacoes_remotas, public.sessoes_rede, public.redes_empresa, public.config_acesso from anon, authenticated;
grant select on public.acessos, public.liberacoes_remotas, public.redes_empresa, public.config_acesso to authenticated;
grant select, insert, update, delete on public.acessos, public.liberacoes_remotas, public.sessoes_rede, public.redes_empresa, public.config_acesso to service_role;
grant usage, select on sequence public.acessos_id_seq to service_role;

do $$
declare f text;
begin
  -- usuário logado
  foreach f in array array['public.pode_liberar()','public.gere_acessos()','public.ip_da_requisicao()','public.sessao_atual()',
    'public.liberacao_valida(uuid)','public.acesso_liberado()','public.minha_situacao_acesso()','public.acessos_agora()',
    'public.historico_acessos(text, timestamptz, text, integer, boolean)','public.liberacoes_ativas()','public.prazo_txt(timestamptz)',
    'public.liberar_remoto(uuid, timestamptz, text)','public.revogar_remoto(uuid)','public.definir_trava(boolean)',
    'public.cadastrar_rede(text, text)','public.remover_rede(uuid)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  -- só o servidor
  foreach f in array array['public.so_servidor()','public.acesso_situacao(uuid, text)','public.cadastrar_rede_ip(text, text, uuid)',
    'public.limpar_acessos()'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
  -- as funções de permissão trocadas acima continuam sem anônimo
  foreach f in array array['public.ativo()','public.meu_setor()','public.meu_nome()','public.sou_admin()','public.sou_gestao()',
    'public.pode_expedir()','public.pode_operar()','public.pode_cadastrar()','public.pode_acrescentar()'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ---------- limpeza diária, se o pg_cron estiver ligado (Database › Extensions › pg_cron). Sem ele, a função "acesso" limpa ----------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'limpa-acessos';
    perform cron.schedule('limpa-acessos', '0 7 * * *', 'select public.limpar_acessos()');
  end if;
exception when others then
  raise notice 'pg_cron indisponível: a limpeza fica com a função acesso (%).', sqlerrm;
end $$;
