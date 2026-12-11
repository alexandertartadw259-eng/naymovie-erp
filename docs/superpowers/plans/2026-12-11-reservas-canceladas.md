# Reservas canceladas: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aba "Canceladas" em Reservas. Todos os setores consultam; só a Gestão edita ou reabre. O banco garante a regra.

**Architecture:**
- Trigger novo (migração 0014) em `reservas` e `reserva_itens`: barra quem não é Gestão de mexer em reserva CANCELADO.
- No app legado: um bloco novo acrescenta a aba, a leitura e o fluxo de reabrir.

**Tech Stack:** Postgres/Supabase (PGlite nos testes), JS legado (`app/src/legacy/app.js`), vitest, Playwright.

**Spec:** docs/superpowers/specs/2026-12-11-reservas-canceladas-design.md

## Global Constraints
- **Gestão:** no app é `isG()` (app.js:31: `U.f=='Gestão'||U.admin`); no banco é `public.sou_gestao()`.
- **Status:** CANCELADO, exatamente assim; motivo em `r.mot` no app e em `reservas.motivo_cancel` no banco.
- **Mensagem do banco**, código 42501: `Reserva cancelada: só a Gestão edita ou reabre`.
- **Aba:** rótulo `Canceladas`, chave `RF='c'`.
- **Botões:** `Reabrir`; o diálogo de reabrir oferece `Pré-reserva` e `Reservado`.
- **Mensagem para quem não é Gestão** no detalhe: `Reserva cancelada: só a Gestão edita ou reabre.`
- **Evento:** `Reserva reaberta como <STATUS>`, gravado com `ev('Reservas', …)`.
- **Migrações:** 0001–0013 estão em produção e não mudam; 0014 roda mais de uma vez sem erro.
- **Código no fim do app.js:** termine o bloco com `;` (a ponte de nomes vem logo depois); rode `node scripts/legacy-names.mjs`.

## Review Focus
1. Renomear um equipamento que está numa reserva cancelada (Estoque): continua funcionando (0013 renova `reservas` e troca `reserva_itens.equipamento`).
2. Estoque ou Locação cancelando uma reserva ativa: continua funcionando (old.status não é CANCELADO).
3. Reabrir como Reservado sem estoque: recusa no app com "Só há N de X no período", e o banco também recusa.
4. A Gestão reabre a reserva em um aparelho e outro aparelho vê a reserva sair da aba Canceladas após sincronizar.
5. Reserva cancelada da planilha (sem dono no app) aparece na aba e a Gestão consegue reabri-la.

---

### Task 1: Banco: trigger de reserva cancelada

**Files:**
- Create: `supabase/migrations/0014_reservas_canceladas.sql`
- Test: `tests/sql/reservas-canceladas.test.js` (no padrão de `tests/sql/renomear.test.js` com `newDb`, `asUser` e `commitAs`; carregue as migrações até a 0014)

**Interfaces:**
- Produces: as funções-trigger `public.tg_reserva_cancelada()` (em `reservas`, before update or delete) e `public.tg_item_reserva_cancelada()` (em `reserva_itens`, before insert, update or delete).

Regra de `tg_reserva_cancelada`:
- Passa se `auth.uid() is null` ou se `public.sou_gestao()`.
- Passa se `old.status <> 'CANCELADO'`.
- Em UPDATE, passa se `(to_jsonb(new) - 'atualizado_em') = (to_jsonb(old) - 'atualizado_em')`.
- Senão: raise 42501 com a mensagem da Global Constraints.

Regra de `tg_item_reserva_cancelada`:
- A reserva-mãe é `coalesce(new.reserva_id, old.reserva_id)`; em UPDATE confira a antiga e a nova.
- Passa pelas mesmas condições de auth e Gestão, ou se `current_setting('naymovie.renomeando', true) = '1' and public.pode_cadastrar()`.
- Se alguma reserva-mãe tem status CANCELADO, raise 42501.

- [ ] **Step 1: Write failing tests**
  - `Locação não reabre reserva cancelada (aplicar_reservas com status RESERVADO)` → erro 42501 com a mensagem.
  - `Locação não muda itens de reserva cancelada` → 42501.
  - `Locação não apaga reserva cancelada` → 42501.
  - `Gestão reabre reserva cancelada como RESERVADO` → ok, status muda.
  - `Locação cancela reserva ativa` → ok.
  - `Estoque renomeia equipamento presente em reserva cancelada` → ok, item com nome novo.
  - `renovar versão (set job = job) de reserva cancelada passa para qualquer setor`.
  - `rodar a 0014 duas vezes não dá erro`.
