# Etapa 4 — Dados no Supabase (catálogo, reservas, orçamentos, manutenção, indisponíveis): plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Com login Supabase, o app carrega do banco e grava no banco (linha a linha) equipamentos, fichas, kits, unidades, reservas, orçamentos (RM), manutenção, indisponíveis, dados da empresa, demanda perdida e o histórico — com aviso de conflito e atualização em tempo real entre aparelhos.

**Architecture:** Uma camada `app/src/store/` fica entre as telas legadas e o Supabase. As telas continuam mexendo em `S`/`EQ`/`DATA` e chamando `save()`; o store compara o estado atual com a última cópia confirmada pelo servidor (*snapshot*) e envia só as linhas que mudaram (insert/update/delete; reservas por uma RPC atômica). Conversão objeto-do-protótipo ↔ linha-do-banco fica em funções puras (`adaptadores.js`, `reservas.js`) testadas por ida-e-volta. Expedição, BO, faltas, compras, chat e fotos de expedição continuam locais nesta etapa (etapas 5–6) e a estrutura já aceita incluí-los depois.

**Tech Stack:** @supabase/supabase-js v2 (PostgREST, RPC, Realtime, Storage), Vite, Vitest, PGlite (testes SQL), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-01-migracao-supabase-design.md` (§6.2 fluxo de dados, §6.3 modelo, §6.4 RLS, §8 etapa 4)

## Global Constraints
- Nenhum dado falso no projeto de produção: testes automatizados usam PGlite ou cliente falso, nunca o projeto real.
- Modo teste (sem `VITE_SUPABASE_URL`, E2E em `vite --mode e2e` porta 5174) continua 100% local (`localStorage`, `data.json`) e a suíte E2E existente continua verde sem alteração de comportamento.
- Visual e textos das telas do protótipo mantidos; só muda a origem dos dados e o texto do indicador de sincronização (`.sy`).
- Gravações enviam só as linhas afetadas, nunca o estado inteiro.
- Conflito (alguém alterou a mesma linha antes): recarrega a tabela e mostra exatamente `Alguém alterou isto ao mesmo tempo. Os dados foram atualizados — confira.`
- Textos do indicador `.sy`: `Sincronizado`, `Salvando…`, `Falha ao salvar — tentando de novo`, `Carregando dados…`.
- Expedição (`S.ex`, `S.exc`), BO (`S.bo`), faltas (`S.fk`), compras (`S.po`), chat (`M`), fotos (`P`), arquivamento (`S.arch`, `S.pend`, `S.lastBackup`) e checklists (`S.chk`) ficam locais nesta etapa; em modo Supabase o `localStorage` guarda só essas chaves.
- No navegador só URL + chave publishable; nada de chave secreta.
- Volume esperado: ~730 equipamentos, ~1.000+ itens de reserva; carregar tudo na entrada (paginado de 1.000 em 1.000 — limite padrão do PostgREST).

## Review Focus
1. Tabela com mais de 1.000 linhas (`reserva_itens` do seed) → carrega todas, não só as 1.000 primeiras. Teste na Task 4.
2. Objeto copiado com `JSON.parse(JSON.stringify())` (`orcRev`, `orcDup`) leva o mesmo `_id` → vira registro novo, o original não é sobrescrito. Teste nas Tasks 2 e 3.
3. Internet cai no meio de uma gravação → nada se perde: o snapshot não avança, tenta de novo a cada 15 s e no próximo `save()`, indicador mostra a falha e fechar a aba com gravação pendente pede confirmação. Teste na Task 4.
4. Dois aparelhos reservando a última unidade ao mesmo tempo → reservas recarregadas do servidor imediatamente antes da checagem de disponibilidade; RPC recusa versão desatualizada. Testes nas Tasks 1 e 5.
5. Dados da planilha com campos vazios (RM vazia, datas nulas, número da RM vazio, motivo nulo) → ida-e-volta devolve `''`, nunca `null`/`"null"`/`undefined` na tela. Teste na Task 2.

---

### Task 1: Migration `0006_dados.sql` (colunas extras, RPCs, tempo real)

**Files:**
- Create: `supabase/migrations/0006_dados.sql`
- Test: `tests/sql/dados.test.js` (usa `tests/sql/harness.js`: `newDb`, `asUser`, `commitAs`, `mkUser`, `fails`)

**Interfaces:**
- Produces:
  - Coluna `extra jsonb not null default '{}'` em `equipamentos`, `unidades`, `reserva_itens`, `manutencoes`, `indisponiveis`, `demanda_perdida` (campos do protótipo sem coluna própria).
  - `manutencoes.bo_ref text` (id local do BO enquanto BO não está no banco — etapa 6 converte).
  - `eventos.dados jsonb` (entrada original do histórico `hist[]` de unidade/manutenção).
  - `public.aplicar_reservas(plano jsonb) returns table(id uuid, atualizado_em timestamptz)` — `security invoker` (RLS vale). `plano = {reservas:[{id, base, rm, job, vendedor, carregamento, devolucao, status, motivo_cancel}], itens:[{id, reserva_id, equipamento, qtd, origem, fornecedor, extra}], apagar_itens:[uuid], apagar_reservas:[{id, base}]}`. `base` = `atualizado_em` que o aparelho viu (null = reserva nova). Ordem numa transação: para cada reserva com `base` não nulo (em `reservas` e `apagar_reservas`) e para cada reserva dona de item alterado/apagado, `select … for update` e, se `atualizado_em <> base`, `raise exception 'conflito' using errcode = 'P0001'`; upsert das reservas (sem tocar `da_planilha`); upsert dos itens com `equipamento_id = (select id from equipamentos where nome = equipamento)`; apaga itens; apaga reservas listadas; toca (`update … set job = job`) toda reserva que teve item alterado para o gatilho renovar `atualizado_em`; devolve `id, atualizado_em` de todas as reservas tocadas/criadas. Execute só para `authenticated`.
  - `public.salvar_kit(eq uuid, pecas jsonb) returns void` — `security invoker`; apaga `kit_itens` do equipamento e insere `pecas` (`[[peca, qtd], …]`, `ordem` = índice). Execute só para `authenticated`.
  - Publicação `supabase_realtime` recebe também `equipamentos, kit_itens, kits_sem_vinculo, unidades, indisponiveis, orcamentos, empresa, demanda_perdida, eventos`.

- [ ] **Step 1: Write the failing tests** em `tests/sql/dados.test.js`:
  - `aplicar_reservas cria reserva com itens e liga equipamento_id pelo nome` (equipamento `'Refletor X'` inserido antes; item `'Refletor X'` → `equipamento_id` preenchido; item `'Inexistente'` → `null`).
  - `aplicar_reservas recusa base desatualizada com 'conflito'` (cria, depois chama com `base` = `'2000-01-01'` → `fails` contém `conflito`; nada mudou).
  - `aplicar_reservas renova atualizado_em da reserva quando só um item muda` (devolve linha com `atualizado_em` > anterior).
  - `aplicar_reservas apaga itens e reserva vazia` e `não altera da_planilha de reserva existente`.
  - `anônimo não executa aplicar_reservas nem salvar_kit`; `perfil bloqueado (ativo=false) não grava pela RPC` (RLS).
  - `salvar_kit troca as peças e a ordem`.
  - `colunas extra/bo_ref/dados existem` e `tabelas novas estão na publicação supabase_realtime` (consulta `pg_publication_tables`; se o stub não tiver a publicação, `tests/sql/stubs.sql` precisa criá-la — conferir como `0003` passa hoje).
- [ ] **Step 2:** `npx vitest run tests/sql/dados.test.js` → FAIL (função não existe).
- [ ] **Step 3:** Escrever `0006_dados.sql` conforme Interfaces.
- [ ] **Step 4:** `npx vitest run tests/sql` → PASS (todos os testes SQL, inclusive os antigos de RLS/segurança).
- [ ] **Step 5: Commit** `feat(db): colunas extra, aplicar_reservas, salvar_kit e tempo real das tabelas da etapa 4`

---

### Task 2: Adaptadores protótipo ↔ banco (funções puras)

**Files:**
- Create: `app/src/store/adaptadores.js`
- Test: `tests/unit/store-adaptadores.test.js`

**Interfaces:**
- Produces:
  - `montarCache(T) → { DATA, S, EI_PATHS }` onde `T = {equipamentos, kit_itens, kits_sem_vinculo, unidades, reservas, reserva_itens, manutencoes, indisponiveis, orcamentos, empresa, eventos, demanda_perdida}` (arrays de linhas como o PostgREST devolve). `DATA = {eq, spec:{}, kit:{}, unm, bo, ppl:[], chk:{}, res:[], ind:[], mt:[], canc:[]}`; `S` só com as chaves migradas `{res, rx:[], ind, mt, orc, spec, mode, units, kitx, kmap, co, ev, dem}`; `EI_PATHS = {nomeEquip: caminhoStorage}`.
  - `extrairLinhas(S, EQ) → { equipamentos, unidades, manutencoes, indisponiveis, orcamentos, demanda_perdida: Map<id,linha>, empresa: linha, kits: Map<equipamento_id, [[peca,qtd]]>, vinculos: Map<nomeKit, equipamento_id|null>, eventos: linha[] (só os novos), reservaItens: ItemRes[] }`. Atribui `crypto.randomUUID()` a `_id` ausente ou repetido (o segundo objeto com o mesmo `_id` ganha id novo) — muta o objeto.
  - `ItemRes = {_id, _rid, s, rm, job, v, eq, q, c, d, o, fn, mot, …extra}` (consumido pela Task 3).
- Mapas (protótipo ← → coluna; tudo que não tem coluna vai para `extra`/`dados` e volta igual):
  - Equipamento `EQ[i]`: `_id↔id, n↔nome, p↔patrimonio, t↔tipo, q↔qtd`; `S.spec[n]↔spec` (só quando não vazio); `S.mode[n]↔modo` (`'u'` vira chave; `'q'` não cria chave); `imagem` → `EI_PATHS[n]`.
  - Kit: `kit_itens` agrupado por equipamento, ordenado por `ordem` → `S.kitx[nome] = [[peca,qtd]]`. `kits_sem_vinculo` → `DATA.unm[nome] = pecas`, e `vinculado_a` não nulo → `S.kmap[nome] = nomeEquip`.
  - Unidade `S.units[nomeEquip][]`: `id↔id, sn↔serie ('' ↔ null), st↔estado, ts(ms)↔desde`; `hist` ↔ eventos `tipo='unidade', ref_id=id, dados=entrada` (mais nova primeiro, no máx. 30).
  - Manutenção `S.mt[]`: `_id↔id, eq↔equipamento, unit↔unidade_id, qty↔qtd, rm↔rm, bo↔bo_ref, lnk↔ref_linha, st↔status, ent↔entrada, d_rep↔inicio_reparo, d_fim↔conclusao, by_in↔entregou, rec↔recebeu, lib↔liberou, obs↔ocorrido, serv↔servico`; o `id` numérico do protótipo e demais campos em `extra`; `hist` ↔ eventos `tipo='manutencao', ref_id=_id`. Campos ausentes no objeto continuam ausentes depois da volta; `rm`/`obs` nulos voltam `''`.
  - Indisponível `S.ind[]`: `_id↔id, eq↔equipamento, q↔qtd, motivo, local, ent↔desde`; resto em `extra`.
  - Orçamento `S.orc[]`: `_id↔id, num↔numero ('' ↔ null), rev↔revisao, items↔itens, acc↔listar_acessorios`; todo o resto (inclusive `id` `'RM-…'`, `ts`, `by`) em `dados`.
  - Empresa `S.co`: `nome, end↔endereco, cnpj, ie, cidade, rodape` (nulos → `''`).
  - Demanda `S.dem[]`: `_id↔id, eq↔equipamento, q↔qtd, mot↔motivo, job, a↔inicio, b↔fim, ts↔em(ms)`; resto em `extra`.
  - Histórico `S.ev[]`: eventos `tipo='geral'` → `{_id, ts, eq:equipamento, txt:texto, by:autor_nome}` (mais novo primeiro, 400). Novos (sem `_id`) → linha `{tipo:'geral', equipamento, texto}`.
  - `DATA.bo` ← eventos `tipo='manutencao_historico'` → `{eq, ent: data(em), obsE: texto sem o prefixo 'Manutenção · '}`.
  - Reserva: cada `reserva_itens` + sua `reservas` → um `ItemRes` (`s↔status, rm, job, v↔vendedor, c↔carregamento, d↔devolucao, mot↔motivo_cancel, o↔origem, fn↔fornecedor, q↔qtd, eq↔equipamento`); `rm`, `v`, `c`, `d`, `fn` nulos → `''`; `mot` nulo → ausente. Todos vão para `S.res` (`DATA.res` e `S.rx` vazios).

- [ ] **Step 1: Write the failing tests:**
  - `ida e volta de cada coleção`: para fixtures com exatamente os formatos que as telas criam (copiar de `app/src/legacy/app.js`: `mtAdd` l.217, `openBO` l.413, l.692, l.926, campos de `mtApply` l.684; `indAdd` l.220; `orcBlank` l.764; `demAdd` l.477; `unitAdd` l.348 com `uev`; `resSave`), `montarCache(linhasDe(extrairLinhas(S, EQ)))` (onde `linhasDe` é um helper do próprio teste que transforma os Maps em arrays de tabela, como o servidor devolveria, e dá `_id`/`id` aos eventos novos) devolve `S`/`EQ` iguais (`toEqual`) aos originais.
  - `planilha com campos vazios volta como string vazia` (reserva com `rm:null, vendedor:null, carregamento:null`; orçamento `numero:null`; empresa `ie:null`) → `''`.
  - `objeto duplicado com o mesmo _id ganha id novo` (dois orçamentos com o mesmo `_id` → dois ids diferentes no Map, o primeiro mantém o seu).
  - `S.mode só guarda 'u'`, `kits ordenados por ordem`, `kit vinculado aparece em kmap`, `hist da unidade limitado a 30`.
- [ ] **Step 2:** `npx vitest run tests/unit/store-adaptadores.test.js` → FAIL.
- [ ] **Step 3:** Implementar `montarCache` e `extrairLinhas` em `app/src/store/adaptadores.js` (sem importar nada do Supabase).
- [ ] **Step 4:** Mesmo comando → PASS.
- [ ] **Step 5: Commit** `feat(store): adaptadores entre o estado das telas e as tabelas`

---

### Task 3: Plano de gravação das reservas (função pura)

**Files:**
- Create: `app/src/store/reservas.js`
- Test: `tests/unit/store-reservas.test.js`

**Interfaces:**
- Consumes: `ItemRes` (Task 2).
- Produces: `planoReservas(antes: ItemRes[], depois: ItemRes[], versoes: Map<rid, atualizado_em>) → { plano, vazio: boolean, atribuir: Map<_id, rid> }` — `plano` no formato de `aplicar_reservas` (Task 1). `atribuir` diz qual `_rid` cada item recebe depois do sucesso.
- Regras: grupo = mesma assinatura `rm|job|v|c|d|s|mot`. Cada grupo do `depois` reutiliza o `_rid` mais frequente entre seus itens que ainda não foi tomado por outro grupo; senão recebe `crypto.randomUUID()`. Reserva vai em `plano.reservas` se é nova ou se a assinatura mudou (com `base` = `versoes.get(rid)`, null se nova). Item vai em `plano.itens` se é novo, mudou algum campo ou mudou de reserva. `_id` do `antes` ausente no `depois` → `apagar_itens`. `rid` do `antes` sem grupo no `depois` → `apagar_reservas` com `base`. Datas vazias → `null`; `origem` vazia → `'PRÓPRIO'`.

- [ ] **Step 1: Write the failing tests:**
  - `reserva nova com 2 itens → 1 reserva (base null) e 2 itens`.
  - `mudar só a quantidade → só 1 item, nenhuma reserva` (mas `aplicar_reservas` toca a reserva — Task 1).
  - `cancelar 1 de 2 itens do grupo → reserva nova CANCELADO com o item; a original fica com o outro`.
  - `cancelar o grupo todo → mesma reserva atualizada (mesmo id, base = versão)`.
  - `editar grupo removendo tudo → apaga itens e reserva com base`.
  - `nada mudou → vazio: true`.
  - `item copiado com _id repetido não apaga nem move o original`.
- [ ] **Step 2:** `npx vitest run tests/unit/store-reservas.test.js` → FAIL.
- [ ] **Step 3:** Implementar `planoReservas`.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat(store): plano de gravação das reservas por grupo`

