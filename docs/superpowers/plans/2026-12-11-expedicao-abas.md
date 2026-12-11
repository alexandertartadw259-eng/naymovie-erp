# Expedição em abas, acréscimos, trava após a saída, prévia ao vivo e chat online: plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a RM da expedição passa a ser organizada por abas de etapa por item, com acréscimo e retirada que não embaralham a conferência, trava da Gestão depois da saída (na tela e no banco), complemento N°/B, prévia ao vivo na lista e chat com online e "digitando".

**Architecture:**
- **Regra pura de abas** num módulo de domínio novo (`app/src/domain/abas.js`). O legado só desenha e grava.
- **Trava no banco** com a migração nova `0015`, no mesmo padrão da `0014` (gatilhos com flag local de transação).
- **Prévia e "digitando"** estendem a presença que já existe (`app/src/store/presenca.js`), sem tabela nova.

**Tech Stack:**
- Vite com o legado `app/src/legacy/app.js`.
- Supabase/Postgres, testado com PGlite (vitest, `tests/sql/harness.js`).
- Playwright no modo servidor: PGlite dentro da página, que roda todas as migrations.

**Spec:** `docs/superpowers/specs/2026-12-11-expedicao-abas-design.md`. O desenho aprovado está em `.superpowers/brainstorm/1562-1797002724/content/abas-rm.html` (variante A).

## Global Constraints

### Regras do legado
- **Código no fim de `app/src/legacy/app.js`** termina com `;`, porque um IIFE vem depois.
- **Depois de criar globais,** rode `node scripts/legacy-names.mjs`.
- **Blocos posteriores reatribuem globais.** Sobrescreva no padrão `const _x=f;f=function(){...}`, sem editar camadas antigas, a não ser que a tarefa mande.

### Banco
- As migrations 0001 a 0014 nunca são editadas. O que mudar no banco vai em `supabase/migrations/0015_expedicao_trava.sql`.

### Testes
- **Nunca rode duas suítes Playwright ao mesmo tempo.**
- **Servidor e2e:** `npx playwright test -c playwright.servidor.config.js` (porta 5175, cerca de 40 min). Durante a tarefa, rode só o spec da tarefa; a suíte inteira uma vez no fim.
- **Dev e2e:** `npx playwright test` (porta 5174).
- **Unit/SQL:** `npx vitest run`.
- Logins do servidor e2e: `admin`, `gestao`, `locacao`, `expedicao`, `estoque`, `compras`, `manutencao`, `diretoria`.

### Commits e dados
- Nunca commitar `scripts/import/out/`, `planilha/` nem `scripts/import/limpar-dados.sql`.
- Mensagens de commit em português, no estilo `feat(expedicao): ...`.

### Abas
- **Nomes, nesta ordem e com estas chaves:** `Separação` (sep) · `Conferência de saída` (sai) · `Alugado` (alu) · `Retorno` (ret) · `Devolvido` (dev).
- **Etiquetas:** `NOVO` e `RETIRADO`.
- **Botão:** `Guardei na prateleira`.
- **Item NOVO mostra** `acrescentado por <nome> · <HH:MM>`.

### Mensagens exatas
- **Trava:** na tela, `RM já saiu: só a Gestão edita ou cancela.` No banco, `RM já saiu: só a Gestão edita ou cancela` com errcode `42501`.
- **Saída bloqueada:** `Separe ou guarde os itens da aba Separação antes de confirmar a saída`.
- **Saída com pedido pendente:** `Há item aguardando a Locação: aprove ou recuse antes da saída`.
- **Sem estoque:** `Sem estoque próprio de DD/MM a DD/MM`. Os botões são `Pegar de parceiro` (Locação, Comercial, Gestão e admin) ou `Recomendar parceiro` (Expedição).
- **Pedido pendente:** `Aguardando Locação: pegar de parceiro`, com os botões `Aprovar parceiro` e `Recusar`.
- **Complemento:** o botão é `+ Criar complemento RM <N>/<letra>`. As ligações aparecem como `Complemento de RM <N>` e `Complementos: RM <N>/B, …`.
- **Chat:** `<Nome> está digitando…` e a bolinha verde com a classe `on`.

### Permissões (legado)
- **Gestão:** `isG()`.
- **Acrescentar e retirar:** `canAcr()` = `canExp() || ['Locação','Comercial'].includes(U.f)`.
- **Guardei na prateleira:** `canExp()`.
- **Aprovar parceiro e criar complemento:** `canLoc()` = `isG() || !!U.admin || ['Locação','Comercial'].includes(U.f)`.

