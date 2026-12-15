# Conflitos em Equipamentos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aba "Conflitos" em Equipamentos que lista, por gravidade, os conflitos de reservas/estoque calculados na hora, mais um "!" no modelo com conflito.

**Architecture:** Função pura `conflitos()` em `app/src/domain/conflitos.js` (lê `st` via RESA/use, como stock.js), testada em vitest com a fixture `mini`. A camada de telas (`app/src/legacy/app.js`) importa a função e acrescenta, no padrão de embrulho do arquivo, as abas Modelos | Conflitos, o chip na lista e a linha na ficha.

**Tech Stack:** JS módulos (Vite), vitest, Playwright (suite dev, `npx playwright test`).

**Spec:** docs/superpowers/specs/2026-12-15-conflitos-design.md

## Global Constraints

- Só mostra: nenhum botão altera dados (correções ficam no Editar reserva).
- Reservas CANCELADO e DEVOLVIDO nunca geram conflito; origem TERCEIRO/PARCEIRO só entra em "Linha duplicada" e "Período suspeito".
- Janela de sobre-reserva: hoje até hoje+120 dias; período suspeito: mais de 120 dias.
- Textos em português simples, como o resto do app; tudo que vem de dados passa por `esc()`/`jsv()`.
- Todo nome novo de nível superior em app.js entra na lista `__N` no fim do arquivo (teste legacy-bridge confere).

## Review Focus

- Reserva sem `c` ou `d` (dado da planilha): não pode quebrar o cálculo; vira "Período suspeito" e fica fora da sobre-reserva — teste em Task 1.
- RM com expedição ativa: a expedição manda (como em `use()`); reserva ALUGADO vencida com expedição EM_CAMPO não aparece duas vezes — teste em Task 1.
- 731 modelos × ~1100 reservas: abrir a aba e desenhar a lista com o "!" não pode travar — teste de tempo em Task 1 (< 300 ms com 700 modelos e 1500 linhas sintéticas).
- Nome de equipamento/job com `<` ou aspas: aparece como texto — teste e2e em Task 2.
- Modelo cadastrado com 0 unidades e reservado: aparece em "Reservado acima do estoque" — teste em Task 1.

---

### Task 1: Motor de conflitos

**Files:**
- Create: `app/src/domain/conflitos.js`
- Test: `tests/unit/conflitos.test.js`

**Interfaces:**
- Consumes: `RESA, use, isExt, rk, ovl, eqf` de `domain/stock.js`; `td, addDays, dias` de `domain/dates.js`; `st` de `state.js`.
- Produces:
  - `TIPOS_CONFLITO`: array de `{ k, t, nivel }` na ordem da tela, com `k` ∈ `'acima' | 'vencida' | 'saida' | 'cadastro' | 'periodo' | 'pre' | 'duplicada'`, `t` = título da spec, `nivel` ∈ `'critico' | 'atencao' | 'aviso'`.
  - `conflitos(hoje = td()) → Array<{ k, nivel, eq?: string, rm: string, job: string, c: string, d: string, chave?: string, q?: number, motivo: string }>` — `chave` = `rk(reserva)` para tipos de reserva (abre a reserva); `eq` para tipos de modelo (abre a ficha).
  - `conflitosDoEquip(n: string, lista?) → Array` (mesmo formato) — os que citam o modelo `n` (por `eq` ou por item da RM).

Regras (cópia da spec):
- `acima` (critico): por modelo cadastrado com reserva própria ativa; dias testados = hoje + cada `c` de reserva/expedição do modelo entre hoje e hoje+120; se `use(n,dia,dia).free < 0`, uma linha com o pior dia: `motivo` = `"Existem Q, há H reservados em DD/MM (RMs a, b)"`, e quando `man+ind > 0` acrescenta `" · N em manutenção/indisponível"`.
- `vencida` (critico): uma linha por RM — reserva ALUGADO com `d < hoje` sem expedição ativa ligada (`rk`), ou expedição EM_CAMPO/CONFERINDO_RETORNO com `rp < hoje`. `motivo` = `"Devolução era DD/MM (N dias). O sistema já conta como livre."`
- `saida` (atencao): uma linha por RM — RESERVADO com `c < hoje` e sem expedição ligada em EM_CAMPO/CONFERINDO_RETORNO/ENCERRADA. `motivo` = `"Saída era DD/MM e a reserva continua RESERVADO."`
- `cadastro` (atencao): uma linha por (RM, equipamento) próprio que não existe em `st.EQ`. `motivo` = `"Nome não existe no cadastro: não desconta estoque."`
- `periodo` (aviso): uma linha por RM com data vazia, `d < c` ou `dias(c,d) > 120`.
- `pre` (aviso): por pré-reserva própria com `c` entre hoje e hoje+120: em `c`, `free >= 0` mas `free - sf < 0`.
- `duplicada` (aviso): mesma `rk` + mesmo `eq` mais de uma vez.