- [ ] **Step 2:** `npx vitest run tests/sql/reservas-canceladas.test.js`. Expected: FAIL.
- [ ] **Step 3:** Escreva a 0014. Use `create or replace function` e `drop trigger if exists`. Termine com o revoke de execute para public e anon nas funções novas, como faz a 0011.
- [ ] **Step 4:** `npx vitest run tests/sql`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(banco): reserva cancelada só a Gestão altera ou reabre`.

### Task 2: App: aba Canceladas, leitura e Reabrir

**Files:**
- Modify: `app/src/legacy/app.js`. As listas de abas e os filtros por `RF` ficam nas linhas 98, 100, 532 e 566. O detalhe da reserva fica perto da linha 542 (`G.mine&&G.s!='CANCELADO'?…`). A ajuda `reservas` fica em `ajuda('reservas',…)` (~1970) e no tópico `{id:'reservas'…}` (~1034).
- Test: `tests/servidor-e2e/canceladas.spec.js` (no padrão de `cadastro.spec.js`, com login por perfil de teste e `globalThis.__pg`).

**Interfaces:**
- Consumes: a regra do banco (Task 1).
- Produces: as funções globais `resReabrirDlg(k)` e `resReabrirGo(k)`.

Comportamento:
- **Abas:** a aba `['c','Canceladas']` entra nas duas listas de abas, e os dois filtros ganham `c:['CANCELADO']`.
- **Linha da aba Canceladas:** mostra o chip `CANCELADO` (classe `bad`) e `Motivo: <mot>` quando houver.
- **Detalhe de reserva cancelada:**
  - com `isG()`: botões `Editar` (o `resEdit` existente) e `Reabrir`;
  - sem `isG()`: a frase da Global Constraints, sem botões de mudança;
  - o motivo aparece no detalhe.
- **`resReabrirDlg`:** escolha entre Pré-reserva e Reservado.
- **`resReabrirGo`:**
  - Em RESERVADO, confere o estoque como a linha 557: soma os itens PRÓPRIO, usa `use(n,c,d).free` (CANCELADO já está fora da conta) e recusa com `Só há N de X no período`.
  - Senão, troca `s` em todas as linhas do grupo, apaga `mot`, grava `ev('Reservas','Reserva reaberta como '+s)` e chama `save()`, `close_()`, `render()` e `say('Reserva reaberta')`.
- **Ajuda:** acrescente a aba Canceladas e diga que só a Gestão edita ou reabre.

- [ ] **Step 1: Write failing e2e**
  - `reserva cancelada aparece na aba Canceladas com o motivo`;
  - `Locação abre a cancelada e não vê Editar nem Reabrir`;
  - `Gestão reabre como Reservado e a reserva volta para Alugadas/reservadas e no banco`;
  - `reabrir como Reservado sem estoque é recusado`.
- [ ] **Step 2:** `npx playwright test -c playwright.servidor.config.js canceladas`. Expected: FAIL.
- [ ] **Step 3:** Implemente e rode `node scripts/legacy-names.mjs`.
- [ ] **Step 4:** Rode um de cada vez: `npx vitest run`, a suíte servidor e2e e a suíte dev e2e. Expected: PASS. A dev e2e precisa de `scripts/import/out/data.json` do protótipo (`npm run extract`).
- [ ] **Step 5:** Commit `feat(reservas): aba Canceladas; só a Gestão edita ou reabre`.

### Task 3: Duplicar equipamento (pedido do dono em 2026-12-11, aprovado)

**Files:**
- Modify: `app/src/legacy/app.js`, num bloco novo `/* ===== duplicar equipamento (2026-12-11) ===== */`, mais a ponte regenerada.
- Test: `tests/servidor-e2e/cadastro.spec.js` (acrescente os testes no arquivo existente).

**Interfaces:**
- Consumes: `canCad()`, `eqNovoDlg`/`eqNovoSalvar`, `fichaLigada`, `nomeChave`, `eqRepetido` (bloco "cadastro de equipamento (2026-12-10)"), `S.spec[n]`, `kitOf(n)`/`S.kitx` e o salvamento de kit (`kitSave` → rpc `salvar_kit`).
- Produces: as funções globais `eqDupDlg(i)` e `eqDupSalvar(i)`.

Comportamento:
- Com `canCad()`, a ficha do equipamento (`eqDlg`) ganha o botão `Duplicar`, ao lado de `Editar cadastro`.
- `eqDupDlg(i)` abre o mesmo formulário de "Novo equipamento", com título `Duplicar equipamento` e os campos assim:
  - Nome: `<nome> (cópia)`, com o foco e o texto selecionados;
  - Patrimônio: vazio;
  - Tipo e Quantidade: copiados;
  - "Tem ficha técnica": com o mesmo valor de `fichaLigada(EQ[i], spec)`;
  - checkbox `Copiar acessórios do kit (N)`, marcado, que só aparece se o original tem kit com N > 0 peças.
- Ao salvar, valem as mesmas regras de `eqNovoSalvar`: nome vazio é recusado, nome repetido (por `nomeChave`) é recusado, o nome é normalizado e a quantidade é um inteiro ≥ 0. Depois:
  - copia `S.spec[novo] = {...S.spec[orig]}`;
  - se a caixa do kit estiver marcada, copia as peças do kit para o novo, pelo mesmo caminho que `kitSave` usa, para que cheguem ao banco por `salvar_kit` depois que o equipamento novo tiver `_id`. Confira no store como `enviarKits` liga o kit ao id;
  - chama `ev(novo,'Equipamento criado como cópia de '+orig)`, `save()` e `render()`, e abre a ficha do novo;
  - não copia foto, unidades, histórico, reservas nem modo "por unidade".

- [ ] **Step 1: Write failing e2e** em `cadastro.spec.js`:
  - `Estoque duplica equipamento com ficha e kit e a cópia chega ao banco`: confira `equipamentos` (nome, tipo, qtd, patrimônio vazio, `extra->'spec'` ou onde a ficha mora) e `kit_itens` do novo;
  - `duplicar sem copiar o kit`;
  - `nome da cópia repetido é recusado`;
  - `Locação não vê Duplicar`.
- [ ] **Step 2:** Rode o spec. Expected: FAIL.
- [ ] **Step 3:** Implemente e rode `node scripts/legacy-names.mjs`.
- [ ] **Step 4:** Rode um de cada vez: o spec, `npx vitest run`, a suíte servidor e a suíte dev. Expected: PASS.
- [ ] **Step 5:** Commit `feat(equipamentos): duplicar equipamento`.
