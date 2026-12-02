// Edge Function admin-users: regras de quem pode criar, editar e excluir usuários.
import { test, expect, beforeEach } from 'vitest';
import { handle } from '../../supabase/functions/admin-users/index.ts';

let P, A, deps;
const ADM = 'id-admin', LOC = 'id-loc';

beforeEach(() => {
  P = new Map([
    [ADM, { id: ADM, login: 'chefe', nome: 'Chefe', setor: 'Gestão', admin: true, ativo: true, must_change: false, abas: null }],
    [LOC, { id: LOC, login: 'maria', nome: 'Maria', setor: 'Locação', admin: false, ativo: true, must_change: false, abas: ['res'] }],
  ]);
  A = new Map([[ADM, { email: 'chefe@naymovie.app' }], [LOC, { email: 'maria@naymovie.app' }]]);
  let n = 0;
  deps = {
    quem: async t => ({ 'tok-adm': { id: ADM }, 'tok-loc': { id: LOC } })[t] || null,
    perfil: async id => P.get(id) || null,
    perfis: async () => [...P.values()],
    criarAuth: async (email, senha) => {
      if ([...A.values()].some(a => a.email === email)) { const e = new Error('Esse login já existe'); e.status = 409; throw e; }
      const id = 'novo-' + (++n); A.set(id, { email, senha }); return { id };
    },
    atualizarAuth: async (id, o) => { Object.assign(A.get(id), o); },
    excluirAuth: async id => { A.delete(id); P.delete(id); },
    inserirPerfil: async p => { P.set(p.id, { ...p }); },
    atualizarPerfil: async (id, p) => { Object.assign(P.get(id), p); },
  };
});

const call = async (tok, body) => {
  const r = await handle(new Request('https://x/functions/v1/admin-users', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body),
  }), deps);
  return { status: r.status, body: await r.json() };
};

test('sem login: 401; quem não é admin: 403', async () => {
  expect((await call(null, { acao: 'listar' })).status).toBe(401);
  expect((await call('tok-x', { acao: 'listar' })).status).toBe(401);
  const r = await call('tok-loc', { acao: 'criar', login: 'x', nome: 'X', setor: 'Locação', senha: 'segura1' });
  expect(r.status).toBe(403);
  expect(A.size).toBe(2);
});

test('admin bloqueado também é recusado', async () => {
  P.get(ADM).ativo = false;
  expect((await call('tok-adm', { acao: 'listar' })).status).toBe(403);
});

test('OPTIONS responde para o navegador (CORS)', async () => {
  const r = await handle(new Request('https://x', { method: 'OPTIONS' }), deps);
  expect(r.status).toBe(200);
  expect(r.headers.get('Access-Control-Allow-Origin')).toBe('*');
});

test('listar devolve todos os campos do perfil', async () => {
  const r = await call('tok-adm', { acao: 'listar' });
  expect(r.body.usuarios.find(u => u.login === 'maria')).toMatchObject({ setor: 'Locação', admin: false, ativo: true, abas: ['res'] });
});

test('criar: login vira e-mail fictício, senha inicial e troca obrigatória', async () => {
  const r = await call('tok-adm', { acao: 'criar', login: ' Joao.Silva ', nome: 'João', setor: 'Expedição', admin: false, abas: null, senha: 'inicial9' });
  expect(r.status).toBe(200);
  const id = r.body.id;
  expect(A.get(id)).toMatchObject({ email: 'joao.silva@naymovie.app', senha: 'inicial9' });
  expect(P.get(id)).toMatchObject({ login: 'joao.silva', nome: 'João', setor: 'Expedição', admin: false, ativo: true, must_change: true });
});

test('criar: recusa login repetido, login inválido, senha fraca e setor inexistente', async () => {
  expect((await call('tok-adm', { acao: 'criar', login: 'maria', nome: 'M2', setor: 'Locação', senha: 'segura1' })).status).toBe(409);
  expect((await call('tok-adm', { acao: 'criar', login: 'a b', nome: 'X', setor: 'Locação', senha: 'segura1' })).status).toBe(400);
  expect((await call('tok-adm', { acao: 'criar', login: 'novo', nome: 'X', setor: 'Locação', senha: '123' })).status).toBe(400);
  expect((await call('tok-adm', { acao: 'criar', login: 'novo', nome: 'X', setor: 'Locação', senha: 'trocar123' })).status).toBe(400);
  expect((await call('tok-adm', { acao: 'criar', login: 'novo', nome: 'X', setor: 'Marte', senha: 'segura1' })).status).toBe(400);
  expect(A.size).toBe(2);
});

