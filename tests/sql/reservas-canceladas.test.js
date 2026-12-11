// 0014: reserva CANCELADA só a Gestão altera, reabre ou apaga.
import { test, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { newDb, asUser, mkUser, fails } from './harness.js';

const MSG = 'Reserva cancelada: só a Gestão edita ou reabre';
const rpc = (tx, plano) => tx.query('select * from public.aplicar_reservas($1::jsonb)', [JSON.stringify(plano)]);
const vazio = { reservas: [], itens: [], apagar_itens: [], apagar_reservas: [] };
let db, U, n = 0;

const reg = (id, status, extra = {}) => ({ id, base: null, rm: null, job: 'Job', vendedor: 'Ana', carregamento: '2027-03-10', devolucao: '2027-03-12',
  status, motivo_cancel: status === 'CANCELADO' ? 'cliente desistiu' : null, ...extra });
const item = (id, rid, eq, qtd = 1) => ({ id, reserva_id: rid, equipamento: eq, qtd, origem: 'PRÓPRIO', fornecedor: null, extra: {} });

// cria reserva com um item direto no banco (sem usuário), no status dado
async function mk(status) {
  const eq = 'Eq ' + (++n);
  await db.query('insert into equipamentos(nome, qtd) values ($1, 5)', [eq]);
  const rid = (await db.query(`insert into reservas(job, status, motivo_cancel, carregamento, devolucao) values ('Job', $1, $2, '2027-03-10', '2027-03-12') returning id`,
    [status, status === 'CANCELADO' ? 'x' : null])).rows[0].id;
  const iid = (await db.query(`insert into reserva_itens(reserva_id, equipamento, qtd) values ($1, $2, 1) returning id`, [rid, eq])).rows[0].id;
  return { rid, iid, eq };
}

beforeAll(async () => {
  db = await newDb();
  U = {
    locacao: await mkUser(db, { setor: 'Locação', login: 'locacao' }),
    estoque: await mkUser(db, { setor: 'Estoque', login: 'estoque' }),
    gestao: await mkUser(db, { setor: 'Gestão', login: 'gestao' }),
  };
});

test('Locação não reabre reserva cancelada (aplicar_reservas com status RESERVADO)', async () => {
  const c = await mk('CANCELADO');
  const msg = await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, reservas: [reg(c.rid, 'RESERVADO')] })));
  expect(msg).toContain(MSG);
});

test('Locação não muda itens de reserva cancelada', async () => {
  const c = await mk('CANCELADO');
  const msg = await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, itens: [item(c.iid, c.rid, c.eq, 2)] })));
  expect(msg).toContain(MSG);
  expect(await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, apagar_itens: [c.iid] })))).toContain(MSG);
  expect(await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, itens: [item(randomUUID(), c.rid, c.eq)] })))).toContain(MSG);
});

test('Locação não apaga reserva cancelada', async () => {
  const c = await mk('CANCELADO');
  const msg = await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, apagar_reservas: [{ id: c.rid, base: null }] })));
  expect(msg).toContain(MSG);
});

test('Gestão reabre reserva cancelada como RESERVADO', async () => {
  const c = await mk('CANCELADO');
  const st = await asUser(db, U.gestao, async tx => {
    await rpc(tx, { ...vazio, reservas: [reg(c.rid, 'RESERVADO')] });
    return (await tx.query('select status from reservas where id = $1', [c.rid])).rows[0].status;
  });
  expect(st).toBe('RESERVADO');
});

test('Locação cancela reserva ativa (com os itens no mesmo plano)', async () => {
  const c = await mk('RESERVADO');
  const st = await asUser(db, U.locacao, async tx => {
    await rpc(tx, { ...vazio, reservas: [reg(c.rid, 'CANCELADO')], itens: [item(c.iid, c.rid, c.eq, 3)] });
    const r = (await tx.query('select status from reservas where id = $1', [c.rid])).rows[0].status;
    const q = (await tx.query('select qtd from reserva_itens where id = $1', [c.iid])).rows[0].qtd;
    return { r, q };
  });
  expect(st).toEqual({ r: 'CANCELADO', q: 3 });   // os itens foram de fato regravados
});

