# Etapa 5 — Chat e Compras no Supabase: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** As mensagens do chat (setores, intervenção da Gestão, avisos do sistema, chat da RM) e os pedidos de compra (etapas, alertas 1×/dia, "Visualizado" com parecer) passam a ser gravados no Supabase e chegam aos outros aparelhos em tempo real.

**Architecture:**
- **Compras** entra no store da etapa 4 como mais uma tabela versionada: `pedidos_compra` ↔ `S.po`, e o histórico vai para `eventos` com tipo `compra`. A regra de quem pode mudar cada etapa já é imposta pelo gatilho `tg_pedido_etapa`.
- **Chat** ganha um módulo próprio, `store/chat.js`, porque `M` vive fora de `S`: carrega as últimas 400 mensagens, assina INSERT/DELETE em tempo real e envia uma linha por mensagem.
- A camada antiga já tem um caminho "nuvem" (`CDB.add(m)` com `M` atualizado por fora). No modo Supabase, `CDB` passa a ser o módulo de chat.

**Tech Stack:** JS puro + Vite, supabase-js, Vitest (fake client + PGlite), Playwright.

**Spec:** docs/superpowers/specs/2026-12-01-migracao-supabase-design.md, seções 6.3, 6.4 e 8 (etapa 5).

## Global Constraints

- Nenhum dado falso no projeto de produção. Os testes usam PGlite (`tests/sql/harness.js`) ou o fake (`tests/fixtures/fake-supabase.js`), nunca o projeto real.
- No navegador só entram a URL e a chave pública. O SQL novo é colado pelo dono no SQL Editor (`supabase/migrations/0007_chat_compras.sql`, idempotente).
- O modo de teste (sem variáveis do Supabase; E2E com `vite --mode e2e`, porta 5174) continua 100% local: `M` e `S.po` no localStorage, como hoje.
- Regras do protótipo não mudam:
  - alerta de atraso de compra no máximo 1×/dia por pedido e setor (`chave_unica` = `po-<id>-<dia>|<setor>`);
  - faixa pulsante até "Visualizado";
  - parecer opcional;
  - a Gestão vê todas as conversas e intervém com `par`;
  - um setor não lê o chat de outro (RLS).
- Quem e quando vêm do servidor (`tg_carimbo`): o cliente não envia `autor`, `autor_nome` nem `em`.
- Quebras de linha: `app/src/legacy/app.js`, `app/src/store/*` e os testes novos usam LF; `conferencias.spec.js` e `operacao.spec.js` usam CRLF. No Python, abrir sempre com `io.open(p, encoding='utf8', newline='')`.
- Depois de mexer em `app.js`, regenerar a ponte com `node scripts/legacy-names.mjs`.

## Review Focus

1. **Falha de rede ao enviar mensagem:** a pessoa é avisada ("Falha ao enviar") e o texto volta para o campo, em vez de sumir em silêncio. Teste na Task 3 e na Task 4.
2. **Dois aparelhos abertos no mesmo dia:** o alerta de atraso sai uma vez só. A chave repetida (23505) é sucesso silencioso, sem toast de erro. Teste na Task 3.
3. **Eco do tempo real da própria mensagem:** não duplica no chat (dedupe por `_id`). Teste na Task 3.
4. **Etapa de compra recusada pelo servidor (setor errado):** aparece "sem permissão" e a tela volta ao estado do servidor. Teste na Task 2.
5. **Queda e volta da conexão:** as mensagens perdidas no meio aparecem (recarrega ao reconectar). Teste na Task 3.

---

### Task 1: SQL da etapa 5 (0007_chat_compras.sql)

**Files:**
- Create: `supabase/migrations/0007_chat_compras.sql`
- Test: `tests/sql/chat-compras.test.js`

**Interfaces:**
- Produces:
  - coluna `pedidos_compra.extra jsonb not null default '{}'`;
  - política `msg_criar` aceita `setor_origem = 'Gestão'` quando `sou_gestao()` (admin cujo setor cadastrado não é Gestão);
  - RPC `apagar_avisos(ref text, manter_setor text default null) returns int`.

