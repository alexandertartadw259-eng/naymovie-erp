-- Naymovie ERP — schema inicial.
-- Toda tabela de public tem RLS ligado; as políticas ficam em 0002_rls.sql.

create or replace function public.tg_atualizado_em() returns trigger language plpgsql as $$
begin new.atualizado_em := now(); return new; end $$;

-- ---------- pessoas e empresa ----------
create table public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  login text not null unique check (login ~ '^[a-z0-9._-]{2,40}$'),
  nome text not null,
  setor text not null check (setor in ('Gestão','Locação','Expedição','Estoque','Manutenção','Compras','Diretoria','Financeiro','Comercial','Outro')),
  admin boolean not null default false,
  ativo boolean not null default true,
  must_change boolean not null default true,
  abas text[],
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.empresa (
  id int primary key default 1 check (id = 1),
  nome text not null, endereco text, cnpj text, ie text, cidade text, rodape text,
  atualizado_em timestamptz not null default now()
);

-- ---------- catálogo ----------
create table public.equipamentos (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  patrimonio text,
  tipo text not null default 'Sem tipo',
  qtd int not null default 0 check (qtd >= 0),
  modo text not null default 'q' check (modo in ('q','u')),
  spec jsonb not null default '{}',
  imagem text,
  criado_em timestamptz not null default now(), criado_por uuid default auth.uid(),
  atualizado_em timestamptz not null default now()
);

create table public.kit_itens (
  id uuid primary key default gen_random_uuid(),
  equipamento_id uuid not null references public.equipamentos(id) on delete cascade,
  peca text not null,
  qtd int not null check (qtd > 0),
  ordem int not null,
  unique (equipamento_id, ordem)
);

create table public.kits_sem_vinculo (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  pecas jsonb not null,
  vinculado_a uuid references public.equipamentos(id) on delete set null
);

create table public.unidades (
  id text primary key,                       -- código do QR (NM...)
  equipamento_id uuid not null references public.equipamentos(id) on delete cascade,
  serie text,
  estado text not null default 'ok' check (estado in ('ok','leve','quar','bo')),
  desde timestamptz not null default now(),
  criado_em timestamptz not null default now(), criado_por uuid default auth.uid(),
  atualizado_em timestamptz not null default now()
);

-- ---------- reservas ----------
create table public.reservas (
  id uuid primary key default gen_random_uuid(),
  rm text,
  job text not null,
  vendedor text,
  carregamento date,                         -- a planilha tem datas vazias e invertidas: sem CHECK de ordem
  devolucao date,
  status text not null check (status in ('PRÉ-RESERVA','RESERVADO','ALUGADO','DEVOLVIDO','CANCELADO')),
  motivo_cancel text,
  da_planilha boolean not null default false,
  criado_em timestamptz not null default now(), criado_por uuid default auth.uid(),
  atualizado_em timestamptz not null default now()
);
create index on public.reservas (carregamento, devolucao);
create index on public.reservas (rm);

create table public.reserva_itens (
  id uuid primary key default gen_random_uuid(),
  reserva_id uuid not null references public.reservas(id) on delete cascade,
  equipamento text not null,
  equipamento_id uuid references public.equipamentos(id) on delete set null,
  qtd int not null check (qtd > 0),
  origem text not null default 'PRÓPRIO' check (origem in ('PRÓPRIO','TERCEIRO','PARCEIRO')),
  fornecedor text
);
create index on public.reserva_itens (reserva_id);
create index on public.reserva_itens (equipamento);

-- ---------- expedição ----------
create table public.expedicoes (
  id uuid primary key default gen_random_uuid(),
  reserva_id uuid references public.reservas(id) on delete set null,
  rm text, job text not null, cliente text,
  saida_prevista date, retorno_previsto date,
  fase text not null default 'SEPARACAO' check (fase in ('SEPARACAO','CONFERINDO_SAIDA','EM_CAMPO','CONFERINDO_RETORNO','ENCERRADA')),
  retirou_nome text, retirou_doc text, devolveu_nome text, devolveu_doc text,
  itinerario jsonb not null default '{}',
  criado_em timestamptz not null default now(), criado_por uuid default auth.uid(),
  atualizado_em timestamptz not null default now()
);
create unique index expedicoes_uma_ativa_por_reserva on public.expedicoes (reserva_id) where fase <> 'ENCERRADA';

