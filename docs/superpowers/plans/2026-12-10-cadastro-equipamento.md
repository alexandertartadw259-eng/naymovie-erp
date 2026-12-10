# Cadastro de equipamento — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gestão, administradores e Estoque criam equipamento, editam nome/patrimônio/tipo/quantidade (o nome muda em todo o banco de uma vez) e ligam/desligam a ficha técnica de cada equipamento.

**Architecture:** Criar e editar patrimônio, tipo, quantidade e ficha usam o caminho normal: o store compara o estado e grava a linha, e a RLS da 0011 protege. Renomear é uma RPC `renomear_equipamento` (migration 0013), que troca o nome em todas as tabelas numa transação. Depois o app relê tudo do servidor. O liga/desliga da ficha fica em `EQ[i].ft`, que o adaptador já grava em `equipamentos.extra`, sem migration.

**Tech Stack:** vanilla JS + Vite 8, legado `app/src/legacy/app.js` (blocos posteriores reatribuem funções; a ponte é regenerada com `node scripts/legacy-names.mjs`), Supabase/PostgREST, vitest + PGlite (`tests/sql/harness.js`), Playwright em modo servidor (`-c playwright.servidor.config.js`).

**Spec:** `docs/superpowers/specs/2026-12-10-cadastro-equipamento-design.md`

## Global Constraints

- Quem cadastra: `pode_cadastrar()` = Gestão, admin ou Estoque (0011). No app: `canCad()` = `U.admin || ['Gestão','Estoque'].includes(U.f)`.
- Nome repetido (ignorando maiúsculas e espaços) é recusado. O gatilho `tg_equip_nome` (0011) já faz isso no banco; o app confere antes e mostra a mensagem.
- A ficha começa ligada para quem tem `spec` com algum valor não vazio **ou** tipo em `['Focal','Painel','Tubular','Tapete LED','Fresnel','Maquinas','MOVIMENTO','Geradores']`. Se `EQ[i].ft` for booleano, ele vale.
- Fora: apagar equipamento, acerto de estoque, desconto de acessórios.
- Textos de tela em português, no tom do app. Mensagens de erro do banco passam pelo tratamento existente (`classificar`/`say`).
- Toda tarefa que edita `app.js` roda `node scripts/legacy-names.mjs` antes do commit.
- Nunca rode duas suítes Playwright ao mesmo tempo.
- Python no Windows grava CRLF: use `io.open(newline='')` ou a ferramenta Edit.
- **Antes de publicar:** rode `vite build` e confirme que o app servido inicia com `syncTxt == 'Carregando dados…'` (bug de deb1b5e).

## Review Focus

1. **Nome que só difere por maiúsculas ou espaços** de outro equipamento: renomear e criar recusam, com "Já existe um equipamento chamado …". Testes: T1 (SQL) e T4 (e2e).
2. **Acessório renomeado que está no kit de outro equipamento:** `kit_itens.peca` acompanha, e a lista de acessórios do outro kit mostra o nome novo. Testes: T1 e T4.
3. **Estoque renomeia equipamento com BO fechado ou expedição encerrada:** a troca passa. Os gatilhos `tg_bo_fechado` e companhia não podem barrar a RPC. Teste: T1, como usuário Estoque.
4. **Falha no meio da troca** (nome inválido, ou duplicado descoberto tarde): nada muda em nenhuma tabela, e o app avisa sem trocar a tela. Testes: T1 (rollback) e T3 (erro da RPC não altera o cache).
5. **Quantidade abaixo do número de unidades criadas** num equipamento "por unidade": recusada no app com "Este equipamento tem N unidades cadastradas". Teste: T4.

---

### Task 1: RPC `renomear_equipamento` (migration 0013)

**Files:**
- Create: `supabase/migrations/0013_renomear.sql`
- Test: `tests/sql/renomear.test.js`

