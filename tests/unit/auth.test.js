// Login pelo Supabase: o app fala com o Auth e com a Edge Function por esta API.
import { test, expect, beforeEach } from 'vitest';
import { createSupabaseAuth, emailDe } from '../../app/src/auth.js';

let perfil, chamadas, sessao, senhaCerta, client, fetchLog;

beforeEach(() => {
  perfil = { id: 'u1', login: 'maria', nome: 'Maria', setor: 'Locação', admin: false, ativo: true, must_change: true, abas: ['res'] };
  chamadas = []; fetchLog = []; sessao = null; senhaCerta = 'certa1';
  client = {
    auth: {
      getSession: async () => ({ data: { session: sessao } }),
      signInWithPassword: async ({ email, password }) => {
        chamadas.push(['login', email]);
        if (password !== senhaCerta) return { error: { message: 'Invalid login credentials', status: 400 } };
        sessao = { access_token: 'jwt-1' }; return { data: { session: sessao }, error: null };
      },
      signOut: async () => { chamadas.push(['sair']); sessao = null; return { error: null }; },
      updateUser: async ({ password }) => { chamadas.push(['nova', password]); senhaCerta = password; return { error: null }; },
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
    rpc: async nome => {
      chamadas.push(['rpc', nome]);
      if (nome === 'meu_perfil') return { data: perfil ? [perfil] : [], error: null };
      if (nome === 'senha_trocada') { perfil.must_change = false; return { data: null, error: null }; }
      return { error: { message: 'rpc?' } };
    },
  };
});

const fakeFetch = (status, body) => async (url, init) => { fetchLog.push({ url, init }); return { ok: status < 400, status, json: async () => body }; };
const mk = (f = fakeFetch(200, { ok: true })) => createSupabaseAuth({ client, url: 'https://proj.supabase.co', key: 'pub', fetch: f });

test('login vira e-mail fictício', () => {
  expect(emailDe(' Maria.S ')).toBe('maria.s@naymovie.app');
});

test('entrar: carrega o perfil no formato das telas', async () => {
  const U = await mk().entrar('Maria', 'certa1');
  expect(chamadas[0]).toEqual(['login', 'maria@naymovie.app']);
  expect(U).toEqual({ id: 'u1', u: 'maria', n: 'Maria', f: 'Locação', admin: false, tabs: ['res'], must: true });
});

test('entrar: senha errada dá mensagem simples', async () => {
  await expect(mk().entrar('maria', 'errada')).rejects.toThrow('Login ou senha inválidos');
});

test('entrar: sem perfil ou perfil bloqueado encerra a sessão', async () => {
  perfil.ativo = false;
  await expect(mk().entrar('maria', 'certa1')).rejects.toThrow('Acesso bloqueado. Fale com o administrador.');
  expect(chamadas.at(-1)).toEqual(['sair']);
  perfil = null;
  await expect(mk().entrar('maria', 'certa1')).rejects.toThrow('Acesso bloqueado');
});

test('iniciar: sem sessão = null; com sessão = perfil; bloqueado depois = null', async () => {
  const a = mk();
  expect(await a.iniciar()).toBeNull();
  sessao = { access_token: 'jwt-1' };
  expect((await a.iniciar()).u).toBe('maria');
  perfil.ativo = false;
  expect(await a.iniciar()).toBeNull();
});

test('trocarSenha: confere a atual, grava a nova e libera o aviso', async () => {
  const a = mk();
  await a.entrar('maria', 'certa1');
  await expect(a.trocarSenha('errada', 'nova123', 'maria')).rejects.toThrow('Senha atual incorreta');
  await expect(a.trocarSenha(null, '123', 'maria')).rejects.toThrow('6');
  await expect(a.trocarSenha(null, 'admin123', 'maria')).rejects.toThrow('menos óbvia');
  await a.trocarSenha('certa1', 'nova123', 'maria');
  expect(senhaCerta).toBe('nova123');
  expect(perfil.must_change).toBe(false);
});

test('administração vai para a Edge Function com o token do usuário', async () => {
  const f = fakeFetch(200, { ok: true, usuarios: [{ id: 'u2', login: 'joao', nome: 'João', setor: 'Expedição', admin: false, ativo: false, must_change: true, abas: null }] });
  const a = mk(f);
  await a.entrar('maria', 'certa1');
  const L = await a.usuarios();
  expect(L).toEqual([{ id: 'u2', u: 'joao', n: 'João', f: 'Expedição', admin: false, tabs: null, must: true, on: false }]);
  expect(fetchLog[0].url).toBe('https://proj.supabase.co/functions/v1/admin-users');
  expect(fetchLog[0].init.headers.Authorization).toBe('Bearer jwt-1');
  expect(JSON.parse(fetchLog[0].init.body)).toEqual({ acao: 'listar' });
  await a.salvarUsuario({ id: null, u: 'novo', n: 'Novo', f: 'Estoque', admin: false, on: true, tabs: null, senha: 'inicial1' });
  expect(JSON.parse(fetchLog[1].init.body)).toEqual({ acao: 'criar', login: 'novo', nome: 'Novo', setor: 'Estoque', admin: false, ativo: true, abas: null, senha: 'inicial1' });
  await a.excluirUsuario('u2');
  expect(JSON.parse(fetchLog[2].init.body)).toEqual({ acao: 'excluir', id: 'u2' });
});

test('erro da Edge Function chega com a mensagem em português', async () => {
  const a = mk(fakeFetch(409, { erro: 'Esse login já existe.' }));
  await a.entrar('maria', 'certa1');
  await expect(a.salvarUsuario({ u: 'x', n: 'X', f: 'Locação', senha: 'segura1' })).rejects.toThrow('Esse login já existe.');
});

test('perfil que falha logo após entrar encerra a sessão', async () => {
  client.rpc = async () => ({ data: null, error: { message: 'boom' } });
  await expect(mk().entrar('maria', 'certa1')).rejects.toThrow('perfil');
  expect(chamadas.at(-1)).toEqual(['sair']);
});

test('muitas tentativas no servidor (429) não viram "senha inválida"', async () => {
  client.auth.signInWithPassword = async () => ({ error: { message: 'Request rate limit reached', status: 429 } });
  await expect(mk().entrar('maria', 'x')).rejects.toThrow('Muitas tentativas');
});

test('erro de senha do servidor chega em português', async () => {
  client.auth.updateUser = async () => ({ error: { message: 'Password should be at least 8 characters.' } });
  const a = mk(); await a.entrar('maria', 'certa1');
  await expect(a.trocarSenha(null, 'nova1234', 'maria')).rejects.toThrow('A senha é curta demais');
});

test('pessoas(): perfis ativos com nome e setor, pela função do banco', async () => {
  const rpc = client.rpc;
  client.rpc = async nome => (nome === 'pessoas_ativas' ? { data: [{ id: 'u3', nome: 'Rui', setor: 'Compras' }], error: null } : rpc(nome));
  expect(await mk().pessoas()).toEqual([{ id: 'u3', nome: 'Rui', setor: 'Compras' }]);
  client.rpc = async () => ({ data: null, error: { message: 'x' } });
  expect(await mk().pessoas()).toEqual([]);
});

test('pessoas() no modo de teste: perfis ativos da lista local', async () => {
  const { createDevAuth } = await import('../../app/src/auth-dev.js');
  const mem = new Map(), store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
  const L = await createDevAuth(store).pessoas();
  expect(L).toContainEqual({ id: 'dev-compras', nome: 'Compras Teste', setor: 'Compras' });
  expect(L.every(p => p.id && p.nome && p.setor)).toBe(true);
});