create table public.exp_itens (
  id uuid primary key default gen_random_uuid(),
  expedicao_id uuid not null references public.expedicoes(id) on delete cascade,
  equipamento text not null,
  qtd int not null check (qtd > 0),
  qtd_original int,
  qtd_retornada int not null default 0 check (qtd_retornada >= 0),
  unidade_id text references public.unidades(id) on delete set null,
  estado_saida text, estado_retorno text, obs_saida text, obs_retorno text,
  retorno_feito boolean not null default false,
  bo_feito boolean not null default false,
  ordem int not null default 0,
  atualizado_em timestamptz not null default now()
);
create index on public.exp_itens (expedicao_id);

create table public.retornos (
  id uuid primary key default gen_random_uuid(),
  expedicao_id uuid not null references public.expedicoes(id) on delete cascade,
  trouxe text, recebeu text,
  antes_do_prazo boolean not null default false,
  final boolean not null default false,
  linhas jsonb not null default '[]',
  em timestamptz not null default now(), por uuid default auth.uid()
);

create table public.exp_linhas (
  id uuid primary key default gen_random_uuid(),
  exp_item_id uuid not null references public.exp_itens(id) on delete cascade,
  idx text not null,                         -- 'm' = item principal; '0','1'... = acessório do kit
  fase text not null check (fase in ('p','s','r')),  -- p = separação, s = saída, r = retorno
  status text not null check (status in ('conf','qtd','canc','obs')),
  motivo text, qtd_prevista int, qtd int, obs text,
  pendente boolean not null default false,
  veio_de text check (veio_de in ('p','s')),  -- decisão copiada de uma fase anterior
  retorno_id uuid references public.retornos(id) on delete set null,
  por uuid default auth.uid(), em timestamptz not null default now(),
  unique (exp_item_id, idx, fase)
);

-- ---------- ocorrências, faltas, manutenção ----------
create table public.bos (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  equipamento text not null,
  unidade_id text references public.unidades(id) on delete set null,
  patrimonio text,
  rm text,
  expedicao_id uuid references public.expedicoes(id) on delete set null,
  qtd int not null default 1 check (qtd > 0),
  descricao text,
  status text not null default 'Aberto' check (status in ('Aberto','Em manutenção','Reparado','Conferido','Fechado')),
  lembrete boolean not null default false,
  pecas_devolvidas boolean not null default false,
  resolucao jsonb not null default '{}',
  criado_em timestamptz not null default now(), criado_por uuid default auth.uid(),
  atualizado_em timestamptz not null default now()
);

create table public.faltas_conhecidas (
  id uuid primary key default gen_random_uuid(),
  equipamento text not null, idx text not null, peca text not null,
  qtd int not null default 1 check (qtd > 0),
  rm text,
  retorno_id uuid references public.retornos(id) on delete set null,
  aberta boolean not null default true,
  recuperada_em timestamptz,
  criado_em timestamptz not null default now(), criado_por uuid default auth.uid()
);

create table public.manutencoes (
  id uuid primary key default gen_random_uuid(),
  equipamento text not null,
  unidade_id text references public.unidades(id) on delete set null,
  patrimonio text,
  qtd int not null default 1 check (qtd > 0),
  rm text,
  bo_id uuid references public.bos(id) on delete set null,
  status text not null default 'Entrada' check (status in ('Entrada','Em reparo','Aguardando peça','Concluído')),
  entrada date not null default current_date, inicio_reparo date, conclusao date,
  entregou text, recebeu text, liberou text, ocorrido text, servico text,
  ref_linha text,                            -- linha de conferência que gerou a entrada (para desfazer)
  criado_em timestamptz not null default now(), criado_por uuid default auth.uid(),
  atualizado_em timestamptz not null default now()
);

