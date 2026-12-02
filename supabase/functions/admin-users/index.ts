// @ts-nocheck
// Naymovie ERP — Edge Function "admin-users": só administradores criam, editam, bloqueiam e excluem usuários.
// A chave secreta (service role) só existe aqui dentro, como variável padrão do Supabase. Nunca vai para o navegador.
import { createClient } from 'npm:@supabase/supabase-js@2';

const DOMINIO = 'naymovie.app';
const SETORES = ['Gestão', 'Locação', 'Expedição', 'Estoque', 'Manutenção', 'Compras', 'Diretoria', 'Financeiro', 'Comercial', 'Outro'];
const LOGIN = /^[a-z0-9._-]{2,40}$/;
const SENHAS_FRACAS = ['admin123', 'trocar123', '123456'];
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const resp = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const falha = (status, msg) => { const e = new Error(msg); e.status = status; return e; };

function limpa(b, parcial) {
  const login = String(b.login ?? '').trim().toLowerCase();
  const nome = String(b.nome ?? '').trim();
  if (!LOGIN.test(login)) throw falha(400, 'Login inválido: use letras minúsculas, números, ponto, hífen ou sublinhado (2 a 40).');
  if (!nome) throw falha(400, 'Informe o nome.');
  if (!SETORES.includes(b.setor)) throw falha(400, 'Setor inválido.');
  const abas = b.abas == null ? null : Array.isArray(b.abas) ? b.abas.map(String) : null;
  const senha = b.senha ? String(b.senha) : '';
  if (senha || !parcial) {
    if (senha.length < 6) throw falha(400, 'A senha precisa ter 6 ou mais caracteres.');
    if (SENHAS_FRACAS.includes(senha)) throw falha(400, 'Escolha uma senha menos óbvia.');
  }
  return { login, nome, setor: b.setor, admin: !!b.admin, ativo: b.ativo !== false, abas, senha };
}

async function loginLivre(deps, login, exceto) {
  if ((await deps.perfis()).some(p => p.login === login && p.id !== exceto)) throw falha(409, 'Esse login já existe.');
}

async function adminsAtivos(deps) {
  return (await deps.perfis()).filter(p => p.admin && p.ativo);
}

async function criar(b, deps) {
  const x = limpa(b, false);
  await loginLivre(deps, x.login);
  const u = await deps.criarAuth(`${x.login}@${DOMINIO}`, x.senha);
  try {
    await deps.inserirPerfil({ id: u.id, login: x.login, nome: x.nome, setor: x.setor, admin: x.admin, ativo: true, must_change: true, abas: x.abas });
  } catch (e) {
    await deps.excluirAuth(u.id).catch(() => {});
    throw e;
  }
  return resp(200, { ok: true, id: u.id });
}

async function editar(b, eu, deps) {
  const alvo = b.id && await deps.perfil(b.id);
  if (!alvo) throw falha(404, 'Usuário não encontrado.');
  const x = limpa(b, true), proprio = alvo.id === eu.id;
  if (proprio && (!x.admin || !x.ativo)) throw falha(400, 'Você não pode tirar seu próprio acesso de administrador nem se bloquear.');
  if (alvo.admin && alvo.ativo && (!x.admin || !x.ativo) && (await adminsAtivos(deps)).filter(p => p.id !== alvo.id).length === 0)
    throw falha(400, 'Mantenha ao menos um administrador ativo.');
  if (x.login !== alvo.login) await loginLivre(deps, x.login, alvo.id);

  const auth = {};
  if (x.login !== alvo.login) auth.email = `${x.login}@${DOMINIO}`;
  if (x.senha) auth.password = x.senha;
  if (x.ativo !== alvo.ativo) auth.ban = !x.ativo;
  if (Object.keys(auth).length) await deps.atualizarAuth(alvo.id, auth);

  const p = { login: x.login, nome: x.nome, setor: x.setor, admin: x.admin, ativo: x.ativo, abas: x.abas };
  if (x.senha) p.must_change = !proprio;
  await deps.atualizarPerfil(alvo.id, p);
  return resp(200, { ok: true });
}

async function excluir(b, eu, deps) {
  const alvo = b.id && await deps.perfil(b.id);
  if (!alvo) throw falha(404, 'Usuário não encontrado.');
  if (alvo.id === eu.id) throw falha(400, 'Você não pode excluir a si mesmo.');
  if (alvo.admin && alvo.ativo && (await adminsAtivos(deps)).filter(p => p.id !== alvo.id).length === 0)
    throw falha(400, 'Mantenha ao menos um administrador ativo.');
  await deps.excluirAuth(alvo.id);
  return resp(200, { ok: true });
}

export async function handle(req, deps) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return resp(405, { erro: 'Método não permitido.' });
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  try {
    const quem = token ? await deps.quem(token).catch(() => null) : null;
    if (!quem) return resp(401, { erro: 'Sua sessão expirou. Entre novamente.' });
    const eu = await deps.perfil(quem.id);
    if (!eu || !eu.ativo || !eu.admin) return resp(403, { erro: 'Só administradores podem gerenciar usuários.' });
    let b;
    try { b = await req.json(); } catch { b = null; }
    if (!b || typeof b !== 'object') return resp(400, { erro: 'Pedido inválido.' });
    switch (b.acao) {
      case 'listar': return resp(200, { ok: true, usuarios: await deps.perfis() });
      case 'criar': return await criar(b, deps);
      case 'editar': return await editar(b, eu, deps);
      case 'excluir': return await excluir(b, eu, deps);
      default: return resp(400, { erro: 'Ação desconhecida.' });
    }
  } catch (e) {
    return resp(e.status || 500, { erro: e.status ? e.message : 'Falha no servidor: ' + (e.message || e) });
  }
}

// ---------- conexão real (só no servidor do Supabase) ----------
function chaveServidor() {
  const legada = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legada) return legada;
  try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); return k.default || Object.values(k)[0]; } catch { return undefined; }
}

function realDeps() {
  const sb = createClient(Deno.env.get('SUPABASE_URL'), chaveServidor(), { auth: { persistSession: false, autoRefreshToken: false } });
  const COLS = 'id,login,nome,setor,admin,ativo,must_change,abas';
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  return {
    quem: async t => { const { data, error } = await sb.auth.getUser(t); return error ? null : data.user; },
    perfil: async id => ok(await sb.from('perfis').select(COLS).eq('id', id).maybeSingle()),
    perfis: async () => ok(await sb.from('perfis').select(COLS).order('nome')),
    criarAuth: async (email, password) => {
      const { data, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) throw /exist|already|registered/i.test(error.message + ' ' + (error.code || '')) ? falha(409, 'Esse login já existe.') : error;
      return data.user;
    },
    atualizarAuth: async (id, o) => {
      const a = {};
      if (o.email) { a.email = o.email; a.email_confirm = true; }
      if (o.password) a.password = o.password;
      if (o.ban != null) a.ban_duration = o.ban ? '876000h' : 'none';
      ok(await sb.auth.admin.updateUserById(id, a));
    },
    excluirAuth: async id => { ok(await sb.auth.admin.deleteUser(id)); },
    inserirPerfil: async p => { ok(await sb.from('perfis').insert(p)); },
    atualizarPerfil: async (id, p) => { ok(await sb.from('perfis').update(p).eq('id', id)); },
  };
}

if (typeof Deno !== 'undefined') {
  let deps;
  Deno.serve(req => handle(req, deps ||= realDeps()));
}
