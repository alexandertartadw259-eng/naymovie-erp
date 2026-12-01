# Etapa 1 — Estrutura do projeto: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformar o protótipo `expedicao-app.html` num projeto Vite com módulos ES, sem dados embutidos, que abre e funciona igual ao protótipo usando dados locais de desenvolvimento.

**Architecture:** JS puro em módulos (`app/src`), regras de negócio em funções puras testáveis (`app/src/domain`), estado compartilhado num único objeto `st` (`app/src/state.js`). Os handlers chamados por `onclick="..."` no HTML gerado continuam globais (expostos em `window`). Os dados vêm de `scripts/import/out/data.json` (gitignored), servido só no `vite dev`. Nesta etapa não há Supabase: `save()` grava em localStorage, o login é um seletor de perfil de desenvolvimento.

**Tech Stack:** Node 26, Vite, Vitest, Playwright (@playwright/test, Chromium), pdf-lib, qrcode-generator, jsqr, xlsx (tarball oficial SheetJS 0.20.3).

**Spec:** `docs/superpowers/specs/2026-12-01-migracao-supabase-design.md`

## Global Constraints
- Visual e comportamento idênticos ao protótipo v11. CSS copiado sem alteração de valores.
- Nenhum dado da planilha (clientes, jobs, nomes, equipamentos) em arquivo versionado nem no `dist/`.
- O protótipo original fica em `referencia/expedicao-app.html` (gitignored) e não é alterado.
- Overrides v4…v11 consolidados: cada função existe uma única vez, na versão final (a última reatribuição no protótipo).
- `claude.use(...)` não existe mais; download de arquivos via `app/src/ui/download.js`.
- Bibliotecas por npm, nunca por CDN em tempo de execução. Fonte Plus Jakarta Sans pode seguir do Google Fonts nesta etapa.
- Textos da interface em português, como no protótipo.
- Commits pequenos, um por tarefa no mínimo.

## Review Focus
1. Botão cujo `onclick` chama uma função que nenhum módulo expôs em `window` → o clique não faz nada. Teste: varredura de handlers (Task 7).
2. Consolidação errada dos overrides muda a contagem de estoque → disponibilidade diferente do protótipo. Teste: paridade de `use()` (Task 4).
3. Dados de clientes vazando para o build → teste de `dist/` (Task 8).
4. Celular (≤ 820 px): menu vira gaveta e abre/fecha → projeto Playwright mobile (Task 5).
5. Erro de JavaScript ao abrir alguma aba → smoke sem `pageerror` em todas as views (Tasks 5 e 7).

---

### Task 1: Repositório e esqueleto Vite

**Files:**
- Create: `package.json`, `vite.config.js`, `.gitignore`, `README.md`, `app/index.html` (temporário: só `<main id="v">ok</main>`), `app/src/main.js` (vazio)
- Copy: prototype → `referencia/expedicao-app.html`

