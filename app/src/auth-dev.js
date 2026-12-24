// Perfis de teste do modo desenvolvimento (um por setor), sem senha.
// Só entram quando o Supabase não está configurado e o app roda em desenvolvimento (testes E2E).
// O build de produção não inclui este arquivo.
import { senhaInvalida } from './auth.js';
import { criarAcessosDev } from './store/acessos.js';

export const DEV_PROFILES = [
  { u: 'admin', n: 'Admin Teste', f: 'Gestão', admin: true },
  { u: 'gestao', n: 'Gestão Teste', f: 'Gestão', admin: false },
  { u: 'locacao', n: 'Locação Teste', f: 'Locação', admin: false },
  { u: 'expedicao', n: 'Expedição Teste', f: 'Expedição', admin: false },
  { u: 'estoque', n: 'Estoque Teste', f: 'Estoque', admin: false },
  { u: 'manutencao', n: 'Manutenção Teste', f: 'Manutenção', admin: false },
  { u: 'compras', n: 'Compras Teste', f: 'Compras', admin: false },
  { u: 'diretoria', n: 'Diretoria Teste', f: 'Diretoria', admin: false },
];

const SES = 'nm-v2s', LISTA = 'nm-v2us2';

export function createDevAuth(store = globalThis.localStorage) {
  const ler = () => { try { return JSON.parse(store.getItem(LISTA)) || null; } catch (e) { return null; } };
  const gravar = L => { try { store.setItem(LISTA, JSON.stringify(L)); } catch (e) { /* sem armazenamento */ } };
  const lista = () => ler() || DEV_PROFILES.map(p => ({ id: 'dev-' + p.u, u: p.u, n: p.n, f: p.f, admin: p.admin, on: true, must: false, tabs: null }));
  const tela = x => ({ id: x.id, u: x.u, n: x.n, f: x.f, admin: !!x.admin, tabs: x.tabs || null, must: !!x.must });
  const achar = login => lista().find(x => x.u === login && x.on);
  const atual = () => { let s = null; try { s = store.getItem(SES); } catch (e) { /* */ } const x = s && achar(s); return x ? tela(x) : null; };
  // registro de acessos simulado (sem servidor): mesmas telas e regras do Supabase
  const acessos = criarAcessosDev({ store, eu: atual, perfis: lista });

  return {
    modo: 'teste',
    acessos,
    perfisTeste: () => lista().filter(x => x.on),
    telaTeste: esc => `<div class="lc"><div class="logo" style="padding:0"><i></i><span>Naymovie</span></div><h2>Entrar</h2><div class="sub">Modo desenvolvimento · escolha um perfil de teste</div>${lista().filter(x => x.on).map(u => `<button class="btn" style="width:100%;margin-top:8px" data-u="${esc(u.u)}" onclick="devLogin('${esc(u.u)}')">${esc(u.n)} · ${esc(u.f)}${u.admin ? ' (admin)' : ''}</button>`).join('')}</div>`,
    async iniciar() { let s = null; try { s = store.getItem(SES); } catch (e) { /* */ } const x = s && achar(s); return x ? tela(x) : null; },
    async entrar(login) { const x = achar(String(login).trim().toLowerCase()); if (!x) { acessos.falhou(login); throw new Error('Login ou senha inválidos'); } try { store.setItem(SES, x.u); } catch (e) { /* */ } return tela(x); },
    async sair() { try { store.removeItem(SES); } catch (e) { /* */ } },
    async trocarSenha(atual, nova, login) {
      const ruim = senhaInvalida(nova); if (ruim) throw new Error(ruim);
      const L = lista(), x = L.find(y => y.u === login); if (x) { x.must = false; gravar(L); }
    },
    async usuarios() { return lista().map(x => ({ ...x })); },
    async pessoas() { return lista().filter(x => x.on).map(x => ({ id: x.id, nome: x.n, setor: x.f })); },
    async salvarUsuario(x) {
      const L = lista(), u = String(x.u).trim().toLowerCase();
      if (!/^[a-z0-9._-]{2,40}$/.test(u)) throw new Error('Login inválido: use letras minúsculas, números, ponto, hífen ou sublinhado (2 a 40).');
      if (L.some(y => y.u === u && y.id !== x.id)) throw new Error('Esse login já existe.');
      if (!x.id) { const ruim = senhaInvalida(x.senha || ''); if (ruim) throw new Error(ruim); L.push({ id: 'dev-' + u + '-' + Date.now(), u, n: x.n, f: x.f, admin: !!x.admin, on: true, must: true, tabs: x.tabs ?? null }); }
      else { const y = L.find(z => z.id === x.id); Object.assign(y, { u, n: x.n, f: x.f, admin: !!x.admin, on: x.on !== false, tabs: x.tabs ?? null }); if (x.senha) y.must = true; }
      gravar(L); return { ok: true };
    },
    async excluirUsuario(id) { gravar(lista().filter(x => x.id !== id)); return { ok: true }; },
    aoSair() {},
  };
}
