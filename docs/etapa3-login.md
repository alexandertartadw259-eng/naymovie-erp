# Etapa 3 — Como ligar o login no Supabase

Nenhuma chave secreta passa por arquivo ou chat. Substitua `<ref>` pelo código do projeto.

1. **Comando 6:** SQL Editor (`/project/<ref>/sql/new`) → cole `supabase/migrations/0005_login.sql` → Run.
2. **Primeiro administrador:** Authentication → Users (`/project/<ref>/auth/users`) → Add user → Create new user: e-mail `<login>@naymovie.app`, senha escolhida pelo dono, **Auto Confirm User** marcado. Depois, no SQL Editor:
   ```sql
   insert into public.perfis (id, login, nome, setor, admin, ativo, must_change)
   select id, '<login>', '<Nome>', 'Gestão', true, true, false from auth.users where email = '<login>@naymovie.app';
   ```
3. **Função `admin-users`:** Edge Functions (`/project/<ref>/functions`) → Deploy a new function → Via Editor → nome `admin-users` → cole `supabase/functions/admin-users/index.ts` → Deploy. A função lê a chave do servidor das variáveis padrão do Supabase (`SUPABASE_SERVICE_ROLE_KEY` ou `SUPABASE_SECRET_KEYS`) e confere sozinha se quem chama é administrador ativo. Se o navegador acusar "Invalid JWT", desligue "Verify JWT with legacy secret" nos detalhes da função.
4. **App no computador:** arquivo `.env.development.local` na raiz (fora do Git) com `VITE_SUPABASE_URL` e `VITE_SUPABASE_KEY` (chave publishable). `npm run dev` → entrar com o login.
5. **Validação:** Administração lista os usuários; criar um usuário de outro setor; sair; entrar com ele; a troca de senha é obrigatória no primeiro acesso.

Testes automáticos não usam o Supabase: `npx playwright test` sobe `vite --mode e2e` na porta 5174 com perfis de teste (que não entram no build de produção).
