// Etapa 5: chat e compras no Supabase (0007_chat_compras.sql).
import { test, expect, beforeAll } from 'vitest';
import { newDb, asUser, commitAs, mkUser, fails } from './harness.js';

let db, loc, exp, adm;
const q = (tx, sql, p) => tx.query(sql, p);

beforeAll(async () => {
  db = await newDb();
  loc = await mkUser(db, { setor: 'Locação', login: 'loc' });
  exp = await mkUser(db, { setor: 'Expedição', login: 'exp' });
  adm = await mkUser(db, { setor: 'Locação', admin: true, login: 'adm' });
});

test('admin de outro setor fala como Gestão e intervém; outro setor não', async () => {
  await asUser(db, adm, tx => q(tx, `insert into mensagens(setor_origem, setor_destino, par, texto) values ('Gestão', 'Compras', 'Compras|Manutenção', 'intervém')`));
  await fails(asUser(db, loc, tx => q(tx, `insert into mensagens(setor_origem, setor_destino, texto) values ('Gestão', 'Compras', 'falso')`)));
});

test('apagar_avisos apaga só avisos do sistema daquela linha e respeita o setor mantido', async () => {
  await db.exec(`delete from mensagens;
    insert into mensagens(sistema, setor_destino, texto, ref_linha) values (true,'Estoque','a','L1'),(true,'Locação','b','L1'),(true,'Manutenção','c','L1'),(true,'Estoque','d','L2');
    insert into mensagens(setor_origem, setor_destino, texto, ref_linha) values ('Expedição','Locação','comum','L1');`);
  const n = await commitAs(db, exp, tx => q(tx, `select public.apagar_avisos('L1', 'Manutenção') as n`));
  expect(n.rows[0].n).toBe(2);
  const fica = (await db.query('select texto from mensagens order by texto')).rows.map(r => r.texto);
  expect(fica).toEqual(['c', 'comum', 'd']);
});

test('apagar_avisos é só de quem pode expedir', async () => {
  const msg = await fails(asUser(db, loc, tx => q(tx, `select public.apagar_avisos('L2')`)));
  expect(msg).toMatch(/permiss|expedi/i);
  await fails(asUser(db, null, tx => q(tx, `select public.apagar_avisos('L2')`)));
});

test('pedido de compra guarda extra e a versão muda a cada alteração', async () => {
  const r = await commitAs(db, loc, tx => q(tx, `insert into pedidos_compra(codigo, equipamento, peca, extra) values ('PO-x','X','Fonte','{"hist":[1]}') returning id, extra, atualizado_em`));
  const { id, extra, atualizado_em } = r.rows[0];
  expect(extra).toEqual({ hist: [1] });
  await new Promise(s => setTimeout(s, 5));
  const r2 = await commitAs(db, loc, tx => q(tx, `update pedidos_compra set urgencia = 'Alta' where id = $1 returning atualizado_em`, [id]));
  expect(+r2.rows[0].atualizado_em).toBeGreaterThan(+atualizado_em);
});

test('mensagens e pedidos estão no tempo real', async () => {
  const t = (await db.query(`select tablename from pg_publication_tables where pubname = 'supabase_realtime'`)).rows.map(r => r.tablename);
  expect(t).toEqual(expect.arrayContaining(['mensagens', 'pedidos_compra']));
});

test('0007 pode ser rodada de novo sem erro', async () => {
  const { readFileSync } = await import('node:fs');
  await db.exec(readFileSync('supabase/migrations/0007_chat_compras.sql', 'utf8'));
});
