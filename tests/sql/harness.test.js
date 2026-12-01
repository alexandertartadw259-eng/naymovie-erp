import { test, expect, beforeAll } from 'vitest';
import { newDb, asUser } from './harness.js';

let db;
beforeAll(async () => { db = await newDb(); });

test('auth.uid() devolve o usuário da sessão simulada', async () => {
  const uid = '11111111-1111-1111-1111-111111111111';
  const r = await asUser(db, uid, tx => tx.query('select auth.uid() as u'));
  expect(r.rows[0].u).toBe(uid);
  const anon = await asUser(db, null, tx => tx.query('select auth.uid() as u, current_user as r'));
  expect(anon.rows[0]).toEqual({ u: null, r: 'anon' });
});