### Histórico
- Todo acréscimo, retirada, "guardei", aprovação ou recusa de parceiro e complemento vai para `xlog(x, ...)` e `ev(eq, ...)`.

## Review Focus

1. **Item acrescentado em RM já na Conferência de saída.** Ele aparece em Separação com NOVO, bloqueia "Confirmar saída" e não pode ser conferido na saída sem antes ser separado. Teste: Task 3, `acréscimo na saída volta para Separação`.
2. **RM em Conferência de saída criada antes desta mudança,** com itens sem marca p. Esses itens ficam em `Conferência de saída`, não em Separação, e não bloqueiam a saída. Teste: Task 2, `item antigo sem marca p fica na saída`.
3. **Expedição (não Gestão) faz o retorno de uma RM travada.** Registrar quem devolveu, conferir as linhas r, encerrar, passar a reserva ALUGADO → DEVOLVIDO: tudo continua funcionando. Teste: Task 1 (SQL) e Task 5 (e2e), `retorno passa pela trava`.
4. **Retirar item já separado.** O estoque só é liberado no "Guardei na prateleira". Até lá, `use()` continua contando o item como ocupado. Teste: Task 4, `retirado só libera no guardei`.
5. **Dois aparelhos.** Quem está dentro da RM e o "digitando" aparecem para outra pessoa e somem quando ela sai ou para de digitar. Teste: Task 6, unit com dois transportes locais.

---

### Task 1: Trava no banco após a saída (migração 0015)

**Files:**
- Create: `supabase/migrations/0015_expedicao_trava.sql`
- Test: `tests/sql/expedicao-trava.test.js`

**Interfaces:**
- Consumes:
  - `public.sou_gestao()`;
  - o padrão de `0014_reservas_canceladas.sql`: passa se `auth.uid()` é null ou se a pessoa é Gestão; um update que não muda nada (ignorando `atualizado_em`) passa; uma flag local de transação libera as regravações de `aplicar_reservas`.
- Produces: `public.rm_saiu_reserva(reserva_id uuid) returns boolean`. É verdadeira se a reserva tem status `ALUGADO` ou `DEVOLVIDO`, ou se alguma expedição com esse `reserva_id` está em `EM_CAMPO`, `CONFERINDO_RETORNO` ou `ENCERRADA`.

**Regras:** valem para quem não é Gestão e só quando `rm_saiu_reserva` é verdadeira (ou a expedição está numa dessas fases).

Bloqueado:
- em `reservas`: delete; update de `rm`, `job`, `vendedor`, `carregamento`, `devolucao`, `motivo_cancel`; mudança de status para qualquer valor diferente de `DEVOLVIDO`;
- em `reserva_itens`: insert, delete, update de `equipamento`, `qtd`, `origem`, `fornecedor`;
- em `expedicoes`: delete; update de `rm`, `job`, `cliente`, `saida_prevista`, `retorno_previsto`;
- em `exp_itens`: insert, delete, update de `equipamento`, `qtd`, `unidade_id`.

Liberado:
- passagens de status `RESERVADO → ALUGADO` e `ALUGADO → DEVOLVIDO`;
- `fase` andando para frente;
- `retirou_*` e `devolveu_*`, `itinerario`;
- colunas de retorno de `exp_itens` (`estado_retorno`, `obs_retorno`, `qtd_retornada`, `retorno_feito`, `bo_feito`, `extra`);
- tudo em `exp_linhas`, `retornos` e `bos`.

As regravações de itens que `aplicar_reservas` faz na mesma transação de uma passagem liberada também passam, desde que o conjunto de itens não mude (mesma técnica da flag `naymovie.cancelando` da 0014; use `naymovie.saindo`).

- [ ] **Step 1: Escreva os testes que falham** em `tests/sql/expedicao-trava.test.js`, com `newDb`, `asUser` e `commitAs` do harness:
  - `expedição não muda job de reserva ALUGADO` → rejeita com a mensagem `RM já saiu: só a Gestão edita ou cancela`;
  - `locação não cancela reserva ALUGADO` → rejeita;
  - `locação não acrescenta item em reserva com expedição EM_CAMPO` → rejeita;
  - `expedição não apaga exp_item de expedição EM_CAMPO` → rejeita;
  - `gestão muda job e acrescenta item em reserva ALUGADO` → passa;
  - `confirmar saída passa: RESERVADO→ALUGADO via aplicar_reservas com itens iguais` → passa;
  - `retorno passa pela trava: ALUGADO→DEVOLVIDO, fase CONFERINDO_RETORNO→ENCERRADA, exp_linhas r, estado_retorno` → passa;
  - `reserva RESERVADO sem expedição em campo continua livre para locação` → passa;
  - `update sem mudança em reserva ALUGADO passa`.
