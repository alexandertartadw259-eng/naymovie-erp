# Etapa 6 — Expedição, BO, faltas, checklists e fotos no Supabase: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expedições (itens, conferência por linha nas fases p/s/r, retornos parciais, histórico), ocorrências (BO), faltas conhecidas, cancelamentos de expedição, arquivamentos, checklists e fotos passam a ser gravados no Supabase e chegam aos outros aparelhos em tempo real. Valida: uma RM completa, ida e volta, feita em dois aparelhos.

**Architecture:**
- Tudo que está em `S` entra no store da etapa 4 como mais tabelas: o store compara com o snapshot e grava só as linhas que mudaram. A conversão fica num arquivo novo, `store/adaptadores-exp.js`, chamado por `montarCache` e `extrairLinhas`.
- Cada decisão de conferência (`t.cf[k]` / `t.ac[idx][k]`) é uma linha própria em `exp_linhas`, com id fixo calculado de `item|idx|fase`. Assim duas pessoas conferindo linhas diferentes da mesma RM não brigam. Só a linha da expedição (`expedicoes`, onde está a fase) e os BOs têm controle de versão.
- Fotos ganham um módulo próprio, `store/fotos.js` (como o chat da etapa 5): arquivo no bucket `fotos`, uma linha em `fotos`, URL assinada para mostrar. Na camada antiga, `PDB` passa a ser esse módulo, com a mesma interface que o protótipo já usa (`add`, `where(...).get()`, `doc(id).delete()`).

**Tech Stack:** JS puro + Vite, supabase-js, Vitest (fake client + PGlite), Playwright.

**Spec:** docs/superpowers/specs/2026-12-01-migracao-supabase-design.md, seções 5, 6 e 8 (etapa 6).

## Global Constraints

- Nenhum dado falso no projeto de produção. Os testes usam PGlite (`tests/sql/harness.js`) ou o fake (`tests/fixtures/fake-supabase.js`), nunca o projeto real.
- No navegador só entram a URL e a chave pública. O SQL novo é colado pelo dono no SQL Editor (`supabase/migrations/0009_expedicao.sql`, idempotente, pode rodar duas vezes sem erro).
- O modo de teste (sem variáveis do Supabase; E2E com `vite --mode e2e`, porta 5174) continua 100% local, como hoje.
- Regras do protótipo não mudam. As telas continuam lendo `S.ex`, `S.bo`, `S.fk`, `S.exc`, `S.arch`, `S.chk`, `S.lastBackup` e `P` no formato atual.
- Quem e quando vêm do servidor (`tg_carimbo`, `meu_nome()`): o cliente não envia `criado_por`, `por`, `em` nem nome de autor nas colunas carimbadas.
- Só Expedição, Gestão ou admin gravam `expedicoes`, `exp_itens`, `exp_linhas` e `retornos` (`pode_expedir()`, já na 0002). BO, faltas e checklists: qualquer perfil ativo.
- Fotos: JPEG comprimido no aparelho (720 px, qualidade 0,6, como `shrink` já faz); bucket `fotos` privado; URL assinada por 7 dias (604800 s).
- Quebras de linha: `app/src/legacy/app.js`, `app/src/store/*` e os testes novos usam LF; `conferencias.spec.js` e `operacao.spec.js` usam CRLF. No Python, abrir sempre com `io.open(p, encoding='utf8', newline='')`.
- Depois de mexer em `app.js`, regenerar a ponte com `node scripts/legacy-names.mjs`.

## Review Focus

