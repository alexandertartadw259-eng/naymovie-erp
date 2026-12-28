// Tipos de equipamento editáveis: Gestão/Diretoria/admin criam e apagam; Acessório e tipo em uso não saem.
import { test, expect, beforeAll } from 'vitest';
import { newDb, asUser, mkUser, fails } from './harness.js';

let db, U = {};
const cria = (u, chave, nome) => asUser(db, u, tx => tx.query(`insert into tipos_equipamento(chave, nome, rotulo, ordem) values ($1, $2, $2, 50) returning criado_por`, [chave, nome]));
const apaga = (u, chave) => asUser(db, u, tx => tx.query(`delete from tipos_equipamento where chave = $1`, [chave]));
beforeAll(async () => {
  db = await newDb();
  U.gestao = await mkUser(db, { setor: 'Gestão', login: 'gestao' });
  U.dir = await mkUser(db, { setor: 'Diretoria', login: 'dir' });
  U.est = await mkUser(db, { setor: 'Estoque', login: 'est' });
});
test('todos leem as 13 sementes', async () => {
  const r = await asUser(db, U.est, tx => tx.query('select chave from tipos_equipamento order by ordem'));
  expect(r.rows.map(x => x.chave)).toEqual(['painel', 'focal', 'fresnel', 'hmi', 'tubular', 'tapete', 'acessorio', 'energia', 'efeito', 'movimento', 'controle', 'lampada', 'tecido']);
  expect(await fails(asUser(db, null, tx => tx.query('select * from tipos_equipamento')))).toMatch(/permission denied/i);
});
test('Gestão e Diretoria criam, Estoque não', async () => {
  expect((await cria(U.gestao, 'u-lentes', 'Lentes')).rows).toHaveLength(1);
  expect((await cria(U.dir, 'u-gruas', 'Gruas')).rows).toHaveLength(1);
  expect(await fails(cria(U.est, 'u-cabos', 'Cabos'))).toMatch(/row-level security/i);
});
test('não apaga acessorio', async () => {
  expect(await fails(apaga(U.gestao, 'acessorio'))).toMatch(/Acessório/);
});
test('não apaga tipo em uso pelo nome', async () => {
  await db.query(`insert into equipamentos(nome, tipo, qtd) values ('SKYPANEL TESTE', 'Painel', 1)`);
  expect(await fails(apaga(U.gestao, 'painel'))).toMatch(/em uso/);
});
test('em uso pelo extra.tp', async () => {
  await db.query(`insert into equipamentos(nome, tipo, qtd, extra) values ('FOCAL TESTE', 'X', 1, '{"tp":["focal"]}')`);
  expect(await fails(apaga(U.dir, 'focal'))).toMatch(/em uso/);
});
test('apaga tipo livre; Estoque não apaga', async () => {
  await db.query(`insert into tipos_equipamento(chave, nome, rotulo) values ('u-gruas', 'Gruas', 'Gruas')`);
  expect((await apaga(U.est, 'u-gruas')).affectedRows).toBe(0);
  expect((await apaga(U.dir, 'u-gruas')).affectedRows).toBe(1);
});
