// Apelidos de pedido: o nome que o cliente usa → equipamento do cadastro.
import { test, expect, beforeAll } from 'vitest';
import { newDb, asUser, mkUser, fails } from './harness.js';

let db, U = {}, EQ;
const add = (u, chave = 'saco de areia') => asUser(db, u, tx => tx.query(`insert into pedido_apelidos(chave, equipamento_id) values ($1, $2) returning criado_por`, [chave, EQ]));
beforeAll(async () => {
  db = await newDb();
  U.gestao = await mkUser(db, { setor: 'Gestão', login: 'gestao' });
  U.loc = await mkUser(db, { setor: 'Locação', login: 'loc' });
  U.fin = await mkUser(db, { setor: 'Financeiro', login: 'fin' });
  EQ = (await db.query(`insert into equipamentos(nome, tipo, qtd) values ('SACO DE AREIA', 'Maquinária', 20) returning id`)).rows[0].id;
});
test('Locação grava, e fica registrado quem gravou', async () => { expect((await add(U.loc)).rows[0].criado_por).toBe(U.loc.id ?? U.loc); });
test('setor fora da operação não grava', async () => { expect(await fails(add(U.fin))).toMatch(/row-level security/i); });
test('anônimo não lê', async () => {
  await db.query(`insert into pedido_apelidos(chave, equipamento_id) values ('x', $1)`, [EQ]);
  expect(await fails(asUser(db, null, tx => tx.query('select * from pedido_apelidos')))).toMatch(/permission denied/i);
  expect((await asUser(db, U.fin, tx => tx.query('select * from pedido_apelidos'))).rows.length).toBeGreaterThan(0);
});
test('só a Gestão apaga', async () => {
  expect((await asUser(db, U.loc, tx => tx.query('delete from pedido_apelidos'))).affectedRows).toBe(0);
  expect((await asUser(db, U.gestao, tx => tx.query('delete from pedido_apelidos'))).affectedRows).toBeGreaterThan(0);
});
test('chave vazia é recusada', async () => { expect(await fails(add(U.loc, '  '))).toMatch(/check/i); });
test('apagar o equipamento apaga os apelidos', async () => {
  const id = (await db.query(`insert into equipamentos(nome, tipo, qtd) values ('TEMP', 'x', 1) returning id`)).rows[0].id;
  await db.query(`insert into pedido_apelidos(chave, equipamento_id) values ('temp', $1)`, [id]);
  await db.query('delete from equipamentos where id = $1', [id]);
  expect((await db.query(`select 1 from pedido_apelidos where chave = 'temp'`)).rows).toHaveLength(0);
});