test('Locação grava reserva nova já CANCELADA com itens e apaga a antiga ativa (muda datas ao cancelar)', async () => {
  const velha = await mk('RESERVADO');
  const nova = randomUUID(), ni = randomUUID();
  const r = await asUser(db, U.locacao, async tx => {
    await rpc(tx, { ...vazio, reservas: [reg(nova, 'CANCELADO', { carregamento: '2027-04-01', devolucao: '2027-04-02' })],
      itens: [item(ni, nova, velha.eq, 2)], apagar_reservas: [{ id: velha.rid, base: null }] });
    return {
      nova: (await tx.query('select status from reservas where id = $1', [nova])).rows[0].status,
      itens: (await tx.query('select qtd from reserva_itens where reserva_id = $1', [nova])).rows.length,
      velha: (await tx.query('select 1 from reservas where id = $1', [velha.rid])).rows.length,
    };
  });
  expect(r).toEqual({ nova: 'CANCELADO', itens: 1, velha: 0 });
});

test('cancelar A e editar itens de B já cancelada: 42501', async () => {
  const a = await mk('RESERVADO'), b = await mk('CANCELADO');
  const msg = await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, reservas: [reg(a.rid, 'CANCELADO')],
    itens: [item(a.iid, a.rid, a.eq), item(b.iid, b.rid, b.eq, 4)] })));
  expect(msg).toContain(MSG);
});

test('cancelar A e editar itens de B já cancelada, B também no plano igual: 42501', async () => {
  const a = await mk('RESERVADO'), b = await mk('CANCELADO');
  const msg = await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio,
    reservas: [reg(a.rid, 'CANCELADO'), reg(b.rid, 'CANCELADO', { vendedor: null, motivo_cancel: 'x' })],
    itens: [item(b.iid, b.rid, b.eq, 4)] })));
  expect(msg).toContain(MSG);
});

test('mover item de B cancelada para A recém cancelada: 42501', async () => {
  const a = await mk('RESERVADO'), b = await mk('CANCELADO');
  const msg = await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, reservas: [reg(a.rid, 'CANCELADO')],
    itens: [item(b.iid, a.rid, b.eq)] })));
  expect(msg).toContain(MSG);
});

test('reabrir A depois de cancelá-la na mesma transação: 42501', async () => {
  const a = await mk('RESERVADO');
  const msg = await fails(asUser(db, U.locacao, async tx => {
    await rpc(tx, { ...vazio, reservas: [reg(a.rid, 'CANCELADO')] });
    await rpc(tx, { ...vazio, reservas: [reg(a.rid, 'RESERVADO')] });
  }));
  expect(msg).toContain(MSG);
});

test('Estoque renomeia equipamento presente em reserva cancelada', async () => {
  const c = await mk('CANCELADO');
  const eid = (await db.query('select id from equipamentos where nome = $1', [c.eq])).rows[0].id;
  const r = await asUser(db, U.estoque, async tx => {
    await tx.query('select renomear_equipamento($1, $2)', [eid, 'Nome novo ' + c.eq]);
    return (await tx.query('select equipamento from reserva_itens where id = $1', [c.iid])).rows[0].equipamento;
  });
  expect(r).toBe('Nome novo ' + c.eq);
});

test('renovar versão (set job = job) de reserva cancelada passa para qualquer setor', async () => {
  const c = await mk('CANCELADO');
  const mesma = reg(c.rid, 'CANCELADO', { motivo_cancel: 'x', vendedor: null });   // mesmos valores: só a versão (atualizado_em) muda
  for (const u of [U.locacao, U.estoque]) {
    await asUser(db, u, tx => rpc(tx, { ...vazio, reservas: [mesma] }));
  }
  // mudar de verdade continua barrado
  expect(await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, reservas: [{ ...mesma, job: 'outro' }] })))).toContain(MSG);
});

test('rodar a 0014 duas vezes não dá erro', async () => {
  const sql = readFileSync('supabase/migrations/0014_reservas_canceladas.sql', 'utf8');
  await db.exec(sql);
  await db.exec(sql);
});
