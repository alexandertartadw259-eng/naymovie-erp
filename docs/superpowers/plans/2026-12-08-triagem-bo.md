# Triagem de BO com frentes — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** BO novo espera em triagem (sem criar manutenção, equipamento bloqueado); a Gestão vê a análise da RM, escreve parecer, distribui frentes com setor responsável, pode liberar o equipamento antes; o BO só fecha com todas as frentes concluídas.

**Architecture:** Migração `0010_triagem_bo.sql` (colunas novas em `bos`, tabela `bo_frentes`, regras em gatilhos, função `frente_status`, função `fora_de_uso` usada por `aplicar_reservas`). Regras puras do BO num módulo de domínio novo, `app/src/domain/bo.js`, usado pela tela e por `stock.js`. Frentes entram no store pelo caminho normal (diff), como linhas da tabela `bo_frentes`, enviadas depois de `manutencoes` e `pedidos_compra`. Tela em `app/src/legacy/app.js`.

**Tech Stack:** JS puro + Vite, supabase-js, Vitest (fake client + PGlite), Playwright.

**Spec:** docs/superpowers/specs/2026-12-08-triagem-bo-design.md

## Global Constraints

- Testes nunca usam o projeto real: PGlite (`tests/sql/harness.js`) ou fake (`tests/fixtures/fake-supabase.js`).
- `0010_triagem_bo.sql` idempotente (pode rodar duas vezes); o dono cola no SQL Editor.
- Modo de teste local (E2E `vite --mode e2e`, porta 5174) continua 100% local.
- Quem e quando vêm do servidor (`tg_carimbo`); o cliente não envia `criado_por`/`fechado_por`/`liberado_por`.
- Valores exatos: tipos `'Manutenção','Compras','Reposição de peças','Análise com fornecedor','Garantia','Cobrar do cliente','Outra'`; situação `'Aberta','Em andamento','Concluída','Cancelada'`; efetiva extra `'Pedido recusado'`; BO `status in ('Aberto','Fechado')`.
- Setor padrão: Manutenção→Manutenção, Compras→Compras, Reposição de peças→Estoque, Análise com fornecedor→Compras, Garantia→Compras, Cobrar do cliente→Financeiro, Outra→Gestão.
- Bucket `fotos`: `allowed_mime_types` = jpeg, png, webp, `application/pdf`; `file_size_limit` = 5242880.
- LF em `app.js`, `app/src/**` e testes novos; `conferencias.spec.js`/`operacao.spec.js` são CRLF. Python: `io.open(p, encoding='utf8', newline='')`.
- Depois de mexer em `app.js`: `node scripts/legacy-names.mjs`.
- Textos da tela em português simples.

## Review Focus

1. **Manutenção e Gestão mexendo no mesmo BO ao mesmo tempo** (Manutenção conclui o conserto enquanto a Gestão edita o parecer): nenhum dos dois recebe "Alguém alterou isto". Garantido por não haver gatilho que altere `bo_frentes`/`bos` a partir de `manutencoes`; teste SQL na Task 1 (atualizar manutenção não muda `atualizado_em` da frente nem do BO).
2. **BO aberto em triagem para equipamento sem unidade (quantidade):** a Disponibilidade mostra 1 a menos e o banco recusa reserva que precisaria dele. Testes na Task 2 (SQL e `stock.js`).
3. **BO lembrete (acessório faltando):** não bloqueia estoque nem a unidade. Testes na Task 2.
4. **Fechar BO com frente "Pedido recusado":** recusado (frente conta como ativa). Teste na Task 1.
5. **Usuário de Compras tenta mudar o setor da sua frente ou cancelá-la:** banco recusa; tela não mostra os botões. Teste SQL na Task 1; E2E na Task 5.

---

### Task 1: SQL — BO com parecer/fechamento/liberação e tabela de frentes

**Files:**
- Create: `supabase/migrations/0010_triagem_bo.sql`
- Test: `tests/sql/triagem-bo.test.js`

