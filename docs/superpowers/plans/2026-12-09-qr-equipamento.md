# QR do equipamento: plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The equipment QR does two jobs. During separation it gives a verdict on whether the piece may leave. Anywhere else it opens a clean equipment record, and the admin decides which sectors see which part.

**Architecture:**
- All rules live in a new pure module, `app/src/domain/qr.js`, unit-tested with the `mini()` fixture. Like `stock.js` and `status.js`, it reads `st.S`.
- Screens and actions go into `app/src/legacy/app.js` as a new appended block, in the existing style (`dlg`, `.row`, `.chip ok/wr/bad`, `.btn p`). The block wraps existing functions; it does not rewrite old code.
- The only database change is the `empresa.qr_ver` jsonb column.

**Tech Stack:** vanilla JS + Vite, vitest (unit and PGlite SQL), Playwright against the local server (`playwright.servidor.config.js`, port 5175).

**Spec:** `docs/superpowers/specs/2026-12-09-qr-equipamento-design.md` (approved 2026-12-09; no labels printed yet).

## Global Constraints

- Unit label: `<location.origin + location.pathname>#qr/u/<unit id>`.
- Model label: `…#qr/e/<equipamentos.id uuid>`. In local/dev mode, where `EQ` has no `_id`, use `encodeURIComponent(name)`.
- The reader also accepts the old content: a raw unit id, or a serial number (case-insensitive).
- Red blocks separation. Only Gestão (`U.f=='Gestão'` or `U.admin`) may force, and must write a reason. Yellow needs "Confirmo, separar".
- Messages are exact Portuguese strings, copied as written:
  - forcing: "Liberação forçada por <nome>: <motivo>";
  - yellow line note: "separada com atenção: <motivos>";
  - unknown label: "Etiqueta não reconhecida".
- "Voltou da manutenção" means a maintenance concluded (`d_fim`) 7 days ago or less.
- Indicators count the current calendar year.
- Matrix parts, in this order:
  - `agora`: Situação agora
  - `res`: Reservas e pré-reservas
  - `orc`: Orçamentos
  - `mt`: Manutenções
  - `bo`: Ocorrências (BO)
  - `it`: Itinerários
  - `ind`: Indicadores
- Matrix columns: Locação, Comercial, Expedição, Estoque, Manutenção, Compras, Diretoria, Financeiro, Outro. Gestão and admins always see everything.
- Default matrix: the spec table. Comercial copies the Locação/Comercial column. Outro has only `agora`.
- The in-RM verdict is shown to whoever is separating (`canExp()`), whatever the matrix says.
- New global names must be re-exported: run `node scripts/legacy-names.mjs` after editing `app.js`.
- Onclick arguments always go through `jsv()`. Text always goes through `esc()`.

## Review Focus

- **Scanned unit differs from the auto-picked one.** An RM created from a reservation already holds auto-picked units (`exStart` around `app.js:1174`). Scanning another free unit of the same model must swap it into the first item of that model that has no `cf.p` yet. The old unit gets "Trocada na separação pela unidade <sn>" and is no longer busy. No extra item is created. (Task 5 test.)
- **Scanning a unit that is already on this RM.** It must not be red for "Outra RM", and it must not be added twice. It is confirmed in place. (Task 2 test and Task 5 test.)
- **Collective QR beyond the requested quantity.** Separating counts up `t.sep` up to `t.qty`. Only the excess raises `qty`, and only the excess is checked against the free stock in the period. (Task 2 test.)
- **Phone camera opening a label while logged out, or on another screen.** After login the record opens once; the hash is cleared so a reload does not reopen it. (Task 4 e2e.)
- **Non-admin saves company data while `qr_ver` exists.** The sync must not send `qr_ver` back and get refused. The adapter keeps the value round-tripping unchanged. (Task 1 test.)

---

### Task 1: `empresa.qr_ver` in the database and the store

**Files:**
- Create: `supabase/migrations/0012_qr.sql`
- Modify: `app/src/store/adaptadores.js:96-97` (read), `:181` (write)
- Test: `tests/sql/qr.test.js`, `tests/unit/store-adaptadores.test.js`

**Interfaces:**
- Produces: `S.co.qrv` — an object `{ [setor]: string[] of part keys } | null`, round-tripped as `empresa.qr_ver`.