1. **Duas pessoas conferindo a mesma RM ao mesmo tempo, em linhas diferentes:** as duas marcações ficam; nenhuma vê "Alguém alterou isto". Teste na Task 3.
2. **Desmarcar e marcar de novo a mesma linha (ou trocar Confirmado por Qtd alterada):** vira `update` da mesma linha em `exp_linhas`, nunca um `insert` que bate na chave única. Teste na Task 2 (id fixo) e na Task 3 (update).
3. **Dois aparelhos avançando a fase da mesma RM:** o segundo recebe o aviso de conflito e a tela volta à fase do servidor; a RM não pula duas fases. Teste na Task 1 (gatilho) e na Task 3 (conflito).
4. **Foto sem rede:** aparece "Falha ao enviar foto" e a foto não entra na lista como se tivesse sido salva. Teste na Task 4.
5. **Arquivamento de RMs com fotos:** as linhas da expedição somem (filhos em cascata), as fotos daquelas RMs são apagadas do Storage e da tabela, e o BO ligado fica com `expedicao_id` nulo mas continua aberto. Teste na Task 1 (cascata/BO) e na Task 4 (fotos).

---

### Task 1: SQL da etapa 6 (0009_expedicao.sql)

**Files:**
- Create: `supabase/migrations/0009_expedicao.sql`
- Test: `tests/sql/expedicao.test.js`

**Interfaces:**
- Produces:
  - `codigo text unique` e `extra jsonb not null default '{}'` em `expedicoes`, `retornos`, `faltas_conhecidas`; `codigo text` (sem unique) e `extra` em `exp_itens`; `extra` em `exp_linhas`, `bos`, `arquivamentos`.
  - `fotos.por_nome text`, preenchida pelo servidor no insert (`meu_nome()`), e `fotos.contexto` aceitando também `'mt'`.
  - tabela `checklist_marcas (id text primary key, chave text not null, idx int not null, feito boolean not null default true, por uuid default auth.uid(), em timestamptz not null default now())` com RLS de perfil ativo (ler/criar/alterar/apagar) e gatilho `tg_carimbo`.
  - gatilho `tg_exp_fase` em `expedicoes` (before insert or update).
  - publicação `supabase_realtime` contendo também `retornos`, `faltas_conhecidas`, `fotos`, `checklist_marcas`, `arquivamentos`.

Transições de fase aceitas pelo `tg_exp_fase` (as únicas que o protótipo faz: `advance` com `PH[i+1]` e `pessoa`):

| De | Para |
|---|---|
| (insert) | `SEPARACAO` ou `EM_CAMPO` (retorno iniciado a partir da reserva) |
| `SEPARACAO` | `CONFERINDO_SAIDA` |
| `CONFERINDO_SAIDA` | `EM_CAMPO` |
| `EM_CAMPO` | `CONFERINDO_RETORNO` |
| `CONFERINDO_RETORNO` | `ENCERRADA` |

Qualquer outra mudança de `fase` → `raise exception 'Mudança de fase não permitida: % → %' using errcode = '42501'`. Sem `auth.uid()` (carga/servidor) passa livre.

- [ ] **Step 1: Write the failing tests** (`tests/sql/expedicao.test.js`). Usuários: `exp` (Expedição), `loc` (Locação), `adm` (admin, setor Locação), `ges` (Gestão).
  - `expedição guarda codigo e extra e devolve igual`: `exp` insere expedição `codigo 'EXP-1'`, `extra '{"rk":"1|J|2026-01-01|2026-01-02"}'`, item, linha e retorno com `extra` → leitura igual.
  - `Locação não grava expedição, item, linha nem retorno` (erro de RLS em cada insert).
  - `fase anda uma de cada vez`: `SEPARACAO → CONFERINDO_SAIDA → EM_CAMPO → CONFERINDO_RETORNO → ENCERRADA` ok; `SEPARACAO → EM_CAMPO` falha com 42501; `ENCERRADA → EM_CAMPO` falha com 42501; insert direto em `CONFERINDO_SAIDA` falha.
  - `linha de conferência é única por item, idx e fase`: segundo insert com o mesmo `(exp_item_id, idx, fase)` falha com 23505; `update` da mesma linha funciona.
  - `apagar a expedição apaga itens, linhas e retornos; o BO fica sem expedicao_id`: BO com `expedicao_id` da expedição → depois do `delete`, `bos` ainda tem a linha com `expedicao_id` nulo.
  - `Locação grava BO e falta conhecida` (perfil ativo).
  - `foto: por_nome vem do servidor`: `loc` insere com `por_nome 'Outro'` → fica o nome de `loc`; `contexto 'mt'` aceito.
  - `checklist: perfil ativo marca; anônimo não lê`.
  - `tempo real`: `pg_publication_tables` contém as 5 tabelas novas, além das que já estavam.
  - `rodar o arquivo duas vezes não dá erro`.