- [ ] **Step 2:** `npx vitest run tests/sql/expedicao-trava.test.js`. Esperado: falha, porque a função e os gatilhos não existem.
- [ ] **Step 3:** Escreva a `0015` (função e gatilhos `before insert or update or delete` nas quatro tabelas).
- [ ] **Step 4:** `npx vitest run`. Esperado: tudo passa, incluindo `reservas-canceladas`, `expedicao` e `trava-estoque`.
- [ ] **Step 5: Commit** `feat(banco): RM que já saiu só a Gestão altera`.

### Task 2: Regra das abas (domínio)

**Files:**
- Create: `app/src/domain/abas.js`
- Test: `tests/unit/abas.test.js`

**Interfaces:**
- Produces:
  - `ABAS: Array<[chave, rótulo]>`, exatamente `[['sep','Separação'],['sai','Conferência de saída'],['alu','Alugado'],['ret','Retorno'],['dev','Devolvido']]`.
  - `abaDoItem(x, t, kit): 'sep'|'sai'|'alu'|'ret'|'dev'`.
    - `x` é a expedição do legado (`phase`); `t` é o item (`cf`, `ac`, `add`, `ret`); `kit` é o array de acessórios (`kitOf(t.eq)||[]`).
    - Marcas: `t.cf.p|s|r` para a linha principal e `t.ac[idx].p|s|r` para os acessórios, cada uma `{st}`.
  - `resumoAbas(x, kitOf): { sep, sai, saiConf, alu, ret, dev, novos, retirados, aguardando }`.
    - `saiConf` = itens da aba sai com a marca `s` da linha principal.
    - `novos` = itens com `t.add` que estão na aba sep.
    - `retirados` = itens com `t.ret`.
    - `aguardando` = `(x.pend||[]).length`.

**Regra de `abaDoItem`:**
- Se `t.ret` existe: `sep`.
- Na fase `EM_CAMPO`: `alu`.
- Na fase `CONFERINDO_RETORNO`: `dev` se a linha principal tem a marca `r`, senão `ret`.
- Na fase `ENCERRADA`: `dev`.
- Nas fases `SEPARACAO` e `CONFERINDO_SAIDA`:
  - Se a linha principal tem p com `st=='canc'`: `sai` (a decisão é levada adiante).
  - Se falta a marca `p` na linha principal ou em qualquer acessório: `sep`, com uma exceção. Na fase `CONFERINDO_SAIDA`, um item **sem `t.add`** é antigo e vai para `sai`.
  - Senão: `sai`.

- [ ] **Step 1: Escreva os testes que falham:**
  - `item sem marca p em SEPARACAO fica na separação`;
  - `item com p em todas as linhas vai para a saída`;
  - `kit com acessório sem p fica na separação`;
  - `p cancelado vai para a saída`;
  - `item antigo sem marca p fica na saída` (fase CONFERINDO_SAIDA, sem `add`);
  - `acréscimo (add) em CONFERINDO_SAIDA sem p fica na separação`;
  - `retirado fica na separação`;
  - `EM_CAMPO é alugado`;
  - `retorno com r vai para devolvido, sem r fica em retorno`;
  - `resumo conta novos, retirados, saiConf e aguardando`.
- [ ] **Step 2:** `npx vitest run tests/unit/abas.test.js`. Esperado: falha, porque o módulo não existe.
- [ ] **Step 3:** Implemente `abas.js` (funções puras, sem tocar em `st`).
- [ ] **Step 4:** `npx vitest run`. Esperado: tudo passa.
- [ ] **Step 5: Commit** `feat(expedicao): regra das abas por item`.

### Task 3: Tela da RM por abas

**Files:**
- Modify: `app/src/legacy/app.js`. Novo bloco no fim; import de `ABAS`, `abaDoItem` e `resumoAbas` na linha de imports do topo.
- Test: `tests/servidor-e2e/expedicao-abas.spec.js` (novo).