---

### Task 4: Motor de sincronização `criarStore`

**Files:**
- Create: `app/src/store/index.js`
- Test: `tests/unit/store-sync.test.js` (cliente Supabase falso em memória que registra as chamadas: `from(t).select().range()`, `.insert`, `.update().eq().eq('atualizado_em', x).select()`, `.delete().in()`, `.rpc()`, `channel().on().subscribe()`, `storage.from().upload/createSignedUrls`)

**Interfaces:**
- Consumes: `montarCache`, `extrairLinhas` (Task 2); `planoReservas` (Task 3); RPCs da Task 1.
- Produces: `criarStore({ client, aviso: (texto) => void, status: (texto) => void, agora = Date.now, esperaMs = 600, retryMs = 15000 })` →
  - `carregar() → Promise<{DATA, S, EI}>`: lê as 12 tabelas (paginando `.range(i, i+999)` até vir menos de 1.000), monta o cache, gera URLs assinadas das imagens (`createSignedUrls`, 86.400 s) em `EI {nome: url}`, guarda o snapshot e liga o Realtime.
  - `salvar(S, EQ) → Promise<void>`: agenda (debounce `esperaMs`) e envia as diferenças, nesta ordem: equipamentos (insert/update), unidades, kits (`salvar_kit` por equipamento alterado), vínculos de kit (update `kits_sem_vinculo.vinculado_a` por nome), reservas (`aplicar_reservas`, se `!vazio`), manutenções, indisponíveis, orçamentos, empresa, demanda, eventos novos (gerais + `hist` novos de unidade/manutenção, identificados por `ts|by|texto`). Update em tabela com `atualizado_em` usa `.eq('atualizado_em', base)`; 0 linhas devolvidas ou erro `conflito` da RPC → `recarregar` da tabela + `aviso(<texto de conflito das Global Constraints>)`. Erro de rede → snapshot não avança, `status('Falha ao salvar — tentando de novo')`, nova tentativa em `retryMs` e no próximo `salvar`. Erro de permissão (código `42501`) → `aviso('Você não tem permissão para alterar isto.')` e recarrega a tabela.
  - `pendente() → boolean` (há diferença não confirmada ou envio em andamento).
  - `recarregar(tabelas: string[]) → Promise<void>`: espera o envio pendente terminar, relê as tabelas e entrega a troca via `aoMudar`.
  - `aoMudar(fn: (aplicar: () => {DATA, S, EI}) => void)`: chamado após `recarregar` ou evento Realtime (debounce 800 ms por tabela); a tela decide quando chamar `aplicar()`, que devolve o cache novo e atualiza o snapshot.
  - `enviarImagem(nomeEquip, blob) → Promise<string url>`: `equipamentos/<equipamento_id>.jpg` (upsert), grava `equipamentos.imagem`, devolve URL assinada.
  - `parar()`: desliga Realtime e timers.
  - `CHAVES_LOCAIS = ['ex','exc','bo','fk','po','arch','pend','lastBackup','chk']`.