- [ ] **Step 1: Write the failing tests** (`tests/sql/chat-compras.test.js`). Usuários: `loc` (Locação), `exp` (Expedição), `adm` (admin, setor Locação).
  - `admin de outro setor fala como Gestão e intervém`: `adm` insere `(setor_origem 'Gestão', setor_destino 'Compras', par 'Compras|Manutenção')` → ok; `loc` inserindo `setor_origem 'Gestão'` → falha.
  - `apagar_avisos apaga só avisos do sistema daquela linha e respeita o setor mantido`:
    - 3 avisos `sistema` com `ref_linha 'L1'` (destinos Estoque, Locação, Manutenção), 1 com `'L2'` e 1 mensagem comum com `ref_linha 'L1'`;
    - `exp` chama `apagar_avisos('L1','Manutenção')` → retorna 2;
    - sobram o de Manutenção, o de L2 e a mensagem comum.
  - `apagar_avisos é só de quem pode expedir`: `loc` → erro 42501; anônimo não executa.
  - `pedido de compra guarda extra e versão`: insert com `extra '{"hist":[1]}'` → lê igual; um update muda `atualizado_em`.
  - `mensagem e pedido estão no tempo real`: `pg_publication_tables` de `supabase_realtime` contém `mensagens` e `pedidos_compra`.

- [ ] **Step 2: Run** `npx vitest run tests/sql/chat-compras.test.js`. Expected: FAIL (coluna `extra` e função inexistentes).

- [ ] **Step 3: Write `0007_chat_compras.sql`**. Tudo idempotente: `add column if not exists`, `drop policy if exists` + `create policy`, `create or replace function`.
  - `apagar_avisos`: `security definer`, `set search_path = public`. Exige `pode_expedir()`, senão `raise ... errcode '42501'`. Apaga `where sistema and ref_linha = ref and (manter_setor is null or setor_destino is distinct from manter_setor)` e devolve a contagem.
  - `revoke execute ... from public, anon; grant ... to authenticated`.
  - Nova `msg_criar`: igual à da 0004, trocando `setor_origem = public.meu_setor()` por `(setor_origem = public.meu_setor() or (public.sou_gestao() and setor_origem = 'Gestão'))`.
  - Se `atualizado_em` de `pedidos_compra` não for renovado por um gatilho existente, criar o gatilho igual ao das outras tabelas (o teste do Step 1 decide).

- [ ] **Step 4: Run** `npx vitest run tests/sql`. Expected: PASS em todos (inclui `rls.test.js` e `seguranca.test.js`, sem regressão).

- [ ] **Step 5: Commit** `feat(banco): 0007 — chat e compras (apagar_avisos, Gestão por admin, extra em pedidos)`.

### Task 2: Compras no store (pedidos_compra ↔ S.po)

**Files:**
- Modify: `app/src/store/adaptadores.js`, `app/src/store/index.js`, `app/src/store/chaves.js`, `tests/fixtures/fake-supabase.js`
- Test: `tests/unit/store-adaptadores.test.js`, `tests/unit/store-sync.test.js`

**Interfaces:**
- Consumes: `pedidos_compra` com `extra` (Task 1).
- Produces:
  - `S.po[i]` igual ao do protótipo: `{id (=codigo), eq, piece, qty, urg, desc, st, mot, val, by, hist:[{ts,st,by,mot}], seen, seenBy, seenTs, parecer, alD, al, _id}`;
  - `CHAVES_LOCAIS` sem `'po'`.

Mapeamento:

| Coluna | Campo do protótipo |
|---|---|
| `codigo` | `id` |
| `equipamento` | `eq` |
| `peca` | `piece` |
| `qtd` | `qty` |
| `urgencia` | `urg` (padrão `'Normal'`) |
| `descricao` | `desc` |
| `etapa` | `st` |
| `motivo_espera` | `mot` |
| `valor` | `val` |
| `visto` | `seen` |
| `parecer` | `parecer` |
| `alerta_dia` | `alD` |
| `extra` | o resto (`by`, `seenBy`, `seenTs`, `al`…) |

`hist` vai para `eventos` (`tipo 'compra'`, `ref_id` = `_id`, `texto 'Compra: '+st`, `dados` = a entrada), com o mesmo mecanismo de `novo()` usado em manutenção. Na volta, o histórico é montado dos eventos, mais novo primeiro. Sem eventos, fica `[{ts: ms(etapa_desde), st: etapa, by: ''}]`, porque `poSla` precisa de `hist[0].ts`.

