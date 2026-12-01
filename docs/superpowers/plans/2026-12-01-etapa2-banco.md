# Etapa 2 — Banco de dados (tabelas, RLS, Storage, seed): plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Migrations SQL do Supabase (tabelas, funções auxiliares, RLS, Storage, Realtime) e o gerador do seed a partir dos dados da planilha, tudo testado localmente.

**Architecture:** `supabase/migrations/*.sql` em ordem numérica. Testes rodam as migrations num Postgres em WASM (PGlite) com stubs mínimos do que o Supabase fornece (`auth.users`, `auth.uid()`, papéis `anon`/`authenticated`, `storage`, publicação `supabase_realtime`). O seed é gerado por `scripts/import/make-seed.mjs` em `scripts/import/out/seed.sql` (gitignored).

**Tech Stack:** Postgres 15+ (Supabase), @electric-sql/pglite (testes), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-migracao-supabase-design.md` (§6.3, §6.4, §6.6, §7)

## Global Constraints
- RLS ligado em **todas** as tabelas de `public`. Sem política = sem acesso. Nenhuma política para `anon`.
- Usuário autenticado sem linha ativa em `perfis` não lê nem grava nada.
- Setores: Gestão, Locação, Expedição, Estoque, Manutenção, Compras, Diretoria, Financeiro, Comercial, Outro.
- Expedição (`expedicoes`, `exp_itens`, `exp_linhas`, `retornos`): leitura por todos os ativos; escrita só setor Expedição ou gestão (`admin` ou setor Gestão).
- Mensagens: lê se gestão, ou origem/destino = meu setor, ou `par` me inclui, ou é chat de RM; grava só com `setor_origem` = meu setor (intervenção com `par` só gestão); `chave_unica` UNIQUE; sem update; delete só admin.
- Compras: mudança de etapa validada no banco — Compras avança Solicitado→Em análise→Aguardando aprovação e Cartão liberado→Comprado; Diretoria/admin avança Aguardando aprovação→Aprovado→Cartão liberado e recusa; qualquer ativo marca Comprado→Recebido.
- Nada de dados da planilha em arquivo versionado (o seed fica em `scripts/import/out/`).
- Buckets `fotos` e `equipamentos` privados.

## Review Focus
1. Usuário com perfil `ativo=false` continua lendo dados → deve ser bloqueado (teste na Task 3).
2. Setor grava mensagem fingindo outro `setor_origem` → negado (Task 3).
3. Datas invertidas/vazias da planilha quebrando o seed → seed carrega com nulos e sem CHECK de ordem de datas (Task 5).
4. Nome de equipamento em reserva que não existe no catálogo (ex.: PAR 64) → reserva importa com `equipamento_id` nulo (Task 5).
5. Duas abas abertas gerando o mesmo alerta → segunda inserção com mesma `chave_unica` falha sem erro visível no app (Task 3 cobre o banco).

---

### Task 1: Harness de testes SQL
**Files:** Create `tests/sql/harness.js`, `tests/sql/stubs.sql`, `tests/unit/sql-harness.test.js`; `vitest.config.js` inclui `tests/sql/**/*.test.js`.
**Interfaces — Produces:** `newDb(): Promise<PGlite>` (stubs + todas as migrations aplicadas); `asUser(db, uid|null, fn)` (executa `fn` com `role authenticated` e `request.jwt.claims` = `{sub:uid}`; `null` = `anon`); `mkUser(db, {setor, admin, ativo}) → uid` (insere em `auth.users` e `perfis` como superusuário).
- [ ] Teste: `newDb()` cria o banco e `select auth.uid()` como `asUser(db,'<uuid>')` devolve o uuid.
- [ ] FAIL → implementar → PASS → commit `test: harness SQL com PGlite`.

### Task 2: Schema
**Files:** Create `supabase/migrations/0001_schema.sql`; Test `tests/sql/schema.test.js`.
Tabelas e colunas da spec §6.3 (nomes em português, `id uuid default gen_random_uuid()`, `criado_em`, `criado_por default auth.uid()`, `atualizado_em` com trigger). Sem CHECK de ordem de datas em `reservas` (a planilha tem datas invertidas). `reserva_itens.equipamento` texto + `equipamento_id` opcional. Índice único `expedicoes(reserva_id) where fase <> 'ENCERRADA'`.
- [ ] Testes: as 22 tabelas existem; `relrowsecurity` verdadeiro em todas; `exp_linhas` rejeita `status='x'`; segunda expedição ativa para a mesma reserva falha.
- [ ] FAIL → implementar → PASS → commit `feat(db): schema inicial`.

### Task 3: Funções auxiliares e RLS
**Files:** Create `supabase/migrations/0002_rls.sql`; Test `tests/sql/rls.test.js`.
**Produces:** `public.meu_setor()`, `public.sou_admin()`, `public.sou_gestao()`, `public.ativo()` (SECURITY DEFINER, `search_path=public`).
- [ ] Testes: anon não lê `equipamentos`; usuário sem perfil não lê; perfil inativo não lê; Locação lê equipamentos; Locação não insere em `expedicoes`, Expedição insere, Gestão insere; Manutenção→Compras visível para Compras e invisível para Locação; Locação não insere mensagem com `setor_origem='Compras'`; Locação não insere com `par`; gestão insere com `par='Compras|Manutenção'` e Compras vê; mesma `chave_unica` duas vezes falha; Compras não aprova pedido (Aguardando aprovação→Aprovado), Diretoria aprova; Locação não atualiza `empresa`, admin atualiza; ninguém faz update em `eventos`.
- [ ] FAIL → implementar → PASS → commit `feat(db): RLS por setor`.

### Task 4: Storage e Realtime
**Files:** Create `supabase/migrations/0003_storage_realtime.sql`; Test em `tests/sql/rls.test.js`.
Buckets privados `fotos`, `equipamentos` (limite 2 MB, só imagens); políticas em `storage.objects`: ativos leem/gravam nesses buckets, delete só gestão. Publicação `supabase_realtime` recebe `mensagens, expedicoes, exp_itens, exp_linhas, pedidos_compra, reservas, reserva_itens, bos, manutencoes`.
- [ ] Testes: buckets existem e são privados; anon não lê `storage.objects`; tabelas na publicação.
- [ ] FAIL → implementar → PASS → commit `feat(db): storage e realtime`.

### Task 5: Seed da planilha
**Files:** Create `scripts/import/make-seed.mjs` (`buildSeed(DATA): string`), Test `tests/sql/seed.test.js`.
Importa: empresa (CO0), equipamentos (728, spec mesclada), kit_itens (kits com nome no catálogo), kits_sem_vinculo (44), reservas agrupadas por rm|job|c|d com itens (origem PRÓPRIO, `equipamento_id` quando o nome existe), indisponíveis, manutenções abertas (`DATA.mt`), histórico de manutenção (`DATA.bo`) como `eventos tipo='manutencao_historico'`, cancelamentos como `demanda_perdida`. Strings via escape SQL; datas vazias = NULL. Não importa ACESSOS, `DATA.ex`, checklists.
- [ ] Testes (seed carregado no PGlite): 728 equipamentos; soma de linhas de `reserva_itens` = 1062; 44 kits sem vínculo; reserva com nome fora do catálogo tem `equipamento_id` nulo; nome com apóstrofo (`PEOPLE'S CHAIR`) importado igual.
- [ ] FAIL → implementar → PASS → commit `feat(db): gerador do seed`.

### Task 6: Guia de aplicação para o dono
**Files:** Create `docs/etapa2-supabase.md` (passo a passo: criar projeto, desligar confirmação de e-mail, colar 0001→0003 e o seed no SQL Editor, conferir contagens com uma consulta pronta).
- [ ] `npm test` verde → commit `docs: guia da etapa 2`.
