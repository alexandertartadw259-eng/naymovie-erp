// Vendas simultâneas: o banco recusa a reserva que passa do estoque (0008_vendas_simultaneas.sql).
import { test, expect, beforeAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { newDb, asUser, commitAs, mkUser, fails } from './harness.js';

let db, loc;
const rpc = (tx, plano) => tx.query('select * from public.aplicar_reservas($1::jsonb)', [JSON.stringify(plano)]);
const vazio = { reservas: [], itens: [], apagar_itens: [], apagar_reservas: [] };
let n = 0;
const um = async p => (await p).rows[0];
async function mkEq(qtd) {
  const nome = 'Eq ' + (++n);
  await db.query('insert into equipamentos(nome, qtd) values ($1, $2)', [nome, qtd]);
  return nome;
}
function plano(eq, q, { status = 'RESERVADO', c = '2027-01-10', d = '2027-01-12', job = 'Job' } = {}) {
  const r = randomUUID(), i = randomUUID();
  return { r, i, p: { ...vazio, reservas: [{ id: r, base: null, rm: null, job, vendedor: 'Ana', carregamento: c, devolucao: d, status, motivo_cancel: null }],
    itens: [{ id: i, reserva_id: r, equipamento: eq, qtd: q, origem: 'PRÓPRIO', fornecedor: null, extra: {} }] } };
}
const gravar = p => commitAs(db, loc, tx => rpc(tx, p));
async function erro(p) {
  try { await asUser(db, loc, tx => rpc(tx, p)); } catch (e) { return e; }
  throw new Error('esperava recusa');
}

beforeAll(async () => {
  db = await newDb();
  loc = await mkUser(db, { setor: 'Locação', login: 'loc' });
});

test('recusa a reserva que passa do estoque, com quanto havia livre', async () => {
  const eq = await mkEq(3);
  await gravar(plano(eq, 2).p);
  const e = await erro(plano(eq, 2).p);
  expect(e.message).toBe(`estoque: Só há 1 de ${eq} no período`);
  expect(e.detail).toBe(eq);
  expect(e.hint).toBe('1');
});

test('aceita até o limite e recusa a próxima unidade', async () => {
  const eq = await mkEq(3);
  await gravar(plano(eq, 2).p);
  await gravar(plano(eq, 1).p);
  expect((await erro(plano(eq, 1).p)).message).toMatch(/Só há 0 de/);
});

test('PRÉ-RESERVA não desconta nem trava', async () => {
  const eq = await mkEq(1);
  await gravar(plano(eq, 5, { status: 'PRÉ-RESERVA' }).p);
  await gravar(plano(eq, 1).p);
  await gravar(plano(eq, 3, { status: 'PRÉ-RESERVA' }).p);
});

test('período que não cruza não conta', async () => {
  const eq = await mkEq(1);
  await gravar(plano(eq, 1, { c: '2027-02-01', d: '2027-02-03' }).p);
  await gravar(plano(eq, 1, { c: '2027-02-04', d: '2027-02-05' }).p);
  expect((await erro(plano(eq, 1, { c: '2027-02-03', d: '2027-02-04' }).p)).message).toMatch(/Só há 0/);
});

test('manutenção aberta, quarentena e indisponível descontam', async () => {
  const eq = await mkEq(4);
  const id = (await db.query('select id from equipamentos where nome = $1', [eq])).rows[0].id;
  await db.query(`insert into manutencoes(equipamento, qtd, status) values ($1, 1, 'Entrada'), ($1, 5, 'Concluído')`, [eq]);
  await db.query(`insert into indisponiveis(equipamento, qtd) values ($1, 1)`, [eq]);
  await db.query(`insert into unidades(id, equipamento_id, estado) values ($1, $2, 'quar')`, ['NMQ' + n, id]);
  expect((await erro(plano(eq, 2).p)).message).toBe(`estoque: Só há 1 de ${eq} no período`);
  await gravar(plano(eq, 1).p);
});

test('reserva antiga já estourada: mudar o status para ALUGADO sem aumentar passa', async () => {
  const eq = await mkEq(1);
  const r = randomUUID();
  await db.query(`insert into reservas(id, job, carregamento, devolucao, status) values ($1, 'Velha', '2027-03-01', '2027-03-02', 'RESERVADO')`, [r]);
  await db.query(`insert into reserva_itens(reserva_id, equipamento, qtd) values ($1, $2, 3)`, [r, eq]);
  const v = (await db.query('select atualizado_em from reservas where id = $1', [r])).rows[0].atualizado_em;
  await gravar({ ...vazio, reservas: [{ id: r, base: v, rm: null, job: 'Velha', vendedor: null, carregamento: '2027-03-01', devolucao: '2027-03-02', status: 'ALUGADO', motivo_cancel: null }] });
  expect((await db.query('select status from reservas where id = $1', [r])).rows[0].status).toBe('ALUGADO');
});

test('aumentar a quantidade de uma reserva existente além do estoque é recusado', async () => {
  const eq = await mkEq(2);
  const { r, i, p } = plano(eq, 1);
  const v = (await gravar(p)).rows.find(x => x.id === r).atualizado_em;
  const e = await erro({ ...vazio, itens: [{ id: i, reserva_id: r, equipamento: eq, qtd: 3, origem: 'PRÓPRIO', fornecedor: null, extra: {} }], bases: { [r]: v } });
  expect(e.message).toBe(`estoque: Só há 2 de ${eq} no período`);
});

test('item de terceiro não conta no estoque', async () => {
  const eq = await mkEq(1);
  const { p } = plano(eq, 4);
  p.itens[0].origem = 'TERCEIRO';
  await gravar(p);
  await gravar(plano(eq, 1).p);
});

test('política da presença é criada quando o Realtime existe', async () => {
  const d = await newDb();
  await d.exec(`create schema if not exists realtime;
    create table if not exists realtime.messages (id bigserial primary key, topic text, extension text);
    alter table realtime.messages enable row level security;
    create or replace function realtime.topic() returns text language sql stable as $$ select 'presenca-vendas' $$;`);
  await d.exec(readFileSync('supabase/migrations/0008_vendas_simultaneas.sql', 'utf8'));
  const pol = (await d.query(`select policyname from pg_policies where schemaname = 'realtime' and tablename = 'messages' order by 1`)).rows.map(x => x.policyname);
  expect(pol).toEqual(['presenca_enviar', 'presenca_ler']);
});

test('0008 pode ser colado e rodado duas vezes sem erro', async () => {
  await db.exec(readFileSync('supabase/migrations/0008_vendas_simultaneas.sql', 'utf8'));
  await db.exec(readFileSync('supabase/migrations/0008_vendas_simultaneas.sql', 'utf8'));
  await db.exec(readFileSync('supabase/migrations/0010_triagem_bo.sql', 'utf8'));   // 0010 recria aplicar_reservas por cima da 0008
  await db.exec(readFileSync('supabase/migrations/0011_permissoes.sql', 'utf8'));   // e a 0011 por cima da 0010 (também roda duas vezes)
  await db.exec(readFileSync('supabase/migrations/0011_permissoes.sql', 'utf8'));
});

test('anônimo continua sem executar aplicar_reservas', async () => {
  await fails(asUser(db, null, tx => rpc(tx, vazio)));
});

// ---------- triagem de BO (0010): BO aberto e não liberado tira o equipamento do estoque ----------
async function bo(eq, { lembrete = false, qtd = 1 } = {}) {
  return (await db.query(`insert into bos(codigo, equipamento, qtd, lembrete) values ($1, $2, $3, $4) returning id, codigo`,
    ['BO-E' + (++n), eq, qtd, lembrete])).rows[0];
}

test('BO aberto não liberado consome o estoque; liberado devolve', async () => {
  const eq = await mkEq(2);
  const b = await bo(eq);
  expect((await erro(plano(eq, 2).p)).message).toBe(`estoque: Só há 1 de ${eq} no período`);
  await db.query(`update bos set liberado_em = now() where id = $1`, [b.id]);
  await gravar(plano(eq, 2).p);
});

test('BO fechado e BO lembrete não consomem', async () => {
  const eq = await mkEq(1);
  const b = await bo(eq);
  await db.query(`update bos set status = 'Fechado' where id = $1`, [b.id]);
  await bo(eq, { lembrete: true });
  await gravar(plano(eq, 1).p);
});

test('manutenção do BO aberto não conta duas vezes; manutenção solta conta', async () => {
  const eq = await mkEq(3);
  const b = await bo(eq);
  await db.query(`insert into manutencoes(equipamento, qtd, bo_id, status) values ($1, 1, $2, 'Em reparo')`, [eq, b.id]);
  await db.query(`insert into manutencoes(equipamento, qtd, bo_ref, status) values ($1, 1, $2, 'Entrada')`, [eq, b.codigo]);
  expect((await um(db.query('select public.fora_de_uso($1) n', [eq]))).n).toBe(1);
  await db.query(`insert into manutencoes(equipamento, qtd, status) values ($1, 1, 'Entrada')`, [eq]);
  expect((await um(db.query('select public.fora_de_uso($1) n', [eq]))).n).toBe(2);
  await db.query(`update bos set liberado_em = now() where id = $1`, [b.id]);
  expect((await um(db.query('select public.fora_de_uso($1) n', [eq]))).n).toBe(3);
});