create table public.indisponiveis (
  id uuid primary key default gen_random_uuid(),
  equipamento text not null,
  qtd int not null default 1 check (qtd > 0),
  motivo text, local text, desde date not null default current_date,
  unidade_id text references public.unidades(id) on delete set null,
  patrimonio text,
  criado_em timestamptz not null default now(), criado_por uuid default auth.uid()
);

-- ---------- compras e demanda ----------
create table public.pedidos_compra (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  equipamento text not null,
  peca text not null,
  qtd int not null default 1 check (qtd > 0),
  urgencia text not null default 'Normal' check (urgencia in ('Baixa','Normal','Alta','Urgente','Crítica')),
  descricao text,
  etapa text not null default 'Solicitado' check (etapa in ('Solicitado','Em análise','Aguardando aprovação','Aprovado','Cartão liberado','Comprado','Recebido','Recusado')),
  etapa_desde timestamptz not null default now(),
  motivo_espera text, valor text,
  visto text, visto_por uuid, visto_em timestamptz, parecer text,
  alerta_dia date,
  criado_em timestamptz not null default now(), criado_por uuid default auth.uid(),
  atualizado_em timestamptz not null default now()
);

create table public.demanda_perdida (
  id uuid primary key default gen_random_uuid(),
  equipamento text not null,
  qtd int not null default 1,
  motivo text, job text, inicio date, fim date,
  em timestamptz not null default now(), criado_por uuid default auth.uid()
);

-- ---------- orçamentos (RM em PDF) ----------
create table public.orcamentos (
  id uuid primary key default gen_random_uuid(),
  numero int check (numero >= 0),
  revisao text not null default 'A',
  dados jsonb not null default '{}',          -- cliente, produção, datas, observações, termo
  itens jsonb not null default '[]',          -- [{q, d}]
  listar_acessorios boolean not null default false,
  criado_em timestamptz not null default now(), criado_por uuid default auth.uid(),
  atualizado_em timestamptz not null default now()
);

-- ---------- comunicação, fotos, auditoria ----------
create table public.mensagens (
  id uuid primary key default gen_random_uuid(),
  setor_origem text,
  setor_destino text,
  par text,                                  -- 'A|B' (ordenado) quando a Gestão intervém numa conversa entre A e B
  rm text,                                   -- chat de uma expedição
  texto text not null check (length(texto) between 1 and 4000),
  autor uuid default auth.uid(),
  autor_nome text,
  sistema boolean not null default false,
  chave_unica text unique,                   -- evita alertas duplicados (ex.: po-<id>-<dia>|<setor>)
  ref_linha text,                            -- linha de conferência que gerou o aviso (para desfazer)
  em timestamptz not null default now()
);
create index on public.mensagens (em desc);

create table public.fotos (
  id uuid primary key default gen_random_uuid(),
  contexto text not null check (contexto in ('exp','bo','po','eq')),
  ref_id text not null,
  item_ref text,
  tipo text,                                 -- saida, retorno, bo, po, eq
  caminho text not null,                     -- caminho no Storage
  por uuid default auth.uid(),
  em timestamptz not null default now()
);
create index on public.fotos (contexto, ref_id);

create table public.eventos (
  id bigint generated always as identity primary key,
  tipo text not null default 'geral',
  ref_id text,
  equipamento text,
  texto text not null,
  autor uuid default auth.uid(),
  autor_nome text,
  setor text,
  em timestamptz not null default now()
);
create index on public.eventos (equipamento);
create index on public.eventos (tipo, ref_id);

create table public.arquivamentos (
  id uuid primary key default gen_random_uuid(),
  autorizado_por uuid default auth.uid(),
  autorizado_nome text,
  arquivo text not null,
  rms jsonb not null,
  em timestamptz not null default now()
);

-- ---------- triggers de atualizado_em ----------
do $$
declare t text;
begin
  foreach t in array array['perfis','empresa','equipamentos','unidades','reservas','expedicoes','exp_itens','bos','manutencoes','pedidos_compra','orcamentos'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.tg_atualizado_em()', t || '_atualizado_em', t);
  end loop;
end $$;

-- ---------- RLS ligado em todas as tabelas de public ----------
do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', r.tablename);
  end loop;
end $$;