**Interfaces:**
- Produces: `public.renomear_equipamento(eid uuid, novo text) returns text`, que devolve o nome final normalizado (`btrim` + espaços colapsados). Erros:
  - `42501` sem permissão;
  - `23505` "Já existe um equipamento chamado %";
  - `23514` "Informe o nome do equipamento";
  - `P0002` "Equipamento não encontrado".

- [ ] **Step 1: Write the failing tests** em `tests/sql/renomear.test.js`, com `newDb`, `commitAs` e `asUser` de `tests/sql/harness.js`. Crie perfis Estoque, Locação e Gestão. Semeie um equipamento `'SKYPANEL X 21'` e um acessório `'ADAPTADOR X'`, com o acessório no kit (`kit_itens.peca='ADAPTADOR X'`). Semeie também linhas com o nome em:
  - `reserva_itens`, `exp_itens`, `bos` (um com `status='Fechado'`);
  - `faltas_conhecidas` (equipamento e peca);
  - `manutencoes`, `indisponiveis`;
  - `pedidos_compra` (equipamento e peca);
  - `demanda_perdida`, `eventos`.

  Testes:
  - `estoque renomeia e todas as referências acompanham`: espera `count(*)` com o nome antigo = 0 e com o nome novo = o semeado, em cada tabela e coluna acima.
  - `acessório renomeado muda kit_itens.peca de outros kits`.
  - `renomear com BO fechado funciona para Estoque` (Review Focus 3).
  - `normaliza espaços`: `'  SKYPANEL   NOVO '` vira `'SKYPANEL NOVO'`.
  - `nome de outro equipamento (maiúsculas diferentes) é recusado e nada muda`: espera erro `23505`; nenhuma tabela alterada (Review Focus 1 e 4).
  - `Locação não renomeia`: espera erro `42501`.
  - `nome vazio`: espera erro `23514`.
  - `deixa um evento 'Nome alterado de X para Y'`: em `eventos`, com `equipamento` = nome novo.

- [ ] **Step 2: Run to verify it fails**
Run: `npx vitest run tests/sql/renomear.test.js`
Expected: FAIL (function renomear_equipamento does not exist).

- [ ] **Step 3: Implement `0013_renomear.sql`**
  - Função `language plpgsql security definer set search_path = public`.
  - Confere `pode_cadastrar()`.
  - Busca o nome antigo com `for update`.
  - Liga `set_config('naymovie.renomeando','1',true)` e atualiza `equipamentos.nome`. O `tg_equip_nome` normaliza e recusa duplicado; leia o nome final com `returning nome`.
  - Faz `update ... set equipamento = novo where equipamento = velho` em cada tabela da lista do Step 1, mais `peca` em `kit_itens`, `faltas_conhecidas` e `pedidos_compra`.
  - Insere o evento.
  - Faça `tg_bo_fechado` (recriado aqui, `create or replace`) retornar `new` quando `current_setting('naymovie.renomeando', true) = '1'`.
  - Antes, liste com `select tgname, tgrelid::regclass from pg_trigger where not tgisinternal` todos os gatilhos de update das tabelas tocadas e trate do mesmo jeito qualquer um que barre Estoque.
  - Termine com `revoke execute ... from public, anon; grant execute ... to authenticated`.
  - Arquivo idempotente (pode rodar duas vezes).

- [ ] **Step 4: Run to verify it passes**
Run: `npx vitest run tests/sql/`
Expected: todos PASS, inclusive os já existentes.

- [ ] **Step 5: Commit**
`git add supabase/migrations/0013_renomear.sql tests/sql/renomear.test.js && git commit -m "feat(banco): renomear_equipamento troca o nome em todas as tabelas"`

### Task 2: Regra da ficha técnica

**Files:**
- Modify: `app/src/domain/catalog-rules.js`
- Test: `tests/unit/catalog-rules.test.js` (crie se não existir)

