import { test, expect, beforeAll } from 'vitest';
import { newDb, fails } from './harness.js';

const TABELAS = ['arquivamentos', 'bos', 'demanda_perdida', 'empresa', 'equipamentos', 'eventos', 'exp_itens', 'exp_linhas', 'expedicoes',
  'faltas_conhecidas', 'fotos', 'indisponiveis', 'kit_itens', 'kits_sem_vinculo', 'manutencoes', 'mensagens', 'orcamentos', 'pedidos_compra',
  'perfis', 'reserva_itens', 'reservas', 'retornos', 'unidades'];

let db;
beforeAll(async () => { db = await newDb(); });

test('todas as tabelas existem e têm RLS ligado', async () => {
  const r = await db.query(`select relname, relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' order by relname`);
  expect(r.rows.map(x => x.relname)).toEqual(TABELAS);
  expect(r.rows.every(x => x.relrowsecurity)).toBe(true);
});

test('exp_linhas rejeita status inválido', async () => {
  await db.exec(`insert into expedicoes(id, job) values ('00000000-0000-0000-0000-0000000000e1', 'J');
    insert into exp_itens(id, expedicao_id, equipamento, qtd) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000e1', 'X', 1);`);
  const msg = await fails(db.query(`insert into exp_linhas(exp_item_id, idx, fase, status) values ('00000000-0000-0000-0000-0000000000a1', 'm', 's', 'x')`));
  expect(msg).toMatch(/check/i);
});

test('só uma expedição ativa por reserva', async () => {
  await db.exec(`insert into reservas(id, job, status) values ('00000000-0000-0000-0000-0000000000b1', 'J', 'RESERVADO');
    insert into expedicoes(reserva_id, job) values ('00000000-0000-0000-0000-0000000000b1', 'J');`);
  const msg = await fails(db.query(`insert into expedicoes(reserva_id, job) values ('00000000-0000-0000-0000-0000000000b1', 'J')`));
  expect(msg).toMatch(/duplicate|unique/i);
  await db.exec(`update expedicoes set fase = 'ENCERRADA' where reserva_id = '00000000-0000-0000-0000-0000000000b1';
    insert into expedicoes(reserva_id, job) values ('00000000-0000-0000-0000-0000000000b1', 'J');`);
});

test('reservas aceitam datas vazias e invertidas (vindas da planilha)', async () => {
  await db.exec(`insert into reservas(job, status, carregamento, devolucao) values ('J', 'DEVOLVIDO', '2026-06-06', '2026-02-21'), ('K', 'PRÉ-RESERVA', null, null)`);
});