- [ ] **Step 1: Write the failing tests**
  - `tests/sql/qr.test.js` (same harness as `seguranca.test.js`):
    - `admin grava qr_ver`: `update empresa set qr_ver='{"Locação":["agora"]}'` as admin returns 1 row, and `select qr_ver` equals `{Locação:['agora']}`;
    - `gestão não grava qr_ver`: the same update as a Gestão non-admin affects 0 rows.
  - `store-adaptadores.test.js` › `qr_ver vai e volta`: montar with `empresa:[{id:1,nome:'N',qr_ver:{Expedição:['agora','bo']}}]` gives `S.co.qrv` equal to that object. Extracting gives `L.empresa.qr_ver` with the same value. When there is no `qr_ver`, `S.co.qrv` is `null` and `L.empresa.qr_ver` is `null`.
- [ ] **Step 2: Run them and confirm they fail.** Run `npx vitest run tests/sql/qr.test.js tests/unit/store-adaptadores.test.js`. Expect failures: the column does not exist, and `qrv` is undefined.
- [ ] **Step 3: Implement the migration and the adapter.**
  - Migration: `alter table public.empresa add column if not exists qr_ver jsonb;`. Re-runnable, nothing else.
  - Adapter:
    - read: `qrv: c.qr_ver ?? null`;
    - write: `qr_ver: S.co.qrv ?? null`.
- [ ] **Step 4: Run all tests and confirm they pass.** Run `npx vitest run`. Expect all to pass. `trava-estoque` re-runs migrations, so check it too.
- [ ] **Step 5: Commit** with `feat(qr): coluna empresa.qr_ver para o quadro da ficha`.

### Task 2: `qr.js`, labels and verdict rules

**Files:**
- Create: `app/src/domain/qr.js`
- Test: `tests/unit/qr.test.js`

**Interfaces:**
- Consumes:
  - from `stock.js`: `use`, `findU`, `units`, `isMode`, `eqf`, `cancS`;
  - from `status.js`: `sem`, `busy`;
  - from `bo.js`: `bloqueado`;
  - from `dates.js`: `td`.
- Produces:
  - `linkQR(base: string, tipo: 'u'|'e', id: string) => string`.
  - `lerEtiqueta(txt: string) => {tipo:'u', u, eq} | {tipo:'e', eq: string} | null`:
    - accepts a full URL or a bare `#qr/...` hash;
    - accepts a bare unit id or a serial (case-insensitive);
    - `e` resolves by `EQ._id`, then by the decoded name.
  - `vereditoUnidade(uid: string, x: expedição) => { cor:'ok'|'wr'|'bad', checks: [{k, ok:'ok'|'wr'|'bad', txt}], acao: {tipo:'preencher'|'trocar'|'nesta'|'extra', tid?: number} }`. Check keys, in order: `bo`, `mt`, `conf`, `avaria`, `outraRM`, `periodo`, `nestaRM`.
  - `vereditoModelo(n: string, x, q: number) => { cor, checks, livre: number, sep: number, pedido: number, tid: number|null }`:
    - `sep` is the sum of `t.sep||0` over this RM's non-cancelled items of model `n`;
    - `pedido` is the sum of their `qty`.
  - `motivosAtencao(checks) => string`: the `txt` of the `wr` checks, joined by `'; '`.

- [ ] **Step 1: Write the failing tests** (`setToday('2026-12-09')`; use `mini()` with `S` overrides):
  - `lerEtiqueta`:
    - `'https://x/y/#qr/u/NM1'` → `{tipo:'u'}` for unit NM1;
    - `'#qr/e/<uuid>'` → model by `_id`;
    - `'#qr/e/Refletor%20X'` → model by name;
    - `'NM1'` → unit;
    - `'sn-77'` matches serial `'SN-77'`;
    - `'lixo'` and `'#qr/u/nao-existe'` → `null`.
  - `linkQR('https://a/b/', 'u', 'NM1')` returns `'https://a/b/#qr/u/NM1'`.
  - Unit verdict, one test per row of the spec table:
    - an open, not-released BO on the unit → `bad`, check `bo`;
    - a released BO (`lib:1`) → `wr`;
    - an open maintenance → `bad`;
    - a maintenance `Concluído` with `d_fim` 7 days ago → `wr`, but 8 days ago → `ok`;
    - `st:'quar'` → `bad`;
    - `st:'leve'` → `wr`;
    - busy in another active RM → `bad`, with `outraRM` naming that RM.
  - Same unit already in `x` → not `bad` for `outraRM`, and `acao.tipo=='nesta'`.
  - Model not in `x` and `use().free` in `x.sp..x.rp` is 0 → `periodo` `bad`. With free ≥1 → `nestaRM` `wr`, and `acao.tipo=='extra'`.
  - `x` has an item of the model with `unit:null` → `acao` `preencher` for that item.
  - `x` has an item of the model with another unit and no `cf.p` → `acao` `trocar`.
  - All clear and the model is in `x` → `cor=='ok'`, and every check is `ok`.
  - Model verdict:
    - `x` with item `{eq:'X', qty:4, sep:3}` and `q:1` → `ok`, `sep:3`, `pedido:4`;
    - `q:3` with `use().free` 1 → excess 2 > 1, so `bad`;
    - a model not in `x` → `wr` (`nestaRM`).