- [ ] **Step 1:** `git init`, criar `.gitignore` com: `node_modules/`, `dist/`, `referencia/`, `scripts/import/out/`, `.env*`, `test-results/`, `playwright-report/`.
- [ ] **Step 2:** `package.json` com scripts `dev` (vite), `build` (vite build), `test` (vitest run), `e2e` (playwright test), `extract` (node scripts/import/extract-prototype.mjs). Dependências: `pdf-lib`, `qrcode-generator`, `jsqr`, `xlsx` (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`); dev: `vite`, `vitest`, `@playwright/test`. Rodar `npm install` e `npx playwright install chromium`.
- [ ] **Step 3:** `vite.config.js`: `root: 'app'`, `base: './'`, `build.outDir: '../dist'`, `publicDir: command === 'serve' ? '../scripts/import/out' : false`.
- [ ] **Step 4:** Verificar: `npm run build` termina sem erro e gera `dist/index.html`.
- [ ] **Step 5:** Commit `chore: esqueleto Vite do ERP`.

### Task 2: Extração dos dados do protótipo

**Files:**
- Create: `scripts/import/extract-prototype.mjs`
- Test: `tests/unit/extract.test.js`

**Interfaces:**
- Produces: `extractData(html: string) => DATA` (objeto com `eq, ppl, ex, mt, res, bo, ind, spec, chk, kit, canc, unm`); CLI grava `scripts/import/out/data.json`.

- [ ] **Step 1: Teste**
```js
test('extrai DATA completo do protótipo', () => {
  const D = extractData(readFileSync('referencia/expedicao-app.html','utf8'));
  expect(D.eq).toHaveLength(728); expect(D.res).toHaveLength(1062);
  expect(D.bo).toHaveLength(45); expect(Object.keys(D.kit)).toHaveLength(72);
  expect(Object.keys(D.unm)).toHaveLength(44); expect(D.canc).toHaveLength(133);
  expect(D.ppl).toHaveLength(17);
});
```
- [ ] **Step 2:** Rodar `npx vitest run tests/unit/extract.test.js` → FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar: JSON entre `const DATA=` e `;\nObject.assign(DATA,`, mais `Object.assign` com o JSON entre `Object.assign(DATA,` e `);\nconst $=`. CLI: lê o caminho do argv (padrão `referencia/expedicao-app.html`).
- [ ] **Step 4:** Teste PASS; `npm run extract` cria `scripts/import/out/data.json`.
- [ ] **Step 5:** Commit `feat: extração dos dados do protótipo para desenvolvimento`.

### Task 3: Regras de domínio em funções puras

**Files:**
- Create: `app/src/state.js`, `app/src/domain/{text,dates,stock,status,urgency,catalog-rules}.js`
- Test: `tests/unit/domain.test.js`, `tests/fixtures/mini.js`

**Interfaces:**
- `state.js`: `export const st = { DATA:null, EQ:[], RES:[], S:null, U:null, USERS:[], M:[], P:[], EI:{}, view:'dash', cx:null, SQ:{} }` e `export function loadCatalog(DATA)` (preenche `DATA`, `EQ` com `t='Sem tipo'` quando vazio/`'nan'`, `RES` mapeado `{s,rm,job,v,eq,q,c,d}`) e `export function fix(S)` (todos os defaults de `fix()` v1–v10: `res,ind,spec,chk,mode,units,bo,po,arch,dem,kitx,kmap,rx,orc,co,fk`).
- `text.js`: `nz, subseq, fz, smart, esc`.
- `dates.js`: `setToday(iso|null)`, `td()`, `fd, isoD, dias, addDays, d8, dmm, hm`, `DAY`.
- `stock.js`: `eqf, ovl, isExt, rk, RESA, kitOf, isMode, units, findU, quar, cancS, use(n,a,b), where(n), preInfo(n), exByKey(k)` — versão final do v10 (`use` considera `rk`, expedições vinculadas, `ret` parcial e não conta a RM duas vezes).
- `status.js`: `late, rmStatEx, rmStat, sem, busy`.
- `urgency.js`: `urg, poOpen, poSla, unseenPO, SLA, UR, URC`.
- `catalog-rules.js`: `catOf, docNo, CATS`.
- Todas leem `st` importado; nenhuma toca DOM.

- [ ] **Step 1: Testes** (fixture com 1 equipamento `X` qtd 10, `setToday('2026-12-01')`):
  - `pré-reserva não desconta`: reserva `PRÉ-RESERVA` q=3 → `use('X',a,b).free === 10`, `.sf === 3`.
  - `reservado desconta`: `RESERVADO` q=4 → `free === 6`.
  - `terceiro e cancelado não contam`: item `o:'TERCEIRO'` q=5 e reserva `CANCELADO` q=2 → `free === 10`.
  - `expedição vinculada não duplica`: reserva q=4 + expedição `rk` igual com item q=4 → `free === 6`.
  - `retorno parcial libera`: item q=4, `ret:3` → `free === 9`.
  - `manutenção e indisponível ocupam`: mt q=1 aberta + ind q=1 → `free === 8`; mt `Concluído` não conta.
  - `rmStat sem expedição`: `RESERVADO` → `'Aguardando saída'`; `PRÉ-RESERVA` → `'Pré-reserva'`.
  - `poSla`: pedido `Normal` há 6 dias com equipamento sem histórico → `st === 'bad'`; `Baixa` há 6 dias → `'ok'`.
  - `fz`: `fz('aputre 600','APUTURE LS 600C PRO') >= 0`; `fz('xyz','APUTURE') === -1`.
  - `docNo({num:12479,rev:'A'}) === '012479/A'`.
- [ ] **Step 2:** `npx vitest run tests/unit/domain.test.js` → FAIL.
- [ ] **Step 3:** Mover o código do protótipo para os módulos, trocando referências globais por `st.*`. `td()` retorna `setToday` quando definido.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: regras de domínio em módulos testáveis`.

### Task 4: Paridade com o protótipo

**Files:**
- Test: `tests/e2e/parity.spec.js`

**Interfaces:** Consumes `use`, `loadCatalog`, `fix` (Task 3), `data.json` (Task 2).

- [ ] **Step 1: Teste** — abre `referencia/expedicao-app.html` via `file://` com localStorage limpo; para os períodos `['2026-12-01','2026-12-01']`, `['2026-12-04','2026-12-15']`, `['2027-01-04','2027-03-09']` avalia na página `EQ.map(e=>{const u=use(e.n,a,b);return [u.free,u.h,u.sf,u.man,u.ind]})`; no Node, monta `st` com o mesmo `data.json` (`S={ex:DATA.ex, mt:DATA.mt, ind:DATA.ind, ...defaults}`) e compara arrays com `toEqual`.
- [ ] **Step 2:** Rodar `npx playwright test tests/e2e/parity.spec.js` → deve PASS se a Task 3 está correta; qualquer diferença é bug de consolidação (corrigir em `stock.js`, não no teste).
- [ ] **Step 3:** Commit `test: paridade do motor de estoque com o protótipo`.

### Task 5: Casca do app (layout, menu, login de desenvolvimento)

**Files:**
- Create: `app/index.html` (estrutura `.app/aside#nav/#top/main#v/#lg/#bd/#fab/dialog#dlg/#toast` do protótipo), `app/src/styles.css` (CSS integral), `app/src/ui/{dom,icons,a11y,download}.js`, `app/src/shell.js`, `app/src/auth-dev.js`, `app/src/data/dev-loader.js`, `app/src/persist-local.js`, `app/src/main.js`
- Test: `tests/e2e/shell.spec.js`, `playwright.config.js`

**Interfaces:**
- `ui/dom.js`: `$, dlg(html), close_(), say(msg), harmonize, linkLabels`; `ui/icons.js`: `IC, ic(k)`; `ui/a11y.js`: `A11, a11Apply, a11Set`; `ui/download.js`: `saveFile(name:string, data:BlobPart, mime:string): void`.
- `shell.js`: `NAV, TABS, allow(id), homeOf(), render(), go(v), openEx(id), menuT(), theme(), navGroups()`; views registram-se com `registerView(id, fn)`.
- `auth-dev.js`: tela `#lg` com seletor dos perfis de teste (um por setor + admin) → define `st.U = {u,n,f,admin,tabs:null,must:false}`; `logout()`.
- `persist-local.js`: `save()` (grava `st.S` em `localStorage['nm-dev']`), `load()`.
- `dev-loader.js`: `fetch('./data.json')` → `loadCatalog`; sem o arquivo, mostra aviso "rode npm run extract".
- Regra: cada módulo com handlers usados em `onclick` faz `Object.assign(window, {...})` dos seus handlers.

- [ ] **Step 1: Testes** (`playwright.config.js` com `webServer: npm run dev`, projetos `desktop` 1280×800 e `mobile` Pixel 7):
  - `entra como admin e vê o Painel`: escolhe "Administrador (Gestão)" → `h1` = `Painel`, menu tem 11 itens.
  - `setor Locação não vê Painel`: entra como Locação → primeira view ≠ `dash`, item Painel ausente.
  - `mobile: gaveta abre e fecha` (projeto mobile): botão Menu → `body.open`; clique em `#bd` → fecha.
  - `tema alterna`: botão de tema muda `html[data-theme]`.
  - Em todos: nenhum evento `pageerror`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementar. A view `dash` entra nesta tarefa (é a primeira tela).
- [ ] **Step 4:** PASS nos dois projetos.
- [ ] **Step 5:** Commit `feat: casca do app com menu, tema e login de desenvolvimento`.

### Task 6: Telas de planejamento (Calendário, Disponibilidade, Reservas, Orçamentos/PDF, Equipamentos, Relatório)

**Files:**
- Create: `app/src/views/{cal,av,res,orc,eq,rep}.js`, `app/src/pdf/rm.js`, `app/src/pdf/logos.js` (LOGO1/LOGO2 base64 do protótipo), `app/src/ui/picker.js` (`epAttach`, `upSel`, `eqOpts`), `app/src/ui/qr.js` (`qrDlg`, `scanDlg`, `scanGo`, `printLbl`)
- Test: `tests/e2e/planejamento.spec.js`

**Interfaces:**
- `pdf/rm.js`: `rmPdf(orc): Promise<Uint8Array>` (layout idêntico ao do protótipo, pdf-lib via import).
- `views/orc.js`: `orcPdf()` usa `saveFile('RM-'+docNo(o).replace('/','-')+'.pdf', bytes, 'application/pdf')`.
- Backup/arquivamento (`bkGen`) usa `xlsx` via import e `saveFile`.

- [ ] **Step 1: Testes** (como admin):
  - `reserva desconta na disponibilidade`: em Disponibilidade, período 2027-02-01→2027-02-03, ler livres de `SKYPANEL S60-C`; criar reserva RESERVADO q=2 do mesmo item e período; livres diminuem 2.
  - `pré-reserva não desconta e mostra chip`: criar PRÉ-RESERVA q=1 → livres iguais; em Equipamentos a linha mostra `Pré-reserva 1`.
  - `PDF da RM baixa`: nova RM nº 123, cliente "Teste", 1 item → evento `download` com nome `RM-000123-A.pdf` e tamanho > 10 KB.
  - `busca tolerante`: em Equipamentos digitar `aputre 600` → primeira linha contém `APUTURE LS 600`.
  - `calendário semana/mês` alterna sem `pageerror`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Mover as views e o PDF do protótipo (versões finais). Logos: copiar as constantes base64.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: telas de planejamento e PDF da RM`.

### Task 7: Telas de operação (Expedição, Manutenção/BO/Indisponíveis, Compras, Chat, Administração, Ajuda)

**Files:**
- Create: `app/src/views/{exp,exd,conf,itinerary,mt,bo,ind,po,chat,adm}.js`, `app/src/ui/help.js` (HELP, assistente arrastável), `app/src/ui/fab.js`
- Test: `tests/e2e/operacao.spec.js`, `tests/e2e/handlers.spec.js`

**Interfaces:**
- Consumes tudo das Tasks 3, 5, 6. `views/adm.js` nesta etapa lista os perfis de teste (gestão real de usuários vem na etapa 3).
- Chat local: `st.M` em memória; `postSys/postKey` com dedup por `key`.

- [ ] **Step 1: Testes**
  - `RM ida e volta`: como Expedição, Nova expedição → Saída → escolher uma reserva RESERVADO → confirmar todos os pendentes → avançar → informar retirada → Em campo → retorno (quem devolveu) → cancelar 1 acessório como Faltante → Registrar retorno → Encerrar com pendências → faixa `Devolvida com pendências`; aba Ocorrências mostra o BO.
  - `Locação não avança expedição`: como Locação, botão Avançar → toast contendo `Só o setor Expedição`.
  - `chat por setor`: como Manutenção enviar "teste" para Compras; como Locação, aba/fab não mostra "teste"; como admin, aba Tudo mostra.
  - `alerta de compra`: pedido Normal com data de 6 dias atrás → como Compras, banner `atraso(s) de compra sem visualização`; Visualizado → banner some.
  - `handlers`: para cada view permitida ao admin, coletar nomes chamados em atributos `onclick/onchange/oninput` (regex `^\s*(?:event\.\w+\(\);)?\s*(\w+)\(`) e afirmar `typeof window[nome] === 'function'`.
  - Nenhum `pageerror` em nenhuma view.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Mover as views (versões finais v10/v11: `exDlg` a partir de reserva, `exClose`, `retRegister`, `fkDlg`, `idCard`, `poSeenDlg` com parecer, chat por setor com `PAIR:`).
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: telas de operação`.

### Task 8: Build limpo e verificação final da etapa

**Files:**
- Test: `tests/unit/dist-clean.test.js`
- Modify: `README.md` (como rodar: `npm install`, `npm run extract`, `npm run dev`, testes)

- [ ] **Step 1: Teste** — após `npm run build`, nenhum arquivo em `dist/` contém nomes de jobs, pessoas ou equipamentos lidos do `data.json` local (nunca escritos no código), nem o próprio `data.json`.
- [ ] **Step 2:** `npm run build && npx vitest run tests/unit/dist-clean.test.js` → PASS (se falhar, achar o import que puxou dados).
- [ ] **Step 3:** Rodar tudo: `npm test` e `npm run e2e` → verdes.
- [ ] **Step 4:** Commit `chore: build sem dados e instruções`.
- [ ] **Step 5:** Validação com o dono: `npm run dev`, abrir lado a lado com o protótipo, percorrer as abas com 2–3 perfis.
