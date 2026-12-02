# Etapa 3 — Login real (Supabase Auth), perfis, troca de senha, Administração: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** O app entra com login e senha do Supabase Auth, carrega o perfil (setor, admin, abas), força a troca de senha no primeiro acesso, e a tela Administração cria/edita/bloqueia/exclui usuários pela Edge Function `admin-users`.

**Architecture:** `app/src/auth.js` expõe uma API única com dois backends: Supabase (quando `VITE_SUPABASE_URL`/`VITE_SUPABASE_KEY` existem) e perfis de teste (só em `import.meta.env.DEV` sem configuração — usado pelos testes E2E na porta 5174, modo `e2e`). A camada legada (`app.js`) troca `loadUsers/chkSes/lgView/doLogin/logout/pwSave/admView/usSave/usDel/usImport` por chamadas a essa API. A Edge Function é um arquivo único `supabase/functions/admin-users/index.ts` com `handle(req, deps)` testável e `Deno.serve` só no Deno.

**Tech Stack:** @supabase/supabase-js v2, Supabase Edge Functions (Deno), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-01-migracao-supabase-design.md` (§5 Login, §6.4, §6.5, §8 etapa 3)

## Global Constraints
- Login `maria` → e-mail `maria@naymovie.app`. Login: `^[a-z0-9._-]{2,40}$`.
- No navegador só URL + chave publishable. A chave secreta só existe dentro da Edge Function (variável padrão do Supabase).
- Primeiro acesso troca senha (`must_change`); senha ≥ 6 caracteres, recusar `admin123`, `trocar123`, `123456`.
- Último administrador ativo não pode ser excluído, rebaixado nem bloqueado; ninguém exclui/rebaixa/bloqueia a si mesmo.
- Criar usuário nunca reaproveita conta existente: login repetido = erro "Esse login já existe".
- Usuário bloqueado (`ativo=false`) não entra e é banido no Auth.
- O build de produção não contém os perfis de teste nem a tela de escolha de perfil.
- Visual do protótipo mantido (mesma tela de login "Entrar" com Login/Senha, mesma Administração).

## Review Focus
1. Perfil inexistente para um usuário Auth válido (criado à mão no painel) → mensagem clara e sessão encerrada.
2. Sessão restaurada de um usuário que foi bloqueado depois → sai na hora.
3. Senha errada 5× → mesma espera de 30 s do protótipo.
4. Edge Function chamada por não-admin ou sem token → 401/403, sem efeito.
5. Troca de login de um usuário (muda o e-mail no Auth) e o próprio admin trocando o próprio nome/login.

---

### Task 1: SQL — `senha_trocada()`
**Files:** Create `supabase/migrations/0005_login.sql`; Test `tests/sql/login.test.js`.
- `public.senha_trocada()` SECURITY DEFINER: `update perfis set must_change=false where id=auth.uid()`; execute só para `authenticated`.
- [ ] Teste: usuário com must_change=true chama → false; anônimo não executa.

### Task 2: Edge Function `admin-users`
**Files:** Create `supabase/functions/admin-users/index.ts`; Test `tests/unit/admin-users.test.js`.
**Produces:** POST JSON `{acao:'listar'|'criar'|'editar'|'excluir', ...}` com `Authorization: Bearer <jwt do usuário>` → `{ok:true, ...}` ou `{erro:'mensagem em português'}` com 4xx.
- `handle(req, deps)`; `deps = { quem(token) → {id}|null, perfil(id), perfis(), criarAuth(email,senha), atualizarAuth(id,{email?,password?,ban?}), excluirAuth(id), inserirPerfil(p), atualizarPerfil(id,p) }`.
- [ ] Testes: sem token 401; não-admin 403; criar (e-mail fictício, must_change, login repetido 409, senha curta 400); editar (último admin, si mesmo, troca de login muda e-mail, senha nova volta must_change, bloquear bane); excluir (si mesmo e último admin recusados); listar devolve todos os campos.

### Task 3: `auth.js` (API única, dois backends)
**Files:** Create `app/src/auth.js`, `app/src/supabase.js`; Test `tests/unit/auth.test.js`; Modify `package.json` (+ `@supabase/supabase-js`).
**Produces:** `createAuth({client, fetch, url})` e `auth` (instância padrão) com `modo` ('supabase'|'teste'), `iniciar() → U|null`, `entrar(login, senha) → U`, `sair()`, `trocarSenha(atual|null, nova)`, `usuarios() → [{id,u,n,f,admin,on,must,tabs}]`, `salvarUsuario(x)`, `excluirUsuario(id)`, `perfisTeste` (só modo teste). `U = {id,u,n,f,admin,tabs,must}`.
- [ ] Testes com cliente falso: login vira e-mail; credencial inválida → "Login ou senha inválidos"; sem perfil ou bloqueado → sai e "Acesso bloqueado. Fale com o administrador."; trocarSenha valida senha atual, atualiza e chama `senha_trocada`; chamadas admin vão para `/functions/v1/admin-users` com o token.

### Task 4: Ligar a camada de telas
**Files:** Modify `app/src/legacy/app.js`, `app/src/main.js`, `playwright.config.js`, `vite.config.js`, `tests/unit/legacy-bridge.test.js` (se preciso).
- Modo teste: tela de escolha de perfil (como hoje). Modo Supabase: tela do protótipo (Login, Senha, Entrar), espera de 30 s após 5 erros, troca de senha obrigatória, "Alterar minha senha" pede a atual, Administração lista via `usuarios()`, Novo/Editar/Excluir via Edge Function, "Importar equipe da planilha" cria com senha inicial informada pelo admin (não mais `trocar123` fixo).
- Playwright passa a subir `vite --mode e2e --port 5174` (sem configuração = modo teste).
- [ ] Toda a suíte E2E continua verde; novo teste E2E do modo teste para "Alterar minha senha" e Administração.
- [ ] `dist-clean`: build sem `DEV_PROFILES`/"Modo desenvolvimento".

### Task 5: Guia do dono
**Files:** Create `docs/etapa3-login.md` — passo a passo com links diretos: criar o primeiro admin no painel, rodar `0005_login.sql`, publicar a Edge Function pelo editor do painel, criar `.env.development.local`, testar entrando com cada setor.