- [ ] **Step 2: Run the tests and confirm they fail.** Run `npx vitest run tests/unit/qr.test.js`. Expect "Failed to resolve import".
- [ ] **Step 3: Implement it in `qr.js`.**
  - `periodo` for a unit is `bad` only when `acao.tipo=='extra'` and `use(eq, x.sp||td(), x.rp||x.sp||td()).free < 1`.
  - For a model, red when `max(0, sep+q-pedido) > free`.
  - `outraRM` uses `busy(uid)` and ignores `x` itself.
  - `bo` and `mt` read `S.bo` and `S.mt` directly, not `sem()`: `sem()` cannot tell "released BO" from an open one.
- [ ] **Step 4: Run the tests and confirm they pass.** Same command. Expect PASS.
- [ ] **Step 5: Commit** with `feat(qr): leitura da etiqueta e veredito da separação`.

### Task 3: `qr.js`, the record (ficha) and the matrix

**Files:**
- Modify: `app/src/domain/qr.js`
- Test: `tests/unit/qr.test.js`

**Interfaces:**
- Produces:
  - `PARTES = [['agora','Situação agora'], ['res','Reservas e pré-reservas'], ['orc','Orçamentos'], ['mt','Manutenções'], ['bo','Ocorrências (BO)'], ['it','Itinerários'], ['ind','Indicadores']]`.
  - `SETORES_QR = ['Locação','Comercial','Expedição','Estoque','Manutenção','Compras','Diretoria','Financeiro','Outro']`.
  - `QR_PADRAO` (the default matrix).
  - `partesVisiveis(U, qrv) => Set<string>`:
    - admin or Gestão → all parts;
    - otherwise `(qrv && qrv[U.f]) || QR_PADRAO[U.f] || ['agora']`, always including `agora`.
  - `situacaoAgora(alvo) => {cor, txt, onde}`. `alvo` is `{tipo:'u', u, eq} | {tipo:'e', eq}`.
    - `cor`/`txt` use the same rules as the verdict, without the RM checks.
    - `onde` is one of: "No depósito", "Na RM <rm>", "Em manutenção", "Em BO", "Aguardando conferência".
  - `ficha(alvo, partes: Set) => { topo: situacaoAgora, cartoes: [{k, titulo, n, ultimo, cor:'n'|'wr'|'bad', itens: [{t, s, d}]}] }`.
    - Only cards whose key is in `partes`.
    - `agora` has no card; it is the top.
    - Card titles and keys:
      - "Próximas reservas" (`res+`), "Reservas passadas" (`res-`), both under part `res`;
      - "Orçamentos" (`orc`);
      - "Manutenções" (`mt`);
      - "Ocorrências (BO)" (`bo`);
      - "Itinerários" (`it`);
      - "Indicadores" (`ind`).