**Interfaces:**
- Consumes: Task 2.
- Produces (globais do legado):
  - `EXA`: a aba aberta, de `'sep'` a `'dev'`.
  - `abasCard(x): string`: o HTML das abas e da lista da aba aberta.
  - `abaK(x, t): 'p'|'s'|'r'`: a marca que a linha grava, ou seja, `'p'` para um item em sep, `'s'` em sai e `phk(x)` nos outros casos.
  - `saidaBloqueio(x): string|null`: uma das duas mensagens de saída bloqueada, ou `null`.

**Comportamento:**
- **Abas.** A tela da RM (`V.exd`) troca o cartão de itens atual por `abasCard(x)`.
  - Cada aba mostra a contagem e, em sep ou sai, um ponto vermelho (`.dot`) quando `novos + retirados + aguardando > 0`.
  - Ao abrir a RM, a aba inicial é a primeira com itens pendentes da fase atual.
  - Linhas: use `lnRow(x, t, idx, abaK(x,t), ed)` para cada linha do item, mantendo os botões e os guardas atuais.
  - Item com `t.add`: etiqueta `NOVO` e `acrescentado por …`.
  - Item com `t.ret`: linha riscada, etiqueta `RETIRADO` e botão `Guardei na prateleira` (a ação é da Task 4; aqui só o botão chama `guardei(tid)`).
- **Gravação por item.** `lnCtx` passa a usar `abaK(x,t)` no lugar de `phk(x)`.
  - Quando a última linha p de um item é decidida, aplique a esse item a cópia p→s que `advance` faz hoje (linhas ~1492-1494: `canc` e `qtd` copiados com `from:'p'`).
  - Se a fase é `SEPARACAO` e a aba sep fica vazia, a fase passa para `CONFERINDO_SAIDA`, com `xlog(x,'Separação conferida · Fase: Conferência de saída')`.
- **Saída.** "Confirmar saída" chama `saidaBloqueio(x)` antes da regra atual e, se houver bloqueio, mostra a mensagem com `say`.

- [ ] **Step 1: Escreva os testes e2e que falham** (login `expedicao`; crie a RM a partir de uma reserva como em `canceladas.spec.js`):
  - `abas aparecem com contagem`;
  - `confirmar item na Separação move para Conferência de saída`;
  - `separação vazia muda a fase para Conferência de saída`;
  - `acréscimo na saída volta para Separação` (insira um item com `add` via `page.evaluate` na fase CONFERINDO_SAIDA; ele aparece em Separação com NOVO, e "Confirmar saída" mostra `Separe ou guarde os itens da aba Separação antes de confirmar a saída`);
  - `conferido não muda quando um item é acrescentado` (as marcas s existentes continuam iguais).
- [ ] **Step 2:** Rode só este spec. Esperado: falha.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode este spec e `canceladas.spec.js`, depois `npx vitest run`. Esperado: tudo passa.
- [ ] **Step 5: Commit** `feat(expedicao): RM organizada em abas por etapa`.

### Task 4: Acrescentar, retirar, guardar e parceiro

**Files:**
- Modify: `app/src/legacy/app.js` (bloco novo no fim).
- Test: `tests/servidor-e2e/expedicao-abas.spec.js`.

**Interfaces:**
- Consumes: Task 3 (`abasCard`, `EXA`); `use(n,a,b).free`; `RESA()`, `rk(r)`, `S.res`; `xlog`, `ev`, `uev`, `rawUnit`.
- Produces:
  - `canAcr()` e `canLoc()` (definições em Global Constraints).
  - `acrDlg()` e `acrGo()`: o acréscimo de equipamento e quantidade. Fica nas abas sep e sai, como o botão `+ Acrescentar item` no rodapé de `abasCard`.
  - `retirar(tid)`.
  - `guardei(tid)`.
  - `parcGo(eq, q, fornecedor)`: Locação, Comercial, Gestão e admin.
  - `parcRecomendar(eq, q)`: Expedição.
  - `parcAprovar(i, fornecedor)` e `parcRecusar(i)`.
  - `x.pend: [{eq, q, por, em}]`, que vai para `extra` da expedição sozinho pelo adaptador.