- [ ] **Step 1: Write the failing tests:**
  - `store-adaptadores`: `pedido de compra vai e volta igual` (montarCache → extrairLinhas devolve as mesmas colunas, e `hist` em 2 eventos `compra`); `pedido sem histórico usa etapa_desde`.
  - `store-sync`:
    - `novo pedido grava em pedidos_compra e o histórico em eventos`;
    - `avançar etapa sem permissão (fake.falhar 42501 no update de pedidos_compra) avisa sem permissão e devolve a etapa do servidor`;
    - `CHAVES_LOCAIS não contém po`.

- [ ] **Step 2: Run** `npx vitest run tests/unit/store-adaptadores.test.js tests/unit/store-sync.test.js`. Expected: FAIL.

- [ ] **Step 3: Implement**:
  - em `adaptadores.js`: `montarCache` (+ `CAMPOS_PO`) e `extrairLinhas` (`L.pedidos_compra`);
  - em `index.js`: `'pedidos_compra'` em `TABELAS`, `VERSIONADAS` e `PLANAS`;
  - tirar `'po'` de `chaves.js`;
  - no fake: `pedidos_compra` na lista de tabelas e nas versionadas.

- [ ] **Step 4: Run** `npx vitest run`. Expected: PASS em todos.

- [ ] **Step 5: Commit** `feat(store): compras no Supabase`.

### Task 3: Módulo de chat (store/chat.js)

**Files:**
- Create: `app/src/store/chat.js`
- Modify: `tests/fixtures/fake-supabase.js` (tabela `mensagens`; insert com `id`/`em`/`autor_nome`; erro 23505 para `chave_unica` repetida; rpc `apagar_avisos`)
- Test: `tests/unit/store-chat.test.js`

**Interfaces:**
- Produces:
  - `criarChat({ client, aviso, retryMs = 15000 })` → `{ carregar(): Promise<Msg[]>, enviar(m): Promise<boolean>, apagarAvisos(ref, manter = null): Promise<void>, aoMudar(fn(L: Msg[])), parar() }`;
  - `Msg` = formato do protótipo `{ _id, ch, t, by, f, ts, pair?, key?, lnk? }`;
  - `msgDe(linha)` e `linhaDe(m)`, exportadas para teste.
- Mapeamento `linhaDe(m)`:
  - `sistema = m.by == 'Sistema'`;
  - `setor_origem = sistema ? null : m.f`;
  - `rm = m.ch.startsWith('RM ') ? m.ch.slice(3) : null`;
  - `setor_destino = rm ? null : m.ch`;
  - `par = m.pair ?? null`, `texto = m.t`, `chave_unica = m.key ?? null`, `ref_linha = m.lnk ?? null`;
  - não envia autor nem hora.
- Mapeamento `msgDe(l)`:
  - `ch = l.rm ? 'RM ' + l.rm : l.setor_destino`;
  - `by = l.sistema ? 'Sistema' : l.autor_nome`;
  - `f = l.setor_origem || ''`, `ts = Date.parse(l.em)`;
  - os campos opcionais só aparecem quando não são nulos.

- [ ] **Step 1: Write the failing tests** (`tests/unit/store-chat.test.js`):
  - `carrega as últimas 400, da mais antiga para a mais nova`;
  - `ida e volta de mensagem comum, de RM, de intervenção e de aviso com chave e linha`;
  - `enviar grava a linha e a mensagem aparece na hora; o eco do tempo real não duplica`;
  - `chave repetida (23505) conta como enviada, sem aviso`;
  - `sem rede: enviar devolve false e avisa "Falha ao enviar"`;
  - `aviso do sistema sem rede é reenviado depois (retryMs)`;
  - `INSERT de outro aparelho entra; DELETE sai`;
  - `ao reconectar, recarrega (mensagem perdida aparece)`;
  - `apagarAvisos chama a rpc e tira da lista local os avisos daquela linha, menos os do setor mantido`.

- [ ] **Step 2: Run** `npx vitest run tests/unit/store-chat.test.js`. Expected: FAIL (módulo inexistente).

- [ ] **Step 3: Implement `chat.js`**:
  - `select('*').order('em', {ascending:false}).limit(400)`;
  - canal `chat-etapa5` com `postgres_changes` INSERT e DELETE em `mensagens`;
  - `insert(linha).select('*')`; sucesso → acrescenta, se o `_id` ainda não estiver na lista;
  - erro com `code '23505'` → `true`;
  - outro erro em mensagem de pessoa → `aviso('Falha ao enviar')` e `false`;
  - erro em aviso do sistema → fila em memória, tentada de novo a cada `retryMs`;
  - cada mudança chama `aoMudar` com a lista ordenada por `ts`.