- [ ] **Step 1: Write the failing tests:**
  - `partesVisiveis`:
    - Gestão sees all 7 parts;
    - Expedição with `qrv=null` sees `agora,res,mt,bo,it`;
    - Financeiro sees `agora,orc,ind`;
    - Outro sees `agora` only;
    - Expedição with `qrv={Expedição:['bo']}` sees `agora,bo`.
  - Ficha, for a unit `NM1` of `X`:
    - reservations: future RESERVADO and PRÉ-RESERVA of `X` → `res+` `n:2`, with item `s` containing "do modelo";
    - an ENCERRADA expedição whose item has `unit:'NM1'` → `res-` `n:1`;
    - quotes: an `orc` with `items:[{q:2,d:'X'}]` counts, while `{d:'X '}` and `{d:'x'}` do not (exact name);
    - maintenance:
      - two maintenances on `NM1` → `mt` `n:2`, `cor:'wr'` when one is open;
      - `ultimo` is the newest by `ent`;
    - BO: an open BO on `NM1` → `bo` `cor:'bad'`;
    - itineraries: each RM where NM1 left gives an entry `{t:'RM <rm> · <job>', s:'Saída <sp> · Retorno <rp>' + local, d: ret_by/dev_by}`;
    - indicators, for the year 2026: `saídas` = the number of RMs of the year where it left; `% alugado` = days out in the year ÷ days elapsed, rounded; `dias em manutenção` = the sum of `ent..d_fim` (or until today if open) in the year.
  - Ficha for model `X`: `res-` lists past reservations of the model, and BO/maintenance count every record of the model.
  - With `partes = {agora,bo}`, only the `bo` card comes back.
- [ ] **Step 2: Run the tests and confirm they fail.** Run `npx vitest run tests/unit/qr.test.js`. Expect FAIL.
- [ ] **Step 3: Implement it in `qr.js`.**
  - Dates come from `td()`.
  - Lists are newest first.
  - `ultimo` is the first item's `t`, or `'Nada registrado'`.
- [ ] **Step 4: Run the tests and confirm they pass.** Expect PASS.
- [ ] **Step 5: Commit** with `feat(qr): ficha por assunto e quadro de visibilidade`.

### Task 4: labels, reading and opening by the phone camera

**Files:**
- Modify: `app/src/legacy/app.js`. Append the block `/* ===== QR do equipamento (2026-12-09) ===== */` before `(function(){const __N=`. In that block, override `qrDlg`, `scanGo` and `eqExtra`, and wrap `start`.
- Test: `tests/servidor-e2e/qr.spec.js` (helpers copied from `campanha-fluxos.spec.js`: `abrir`, `entrar`, `sql`, `d`, `sincronizado`)

**Interfaces:**
- Consumes: `linkQR`, `lerEtiqueta`, `ficha` (Task 3), and `fichaDlg(alvo)` from Task 6. Until then, Task 4 uses a stub that calls `unitDlg`; Task 6 replaces it.
- Produces:
  - `qrDlg(uid)` (unit) and `qrEqDlg(i)` (model, by index in `EQ`);
  - `abrirQR(txt)`, the single entry point for any scanned or opened content.

- [ ] **Step 1: Write the failing e2e tests:**
  - `etiqueta da unidade guarda o link`: open `qrDlg` for a unit. `#dlg` shows the text `#qr/u/<id>`. The label prints the link in small type under the code.
  - `equipamento por quantidade tem "QR do modelo"`: in a qty-mode `eqDlg`, the button exists, and its dialog shows `#qr/e/<uuid>`.
  - `abrir link sem login`:
    - `page.goto('/#qr/u/<id>')`, then log in as `expedicao`;
    - the record dialog opens with the equipment name;
    - `location.hash` is `''` afterwards.
  - `formato antigo continua valendo`: `scanGo('<unit id>')` and `scanGo('<serial>')` both open the record.
  - `etiqueta desconhecida`: `abrirQR('lixo')` gives the notice "Etiqueta não reconhecida".
- [ ] **Step 2: Run them and confirm they fail.** Run `npx playwright test -c playwright.servidor.config.js tests/servidor-e2e/qr.spec.js`. Expect FAIL.
- [ ] **Step 3: Implement.**
  - `qrDlg` and `qrEqDlg` encode `linkQR(location.origin+location.pathname, …)`.
  - `scanGo(c)`:
    - stop the camera, then call `abrirQR(c)`;
    - inside an RM in `SEPARACAO`/`CONFERINDO_SAIDA` with `cur.scanEx` and `canExp()`, go to `vereditoDlg` (Task 5); otherwise go to `fichaDlg`.
  - Wrap `start` to read `location.hash` once data is loaded. If it starts with `#qr/`, run `history.replaceState(null,'',location.pathname)` and then `abrirQR(hash)`.
  - Add a `hashchange` listener that does the same when `U` is set.
- [ ] **Step 4: Run the tests and confirm they pass.** Same command. Expect PASS.
- [ ] **Step 5: Commit** with `feat(qr): etiqueta com link, leitor aceita formato antigo e abre pela câmera do celular`.

### Task 5: verdict screen in the expedição, separating with conference and accessories