**Interfaces:**
- Produces:
  - `TIPOS_FICHA: string[]`, com os 8 tipos da Global Constraints;
  - `fichaLigada(e: {t?:string, ft?:boolean}, spec?: object) => boolean`;
  - `nomeChave(s: string) => string`, que faz trim, colapsa espaços e passa para minúsculas, para comparar duplicados no app.

- [ ] **Step 1: Write failing tests**
  - `fichaLigada({t:'Focal'})` → `true`
  - `fichaLigada({t:'Sem tipo'}, {pot:'300W'})` → `true`
  - `fichaLigada({t:'Sem tipo'}, {pot:''})` → `false`
  - `fichaLigada({t:'Focal', ft:false})` → `false`
  - `fichaLigada({t:'Sem tipo', ft:true})` → `true`
  - `nomeChave('  Sky  Panel ')` → `'sky panel'`
- [ ] **Step 2:** `npx vitest run tests/unit/catalog-rules.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implemente as três exportações em `catalog-rules.js`.
- [ ] **Step 4:** Rode de novo. Expected: PASS.
- [ ] **Step 5:** Commit `feat(dominio): regra da ficha técnica e chave de nome`.

### Task 3: `store.renomear`

**Files:**
- Modify: `app/src/store/index.js`
- Test: `tests/unit/store-renomear.test.js` (use `tests/fixtures/fake-supabase.js`; se ele não tiver `rpc`, acrescente um stub configurável)

**Interfaces:**
- Consumes: a RPC da Task 1.
- Produces: `store.renomear(eid: string, novo: string) => Promise<Cache>`. Ela:
  - envia o pendente (`descarregar`);
  - chama `client.rpc('renomear_equipamento', {eid, novo})`;
  - se houver erro, lança o erro já classificado (mensagem do banco em `message`) e **não** toca em `T`/`snap`;
  - se der certo, relê **todas** as `TABELAS` pela fila (`enfileirar` + `sincronizar(TABELAS)`) e devolve o cache novo, como `carregar` faz.

- [ ] **Step 1: Write failing tests**
  - `renomear chama a rpc e devolve cache relido com o nome novo`: o fake devolve as tabelas já com o nome novo depois da rpc.
  - `erro da rpc rejeita com a mensagem e não muda o último cache` (Review Focus 4).
- [ ] **Step 2:** Rode: `npx vitest run tests/unit/store-renomear.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implemente `renomear` e exporte-o no objeto do store.
- [ ] **Step 4:** Rode `npx vitest run`. Expected: tudo PASS.
- [ ] **Step 5:** Commit `feat(store): renomear equipamento pela rpc e reler tudo`.

### Task 4: Telas (novo, editar cadastro, ficha liga/desliga) + ajuda

**Files:**
- Modify: `app/src/legacy/app.js`, num bloco novo `/* ===== cadastro de equipamento (2026-12-10) ===== */` antes da ponte de nomes, mais a ponte regenerada.
- Modify: `app/src/styles.css`, só se precisar de estilo do switch.
- Test: `tests/servidor-e2e/cadastro.spec.js`

**Interfaces:**
- Consumes:
  - `fichaLigada`, `nomeChave` e `TIPOS_FICHA` (Task 2), importados no topo de `app.js`;
  - `DB4.renomear` (Task 3).
- Produces (funções globais do legado):
  - `canCad()`;
  - `eqNovoDlg()` / `eqNovoSalvar()`;
  - `eqCadDlg(i)` / `eqCadSalvar(i)`;
  - `fichaToggle(i)`.

O comportamento a fazer:

- **`V.eq`:** com `canCad()`, o cabeçalho ganha o botão "Novo equipamento".
- **`eqNovoDlg`:** campos e regras do formulário:
  - campos Nome, Patrimônio, Tipo (`<input list>` com os tipos existentes), Quantidade (inteiro ≥ 0) e "Tem ficha técnica" (checkbox, marcado se o tipo está em `TIPOS_FICHA`);
  - o nome é recusado se vazio ou se `nomeChave` já existe em `EQ`;
  - ao salvar, faz push em `EQ` de `{n,p,t,q,ft}`, chama `ev(n,'Equipamento criado')`, `save()`, `render()`, e abre `eqDlg` do novo item.