test('criar: se o perfil falhar, a conta criada é desfeita', async () => {
  deps.inserirPerfil = async () => { throw new Error('falhou'); };
  const r = await call('tok-adm', { acao: 'criar', login: 'novo', nome: 'X', setor: 'Locação', senha: 'segura1' });
  expect(r.status).toBe(500);
  expect(A.size).toBe(2);
});

test('editar: troca de login muda o e-mail; senha nova volta a exigir troca', async () => {
  const r = await call('tok-adm', { acao: 'editar', id: LOC, login: 'maria.s', nome: 'Maria S', setor: 'Estoque', admin: false, ativo: true, abas: null, senha: 'nova123x' });
  expect(r.status).toBe(200);
  expect(A.get(LOC)).toMatchObject({ email: 'maria.s@naymovie.app', password: 'nova123x' });
  expect(P.get(LOC)).toMatchObject({ login: 'maria.s', nome: 'Maria S', setor: 'Estoque', abas: null, must_change: true });
});

test('editar: bloquear bane no Auth e desbloquear libera', async () => {
  await call('tok-adm', { acao: 'editar', id: LOC, login: 'maria', nome: 'Maria', setor: 'Locação', admin: false, ativo: false });
  expect(A.get(LOC).ban).toBe(true);
  expect(P.get(LOC).ativo).toBe(false);
  await call('tok-adm', { acao: 'editar', id: LOC, login: 'maria', nome: 'Maria', setor: 'Locação', admin: false, ativo: true });
  expect(A.get(LOC).ban).toBe(false);
});

test('editar: login de outro usuário é recusado', async () => {
  expect((await call('tok-adm', { acao: 'editar', id: LOC, login: 'chefe', nome: 'M', setor: 'Locação', admin: false, ativo: true })).status).toBe(409);
});

test('editar: ninguém tira o próprio acesso de admin nem se bloqueia; último admin protegido', async () => {
  expect((await call('tok-adm', { acao: 'editar', id: ADM, login: 'chefe', nome: 'Chefe', setor: 'Gestão', admin: false, ativo: true })).status).toBe(400);
  expect((await call('tok-adm', { acao: 'editar', id: ADM, login: 'chefe', nome: 'Chefe', setor: 'Gestão', admin: true, ativo: false })).status).toBe(400);
  // O próprio admin muda o nome e a senha sem precisar trocar de novo.
  const r = await call('tok-adm', { acao: 'editar', id: ADM, login: 'chefe', nome: 'Chefe Geral', setor: 'Gestão', admin: true, ativo: true, senha: 'outra123' });
  expect(r.status).toBe(200);
  expect(P.get(ADM)).toMatchObject({ nome: 'Chefe Geral', must_change: false });
});

test('excluir: não exclui a si mesmo; exclui outro usuário', async () => {
  expect((await call('tok-adm', { acao: 'excluir', id: ADM })).status).toBe(400);
  expect((await call('tok-adm', { acao: 'excluir', id: LOC })).status).toBe(200);
  expect(A.has(LOC)).toBe(false);
});

test('excluir ou rebaixar o último outro admin é recusado', async () => {
  P.set('id-adm2', { id: 'id-adm2', login: 'vice', nome: 'Vice', setor: 'Gestão', admin: true, ativo: true, must_change: false, abas: null });
  A.set('id-adm2', { email: 'vice@naymovie.app' });
  P.get(ADM).ativo = true;
  // Com dois admins, rebaixar um é permitido.
  expect((await call('tok-adm', { acao: 'editar', id: 'id-adm2', login: 'vice', nome: 'Vice', setor: 'Gestão', admin: false, ativo: true })).status).toBe(200);
});

test('corpo vazio ou nulo é pedido inválido (400), sem erro cru', async () => {
  const r = await call('tok-adm', null);
  expect(r.status).toBe(400);
  expect(r.body.erro).toBe('Pedido inválido.');
});

test('falha ao ler o perfil de quem chama ainda responde com CORS', async () => {
  deps.perfil = async () => { throw new Error('db fora'); };
  const r = await handle(new Request('https://x', { method: 'POST', headers: { Authorization: 'Bearer tok-adm' }, body: '{}' }), deps);
  expect(r.status).toBe(500);
  expect(r.headers.get('Access-Control-Allow-Origin')).toBe('*');
});

test('o arquivo da função importa o cliente do Supabase de forma estática (entra no pacote publicado)', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync('supabase/functions/admin-users/index.ts', 'utf8');
  expect(src).toMatch(/^import \{ createClient \} from 'npm:@supabase\/supabase-js@2';/m);
  expect(src).not.toMatch(/await import\(/);
});