**Files:**
- Modify: `app/src/legacy/app.js` (same QR block)
- Test: `tests/servidor-e2e/qr.spec.js`

**Interfaces:**
- Consumes: `vereditoUnidade`, `vereditoModelo`, `motivosAtencao` (Task 2); `lnApply`, `putL`, `getL`, `accDlg`, `xlog`, `uev`, `ev`, `postSys`, `scanDlg`.
- Produces:
  - `vereditoDlg(alvo)`;
  - `qrSeparar(uid|null, n, q, forcado: string|null)`;
  - `qrForcar()`, `qrPedir()`;
  - `accDlg(tid, umAUm: boolean)`: the existing function gains this second argument and, when it is true, hides "Confirmar todos".

- [ ] **Step 1: Write the failing e2e tests.** Log in as `expedicao` on an RM in SEPARACAO built with `ins('servidor', …)`, as in `campanha-dados.spec.js`.
  - `verde separa e confere`:
    - a free unit of a model in the RM;
    - `vereditoDlg` shows the strip "Pode sair", with all checks ✓;
    - click "Separar";
    - check in the database: the item has `unidade_id` = scanned id, and the `exp_linhas` row for the item in phase `p` has `status='conf'`;
    - the camera dialog reopens (`#sv` is visible).
  - `troca a unidade escolhida automaticamente`: the RM was created from a reservation with auto-picked unit A, and you scan free unit B → the item now has B, and A is not busy (`busy(A)` is `undefined`).
  - `amarelo pede Confirmo e anota`:
    - a unit with `st:'leve'`;
    - the button reads "Confirmo, separar";
    - after clicking, the line has `o` = "separada com atenção: Avaria leve conhecida".
  - `vermelho trava para a Expedição`:
    - a unit with an open BO;
    - no button "Separar" or "Confirmo";
    - the button "Pedir liberação à Gestão" exists, and clicking it inserts a `mensagens` row for `setor_destino='Gestão'` whose text names the RM and the piece.
  - `Gestão força com motivo`:
    - same red unit, logged in as `gestao`;
    - "Forçar com motivo" with an empty reason is refused with a notice;
    - with the reason "cliente aceitou", the item enters the RM;
    - the unit history has "Liberação forçada por <nome>: cliente aceitou", and a `Gestão` message exists.
  - `acessórios um a um`:
    - a model with a kit;
    - after "Separar", the dialog `.accp` opens without "Confirmar todos" and shows "0 de N decididos";
    - confirming one accessory shows "1 de N".
  - `modelo: conta separados e só o excedente vira quantidade`:
    - item `{qty:4}`;
    - scan the model QR with q=3 → `sep:3`, `qty` 4, line not confirmed;
    - q=2 → `sep:5`, `qty:5`, line confirmed.
- [ ] **Step 2: Run them and confirm they fail.** Expect FAIL.
- [ ] **Step 3: Implement.**
  - Layout follows spec model C:
    - coloured strip: `ok` "Pode sair", `wr` "Atenção", `bad` "Não pode sair", with name, serial and RM;
    - one row per check: ✓/!/✕, and the reason line when not `ok`;
    - a big footer button.
  - Separating:
    - for a unit, `acao` decides between filling the item, swapping it, confirming it in place, or pushing a new item `{id:Date.now(), eq, qty:1, unit, es:'', er:'', os_o:'', or_o:''}`;
    - for a model, add `q` to `t.sep`, and raise `qty` by the excess (create the item when there is none);
    - confirm the main line in phase `'p'` with `lnApply(x,t,'m','p',{st:'conf', by:me(), ts:Date.now(), o: yellow ? 'separada com atenção: '+motivos : (forced ? 'Liberação forçada por '+me()+': '+motivo : '')})`.
    - For a model, confirm only when `sep>=qty`.
  - Logs:
    - `uev` on the unit;
    - `xlog` on the RM;
    - forcing also calls `postSys('Gestão', 'Liberação forçada por …: <motivo> · RM <rm> · <eq> <sn>')`;
    - `qrPedir` calls `postSys('Gestão', 'Pedido de liberação · RM <rm> · <eq> <sn> · código <unit id> · <motivos vermelhos>')`.
  - Gestão far from the warehouse: on its own device it opens the RM, taps "Escanear QR" and types the code from the message into the existing manual field. That reaches the same verdict and "Forçar com motivo"; nothing more is needed.
  - Afterwards:
    - if the model has a kit, `accDlg(tid, true)`, then the camera reopens when that dialog closes;
    - otherwise `scanDlg(1)` right away.