- [ ] **Step 1: Write the failing tests** (`setToday('2026-12-15')`, fixture `mini`, X com 10 un)
  - `acima`: duas RESERVADO de 6 e 5 sobrepondo hoje → 1 linha `{k:'acima', nivel:'critico', eq:'X'}`, `motivo` contém `"Existem 10, há 11"`.
  - `acima` futuro: reserva de 11 começando em 2026-12-20 → linha com `motivo` contendo `"20/12"`; começando em 2027-05-01 (> 120 dias) → nenhuma.
  - cadastro com 0 unidades (`loadCatalog` com `q:0`) e uma RESERVADO de 1 → `acima`.
  - `vencida`: ALUGADO `c 2026-12-01 d 2026-12-10` → 1 linha, `motivo` contém `"10/12 (5 dias)"`; a mesma com S.ex ativo EM_CAMPO `rk` igual e `rp 2026-12-20` → nenhuma; S.ex EM_CAMPO `rp 2026-12-10` → 1 linha.
  - `vencida` agrupa: RM com 3 linhas ALUGADO vencidas → 1 conflito.
  - `saida`: RESERVADO `c 2026-12-10` → 1 linha; DEVOLVIDO e CANCELADO iguais → nenhuma.
  - `cadastro`: RESERVADO de `'NAO EXISTE'` → `{k:'cadastro'}`; mesmo nome com origem PARCEIRO → nenhuma.
  - `periodo`: `d` vazio → linha `periodo` e nenhuma exceção; `c 2026-01-01 d 2026-12-31` → `periodo`.
  - `pre`: RESERVADO 8 + PRÉ-RESERVA 3 em hoje → `pre`; nenhuma `acima`.
  - `duplicada`: duas linhas idênticas RESERVADO 1 → `duplicada`.
  - `conflitosDoEquip('X')` devolve só os que citam X.
  - desempenho: 700 modelos, 1500 reservas sintéticas → `conflitos()` em < 300 ms.
