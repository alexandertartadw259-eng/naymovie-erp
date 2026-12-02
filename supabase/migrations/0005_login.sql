-- Naymovie ERP — etapa 3: login.
-- Depois de trocar a senha no Auth, o próprio usuário desliga o aviso de "trocar senha no primeiro acesso".
create or replace function public.senha_trocada() returns void
  language sql volatile security definer set search_path = public as $$
  update perfis set must_change = false where id = auth.uid() and ativo
$$;
revoke execute on function public.senha_trocada() from public, anon;
grant execute on function public.senha_trocada() to authenticated;