- [ ] **Step 4: Run the tests and confirm they pass.** Expect PASS. Then run `npx playwright test -c playwright.servidor.config.js tests/servidor-e2e/campanha-fluxos.spec.js -g "2\."` to make sure the expedição flow still passes.
- [ ] **Step 5: Commit** with `feat(qr): veredito da separação com trava, forçar pela Gestão e acessórios um a um`.

### Task 6: record screen and the "Ficha do QR" matrix in Administração

**Files:**
- Modify: `app/src/legacy/app.js` (same QR block: `fichaDlg`, `fichaLista`, and a wrapper on `admView`)
- Modify: `app/src/styles.css` (only what the existing classes lack: `.qrf` card row with the number on the right)
- Test: `tests/servidor-e2e/qr.spec.js`

**Interfaces:**
- Consumes: `ficha`, `partesVisiveis`, `PARTES`, `SETORES_QR`, `QR_PADRAO` (Task 3), and `S.co.qrv` (Task 1).
- Produces:
  - `fichaDlg(alvo)`, replacing the Task 4 stub;
  - `fichaLista(k)`;
  - `qrVerSet(setor, parte, on)`, admin only.

- [ ] **Step 1: Write the failing e2e tests:**
  - `ficha por setor`:
    - as `compras`, scanning a unit shows exactly the cards Manutenções and Ocorrências (BO) (there is no Financeiro test login);
    - as `expedicao`, the cards are Próximas reservas, Reservas passadas, Manutenções, Ocorrências (BO), Itinerários;
    - as `gestao`, all of them.
  - `tocar no cartão abre a lista`: as `gestao` with an open BO on the unit, the BO card is red with `1`, and clicking it shows the BO description.
  - `quadro só para admin`:
    - as `admin`, in `go('adm')`, the card "Ficha do QR" has 7×9 checkboxes;
    - unchecking Expedição × Ocorrências saves, and `select qr_ver from empresa` has `Expedição` without `bo`;
    - after re-entering as `expedicao`, the BO card is gone;
    - as `gestao` (non-admin), the card "Ficha do QR" is not shown.
  - `sem erros`: the existing test "7. todas as telas" still passes, and the collected page errors are `[]`.
- [ ] **Step 2: Run them and confirm they fail.** Expect FAIL.
- [ ] **Step 3: Implement.**
  - Spec model C:
    - top: the status pill (`chip ok/wr/bad`), the name with `nm()`, serial or patrimony, and `onde`;
    - one-line cards: title on the left, `ultimo` below it, the number on the right coloured by `cor`;
    - tapping a card shows its `itens` with a "Voltar" button.
  - The footer keeps the existing unit actions (QR, Abrir ocorrência, Confirmar conferência, avaria leve, Salvar série), so `unitDlg` is still reachable from "Detalhes da unidade".
  - The matrix starts from `S.co.qrv || QR_PADRAO`, and each change writes the full object to `S.co.qrv`, then calls `save()`.
- [ ] **Step 4: Run the tests and confirm they pass.** Expect PASS.
- [ ] **Step 5: Commit** with `feat(qr): ficha por assunto e quadro "Ficha do QR" na Administração`.

### Task 7: help text, bridge and the full test run

**Files:**
- Modify: `app/src/legacy/app.js`. Update the `HELP` entry `unidades`: unit QR and model QR, scanning during separation, colours, forcing, and the matrix. The text is in Portuguese, using the same tone as the neighbouring entries.
- Run: `node scripts/legacy-names.mjs`

- [ ] **Step 1: Regenerate the bridge** with `node scripts/legacy-names.mjs`. Expect `tests/unit/legacy-bridge.test.js` to pass.
- [ ] **Step 2: Run the full suites.**
  - `npx vitest run`: all pass.
  - `npx playwright test -c playwright.servidor.config.js`: all pass, including the 37 campaign tests.
- [ ] **Step 3: Commit** with `docs(qr): ajuda atualizada e ponte do legado`.

## Owner hand-off (after Task 7)

Run `0011_permissoes.sql`, then `0012_qr.sql`, in the Supabase SQL Editor before publishing. Check with:
- `select column_name from information_schema.columns where table_name='empresa' and column_name='qr_ver'`;
- the 0011 check already agreed.

Labels are printed only after publishing, because the link must point to the live site.