- [ ] **Step 2: Run** `npx vitest run tests/sql/expedicao.test.js`. Expected: FAIL (colunas e tabela inexistentes).

- [ ] **Step 3: Write `0009_expedicao.sql`**. Tudo idempotente: `add column if not exists`, `create table if not exists`, `drop policy if exists` + `create policy`, `drop trigger if exists` + `create trigger`, `create or replace function`, publicação só para tabela que ainda não está (mesmo bloco `do $$` da 0006).
  - Troca do check de `fotos.contexto`: `alter table ... drop constraint if exists fotos_contexto_check` e recria com `('exp','bo','po','eq','mt')`.
  - `tg_foto_nome`: `before insert`, `new.por_nome := public.meu_nome()` quando há `auth.uid()`.
  - `checklist_marcas`: `alter table ... enable row level security`, 4 políticas `public.ativo()`, gatilho `checklist_marcas_carimbo` com `tg_carimbo`.

- [ ] **Step 4: Run** `npx vitest run tests/sql`. Expected: PASS em todos (inclui `rls.test.js`, `seguranca.test.js` e `trava-estoque.test.js`, sem regressão).

- [ ] **Step 5: Commit** `feat(banco): 0009 — expedição, BO, faltas, checklists e fotos (códigos, extra, fase uma por vez)`.

### Task 2: Conversão da expedição (adaptadores-exp.js)

**Files:**
- Create: `app/src/store/adaptadores-exp.js`
- Modify: `app/src/store/adaptadores.js` (chama as funções novas; `hist` aceita os tipos `bo`, `expedicao`, `exp_cancelada`)
- Test: `tests/unit/store-adaptadores-exp.test.js`

**Interfaces:**
- Consumes: colunas da Task 1.
- Produces:
  - `uuidDe(texto: string): string` — UUID determinístico (mesmo texto → mesmo UUID; formato `xxxxxxxx-xxxx-8xxx-yxxx-xxxxxxxxxxxx`, versão 8, variante `10xx`). Hash síncrono de 128 bits (por exemplo, quatro FNV-1a de 32 bits com sementes diferentes); não precisa ser criptográfico.
  - `montarExp(T, hist): { ex, exc, bo, fk, arch, chk, lastBackup }` — `T` são as tabelas lidas, `hist` é o `Map` de eventos por `tipo|ref_id` que `montarCache` já monta. `montarCache` passa a pôr esses campos em `S`.
  - `extrairExp(S, L, novo)` — preenche em `L` os `Map`s `expedicoes`, `exp_itens`, `exp_linhas`, `retornos`, `bos`, `faltas_conhecidas`, `arquivamentos`, `checklist_marcas` (id → linha), e registra eventos novos com a função `novo(obj, linha)` que `extrairLinhas` já usa. Garante `_id` nos objetos com a mesma função `ids()` (exportar de `adaptadores.js`).

Mapeamento (o que não está na tabela vai para `extra` e volta igual, inclusive `ts` e `by` locais):

