// Fluxo da triagem com o store de verdade contra o banco de verdade (PGlite + migrations + RLS + gatilhos).
// Cada pessoa tem o seu store, como cada navegador.
import { test, expect, beforeAll, afterEach } from 'vitest';
import { newDb, mkUser } from '../sql/harness.js';
import { criarPgCliente } from '../fixtures/pg-supabase.js';
import { criarStore } from '../../app/src/store/index.js';
import { criarChat } from '../../app/src/store/chat.js';

let db, ges, mnt, cmp;
const abertos = [];
beforeAll(async () => {
  db = await newDb();
  await db.query(`insert into equipamentos(nome, patrimonio, tipo, qtd, modo) values ('SKYPANEL S60-C', '1', 'Luz', 4, 'q')`);
  ges = await mkUser(db, { setor: 'Gestão', admin: true, login: 'alexander' });
  mnt = await mkUser(db, { setor: 'Manutenção', login: 'patrick' });
  cmp = await mkUser(db, { setor: 'Compras', login: 'angelica' });
}, 60000);
afterEach(() => { while (abertos.length) abertos.pop().parar(); });

async function entrar(uid) {
  const client = criarPgCliente(db, uid), avisos = [];
  const store = criarStore({ client, aviso: m => avisos.push(m), esperaMs: 5 });
  abertos.push(store);
  const C = await store.carregar();
  const enviar = async () => { store.salvar(C.S, C.DATA.eq); return store.descarregar(); };
  return { client, store, C, S: C.S, avisos, enviar };
}
const linha = async (sql, p) => (await db.query(sql, p)).rows[0];

test('Gestão abre BO e frente de Manutenção; Manutenção põe em reparo e conclui; tudo fica no banco', async () => {
  const g = await entrar(ges);
  const ts = Date.now();
  g.S.bo.unshift({ id: 'BO-fluxo1', eq: 'SKYPANEL S60-C', unit: '', rm: '010203', qty: 1, desc: 'Faltante · RM 010203', st: 'Aberto', ts, by: 'Alexander', dev: false, hist: [{ ts, st: 'Aberto', by: 'Alexander' }] });
  expect(await g.enviar()).toEqual([]);
  const b = g.S.bo[0];
  b.parecer = 'Mandar para bancada';
  const mid = crypto.randomUUID();
  g.S.mt.unshift({ id: ts + 1, _id: mid, eq: b.eq, qty: 1, obs: b.desc, st: 'Entrada', ent: '2026-12-08', rm: b.rm, bo: b.id, by_in: 'Alexander', rec: '', hist: [{ ts, st: 'Entrada', by: 'Alexander' }] });
  b.fr = [{ _id: crypto.randomUUID(), tipo: 'Manutenção', setor: 'Manutenção', st: 'Aberta', ts, mt: mid, hist: [{ ts, by: 'Alexander', t: 'Frente criada' }] }];
  expect(await g.enviar()).toEqual([]);
  expect(g.avisos).toEqual([]);
  expect((await linha('select status, bo_id is not null as ligado from manutencoes where id = $1', [mid]))).toEqual({ status: 'Entrada', ligado: true });

  const p = await entrar(mnt);
  const m = p.S.mt.find(x => x._id === mid);
  expect(m).toBeTruthy();
  m.st = 'Em reparo'; m.hist = [{ ts: Date.now(), st: 'Em reparo', by: 'PATRICK' }, ...(m.hist || [])]; m.d_rep = '2026-12-08';
  const r1 = await p.enviar();
  expect({ recusas: r1.map(x => x.tipo + ':' + x.chaves.join(',')), avisos: p.avisos }).toEqual({ recusas: [], avisos: [] });
  expect((await linha('select status from manutencoes where id = $1', [mid])).status).toBe('Em reparo');

  m.st = 'Concluído'; m.serv = 'Troca do cabo'; m.lib = 'PATRICK'; m.d_fim = '2026-12-08'; m.hist.unshift({ ts: Date.now(), st: 'Concluído', by: 'PATRICK' });
  const r2 = await p.enviar();
  expect({ recusas: r2.map(x => x.tipo + ':' + x.chaves.join(',')), avisos: p.avisos }).toEqual({ recusas: [], avisos: [] });
  expect((await linha('select status from manutencoes where id = $1', [mid])).status).toBe('Concluído');
}, 60000);

test('aviso do sistema da Manutenção para a Gestão é gravado', async () => {
  const client = criarPgCliente(db, mnt);
  const chat = criarChat({ client, retryMs: 60000 });
  await chat.carregar();
  expect(await chat.enviar({ ch: 'Gestão', t: 'Frente concluída: teste', by: 'Sistema', f: '' })).toBe(true);
  chat.parar();
  expect((await linha(`select count(*)::int n from mensagens where texto = 'Frente concluída: teste'`)).n).toBe(1);
}, 60000);