**Comportamento:**
- **`acrGo`.** Se `use(eq, x.sp, x.rp).free >= q`:
  - cria um item `{..., add:{por:me(), em:Date.now()}}` em `x.items`;
  - soma `q` na linha de `S.res` da mesma reserva (`rk(r)==x.rk`) e equipamento com origem `PRÓPRIO`, ou cria essa linha com os campos da reserva;
  - salva.
  - Se o banco recusar por estoque, a recusa atual da store aparece sem mudança.
- **`acrGo` sem estoque.** O diálogo mostra `Sem estoque próprio de DD/MM a DD/MM` e um campo Parceiro.
  - Com `canLoc()`: o botão é `Pegar de parceiro` → `parcGo`, que cria a linha em `S.res` com `o:'PARCEIRO'` e `fn`. Não cria item na expedição, como as reservas de parceiro hoje.
  - Só com `canExp()`: o botão é `Recomendar parceiro` → `parcRecomendar`, que empurra para `x.pend`.
- **Pedidos pendentes.** `abasCard` mostra cada `x.pend` como `Aguardando Locação: pegar de parceiro` acima das abas. Para `canLoc()`, aparecem `Aprovar parceiro` (pede o fornecedor e faz `parcGo`, depois remove o pendente) e `Recusar` (remove o pendente). As duas ações vão para o histórico.
- **`retirar`.**
  - Item sem nenhuma marca p: remove o item, desconta `q` da linha da reserva (apaga a linha se chegar a 0) e solta a unidade com `uev`.
  - Item com alguma marca p: grava `t.ret={por,em}` e não mexe na reserva.
- **`guardei`.** Remove o item, desconta da reserva, solta a unidade e registra com `xlog` `Guardado na prateleira: <eq> ×<q>`.
- **Permissões.** Todas as ações checam a permissão. Sem ela, mostram `Só o setor Expedição (ou a Gestão) pode ...`, ou para as ações da Locação, `Só a Locação (ou a Gestão) aprova parceiro`.

- [ ] **Step 1: Escreva os testes e2e que falham:**
  - `acrescentar com estoque entra NOVO e soma na reserva` (confira `reserva_itens.qtd` via `sql`);
  - `acrescentar sem estoque recusa e locação pega de parceiro` (`reserva_itens.origem='PARCEIRO'`);
  - `expedição recomenda parceiro e locação aprova` (`entrar` alternando `expedicao` e `locacao`);
  - `retirar antes de separar some e libera`;
  - `retirado só libera no guardei` (`use()` antes e depois via `page.evaluate`);
  - `saída bloqueada com pedido pendente`.
- [ ] **Step 2:** Rode o spec. Esperado: os testes novos falham.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode o spec e depois `npx vitest run`. Esperado: tudo passa.
- [ ] **Step 5: Commit** `feat(expedicao): acrescentar, retirar e parceiro com aprovação da Locação`.

### Task 5: Trava na tela e complemento N°/B

**Files:**
- Modify: `app/src/legacy/app.js` (bloco novo no fim).
- Test: `tests/servidor-e2e/expedicao-abas.spec.js`.

**Interfaces:**
- Consumes: Task 1 (o banco já recusa); Task 4 (`canLoc`, `acrDlg`, `retirar`); `exEdit`, `exCanc`, `resEditar`, `resDlg`/`RN`/`resR`.
- Produces:
  - `rmSaiu(x): boolean` = `['EM_CAMPO','CONFERINDO_RETORNO','ENCERRADA'].includes(x.phase)`.
  - `compLetra(rm): string`: a próxima letra livre a partir de `B`, entre as RMs de `RESA()` e `S.ex` que começam com `<base>/`. A base é `rm.split('/')[0]`.
  - `compDlg()`: abre a nova reserva com `RN` preenchido (`rm:<base>/<letra>`, `job`, `v` do cliente, `c:td()`, `d:x.rp`, `s:'RESERVADO'`).

**Comportamento:**
- **Trava na tela.** Com `rmSaiu(x) && !isG()`:
  - os botões Editar, Cancelar, `+ Acrescentar item` e de retirar somem da RM;
  - chamadas diretas a `exEdit`, `exCanc`, `acrDlg`, `retirar` e a `resEditar` de uma reserva `ALUGADO` ou `DEVOLVIDO` mostram `RM já saiu: só a Gestão edita ou cancela.`;
  - o retorno continua igual.
- **Complemento.**
  - Em RM com `rmSaiu(x)` e fase diferente de `ENCERRADA`, para `canLoc()`: o botão `+ Criar complemento RM <base>/<letra>` chama `compDlg()`.
  - Na RM base, mostre `Complementos: RM 13614/B, …` (expedições ou reservas com a mesma base e sufixo).
  - Na RM com sufixo, mostre `Complemento de RM <base>`.
  - Os dois textos são links que abrem a outra RM.