| Tabela | Coluna ← campo do protótipo |
|---|---|
| `expedicoes` | `id ← x._id`, `codigo ← x.id`, `rm`, `job ← x.job \|\| '(sem job)'`, `cliente ← cli`, `saida_prevista ← sp`, `retorno_previsto ← rp` (`''` → nulo), `fase ← phase`, `retirou_nome/doc ← ret_by/ret_doc`, `devolveu_nome/doc ← dev_by/dev_doc`, `itinerario ← it \|\| {}`; fora do `extra`: `items`, `log`, `rets` |
| `exp_itens` | `id ← t._id`, `expedicao_id ← x._id`, `codigo ← String(t.id)` (volta como número quando for numérico), `equipamento ← eq`, `qtd ← qty`, `unidade_id ← unit \|\| null`, `estado_saida ← es`, `estado_retorno ← er`, `obs_saida ← os_o`, `obs_retorno ← or_o`, `retorno_feito ← !!retDone`, `bo_feito ← !!boDone`, `ordem ←` posição em `x.items`; fora do `extra`: `cf`, `ac` |
| `exp_linhas` | uma por decisão: `idx 'm'` para `t.cf[k]`, `idx` do acessório para `t.ac[idx][k]`; `id ← uuidDe(t._id+'\|'+idx+'\|'+k)`, `exp_item_id ← t._id`, `fase ← k`, `status ← o.st`, `qtd_prevista ← o.q0`, `qtd ← o.q`, `motivo ← o.m`, `obs ← o.o`, `veio_de ← o.from` só quando for `'p'` ou `'s'` e diferente de `k` |
| `retornos` | `id ← r._id`, `expedicao_id ← x._id`, `codigo ← r.id`, `trouxe`, `recebeu`, `antes_do_prazo ← !!early`, `final ← !!final`, `linhas ← lines` |
| `bos` | `id ← b._id`, `codigo ← b.id`, `equipamento ← eq`, `unidade_id ← unit \|\| null`, `patrimonio ← pat`, `rm`, `expedicao_id ←` `_id` da expedição cujo `id == b.exid` (nulo se não houver; `exid` fica no `extra`), `qtd ← qty`, `descricao ← desc`, `status ← st`, `lembrete ← !!rem`, `pecas_devolvidas ← !!dev`; `hist` → eventos `tipo 'bo'` |
| `faltas_conhecidas` | `id ← f._id`, `codigo ← f.id`, `equipamento ← eq`, `idx`, `peca ← name`, `qtd ← q`, `rm`, `aberta ← !!open`, `retorno_id ←` `_id` do retorno cujo `id == f.rid` (senão nulo; `rid` fica no `extra`) |
| `arquivamentos` | `id ← a._id`, `arquivo ← file`, `rms`, `autorizado_nome ← by`; `S.lastBackup` = maior `ts` dos arquivamentos (sem nenhum: `undefined`) |
| `checklist_marcas` | `id ← chave+'\|'+i`, `chave`, `idx ← i`, `feito ← !!v`, para cada `S.chk[chave][i]` |

Eventos (`novo()`): `x.log` → `tipo 'expedicao'`, `ref_id = x._id`, `texto = l.t`, do mais antigo para o mais novo; `b.hist` → `tipo 'bo'`, `ref_id = b._id`, `texto 'BO: '+st`; `S.exc` → `tipo 'exp_cancelada'`, `ref_id = null`, `texto 'Expedição cancelada: RM '+rm`. Na volta: `x.log` em ordem crescente de `ts` (o protótipo usa `push`); `b.hist` e `S.exc` mais novo primeiro (`unshift`). Expedição sem eventos fica com `log: []`.

- [ ] **Step 1: Write the failing tests** (`tests/unit/store-adaptadores-exp.test.js`):
  - `uuidDe é determinístico e tem formato de UUID` (mesma entrada → igual; entradas diferentes → diferentes; regex de UUID).
  - `expedição completa vai e volta igual`: uma `x` com 2 itens (um com unidade), `cf` em `p` e `s`, `ac['0'].r` com `{st:'qtd', q0:2, q:1, m:'Faltando', from:'s'}`, um retorno parcial, `it.trechos` e `rk` → `extrairExp` → linhas → `montarExp` devolve `x` igual (mesmos `id` numéricos de item, mesmo `log`).
  - `trocar a decisão de uma linha mantém o id da linha` (`cf.s` de `conf` para `qtd` → mesmo `id` em `exp_linhas`).
  - `BO liga à expedição pelo exid e guarda o histórico em eventos tipo bo`.
  - `falta conhecida liga ao retorno pelo rid`.
  - `checklist: S.chk vira uma linha por item marcado e volta igual`.
  - `lastBackup é o arquivamento mais recente`.
  - `S.exc vai para eventos exp_cancelada e volta mais novo primeiro`.