- **`eqDlg`** (reatribuição envolvendo a anterior):
  - o bloco "Ficha técnica" e o botão "Salvar ficha" só aparecem se `fichaLigada(EQ[i], S.spec[n])`;
  - com `canCad()`, aparecem os botões "Editar cadastro" e um switch "Ficha técnica: ligada/desligada" (`fichaToggle`).
- **`fichaToggle(i)`:** grava `EQ[i].ft = !fichaLigada(...)`, chama `save()` e reabre o diálogo. Desligar não apaga `S.spec`.
- **`eqCadDlg(i)`:** formulário e regras ao salvar:
  - campos Nome, Patrimônio, Tipo e Quantidade, pré-preenchidos;
  - quantidade em modo "por unidade" (`isMode(n)`) menor que `units(n).length` é recusada com "Este equipamento tem N unidades cadastradas" (Review Focus 5);
  - patrimônio, tipo e quantidade vão para `EQ[i]` e `save()`;
  - se o nome mudou e `DB4` existe: `say('Renomeando…')`, `usarCache(await DB4.renomear(EQ[i]._id, novo))`, `render()`, `say('Nome alterado')`. Se der erro, `say(e.message)` e o diálogo continua aberto;
  - sem `DB4` (modo teste local), o campo Nome fica desabilitado com a dica "Renomear só com o banco conectado".
- **Ajuda:** atualize os tópicos `equip` (Novo equipamento, Editar cadastro, ficha liga/desliga) e `permSetor` (o item Equipamentos já diz Gestão/Estoque; acrescente "o nome muda em todo o sistema").

- [ ] **Step 1: Write failing e2e** em `tests/servidor-e2e/cadastro.spec.js`, no padrão dos specs vizinhos (login por perfil de teste, `globalThis.__pg` para conferir o banco):
  - `Estoque cria equipamento novo e ele aparece na lista e no banco`;
  - `nome repetido com outra caixa é recusado`;
  - `Estoque renomeia e a reserva mostra o nome novo`: semeie uma reserva com o item e confira na tela Reservas e no banco;
  - `acessório renomeado aparece novo na lista do kit do principal`;
  - `ficha desligada some do diálogo e volta ao ligar, sem perder os valores`;
  - `quantidade menor que as unidades cadastradas é recusada`;
  - `Locação não vê Novo equipamento nem Editar cadastro`.
- [ ] **Step 2:** `npx playwright test -c playwright.servidor.config.js cadastro`. Expected: FAIL.
- [ ] **Step 3:** Implemente o bloco e rode `node scripts/legacy-names.mjs`.
- [ ] **Step 4:** Rode o spec novo, depois `npx vitest run`, depois `npx playwright test` (dev), um de cada vez. Expected: tudo PASS. Os dev e2e precisam de `scripts/import/out/data.json` do protótipo (`npm run extract`).
- [ ] **Step 5:** Commit `feat(equipamentos): novo, editar cadastro e ficha técnica liga/desliga`.

### Task 5: Guia do dono + verificação do build

**Files:**
- Create: `docs/cadastro-equipamento.md`, um roteiro clique a clique para o dono:
  1. rodar a 0013 no SQL Editor;
  2. conferir com `select proname from pg_proc where proname='renomear_equipamento'` (espera 1 linha);
  3. validar a criação, a troca de nome e a ficha.

- [ ] **Step 1:** Escreva o guia.
- [ ] **Step 2:** `npx vite build` com variáveis falsas; sirva `dist`; confirme `syncTxt == 'Carregando dados…'` e que `index-*.js` não importa estaticamente `app-*.js`. Expected: confirmado.
- [ ] **Step 3:** Commit `docs: roteiro do cadastro de equipamento`.
