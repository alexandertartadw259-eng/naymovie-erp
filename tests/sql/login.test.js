// Etapa 3: troca de senha do primeiro acesso.
import { test, expect, beforeAll } from 'vitest';
import { newDb, asUser, mkUser, fails } from './harness.js';

let db, u;
beforeAll(async () => {
  db = await newDb();
  u = await mkUser(db, { setor: 'Locação', login: 'maria' });
  await db.query(`update perfis set must_change = true where id = $1`, [u]);
});

test('senha_trocada() libera o próprio usuário do aviso de troca de senha', async () => {
  const r = await asUser(db, u, async tx => {
    await tx.query('select public.senha_trocada()');
    return tx.query('select must_change from public.meu_perfil()');
  });
  expect(r.rows[0].must_change).toBe(false);
});

test('anônimo não executa senha_trocada()', async () => {
  await fails(asUser(db, null, tx => tx.query('select public.senha_trocada()')));
});