**Interfaces:**
- Produces:
  - `bos`: `status` só `'Aberto'|'Fechado'` (antes de trocar o CHECK: `update bos set status='Aberto' where status not in ('Aberto','Fechado')`); colunas `parecer text`, `motivo_fechamento text`, `fechado_em timestamptz`, `fechado_por uuid`, `liberado_em timestamptz`, `liberado_por uuid`.
  - `bo_frentes` conforme a spec (`id, bo_id, tipo, titulo, setor, pessoa, status, valor numeric(12,2), manutencao_id, pedido_id, extra jsonb not null default '{}', criado_em, criado_por, atualizado_em`), gatilhos `tg_atualizado_em` e `tg_carimbo`, RLS: ler `ativo()`; inserir/apagar `sou_gestao()`; alterar `sou_gestao() or setor = meu_setor()`; na publicação `supabase_realtime`.
  - `frente_status(f public.bo_frentes) returns text` (stable, security definer) — regra da spec, seção "Situação efetiva".
  - `tg_bo_regras` (before update em `bos`) e `tg_frente_regras` (before insert/update em `bo_frentes`) — regras da spec. `auth.uid() is null` passa tudo (servidor).
  - `fotos.contexto` aceita também `'bf'`; bucket `fotos` com PDF e 5 MB.

- [ ] **Step 1: Write the failing tests** (`tests/sql/triagem-bo.test.js`, mesmo padrão de `expedicao.test.js`; usuários `ges` Gestão, `mnt` Manutenção, `cmp` Compras, `loc` Locação):
  - `bo novo nasce Aberto e aceita parecer só da Gestão` — `loc` muda `parecer` → falha; `ges` muda → ok; `loc` muda `descricao` → ok.
  - `frente só a Gestão cria e cancela` — `cmp` insere frente → falha; `ges` insere `{tipo:'Garantia', setor:'Compras'}` → `status='Aberta'`; `cmp` muda para `'Cancelada'` → falha; `ges` → ok.
  - `setor responsável muda só a situação` — `cmp` muda `status` para `'Em andamento'` → ok; `cmp` muda `setor` → falha; `mnt` muda `status` da frente de Compras → falha (RLS, 0 linhas).
  - `Outra exige título` — insert `{tipo:'Outra', titulo:null}` → falha.
  - `pessoa precisa ser do setor` — `pessoa = mnt` com `setor='Compras'` → falha; `pessoa = cmp` → ok.
  - `frente_status segue manutenção e pedido` — frente com `manutencao_id`: `Entrada`→`'Aberta'`, `Em reparo`→`'Em andamento'`, `Concluído`→`'Concluída'`; com `pedido_id` em `Recusado` → `'Pedido recusado'`, `Recebido` → `'Concluída'`; `status='Cancelada'` vence o vínculo.
  - `manutenção ligada precisa ser do mesmo BO e equipamento` — `manutencao_id` de manutenção com outro `bo_id` → falha.
  - `fechar BO` — com frente ativa → falha; com frente `'Pedido recusado'` → falha; todas concluídas → ok e `fechado_por`/`fechado_em`/`liberado_em` preenchidos; sem frente nenhuma e `motivo_fechamento` vazio → falha; com motivo → ok; `loc` fechar → falha.
  - `liberar` — `loc` muda `liberado_em` → falha; `ges` → ok e `liberado_por = ges`.
  - `frente de BO fechado não muda` — update de frente de BO `'Fechado'` → falha.
  - `atualizar manutenção não toca frente nem BO` — `atualizado_em` de `bo_frentes` e `bos` igual antes/depois de mudar a manutenção ligada para `'Concluído'`.
  - `migração roda duas vezes` — executar o arquivo 0010 de novo no mesmo banco sem erro.
- [ ] **Step 2: Run** `npx vitest run tests/sql/triagem-bo.test.js`. Expected: FAIL (tabela inexistente).
- [ ] **Step 3: Write `supabase/migrations/0010_triagem_bo.sql`.** Erros de regra com `errcode = '42501'` e mensagem em português (ex.: `'Só a Gestão fecha o BO'`, `'Há frentes em aberto neste BO'`, `'Informe o motivo para fechar sem frentes'`).
- [ ] **Step 4: Run** `npx vitest run tests/sql`. Expected: PASS em todos (sem regressão em `rls`, `seguranca`, `expedicao`, `trava-estoque`).
- [ ] **Step 5: Commit** `feat(banco): 0010 — triagem de BO, frentes e liberação`

### Task 2: Estoque — BO aberto bloqueia (banco e tela)

**Files:**
- Modify: `supabase/migrations/0010_triagem_bo.sql` (acrescentar)
- Create: `app/src/domain/bo.js`
- Modify: `app/src/domain/stock.js:53`
- Test: `tests/sql/trava-estoque.test.js` (novos casos), `tests/unit/bo.test.js`