- [ ] **Step 1: Write the failing tests:**
  - `carregar lê todas as páginas` (fake com 2.350 `reserva_itens` → `S.res.length === 2350`).
  - `salvar sem mudanças não chama o servidor`.
  - `mudar a quantidade de uma manutenção envia 1 update só daquela linha com eq('atualizado_em', base)`.
  - `orçamento duplicado vira insert, original intacto`.
  - `update sem linha devolvida → recarrega e avisa com o texto de conflito`.
  - `falha de rede mantém pendente, status de falha, e a próxima tentativa envia a mesma mudança` (timers falsos do Vitest).
  - `vários salvar seguidos dentro de 600 ms viram um envio só`.
  - `evento Realtime chama aoMudar uma vez (debounce) e aplicar devolve o cache novo`.
  - `evento geral novo vira insert em eventos; carregados não são reenviados`.
- [ ] **Step 2:** `npx vitest run tests/unit/store-sync.test.js` → FAIL.
- [ ] **Step 3:** Implementar `app/src/store/index.js`.
- [ ] **Step 4:** `npx vitest run` → PASS (toda a suíte unitária e SQL).
- [ ] **Step 5: Commit** `feat(store): sincronização linha a linha com conflito, nova tentativa e tempo real`

---

### Task 5: Ligar as telas ao store

