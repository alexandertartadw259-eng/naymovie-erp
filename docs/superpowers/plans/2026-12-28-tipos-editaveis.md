# Tipos de equipamento editáveis — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gestão/Diretoria/admin adicionam e excluem tipos de equipamento; a lista vale para todos (aba Tipos, Editar/Novo cadastro, filtro, Pesquisa avançada).

**Architecture:** Tabela `tipos_equipamento` (migração 0019) lida como tabela opcional e plana pelo store (mesmo caminho de `pedido_apelidos`), chega ao app como `S.tipos`; `tipos.js` passa a ter a lista mutável (`definirTipos`). Sem a tabela (SQL não rodado) `S.tipos` fica indefinido no servidor e o app usa a lista embutida, sem botões de gerir.

**Tech Stack:** vanilla JS (app/src/legacy/app.js), Supabase/Postgres, vitest (+ PGlite em tests/sql), Playwright.

**Spec:** docs/superpowers/specs/2026-12-28-tipos-editaveis-design.md

## Global Constraints
- Quem gere: `U.admin || U.f=='Gestão' || U.f=='Diretoria'`; no banco `sou_gestao() or meu_setor()='Diretoria'`.
- Chave `acessorio` nunca é apagada (cliente e banco).
- Tipo em uso não é apagado. Texto: `N equipamento(s) ainda são <Nome>. Troque o tipo deles antes de excluir.`
- Histórico: `ev('Equipamentos','Tipo criado: '+nome)` / `'Tipo excluído: '+nome`.
- Nome repetido comparado com `nz()` (sem acento/caixa) contra `n` e `t` de todos: recusa `Já existe o tipo <Nome>`.
- Textos em português simples, como o resto do app.

## Review Focus
- Tipo padrão excluído que o reconhecimento pelo nome ainda sugeriria (ex.: excluir "Movimento" com dolly sem tipo conferido): a sugestão não pode reaparecer → Task 2 teste `sugestão de tipo excluído some`.
- Equipamento com tipo antigo fora da lista (planilha) abre o Editar cadastro sem perder o tipo → Task 4 e2e `tipo fora da lista continua`.
- Duas pessoas: uma exclui um tipo enquanto outra o usa → banco recusa (Task 1 teste `em uso pelo extra.tp`).
- Estoque (pode cadastro, não gere) não vê "+ Novo tipo…" nem "Gerenciar tipos" → Task 4 e2e.
- Site publicado antes do SQL: abre normalmente com a lista embutida → Task 3 teste `sem tabela, S.tipos indefinido`.

---

### Task 1: Migração 0019

**Files:** Create `supabase/migrations/0019_tipos_equipamento.sql`; Test `tests/sql/tipos.test.js`

Tabela `public.tipos_equipamento(id uuid pk default gen_random_uuid(), chave text unique not null check (chave ~ '^[a-z0-9-]{1,40}$'), nome text not null check (btrim(nome)<>'' and length(nome)<=60), rotulo text not null check (btrim(rotulo)<>'' and length(rotulo)<=60), ordem int not null default 0, em timestamptz default now(), criado_por uuid default auth.uid())`. Sementes: as 13 de TIPOS_EQ (chave=k, rotulo=t, nome=n, ordem=índice), `on conflict (chave) do nothing`. Função `pode_gerir_tipos()` (security definer, como `pode_excluir_item`). RLS: ler `ativo()`; insert/delete `pode_gerir_tipos()`; sem update. Gatilho `before delete` recusa (`raise exception ... using errcode='23514'`) se `old.chave='acessorio'` ou `exists(select 1 from equipamentos e where e.tipo=old.nome or coalesce(e.extra->'tp','[]'::jsonb) ? old.chave)`. Grants como 0016; adicionar à publicação realtime. Idempotente.

- [ ] Testes (PGlite, padrão de apelidos.test.js): `todos leem as 13 sementes`; `Gestão e Diretoria criam, Estoque não` (row-level security); `não apaga acessorio`; `não apaga tipo em uso pelo nome` (equipamento tipo='Painel'); `em uso pelo extra.tp` (extra `{"tp":["focal"]}`, tipo 'X'); `apaga tipo livre`. Incluir a tabela na lista de tests/sql/rls.test.js:130.
- [ ] `npx vitest run tests/sql/tipos.test.js tests/sql/rls.test.js` falha → escrever SQL → passa.
- [ ] Commit.

### Task 2: Lista mutável em tipos.js

**Files:** Modify `app/src/domain/tipos.js`; Test `tests/unit/tipos.test.js` (criar)