**Interfaces:**
- Produces (SQL): `fora_de_uso(eq text) returns int` (stable, security definer) = manutenções não concluídas que **não** pertencem a BO aberto não liberado (pertencer = `bo_id = bos.id` ou `bo_ref = bos.codigo`) + `sum(qtd)` de `bos` com `status='Aberto' and liberado_em is null and not lembrete` + unidades `quar` + `indisponiveis`. `aplicar_reservas` recriada a partir de `0008` trocando só o bloco `select ... into fora` por `fora := fora_de_uso(chk.eq)`.
- Produces (JS, `app/src/domain/bo.js`):
  - `bloqueado(b) → boolean` — `b.st != 'Fechado' && !b.lib && !b.rem`.
  - `foraDeUso(S, n) → number` — mesma regra de `fora_de_uso`, sem quarentena/indisponíveis (que `stock.js` já soma). `S.mt` liga ao BO por `m.bo` (código do BO).
- Consumes: formato de `S.bo` (`st`, `rem`, `qty`, `eq`, `id`) e o campo novo `lib` (ms de `liberado_em`; Task 3 preenche).

- [ ] **Step 1: Write the failing tests.**
  - SQL (`trava-estoque.test.js`): equipamento com `qtd=2`, BO aberto `qtd 1` → reserva de 2 recusada com `'estoque: Só há 1 de …'`; depois de `liberado_em` → aceita; BO `lembrete=true` não bloqueia; manutenção com `bo_id` do BO aberto + BO → conta 1, não 2.
  - Unit (`tests/unit/bo.test.js`): `foraDeUso` com BO aberto (1), liberado (0), fechado (0), lembrete (0), BO aberto + manutenção ligada `m.bo` não concluída (1), manutenção solta (soma).
