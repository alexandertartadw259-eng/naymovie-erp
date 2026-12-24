import { test, expect, beforeAll } from 'vitest';
import { newDb, fails } from './harness.js';

const TABELAS = ['acessos', 'arquivamentos', 'bo_frentes', 'bos', 'checklist_marcas', 'config_acesso', 'demanda_perdida', 'empresa', 'equipamentos', 'eventos', 'exp_itens', 'exp_linhas', 'expedicoes',
  'faltas_conhecidas', 'fotos', 'indisponiveis', 'kit_itens', 'kits_sem_vinculo', 'liberacoes_remotas', 'manutencoes', 'mensagens', 'orcamentos', 'pedido_apelidos', 'pedidos_compra',
  'perfis', 'redes_empresa', 'reserva_itens', 'reservas', 'retornos', 'sessoes_rede', 'unidades'];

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

test('exp_linhas guarda a conferência de separação e de onde a decisão veio', async () => {
  await db.query(`insert into exp_linhas(exp_item_id, idx, fase, status, motivo) values ('00000000-0000-0000-0000-0000000000a1', '0', 'p', 'canc', 'Cancelado pelo cliente')`);
  await db.query(`insert into exp_linhas(exp_item_id, idx, fase, status, motivo, veio_de) values ('00000000-0000-0000-0000-0000000000a1', '0', 's', 'canc', 'Cancelado pelo cliente', 'p')`);
  await fails(db.query(`insert into exp_linhas(exp_item_id, idx, fase, status, veio_de) values ('00000000-0000-0000-0000-0000000000a1', '1', 's', 'conf', 'x')`));
});

test('aviso do sistema pode apontar a linha que o gerou (para desfazer)', async () => {
  const r = await db.query(`insert into mensagens(sistema, setor_destino, texto, ref_linha) values (true, 'Estoque', 'Faltante', 'exp|item|m|p') returning ref_linha`);
  expect(r.rows[0].ref_linha).toBe('exp|item|m|p');
  await db.query(`insert into manutencoes(equipamento, ref_linha) values ('X', 'exp|item|m|p')`);
});