**Produces:** `definirTipos(lista: {k,t,n}[] | null)` — substitui o conteúdo de `TIPOS_EQ` no lugar (splice; null = embutidos) e refaz `POR`; `TIPOS_PADRAO` (cópia congelada dos 13); `novaChave(nome, existentes: string[]) → string` (`'u-'+slug`, sufixo `-2`… se repetir); `tipoRepetido(nome) → {k,t,n}|undefined` (nz contra n e t).

- [ ] Testes: `definirTipos troca a lista e tipoNome acompanha`; `definirTipos(null) volta aos padrões`; `novaChave gera u-lentes e u-lentes-2`; `tipoRepetido ignora acento e caixa`; `sugestão de tipo excluído some` (definirTipos sem 'movimento' → `classificar([{n:'DOLLY X',t:'Sem tipo'}],()=>[])` dá tp `[]`); `tp conferido com chave nova vale` (e.tp=['u-lentes'] com o tipo na lista → conf true).
- [ ] Rodar → falha → implementar (em `classificar`, filtrar `sug` por `POR.has`) → passa. Rodar `npx vitest run tests/unit` inteiro.
- [ ] Commit.

### Task 3: Store lê e grava a tabela

**Files:** Modify `app/src/store/adaptadores.js`, `app/src/store/index.js`; Test `tests/unit/store-adaptadores.test.js`

S no app: `S.tipos = [{_id, k, t, n, o}]` (ordenado por `o`), ou indefinido quando a tabela não veio (0 linhas — acessório sempre existe se a tabela existe). Linhas: `L.tipos_equipamento` Map `_id → {id, chave:k, nome:n, rotulo:t, ordem:o}`. index.js: incluir em TABELAS, PLANAS, OPCIONAIS e no envio (como `pedido_apelidos`, linha ~464). `_id` novo vem do app (`crypto.randomUUID()`).

- [ ] Testes: `tipos_equipamento vira S.tipos ordenado`; `sem tabela, S.tipos indefinido`; `S.tipos volta às linhas` (ida e volta).
- [ ] Falha → implementar → passa; rodar `tests/unit/store-*.test.js`.
- [ ] Commit.

### Task 4: Telas

**Files:** Modify `app/src/legacy/app.js` (bloco "tipos de equipamento", ~linha 3020, e cadastro ~2144); Test `tests/e2e/tipos-gerenciar.spec.js`

- Aplicar: no `render` envolvido do bloco de tipos, `definirTipos(S.tipos?.map(...)||null)` antes de `TPC=null`.
- `tpGere()` = permissão (Global Constraints) `&& (Array.isArray(S.tipos) || !DB4)` (sem banco: modo local, inicializa `S.tipos` dos padrões na 1ª mudança).
- `tpGerDlg(volta)`: janela "Tipos de equipamento" — por tipo: rótulo, `N equipamentos` (conta `EQ` com `tpDe(e).tp.includes(k)` ou `e.t==n`), botão Excluir (sem botão no Acessório: "Fixo"); campo "Novo tipo" + Adicionar; "Fechar"/voltar para o cadastro se veio de lá.
- `tpNovo(nome) → k|null`, `tpExclui(k)`: validam, mexem em `S.tipos`, `ev`, `save()`, `render()`.
- Aba Tipos (`tpHtml`): botão "Gerenciar tipos" no cabeçalho se `tpGere()`.
- `eqTipoSel(id, atual)`: `<select>` com os tipos (valor = `n`), o atual fora da lista como 1ª opção, "Sem tipo", e se `tpGere()` a opção "+ Novo tipo…" (pede nome via janela pequena, cria e seleciona) e link "Gerenciar tipos". Substitui os `<input list="eqtipos">` de Novo equipamento e Editar cadastro (o `oninput` da ficha vira `onchange`); `eqTiposDl` some se ficar sem uso.
- Ajuda: acrescentar em HELP 'tipos' uma frase sobre Gerenciar tipos.

- [ ] Testes e2e (modo local, `openAs`): `Gestão cria tipo na aba Tipos e ele aparece no filtro e no Editar cadastro`; `+ Novo tipo… no Editar cadastro cria e já escolhe`; `não exclui tipo em uso (mensagem com a contagem)`; `exclui tipo sem uso e some do filtro`; `Acessório não tem Excluir`; `Estoque não vê gerir`; `tipo fora da lista continua` (equipamento t='Maquinária' abre com 'Maquinária' escolhido e salva sem mudar); `histórico registra Tipo criado`.
- [ ] Falha → implementar → passa. Rodar também `tests/e2e/buscas.spec.js tests/e2e/ajustes.spec.js tests/e2e/shell.spec.js` (cadastro/tipos existentes).
- [ ] Commit; doc `docs/etapa…`: instrução do SQL 0019 para o dono.
