// QR do equipamento: quadro da ficha (empresa.qr_ver) — só o admin grava.
import { test, expect, beforeAll } from 'vitest';
import { newDb, asUser, mkUser } from './harness.js';

let db, U = {};
const q = (tx, sql, p) => tx.query(sql, p);

beforeAll(async () => {
  db = await newDb();
  U.admin = await mkUser(db, { setor: 'Gestão', admin: true, login: 'admin' });
  U.gestao = await mkUser(db, { setor: 'Gestão', login: 'gestao' });
  await db.query(`insert into empresa(nome) values ('Empresa')`);
});

test('admin grava qr_ver', async () => {
  let s;
  const r = await asUser(db, U.admin, async tx => {
    const u = await q(tx, `update empresa set qr_ver='{"Locação":["agora"]}'`);
    s = await q(tx, `select qr_ver from empresa`);
    return u;
  });
  expect(r.affectedRows).toBe(1);
  expect(s.rows[0].qr_ver).toEqual({ Locação: ['agora'] });
});

test('gestão não grava qr_ver', async () => {
  const r = await asUser(db, U.gestao, tx => q(tx, `update empresa set qr_ver='{"Locação":["bo"]}'`));
  expect(r.affectedRows).toBe(0);
});