- [ ] **Step 2: Run** `npx vitest run tests/sql/trava-estoque.test.js tests/unit/bo.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `fora_de_uso`, recriar `aplicar_reservas` (mesmas permissões `revoke/grant` de 0008), `bloqueado`/`foraDeUso` em `bo.js`, e em `stock.js` trocar a soma de `S.mt` por `foraDeUso(S, n) + quar(n)`.
- [ ] **Step 4: Run** `npx vitest run`. Expected: PASS em todos.
- [ ] **Step 5: Commit** `feat(estoque): BO aberto e não liberado tira o equipamento do estoque`

### Task 3: Regras do BO (domínio) e frentes no store

**Files:**
- Modify: `app/src/domain/bo.js`
- Modify: `app/src/store/adaptadores-exp.js`, `app/src/store/adaptadores.js` (manutenção grava `bo_id`), `app/src/store/index.js:14-20`
- Modify: `app/src/store/fotos.js` (contexto `'bf'`, PDF)
- Modify: `app/src/auth.js`, `app/src/auth-dev.js` (`pessoas()`)
- Test: `tests/unit/bo.test.js`, `tests/unit/store-adaptadores-exp.test.js`, `tests/unit/store-sync.test.js`, `tests/unit/store-fotos.test.js`

**Interfaces:**
- Produces (`bo.js`):
  - `TIPOS: string[]`, `SITUACOES: string[]`, `SETOR_PADRAO: Record<tipo, setor>` (valores das Global Constraints).
  - `statusFrente(f, S) → 'Aberta'|'Em andamento'|'Concluída'|'Cancelada'|'Pedido recusado'` — mesma regra de `frente_status`; vínculo por `f.mt` (= `_id` da manutenção em `S.mt`) e `f.po` (= `_id` do pedido em `S.po`).
  - `ativa(f, S) → boolean` — situação fora de Concluída/Cancelada.
  - `faseBO(b, S) → 'Em triagem'|'Em andamento'|'Fechado'`.
  - `podeFechar(b, S) → { ok: boolean, motivo: boolean, texto: string }` — `motivo:true` quando nenhuma frente concluída; `texto` explica a recusa (`'Há frentes em aberto'`).
  - `analiseRM(b, { ex, P, kitOf, resumo }) → { semRM: true } | { rm, job, cli, sp, rp, it, liberou: {nome, doc, conferiu, em}, retornos: [{trouxe, recebeu, ts, early}], linhas: [{fase, nome, st, m, q, o, by, ts}], fotos: [P], resumo: string[] }` — expedição por `b.exid`, senão pela RM; item pelo `b.eq` (+ `b.unit` quando houver); `resumo` = saída de `resumoAnalises` (passada como função para manter o módulo puro).
- Produces (store): `b.fr = [{ _id, tipo, titulo, setor, pessoa, st, valor, mt, po, hist }]` ⇄ linhas `bo_frentes` (`hist` ⇄ `eventos` `tipo='bo_frente'`, `ref_id = _id`, como `bo`); `b.parecer`, `b.motivo`, `b.lib` (ms), `b.libBy`, `b.fechadoBy` ⇄ colunas novas (`liberado_por`/`fechado_por` só leitura). `bo_frentes` entra em `TABELAS`, `VERSIONADAS` e `EXP_FIM` (enviada depois de `manutencoes` e `pedidos_compra`). Manutenção grava `bo_id` = `_id` do BO cujo código é `m.bo`.
- Produces (auth): `AU.pessoas() → [{ id, nome, setor }]` ativos — Supabase: `from('perfis').select('id,nome,setor').eq('ativo', true)`; dev: `lista()` filtrada por `on`.
- Produces (fotos): `linhaDe` aceita `kind 'bf'` (contexto `'bf'`); `add` envia PDF com `contentType 'application/pdf'` e extensão `.pdf` quando `o.d` for `data:application/pdf`; `dataUrl` usa o tipo do arquivo baixado.

- [ ] **Step 1: Write the failing tests.**
  - `bo.test.js`: `statusFrente` (todas as linhas da regra), `faseBO` (sem frentes → Em triagem; com frente Aberta → Em andamento; frentes só Concluída/Cancelada → Em triagem), `podeFechar` (ativa → ok false; Pedido recusado → ok false; sem frentes → `{ok:true, motivo:true}`; uma concluída → `{ok:true, motivo:false}`), `analiseRM` (BO sem RM → `{semRM:true}`; BO com `exid` traz `liberou.nome` = `x.ret_by`, retorno `recebeu`, linhas p/s/r do item).
  - `store-adaptadores-exp.test.js`: BO com 2 frentes e hist ida e volta igual; `liberado_em` ⇄ `b.lib`; manutenção com `bo:'BO-x'` sai com `bo_id` do BO.
  - `store-sync.test.js`: salvar BO com frente Manutenção nova envia `manutencoes` antes de `bo_frentes`; mudar só a situação da frente envia um `update` versionado de `bo_frentes` e nenhum de `bos`.
  - `store-fotos.test.js`: PDF sobe com `.pdf` e `application/pdf`; `kind:'bf'` grava `contexto:'bf'`.
- [ ] **Step 2: Run** `npx vitest run tests/unit`. Expected: FAIL nos novos.
- [ ] **Step 3: Implement** conforme as interfaces.
- [ ] **Step 4: Run** `npx vitest run`. Expected: PASS em todos.
- [ ] **Step 5: Commit** `feat(store): frentes do BO, liberação e anexos em PDF`

### Task 4: Telas — triagem, frentes, liberar, fechar, Minhas frentes

**Files:**
- Modify: `app/src/legacy/app.js` (`openBO` ~424, `remBO` ~1222, `boSet`/`BS` ~296/443 e o override ~1265, `mtSet` ~230 e ~697, `mtCanc` ~591, `boDlg` ~435 e override ~1266, `boRes`/`boTxt`/`boPdf` ~1267-1275, `boView` ~606, `NAV` ~159, `allow` ~626, ajuda ~1041, painel ~482)
- Regenerate: ponte (`node scripts/legacy-names.mjs`)
- Test: `tests/e2e/triagem-bo.spec.js` (novo, LF)

**Interfaces:**
- Consumes: tudo de `bo.js` (Task 2/3), `b.fr`/`b.lib`/`b.parecer`/`b.motivo` (Task 3), `AU.pessoas()`, `postSys`, `ev`, `uev`, `rawUnit`, `isG`, `me`, `PDB.add` (anexo `kind:'bf'`), `resumoAnalises`.
- Produces: views `bo` (Ocorrências, abas `t` Em triagem / `a` Em andamento / `e` Fechadas) e `fr` (Minhas frentes); funções `frNova(boId)`, `frDlg(boId, frId)`, `frSit(boId, frId, st)`, `frNota(boId, frId, txt)`, `boParecer(id, txt)`, `boLiberar(id)`, `boFechar(id)`.

Comportamento (da spec):
- `openBO`: não cria `S.mt`; unidade → `'bo'`; `postSys('Gestão','Novo BO para triagem: …')` e `postSys('Locação','Equipamento bloqueado: …')`. `remBO`: só `postSys('Gestão', …)`.
- Remover a cadeia `BS`/`boSet`, o acoplamento BO↔manutenção em `mtSet` (as duas versões) e `boRes`; `mtCanc` recusa manutenção ligada a frente ativa (`'Esta manutenção pertence a um BO. Cancele a frente no BO.'`).
- `mtSet` e a função que muda a etapa do pedido (quando vira `Recebido`): se ligado a frente, `postSys('Gestão', 'Frente concluída: …')`.
- Frente nova (Gestão): tipo → setor padrão; pessoa (opcional, de `AU.pessoas()` filtrado pelo setor); título (obrigatório em Outra); Manutenção cria `S.mt` `{eq, qty, unit, rm, obs: desc do BO, st:'Entrada', ent: td(), bo: b.id}` e guarda `mt: <_id>`; Compras pede peça/qtd/urgência e cria `S.po` como `poGo` (etapa `'Solicitado'`) e guarda `po`; Cobrar pede valor. `postSys(setor, 'Nova frente: <tipo> · <eq> · <código BO>')`. Os `_id` de manutenção/pedido criados na hora vêm de `crypto.randomUUID()`.
- Situação na frente sem vínculo: botões Em andamento/Concluída para `isG()` ou `U.f == f.setor`; Cancelar só `isG()`. Frente ligada mostra a situação efetiva e "Abrir manutenção"/"Abrir pedido".
- Liberar (só `isG()`, BO aberto e não liberado): `b.lib = Date.now()`, unidade → `'ok'` + `uev`, `postSys('Locação','Liberado: <eq> (BO ainda aberto)')`.
- Fechar (só `isG()`): `podeFechar`; se `motivo`, pede o texto; unidade → `'ok'` se ainda não liberada; `postSys('Locação','Liberado: <eq> (BO fechado)')`.
- `fr` aparece no menu para todos (em `allow`, `fr` → `true`); lista frentes ativas do `U.f` (Gestão/admin: todas, com filtro por setor).
- `boTxt`/`boPdf`: incluem parecer, liberação e a lista de frentes (tipo · setor · situação efetiva).
- Painel: KPI "Ocorrências abertas" mostra `N (X em triagem)`.
- Ajuda "Ocorrências (BO digital)": novo texto curto do fluxo triagem → frentes → fechar.

- [ ] **Step 1: Write the failing E2E** (`tests/e2e/triagem-bo.spec.js`):
  - `BO do retorno fica em triagem e não cria manutenção` — RM conferida com avaria no retorno (reaproveitar helpers de `conferencias.spec.js`); Ocorrências → aba Em triagem tem o BO; aba Fila da Manutenção não tem entrada nova.
  - `Gestão cria frente Manutenção e a manutenção conclui a frente` — `gestao` cria frente Manutenção; Fila mostra a entrada; `manutencao` muda para Concluído; BO mostra a frente Concluída; Gestão fecha o BO sem pedir motivo.
  - `Compras vê a frente em Minhas frentes e não pode cancelar` — `gestao` cria Garantia (setor Compras); `compras` abre `fr`, vê a frente, marca Em andamento; botão Cancelar ausente.
  - `fechar sem frentes pede motivo` e `fechar com frente aberta é recusado` (toast `'Há frentes em aberto'`).
  - `Liberar devolve o equipamento à Disponibilidade` — antes de liberar, a Disponibilidade mostra 1 a menos; depois, normal; BO continua Em andamento.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/triagem-bo.spec.js`. Expected: FAIL.