**Files:**
- Modify: `app/src/main.js`, `app/src/state.js`, `app/src/legacy/app.js`
- Modify (se preciso): `tests/unit/legacy-bridge.test.js` / lista `__N` (regenerar com `node scripts/legacy-names.mjs` se funções globais novas forem criadas)
- Test: `tests/unit/store-boot.test.js`, suíte E2E existente

**Interfaces:**
- Consumes: `criarStore` (Task 4); `st.auth.modo` (`'supabase'|'teste'`, etapa 3).
- Produces: `st.store` (instância ou `null` no modo teste); `aplicarCache(cache)` em `state.js` que copia **no lugar** (mesmos objetos/arrays: `st.DATA`, `st.EQ`, `st.RES`) — as telas guardam `const DATA = st.DATA, EQ = st.EQ, RES = st.RES`.

Mudanças:
- `main.js`: modo Supabase → não busca `data.json`; `loadCatalog(catalogoVazio())` (DATA com todas as chaves vazias) e `st.store = criarStore({client, aviso: say, status: setSync})`. Modo teste → igual a hoje.
- `start` (versão final): em modo Supabase mostra `Carregando dados…`, `await st.store.carregar()`, `aplicarCache`, `S` = estado local (só `CHAVES_LOCAIS`) + cache; falha → cartão `Não foi possível carregar os dados. Verifique a internet e recarregue a página.` e não segue.
- `save()`: continua `S.ts=…; local()`; em modo Supabase `local()` grava só `CHAVES_LOCAIS` e `push()` vira `st.store.salvar(S, EQ)`. `initSync`/`claude.use` não roda em modo Supabase.
- `aoMudar`: se `#dlg` fechado → `aplicarCache(aplicar())` e `render()`; se aberto → guardar e aplicar ao fechar o diálogo (evento `close` do `#dlg`).
- `resSave` (versão final, l.1131): em modo Supabase, antes da checagem de disponibilidade, `await st.store.recarregar(['reservas','reserva_itens'])` e aplicar; se outro aparelho tomou a última unidade, a mensagem existente `Só há N de … no período` aparece.
- Dashboard (l.72 e l.304): contagem dos mais reservados usa `RESA()` em vez de `RES` (no modo Supabase `RES` fica vazio).
- `setImg`: modo Supabase → `EI[n] = await st.store.enviarImagem(n, blob)` em vez de `IDB`.
- `logout`: `st.store.parar()`. `beforeunload`: se `st.store?.pendente()`, pedir confirmação do navegador.
- Indicador `.sy` começa `Carregando dados…` em modo Supabase (no modo teste continua `Só neste aparelho`).

