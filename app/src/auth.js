// Login do app. Uma API só, usada pelas telas:
//   iniciar() → U|null · entrar(login, senha) → U · sair() · trocarSenha(atual|null, nova, login)
//   usuarios() → [{id,u,n,f,admin,on,must,tabs}] · salvarUsuario(x) · excluirUsuario(id) · pessoas() → [{id,nome,setor}] · aoSair(cb)
// U = { id, u: login, n: nome, f: setor, admin, tabs: abas liberadas (null = todas), must: trocar senha }.
// No navegador só entram a URL do projeto e a chave pública; o resto passa pela Edge Function admin-users.

import { criarAcessosSupabase } from './store/acessos.js';

export const DOMINIO = 'naymovie.app';
export const emailDe = login => `${String(login).trim().toLowerCase()}@${DOMINIO}`;

const SENHAS_FRACAS = ['admin123', 'trocar123', '123456'];
export function senhaInvalida(nova) {
  if (String(nova).length < 6) return 'Use 6 ou mais caracteres na senha.';
  if (SENHAS_FRACAS.includes(nova)) return 'Escolha uma senha menos óbvia.';
  return '';
}

export const paraTela = p => ({ id: p.id, u: p.login, n: p.nome, f: p.setor, admin: !!p.admin, tabs: p.abas || null, must: !!p.must_change });
const paraLista = p => ({ ...paraTela(p), on: p.ativo !== false });
const BLOQUEADO = 'Acesso bloqueado. Fale com o administrador.';
const MUITAS = 'Muitas tentativas. Aguarde alguns minutos e tente de novo.';
const muitas = e => e && (e.status === 429 || /rate limit|too many/i.test(e.message || ''));
const semRede = e => e && (e.status === 0 || /fetch|network|Failed to fetch/i.test(e.message || '') || e.name === 'AuthRetryableFetchError');

export function createSupabaseAuth({ client, url, key, fetch = globalThis.fetch.bind(globalThis) }) {
  // registro de acessos (Edge Function "acesso" + funções da 0018); falha no registro nunca impede o login
  const acessos = criarAcessosSupabase({ client, url, key, fetch });
  async function carregar() {
    const { data, error } = await client.rpc('meu_perfil');
    if (error) { await client.auth.signOut().catch(() => {}); throw new Error('Não foi possível carregar seu perfil. Tente de novo.'); }
    const p = Array.isArray(data) ? data[0] : data;
    if (!p || !p.ativo) { await client.auth.signOut(); throw new Error(BLOQUEADO); }
    return paraTela(p);
  }

  async function admin(body, fn = 'admin-users') {
    const { data } = await client.auth.getSession();
    const s = data && data.session;
    if (!s) throw new Error('Sua sessão expirou. Entre novamente.');
    let r;
    try {
      r = await fetch(`${url}/functions/v1/${fn}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token, apikey: key },
        body: JSON.stringify(body),
      });
    } catch (e) { throw new Error('Sem conexão com o servidor. Tente de novo.'); }
    let j = {};
    try { j = await r.json(); } catch (e) { /* resposta sem corpo */ }
    if (!r.ok) throw new Error(j.erro || `Falha no servidor (${r.status}).`);
    return j;
  }

  return {
    modo: 'supabase',
    acessos,
    client,                                       // usado pelo store de dados (etapa 4)
    async iniciar() {
      const { data } = await client.auth.getSession();
      if (!data || !data.session) return null;
      try { return await carregar(); } catch (e) { return null; }
    },
    async entrar(login, senha) {
      const { error } = await client.auth.signInWithPassword({ email: emailDe(login), password: senha });
      if (error) {
        if (!semRede(error)) acessos.falhou(login);               // senha errada: registra a tentativa (sem esperar)
        throw new Error(semRede(error) ? 'Sem conexão com o servidor. Tente de novo.' : muitas(error) ? MUITAS : 'Login ou senha inválidos');
      }
      return carregar();
    },
    async sair() { await client.auth.signOut(); },
    async trocarSenha(atual, nova, login) {
      const ruim = senhaInvalida(nova);
      if (ruim) throw new Error(ruim);
      if (atual != null) {
        const { error } = await client.auth.signInWithPassword({ email: emailDe(login), password: atual });
        if (error) throw new Error(semRede(error) ? 'Sem conexão com o servidor. Tente de novo.' : 'Senha atual incorreta');
      }
      const { error } = await client.auth.updateUser({ password: nova });
      if (error) throw new Error(/different|same/i.test(error.message) ? 'A nova senha precisa ser diferente da atual.'
        : /at least|short|weak|characters/i.test(error.message) ? 'A senha é curta demais ou fraca para o servidor. Use mais caracteres, misturando letras e números.'
        : /reauth|recent/i.test(error.message) ? 'Por segurança, saia e entre de novo antes de trocar a senha.'
        : muitas(error) ? MUITAS : 'Não foi possível trocar a senha. Tente de novo.');
      const r = await client.rpc('senha_trocada');
      if (r.error) throw new Error('Senha trocada, mas não consegui registrar. Tente de novo.');
    },
    async usuarios() { return (await admin({ acao: 'listar' })).usuarios.map(paraLista); },
    // perfis ativos (nome e setor) para escolher o responsável de uma frente de BO; sem rede, lista vazia
    async pessoas() { const { data, error } = await client.rpc('pessoas_ativas'); return error ? [] : (data || []).map(p => ({ id: p.id, nome: p.nome, setor: p.setor })); },
    async salvarUsuario(x) {
      const body = { acao: x.id ? 'editar' : 'criar' };
      if (x.id) body.id = x.id;
      Object.assign(body, { login: x.u, nome: x.n, setor: x.f, admin: !!x.admin, ativo: x.on !== false, abas: x.tabs ?? null });
      if (x.senha) body.senha = x.senha;
      return admin(body);
    },
    async excluirUsuario(id) { return admin({ acao: 'excluir', id }); },
    // agente de orçamentos: a IA reescreve a orientação (Edge Function analisar-orcamento); falha → o app usa o texto-modelo
    async orientar(body) { return (await admin(body, 'analisar-orcamento')).texto; },
    aoSair(cb) { client.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') cb(); }); },
  };
}

// Escolhe o login: Supabase quando configurado; perfis de teste só no modo de desenvolvimento sem configuração.
export async function criarAuth() {
  if (import.meta.env.MODE === 'servidor') {
    const { createServidorAuth } = await import('./auth-servidor.js');
    return createServidorAuth();
  }
  const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_KEY;
  if (url && key) {
    const { createClient } = await import('@supabase/supabase-js');
    const client = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'nm-auth' } });
    return createSupabaseAuth({ client, url, key });
  }
  if (import.meta.env.DEV) {
    const { createDevAuth } = await import('./auth-dev.js');
    return createDevAuth();
  }
  throw new Error('Supabase não configurado (VITE_SUPABASE_URL e VITE_SUPABASE_KEY).');
}