- [ ] **Step 2: Run** `npx vitest run tests/unit/store-adaptadores-exp.test.js`. Expected: FAIL (módulo inexistente).

- [ ] **Step 3: Implement** `adaptadores-exp.js` e as chamadas em `montarCache` / `extrairLinhas`.

- [ ] **Step 4: Run** `npx vitest run tests/unit`. Expected: PASS em todos (`store-adaptadores.test.js` sem regressão).

- [ ] **Step 5: Commit** `feat(store): conversão da expedição, BO, faltas, arquivamentos e checklists`.

### Task 3: Expedição no store

**Files:**
- Modify: `app/src/store/index.js`, `app/src/store/chaves.js`, `tests/fixtures/fake-supabase.js`
- Test: `tests/unit/store-sync.test.js`

**Interfaces:**
- Consumes: `extrairExp` / `montarExp` (Task 2).
- Produces:
  - `TABELAS` com mais `expedicoes`, `exp_itens`, `exp_linhas`, `retornos`, `bos`, `faltas_conhecidas`, `arquivamentos`, `checklist_marcas`; todas também em `PLANAS`; `VERSIONADAS` com mais `expedicoes` e `bos`.
  - `CHAVES_LOCAIS = ['pend']` (o backup gerado e ainda não confirmado é do aparelho que baixou os arquivos).

Ordem em `enviarTudo` (pais antes dos filhos, por causa das chaves estrangeiras): depois de `unidades` e antes de `manutencoes` → `expedicoes`, `exp_itens`, `exp_linhas`, `retornos`, `bos`; depois de `pedidos_compra` → `faltas_conhecidas`, `arquivamentos`, `checklist_marcas`; `eventos` continua por último.

- [ ] **Step 1: Write the failing tests** (`store-sync.test.js`):
  - `nova expedição grava expedição, itens e linhas, nessa ordem` (ordem dos `insert` no `fake.log`).
  - `duas pessoas conferem linhas diferentes da mesma RM: nenhuma recusa` (dois stores no mesmo fake, cada um marca uma linha, os dois descarregam; o servidor tem as duas linhas; nenhum `aviso`).
  - `trocar a decisão de uma linha faz update, não insert`.
  - `desmarcar uma linha apaga a linha em exp_linhas`.
  - `avançar a fase com versão velha avisa CONFLITO e a tela recebe a fase do servidor`.
  - `arquivar (tirar a expedição de S.ex) apaga a expedição`.
  - `CHAVES_LOCAIS é só pend`.

- [ ] **Step 2: Run** `npx vitest run tests/unit/store-sync.test.js`. Expected: FAIL.

- [ ] **Step 3: Implement**: listas e ordem em `index.js`; `chaves.js`; no fake, as 8 tabelas novas na lista e `expedicoes`/`bos` nas versionadas.

- [ ] **Step 4: Run** `npx vitest run`. Expected: PASS em todos.

- [ ] **Step 5: Commit** `feat(store): expedição, BO, faltas, arquivamentos e checklists no Supabase`.

### Task 4: Módulo de fotos (store/fotos.js)

**Files:**
- Create: `app/src/store/fotos.js`
- Modify: `tests/fixtures/fake-supabase.js` (tabela `fotos` com `id`, `em`, `por_nome` preenchidos no insert; `storage.remove(paths)` registrado em `fake.log`; possibilidade de falhar o `upload`)
- Test: `tests/unit/store-fotos.test.js`