- [ ] **Step 1: Write the failing test** `tests/unit/store-boot.test.js`: `aplicarCache mantém as mesmas referências de DATA, EQ e RES` e `aplicarCache não apaga chaves locais (ex, bo, po)`.
- [ ] **Step 2:** `npx vitest run tests/unit/store-boot.test.js` → FAIL.
- [ ] **Step 3:** Implementar as mudanças acima.
- [ ] **Step 4:** `npx vitest run` → PASS; `npx playwright test` → toda a suíte E2E verde (modo teste intacto); `npm run build` sem erro e `tests/unit/dist-clean.test.js` verde.
- [ ] **Step 5: Smoke local sem tocar produção:** `npm run dev` com `.env.development.local` **renomeado temporariamente** (modo teste) → app abre como antes. Não gravar nada no projeto real neste passo; a validação real é do dono (Task 6).
- [ ] **Step 6: Commit** `feat(dados): telas leem e gravam no Supabase pelo store; modo teste continua local`

---

### Task 6: Guia do dono e validação

**Files:**
- Create: `docs/etapa4-dados.md`

Conteúdo (linguagem simples, um passo por vez, links diretos `https://supabase.com/dashboard/project/hqgidrhsddvkaqpkffgs/...`):
1. Abrir o SQL Editor (`/sql/new`), colar `supabase/migrations/0006_dados.sql`, **Run**, esperar "Success".
2. `npm run dev` (eu inicio), entrar como `alexander`.
3. Validar: criar uma reserva de teste → ver a disponibilidade cair na aba Disponibilidade; tentar reservar mais do que existe → mensagem `Só há N…`; gerar o PDF da RM pelo Orçamento; editar uma ficha técnica; abrir o app em outra janela anônima (ou no celular na mesma rede) e ver a reserva aparecer sozinha.
4. Apagar/cancelar a reserva de teste ao final. Lembrete: antes da equipe usar, o seed é refeito com a planilha atualizada (spec §7).

- [ ] **Step 1:** Escrever o guia.
- [ ] **Step 2: Commit** `docs: guia de validação da etapa 4`
