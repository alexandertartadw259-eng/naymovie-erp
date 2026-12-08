// Modo "servidor local" (vite --mode servidor): o app inteiro fala com um Postgres no próprio navegador (PGlite)
// com as migrations de verdade, a RLS e os gatilhos. Serve para repetir os roteiros de validação sem o Supabase.
// Perfis de teste: os mesmos do modo desenvolvimento, sem senha. O build de produção não inclui este arquivo.
import { PGlite } from '@electric-sql/pglite';
import { DEV_PROFILES } from './auth-dev.js';
import { paraTela } from './auth.js';
import { criarPgCliente } from '../../tests/fixtures/pg-supabase.js';

const SQL = import.meta.glob(['../../supabase/migrations/*.sql', '../../tests/sql/stubs.sql'], { query: '?raw', import: 'default', eager: true });
const SES = 'nm-srv-ses';
const uidDe = i => '00000000-0000-4000-8000-' + String(i + 1).padStart(12, '0');

export async function createServidorAuth() {
  const db = new PGlite();
  const chaves = Object.keys(SQL);
  await db.exec(SQL[chaves.find(k => k.endsWith('stubs.sql'))]);
  for (const k of chaves.filter(k => k.includes('/migrations/')).sort()) await db.exec(SQL[k]);
  const seed = await fetch('./seed.sql').then(r => (r.ok ? r.text() : ''), () => '');
  if (seed) await db.exec(seed);
  for (const [i, p] of DEV_PROFILES.entries()) {
    await db.query('insert into auth.users(id, email) values ($1, $2)', [uidDe(i), p.u + '@naymovie.app']);
    await db.query('insert into public.perfis(id, login, nome, setor, admin, ativo, must_change) values ($1,$2,$3,$4,$5,true,false)', [uidDe(i), p.u, p.n, p.f, p.admin]);
  }
  let uid = null;
  const client = criarPgCliente(db, () => uid);
  globalThis.__pg = db;                                   // para os testes olharem o banco
  globalThis.__cliente = login => criarPgCliente(db, uidDe(DEV_PROFILES.findIndex(p => p.u === login)));   // "outro navegador" nos testes
  const perfil = async id => paraTela((await db.query('select * from public.perfis where id = $1', [id])).rows[0]);
  const lista = async () => (await db.query('select * from public.perfis order by nome')).rows.map(p => ({ ...paraTela(p), on: p.ativo }));

  return {
    modo: 'supabase',
    client,
    perfisTeste: () => DEV_PROFILES.map(p => ({ u: p.u, n: p.n, f: p.f, admin: p.admin })),
    telaTeste: esc => `<div class="lc"><div class="logo" style="padding:0"><i></i><span>Naymovie</span></div><h2>Entrar</h2><div class="sub">Servidor local de teste · escolha um perfil</div>${DEV_PROFILES.map(u => `<button class="btn" style="width:100%;margin-top:8px" data-u="${esc(u.u)}" onclick="devLogin('${esc(u.u)}')">${esc(u.n)} · ${esc(u.f)}${u.admin ? ' (admin)' : ''}</button>`).join('')}</div>`,
    async iniciar() { return null; },                    // o banco começa vazio a cada carga: sempre pede o perfil
    async entrar(login) {
      const i = DEV_PROFILES.findIndex(p => p.u === String(login).trim().toLowerCase());
      if (i < 0) throw new Error('Login ou senha inválidos');
      uid = uidDe(i);
      try { sessionStorage.setItem(SES, login); } catch (e) { /* */ }
      return perfil(uid);
    },
    async sair() { uid = null; },
    async trocarSenha() {},
    async usuarios() { return lista(); },
    async pessoas() { const { data, error } = await client.rpc('pessoas_ativas'); return error ? [] : (data || []).map(p => ({ id: p.id, nome: p.nome, setor: p.setor })); },
    async salvarUsuario() { throw new Error('Não disponível no servidor local.'); },
    async excluirUsuario() { throw new Error('Não disponível no servidor local.'); },
    aoSair() {},
  };
}