**Interfaces:**
- Produces:
  - `criarFotos({ client, aviso, seg = 604800 })` → `{ carregar(): Promise<Foto[]>, add(o): Promise<void>, where(campo, '==', valor): { get(): Promise<{ docs: { id, data(): Foto }[] }> }, doc(id): { delete(): Promise<void> }, aoMudar(fn(L: Foto[])), parar() }`;
  - `Foto` = formato do protótipo `{ _id, ex, item, kind, d, by, ts }`, com `d` = URL assinada;
  - `fotoDe(linha, url)` e `linhaDe(o, caminho)`, exportadas para teste.
- Mapeamento `linhaDe(o, caminho)`:
  - `contexto = ['bo','po','mt'].includes(o.kind) ? o.kind : 'exp'`;
  - `ref_id = String(o.ex)`, `item_ref = o.item == null ? null : String(o.item)`, `tipo = o.kind`, `caminho`;
  - não envia `por`, `por_nome` nem `em`.
- Caminho no Storage: `contexto + '/' + ref_id + '/' + crypto.randomUUID() + '.jpg'`.
- `fotoDe(l, url)`: `ex = l.ref_id`, `item` = número quando `item_ref` for numérico (os itens da expedição têm id numérico), `kind = l.tipo`, `d = url`, `by = l.por_nome || ''`, `ts = Date.parse(l.em)`.

- [ ] **Step 1: Write the failing tests** (`tests/unit/store-fotos.test.js`):
  - `carrega as 300 mais novas com URL assinada`.
  - `add: envia o JPEG ao bucket fotos, grava a linha e a foto aparece na lista; o eco do tempo real não duplica` (a `d` de entrada é um data URL `data:image/jpeg;base64,...`).
  - `sem rede no upload: avisa "Falha ao enviar foto", rejeita e não grava linha`.
  - `where("ex","==",id).get() devolve as fotos daquela RM`.
  - `doc(id).delete() apaga a linha e o arquivo do Storage`.
  - `INSERT de outro aparelho entra com URL assinada; DELETE sai`.
  - `ao reconectar, recarrega`.

- [ ] **Step 2: Run** `npx vitest run tests/unit/store-fotos.test.js`. Expected: FAIL (módulo inexistente).

- [ ] **Step 3: Implement `fotos.js`**: `select('*').order('em', {ascending:false}).limit(300)` + `createSignedUrls`; data URL → `Blob` com `fetch(d).then(r => r.blob())`; `upload(caminho, blob, { contentType: 'image/jpeg' })`, depois `insert(linha).select('*')`; canal `fotos-etapa6` com `postgres_changes` INSERT e DELETE em `fotos`; ao `SUBSCRIBED` pela segunda vez, recarrega; cada mudança chama `aoMudar` com a lista mais nova primeiro (o protótipo usa `P.unshift`).

- [ ] **Step 4: Run** `npx vitest run`. Expected: PASS em todos.

- [ ] **Step 5: Commit** `feat(store): fotos no Storage do Supabase`.

### Task 5: Ligar às telas

**Files:**
- Modify: `app/src/main.js`, `app/src/state.js` (`fotos: null` em `st`), `app/src/legacy/app.js` (bloco "etapa 6" antes da ponte)
- Test: `tests/unit/store-boot.test.js`, `tests/e2e/` (suíte existente: o modo local não muda)

**Interfaces:**
- Consumes: `criarFotos` (Task 4); store com a expedição (Task 3).
- Produces: `st.fotos`, criado em `main.js` só no modo Supabase com `aviso: m => globalThis.say?.(m)`; global `FOTOS6 = st.fotos` na camada antiga.

- [ ] **Step 1: Write the failing test** (`store-boot.test.js`): `no modo Supabase, o boot cria st.fotos e carrega as fotos em P` (mesmo padrão de `st.chat`).