- [ ] **Step 4: Run** `npx vitest run`. Expected: PASS em todos.

- [ ] **Step 5: Commit** `feat(store): chat em tempo real no Supabase`.

### Task 4: Ligar chat e compras às telas

**Files:**
- Modify: `app/src/main.js`, `app/src/state.js` (`chat: null` em `st`), `app/src/legacy/app.js` (bloco "etapa 5" antes da ponte, mais `postSys`, `postKey`, `lnUndoNotes` e o wrapper `_lnCancGo13`)
- Test: `tests/unit/store-boot.test.js`, `tests/e2e/` (suíte existente: o modo local não muda)

**Interfaces:**
- Consumes: `criarChat` (Task 3); store com compras (Task 2).
- Produces:
  - `st.chat`, criado em `main.js` só no modo Supabase, com `aviso: m => globalThis.say?.(m)`;
  - global `CHAT5 = st.chat` na camada antiga.

- [ ] **Step 1: Write the failing test** (`store-boot.test.js`): `no modo Supabase, o boot cria st.chat e carrega as mensagens em M`. Usar o mesmo padrão de boot já testado para `st.store`.

- [ ] **Step 2: Run** `npx vitest run tests/unit/store-boot.test.js`. Expected: FAIL.

- [ ] **Step 3: Implement**:
  - `main.js` cria o chat.
  - Em `app.js`, quando `CHAT5` existe:
    - `CDB = { add: m => CHAT5.enviar(m).then(ok => { if (!ok) throw 0 }) }`;
    - o `start` (depois de `usarCache`) faz `M = await CHAT5.carregar()`, `NTS = Date.now()` e `ml()`;
    - `CHAT5.aoMudar(L => { M = L; ml() })`;
    - o `logout` chama `CHAT5.parar()` e zera `M`.
  - `send`: no erro, devolve o texto ao campo. Para isso, o wrapper final de `send` guarda o valor antes e, no `catch` do `add`, recoloca e mostra "Falha ao enviar".
  - `postSys` e `postKey` acrescentam `m.lnk = LNK5` quando a global `LNK5` está definida. O wrapper `_lnCancGo13` define `LNK5 = key` antes de chamar e limpa no `finally`.
  - `lnUndoNotes`: com `CHAT5`, chama `CHAT5.apagarAvisos(key, keepMt ? 'Manutenção' : null)`. A contagem `n` para o histórico vem de `M` antes de filtrar.
  - O ouvinte `storage` continua só no modo local, como já é (`!CDB`).
  - Regenerar a ponte.

- [ ] **Step 4: Run** `npx vitest run`, depois `npx playwright test`. Expected: PASS em todos (o modo local não muda).

- [ ] **Step 5: Commit** `feat(telas): chat e compras ligados ao Supabase`.

### Task 5: Guia de validação do dono

**Files:**
- Create: `docs/etapa5-chat-compras.md`

- [ ] **Step 1: Escrever o guia**, no estilo de `docs/etapa4-dados.md`, com passos clicáveis e links diretos (`https://supabase.com/dashboard/project/hqgidrhsddvkaqpkffgs/sql/new`):
  1. rodar `0007_chat_compras.sql`;
  2. Chrome com um usuário e Edge com outro, de setores diferentes: mensagem chega nos dois sentidos;
  3. a Gestão vê e intervém;
  4. um terceiro setor não vê a conversa;
  5. pedido de compra criado num aparelho aparece no outro; avançar a etapa com o setor certo funciona e com o errado é recusado;
  6. "Visualizado" com parecer chega aos setores;
  7. limpeza dos dados de teste (pedido e mensagens) por SQL com `select` antes do `delete`.
  - Seção "O que ainda fica só no computador": expedição, BO, checklists e fotos (etapa 6).

- [ ] **Step 2: Commit** `docs: guia de validação da etapa 5`.

---

## Rulings do plano

- O avanço de etapa de compra usa `update` versionado. O gatilho `tg_pedido_etapa` já recusa quem não pode, então não é preciso uma RPC nova. Custo se errado: duas etapas avançadas ao mesmo tempo dão conflito de versão, e uma pessoa precisa refazer.
- Fotos dos pedidos de compra (`P`, `kind 'po'`) ficam locais até a etapa 6, junto com todas as fotos.
- As marcas de lido (`RD`, `seen`) ficam por aparelho, como no protótipo.
- O chat carrega só as últimas 400 mensagens, como no protótipo.