- [ ] **Step 2: Run** `npx vitest run tests/unit/conflitos.test.js` — Expected: FAIL (módulo não existe).
- [ ] **Step 3: Implement** `app/src/domain/conflitos.js` com as assinaturas acima (formatar datas com `dmm`).
- [ ] **Step 4: Run** `npx vitest run tests/unit/conflitos.test.js` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(conflitos): motor de conflitos de reservas e estoque`.

### Task 2: Aba Conflitos, "!" na lista e linha na ficha

**Files:**
- Modify: `app/src/legacy/app.js` (import no topo; bloco novo antes da lista `__N`; nomes novos na `__N`)
- Modify: `app/src/styles.css` (fim do arquivo)
- Test: `tests/e2e/conflitos.spec.js` (suite dev, helpers de `tests/e2e/helpers.js`)

**Interfaces:**
- Consumes: `TIPOS_CONFLITO, conflitos, conflitosDoEquip` (Task 1); `V.eq`, `eqRows`, `eqDlg`, `resGroups`, `resOpen`, `RGL`, `go`, `render`, `esc`, `jsv`, `fd` já existentes.
- Produces: estado `EQA` (`'mod' | 'conf'`), `EQF` (`'todos' | 'critico' | 'atencao' | 'aviso'`); funções `eqAba(a)`, `eqFiltro(f)`, `confAbre(i)`, `confHtml()`.

- [ ] **Step 1: Write the failing e2e** (`tests/e2e/conflitos.spec.js`, login gestao como os outros specs)
  - `'aba Conflitos lista o conflito e abre a reserva'`: semear via `page.evaluate` uma RESERVADO própria de um modelo existente com quantidade = cadastro+5 cobrindo hoje; ir a Equipamentos; clicar na aba `Conflitos`; ver seção "Reservado acima do estoque" com o nome do modelo; clicar na linha abre a ficha do modelo (`#dlg` visível com o nome).
  - `'filtro Avisos esconde os críticos'`.
  - `'job com < aparece como texto'`: reserva RESERVADO de saída vencida com job `'<b>X</b>'` → o texto literal `<b>X</b>` aparece na linha.
  - `'modelo com conflito tem ! na lista'`: chip `.chip.cfx` na linha do modelo.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/conflitos.spec.js` — Expected: FAIL.
- [ ] **Step 3: Implement**
  - `V.eq` embrulhado: abaixo do cabeçalho, abas `.tabs` "Modelos" | "Conflitos (N)" (N = críticos + atenção); em `EQA=='conf'` troca a busca e o `#eql` por `confHtml()`.
  - `confHtml()`: filtros (Todos/Críticos/Atenção/Avisos), seções na ordem de `TIPOS_CONFLITO` com título + contagem, linhas `.row c` com título (modelo ou `RM x · job`), `span` com datas `fd(c)–fd(d)` + motivo, chip `crítico`(bad)/`atenção`(wr)/`aviso`; `onclick="confAbre(i)"`. Vazio: `"Nenhum conflito encontrado."`
  - `confAbre(i)`: tipo de modelo → `eqDlg(EQ.findIndex(e=>e.n==eq))`; tipo de reserva → `go('res')`, `RGL=resGroups()`, abre o grupo cuja chave de reserva bate (`resOpen`), senão avisa `"Reserva não encontrada"`.
  - `eqRows` embrulhado: calcula `conflitos()` uma vez por chamada; modelo com crítico/atenção ganha `<span class="chip bad cfx" title="Tem conflito">!</span>` antes do chip de disponibilidade.
  - `eqDlg` embrulhado: se `conflitosDoEquip(n)` não vazio, linha `<div class="sub cfl">Conflito: motivo (+N)</div>` logo após a linha de status.
  - Ajuda: entrada `ajuda('conflitos', ...)` explicando a aba (o padrão `ajuda(id, palavras, texto)` já existe).
- [ ] **Step 4: Run** `npx playwright test tests/e2e/conflitos.spec.js` e `npx vitest run tests/unit/legacy-bridge.test.js` — Expected: PASS.
- [ ] **Step 5: Run suites completas** `npx vitest run` e `npx playwright test` — Expected: tudo verde.
- [ ] **Step 6: Commit** `feat(conflitos): aba Conflitos em Equipamentos e aviso no modelo`.

### Task 3: Por equipamento, busca e resolver com um clique (revisão aprovada da spec)

**Files:**
- Modify: `app/src/domain/conflitos.js` (+ `sugerirNome(nome) → string|''`, `porEquipamento(lista) → Array<{ eq, itens }>`; cada conflito de reserva ganha `eqs: string[]` com os modelos da RM)
- Modify: `app/src/legacy/app.js`, `tests/unit/conflitos.test.js`, `tests/e2e/conflitos.spec.js`

**Interfaces:**
- Produces: estado `EQV` (`'tipo' | 'equip'`), `EQQ` (texto da busca); `confAcao(i)`, `confDesfazer()`, `confBusca(v)`, `confVista(v)`.

- [ ] **Step 1: Failing tests**
  - unit: `sugerirNome('PAINEL GEM 2X1')` devolve o nome cadastrado mais próximo; `sugerirNome('zzzz')` → `''`.
  - unit: `porEquipamento` agrupa o conflito `vencida` de uma RM com 2 modelos nos dois modelos.
  - e2e `'Marcar devolvido resolve e Desfazer volta'`: ALUGADO vencida semeada → clique **Marcar devolvido** → linha some, reserva DEVOLVIDO; clique **Desfazer** → volta ALUGADO e a linha reaparece.
  - e2e `'Marcar alugado'`, `'Trocar para nome sugerido'`, `'Juntar duplicada deixa uma linha'`.
  - e2e `'setor sem Gestão não vê botões'` (login locacao).
  - e2e `'busca com erro de digitação acha o modelo'` e `'Por equipamento junta os conflitos do modelo'`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** conforme a revisão da spec (ações só com `isG()`; antes de mudar, guarda cópia de `S.res`/`S.rx`; depois `save(); render()` e aviso com Desfazer 10 s).
- [ ] **Step 4: Run** unit + e2e de conflitos — PASS; suites completas verdes.
- [ ] **Step 5: Commit** `feat(conflitos): resolver com um clique, por equipamento e busca`.