- [ ] **Step 1: Escreva os testes e2e que falham:**
  - `depois da saída, expedição não vê Editar e Cancelar`;
  - `exEdit direto mostra a mensagem da trava`;
  - `gestão edita RM que já saiu`;
  - `retorno passa pela trava` (login `expedicao`: retorno completo até Encerrada, sem recusa);
  - `locação cria complemento 13614/B e depois /C`;
  - `links entre RM e complemento`.
- [ ] **Step 2:** Rode o spec. Esperado: falha.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode o spec, `canceladas.spec.js` e `npx vitest run`. Esperado: tudo passa.
- [ ] **Step 5: Commit** `feat(expedicao): trava da Gestão após a saída e complemento N°/B`.

### Task 6: Prévia ao vivo na lista e chat com online e "digitando"

**Files:**
- Modify: `app/src/store/presenca.js`, `app/src/legacy/app.js` (bloco novo no fim).
- Test: `tests/unit/presenca.test.js` (acrescentar), `tests/servidor-e2e/expedicao-abas.spec.js`.

**Interfaces:**
- Consumes: Task 2 (`resumoAbas`); `PRES` e `presEntrar` do legado (~linha 1655); `x.log` (`{ts,by,t}`); `chatBox(ch,s)`, `send`.
- Produces:
  - `criarPresenca(...)` ganha `rm(info|null)` e `digitando(canal|null)`. Os dois atualizam o próprio estado e reenviam.
    - `info = {id, rm, aba, acao}`.
    - O callback de `aoMudar` passa a receber também `naRm: [{uid, nome, setor, id, rm, aba, acao}]` (de todos, menos eu) e `digitando: [{uid, nome, canal}]` (de todos, menos eu).
    - O estado enviado passa a ter `rm` e `dig`.
    - `cruzar` e `foco` ficam como estão.
  - `digitando` some sozinho: o legado chama `PRES.digitando(null)` 3 s depois da última tecla.
  - No legado: `exPrevia(x): string`, a segunda linha da prévia.

**Comportamento:**
- **Ao abrir a RM** (`V.exd`): `PRES.rm({id:x.id, rm:x.rm, aba:EXA, acao})`.
  - `acao` é `conferindo a aba <rótulo>` quando `canExp()` e a aba é sep, sai ou ret.
  - Nos outros casos, `acao` é `olhando`.
  - Ao sair da tela: `PRES.rm(null)`.
- **`exRow`** ganha uma camada que acrescenta `exPrevia(x)` com três linhas:
  - o resumo das abas: `Separação 2 (● 2 novos) · Saída 7 de 9 conferidos`, ou só as abas com itens;
  - quem está na RM: `● Ana (Expedição) conferindo a aba Saída`, com uma pessoa por item separado por três espaços;
  - a última alteração, `Última alteração: <by> <t> · há N min`, a partir do último item de `x.log`.
- **Atualização ao vivo.** Com `view=='exp'`, a lista é redesenhada quando a presença muda. Ela já é redesenhada quando os dados mudam.
- **Chat:**
  - o `oninput` do campo do chat chama `PRES.digitando(ch)`;
  - abaixo das mensagens de `ch` aparece `<Nome> está digitando…` para cada pessoa de `digitando` com `canal==ch`;
  - o autor das mensagens que está online ganha `<span class="on"></span>` (bolinha verde) ao lado do nome;
  - o cabeçalho do chat mostra `● N online`.

- [ ] **Step 1: Escreva os testes que falham:**
  - unit `rm e digitando chegam ao outro e somem com null`: dois `criarPresenca` com `transporteLocal` sobre um `BroadcastChannel` falso, como nos testes atuais;
  - e2e `prévia mostra quem está na RM`: dois `page` no mesmo `context`, `expedicao` dentro da RM e `gestao` na lista;
  - e2e `chat mostra digitando e online`.
- [ ] **Step 2:** Rode. Esperado: falha.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** `npx vitest run` e o spec. Esperado: tudo passa. No fim, rode a suíte servidor inteira uma vez e a dev uma vez, uma de cada vez.
- [ ] **Step 5: Commit** `feat(expedicao): prévia ao vivo e chat com online e digitando`.