- [ ] **Step 3: Implement** as mudanças em `app.js`; rodar `node scripts/legacy-names.mjs`.
- [ ] **Step 4: Run** `npx vitest run` e `npx playwright test`. Expected: PASS em todos (E2E antigos que dependiam de `boSet`/`BS` ou da manutenção criada pelo BO são atualizados para o fluxo novo — listar quais no commit).
- [ ] **Step 5: Commit** `feat(telas): triagem de BO com frentes, liberar e Minhas frentes`

### Task 5: Guia de validação do dono

**Files:**
- Create: `docs/triagem-bo.md`

- [ ] **Step 1: Write the guide** no estilo de `docs/etapa6-expedicao.md`: link direto do SQL Editor (`https://supabase.com/dashboard/project/hqgidrhsddvkaqpkffgs/sql/new`) para rodar `0010_triagem_bo.sql`; reserva/expedição de teste "TESTE TRIAGEM" com avaria no retorno; conferir BO em triagem e Fila vazia; parecer; frente Manutenção (Chrome Gestão) + concluir no Edge (Manutenção); frente Garantia → Compras vê em Minhas frentes; anexar PDF; liberar → Disponibilidade; tentar fechar com frente aberta; fechar; consulta única de limpeza (padrão `union all` deste projeto) e comandos de apagar.
- [ ] **Step 2: Commit** `docs: guia de validação da triagem de BO`