- [ ] **Step 2: Run** `npx vitest run tests/unit/store-boot.test.js`. Expected: FAIL.

- [ ] **Step 3: Implement**, em `app.js`, quando `FOTOS6` existe:
  - `PDB = FOTOS6` (o `addPh`, o backup `bkGen` e o `bkConfirm` já usam `PDB.add`, `PDB.where('ex','==',id).get()` e `PDB.doc(id).delete()`);
  - o `start` (depois de `usarCache`) faz `P = await FOTOS6.carregar()`;
  - `FOTOS6.aoMudar(L => { P = L; ... })`, redesenhando como o `onSnapshot` antigo do `PDB` fazia (`itemDlg(cur.item)` com o diálogo aberto, senão `render()` na tela `exd`);
  - o `logout` chama `FOTOS6.parar()` e zera `P`;
  - `addPh` no modo Supabase não grava `KEY+'p'` no localStorage e não faz `P.unshift` (a lista vem do `aoMudar`);
  - regenerar a ponte.

- [ ] **Step 4: Run** `npx vitest run`, depois `npx playwright test`. Expected: PASS em todos.

- [ ] **Step 5: Commit** `feat(telas): expedição, BO, checklists e fotos ligados ao Supabase`.

### Task 6: Guia de validação do dono

**Files:**
- Create: `docs/etapa6-expedicao.md`

- [ ] **Step 1: Escrever o guia**, no estilo de `docs/etapa5-chat-compras.md`, com links diretos (`https://supabase.com/dashboard/project/hqgidrhsddvkaqpkffgs/sql/new`) e uma tarefa por vez:
  1. rodar `0009_expedicao.sql` (resultado esperado: "Success. No rows returned");
  2. criar uma reserva de teste (`TESTE ETAPA 6`) e iniciar a expedição no Chrome (usuário Expedição);
  3. no Edge (outro usuário), abrir a mesma RM e ver as conferências aparecerem; conferir uma linha em cada aparelho ao mesmo tempo;
  4. foto de saída no celular aparece no PC;
  5. avançar até Alugado; retorno parcial com um acessório faltando → BO lembrete e falta conhecida aparecem para Manutenção;
  6. retorno final e encerramento; F5 nos dois aparelhos mantém tudo;
  7. usuário de Locação vê a RM mas não consegue avançar a fase;
  8. checklist marcado num aparelho aparece no outro;
  9. limpeza: SQL com `select` antes do `delete` (reserva, expedição, BO, falta, fotos da RM de teste; arquivos do Storage pelo link do bucket `fotos`).
  - Seção "Depois desta etapa nada mais fica só no computador", exceto o backup gerado e ainda não confirmado (fica no aparelho que baixou os arquivos).

- [ ] **Step 2: Commit** `docs: guia de validação da etapa 6`.

---

## Rulings do plano

- **Conferência por linha em tabela própria, fase com versão.** Custo se errado: ficar tudo num documento só daria conflito toda vez que duas pessoas conferissem a mesma RM.
- **Itens da expedição sem controle de versão** (o último a gravar vence, por item). Mudanças em item (estado, observação) são raras e feitas por uma pessoa. Custo se errado: uma observação de item sobrescrita.
- **Foto sem rede não entra em fila**: a pessoa vê o aviso e tira de novo. Foto em fila guardaria megabytes no aparelho.
- **Arquivo enviado e linha recusada** (raro) deixa um arquivo órfão no Storage, porque só a Gestão apaga arquivos. A limpeza do arquivamento trimestral cobre.
- **URL de foto vale 7 dias**; recarregar a página assina de novo.
- **QR e unidades a identificar** não mudam nada no banco: usam `unidades` (etapa 4) e as telas atuais.
- **O backup pendente (`S.pend`) fica no aparelho** que gerou os arquivos; o registro do arquivamento concluído vai para `arquivamentos`, que só a Gestão lê (como na 0002).
