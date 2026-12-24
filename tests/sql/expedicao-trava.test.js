// 0015: depois que a RM saiu (reserva ALUGADO/DEVOLVIDO ou expedição em campo, em retorno ou encerrada), só a Gestão altera ou cancela.
import { test, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { newDb, asUser, commitAs, mkUser, fails } from './harness.js';

const MSG = 'RM já saiu: só a Gestão edita ou cancela';
const EXC = 'Só a Gestão ou a Diretoria tiram item da expedição: use Pedir exclusão';
const rpc = (tx, plano) => tx.query('select * from public.aplicar_reservas($1::jsonb)', [JSON.stringify(plano)]);
const vazio = { reservas: [], itens: [], apagar_itens: [], apagar_reservas: [] };
let db, U, n = 0;

const reg = (id, status, extra = {}) => ({ id, base: null, rm: '7', job: 'Job', vendedor: null, carregamento: '2027-03-10', devolucao: '2027-03-12',
  status, motivo_cancel: status === 'CANCELADO' ? 'x' : null, ...extra });
const item = (id, rid, eq, qtd = 2) => ({ id, reserva_id: rid, equipamento: eq, qtd, origem: 'PRÓPRIO', fornecedor: null, extra: {} });
const um = async p => (await p).rows[0];

// reserva com um item (2×) e, se pedido, a expedição ligada nessa fase com o mesmo item; direto no banco (sem usuário)
async function mk(status, fase = null) {
  const eq = 'Eq trava ' + (++n);
  await db.query('insert into equipamentos(nome, qtd) values ($1, 5)', [eq]);
  const rid = (await um(db.query(`insert into reservas(rm, job, status, motivo_cancel, carregamento, devolucao) values ('7', 'Job', $1, $2, '2027-03-10', '2027-03-12') returning id`,
    [status, status === 'CANCELADO' ? 'x' : null]))).id;
  const iid = (await um(db.query(`insert into reserva_itens(reserva_id, equipamento, qtd) values ($1, $2, 2) returning id`, [rid, eq]))).id;
  let xid = null, xi = null;
  if (fase) {
    xid = (await um(db.query(`insert into expedicoes(reserva_id, codigo, rm, job, fase, saida_prevista, retorno_previsto) values ($1, $2, '7', 'Job', $3, '2027-03-10', '2027-03-12') returning id`,
      [rid, 'EXP-T' + n, fase]))).id;
    xi = (await um(db.query(`insert into exp_itens(expedicao_id, codigo, equipamento, qtd) values ($1, '1', $2, 2) returning id`, [xid, eq]))).id;
  }
  return { rid, iid, eq, xid, xi };
}
async function erro(p) {
  try { await p; } catch (e) { return e; }
  throw new Error('esperava falhar, mas passou');
}

beforeAll(async () => {
  db = await newDb();
  U = {
    locacao: await mkUser(db, { setor: 'Locação', login: 'locacao' }),
    expedicao: await mkUser(db, { setor: 'Expedição', login: 'expedicao' }),
    estoque: await mkUser(db, { setor: 'Estoque', login: 'estoque' }),
    gestao: await mkUser(db, { setor: 'Gestão', login: 'gestao' }),
  };
});

test('expedição não muda job de reserva ALUGADO', async () => {
  const c = await mk('ALUGADO');
  const e = await erro(asUser(db, U.expedicao, tx => rpc(tx, { ...vazio, reservas: [reg(c.rid, 'ALUGADO', { job: 'Outro' })] })));
  expect(e.message).toBe(MSG);
  expect(e.code).toBe('42501');
});

test('locação não cancela reserva ALUGADO', async () => {
  const c = await mk('ALUGADO', 'EM_CAMPO');
  expect(await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, reservas: [reg(c.rid, 'CANCELADO')] })))).toBe(MSG);
  // nem apaga, nem volta para RESERVADO, nem muda as datas
  const s = await mk('ALUGADO');   // sem expedição em andamento (com ela, aplicar_reservas já recusa antes)
  expect(await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, apagar_reservas: [{ id: s.rid, base: null }] })))).toBe(MSG);
  expect(await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, reservas: [reg(c.rid, 'RESERVADO')] })))).toBe(MSG);
  expect(await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, reservas: [reg(c.rid, 'ALUGADO', { devolucao: '2027-03-20' })] })))).toBe(MSG);
});

test('locação não acrescenta item em reserva com expedição EM_CAMPO', async () => {
  const c = await mk('RESERVADO', 'EM_CAMPO');
  expect(await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, itens: [item(randomUUID(), c.rid, c.eq, 1)] })))).toBe(MSG);
  // nem muda a quantidade, nem apaga o item
  expect(await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, itens: [item(c.iid, c.rid, c.eq, 3)] })))).toBe(MSG);
  expect(await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, apagar_itens: [c.iid] })))).toBe(MSG);
  // nem leva o item para outra reserva
  const livre = await mk('RESERVADO');
  expect(await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, itens: [item(c.iid, livre.rid, c.eq)] })))).toBe(MSG);
});

test('expedição não apaga exp_item de expedição EM_CAMPO', async () => {
  const c = await mk('ALUGADO', 'EM_CAMPO');
  expect(await fails(asUser(db, U.expedicao, tx => tx.query('delete from exp_itens where id = $1', [c.xi])))).toBe(MSG);
  expect(await fails(asUser(db, U.expedicao, tx => tx.query(`update exp_itens set equipamento = 'Outro' where id = $1`, [c.xi])))).toBe(MSG);
  expect(await fails(asUser(db, U.expedicao, tx => tx.query(`update exp_itens set qtd = 3 where id = $1`, [c.xi])))).toBe(MSG);
});

test('expedição não muda RM, job, cliente nem datas da expedição EM_CAMPO, nem a apaga', async () => {
  const c = await mk('ALUGADO', 'EM_CAMPO');
  for (const set of [`rm = '8'`, `job = 'Outro'`, `cliente = 'Fulano'`, `saida_prevista = '2027-03-09'`, `retorno_previsto = '2027-03-20'`]) {
    expect(await fails(asUser(db, U.expedicao, tx => tx.query(`update expedicoes set ${set} where id = $1`, [c.xid])))).toBe(MSG);
  }
  expect(await fails(asUser(db, U.expedicao, tx => tx.query('delete from expedicoes where id = $1', [c.xid])))).toBe(MSG);
  // expedição sem reserva ligada, já em campo: vale a fase dela
  const xid = (await um(db.query(`insert into expedicoes(codigo, rm, job, fase) values ('EXP-SOLTA', '9', 'J', 'EM_CAMPO') returning id`))).id;
  expect(await fails(asUser(db, U.expedicao, tx => tx.query(`update expedicoes set job = 'Outro' where id = $1`, [xid])))).toBe(MSG);
});

test('gestão muda job e acrescenta item em reserva ALUGADO', async () => {
  const c = await mk('ALUGADO', 'EM_CAMPO');
  const ni = randomUUID();
  const r = await asUser(db, U.gestao, async tx => {
    await rpc(tx, { ...vazio, reservas: [reg(c.rid, 'ALUGADO', { job: 'Outro' })], itens: [item(ni, c.rid, c.eq, 1)] });
    await tx.query(`update expedicoes set job = 'Outro' where id = $1`, [c.xid]);
    await tx.query(`insert into exp_itens(expedicao_id, equipamento, qtd) values ($1, $2, 1)`, [c.xid, c.eq]);
    await tx.query('delete from exp_itens where id = $1', [c.xi]);
    return {
      job: (await um(tx.query('select job from reservas where id = $1', [c.rid]))).job,
      itens: (await um(tx.query('select count(*)::int n from reserva_itens where reserva_id = $1', [c.rid]))).n,
      xjob: (await um(tx.query('select job from expedicoes where id = $1', [c.xid]))).job,
    };
  });
  expect(r).toEqual({ job: 'Outro', itens: 2, xjob: 'Outro' });
});

test('confirmar saída passa: RESERVADO→ALUGADO via aplicar_reservas com itens iguais', async () => {
  // como o store manda (cada tabela numa transação): a expedição com a fase de antes, os itens e as linhas; por último o ALUGADO e a fase nova
  const c = await mk('RESERVADO', 'CONFERINDO_SAIDA');
  await commitAs(db, U.expedicao, tx => tx.query(`update expedicoes set retirou_nome = 'Motorista', retirou_doc = '123', itinerario = '{"a":1}' where id = $1`, [c.xid]));
  await commitAs(db, U.gestao, tx => tx.query(`update exp_itens set estado_saida = 'OK', obs_saida = 'ok', qtd = 1, extra = '{"oq":2}' where id = $1`, [c.xi]));   // quantidade baixada na conferência de saída (0017: só Gestão/Diretoria)
  await commitAs(db, U.expedicao, tx => tx.query(`insert into exp_linhas(exp_item_id, idx, fase, status) values ($1, 'm', 's', 'conf')`, [c.xi]));
  await commitAs(db, U.expedicao, tx => rpc(tx, { ...vazio, reservas: [reg(c.rid, 'ALUGADO')], itens: [item(c.iid, c.rid, c.eq)] }));
  await commitAs(db, U.expedicao, tx => tx.query(`update expedicoes set fase = 'EM_CAMPO' where id = $1`, [c.xid]));
  const r = await um(db.query(`select r.status, x.fase, i.qtd from reservas r, expedicoes x, exp_itens i where r.id = $1 and x.id = $2 and i.id = $3`, [c.rid, c.xid, c.xi]));
  expect(r).toEqual({ status: 'ALUGADO', fase: 'EM_CAMPO', qtd: 1 });

  // na outra ordem (expedição já em campo quando a reserva chega), também passa
  const d = await mk('RESERVADO', 'CONFERINDO_SAIDA');
  await commitAs(db, U.expedicao, tx => tx.query(`update expedicoes set fase = 'EM_CAMPO' where id = $1`, [d.xid]));
  await commitAs(db, U.expedicao, tx => rpc(tx, { ...vazio, reservas: [reg(d.rid, 'ALUGADO')], itens: [item(d.iid, d.rid, d.eq)] }));
  expect((await um(db.query('select status from reservas where id = $1', [d.rid]))).status).toBe('ALUGADO');
  // mas a mesma transação não muda os itens
  const e = await mk('RESERVADO', 'EM_CAMPO');
  expect(await fails(asUser(db, U.expedicao, tx => rpc(tx, { ...vazio, reservas: [reg(e.rid, 'ALUGADO')], itens: [item(e.iid, e.rid, e.eq, 3)] })))).toBe(MSG);
});

test('retorno passa pela trava: ALUGADO→DEVOLVIDO, fase CONFERINDO_RETORNO→ENCERRADA, exp_linhas r, estado_retorno', async () => {
  const c = await mk('ALUGADO', 'EM_CAMPO');
  const ex = (sql, p) => commitAs(db, U.expedicao, tx => tx.query(sql, p));
  await ex(`update expedicoes set fase = 'CONFERINDO_RETORNO', devolveu_nome = 'Cliente', devolveu_doc = '456' where id = $1`, [c.xid]);
  await ex(`insert into retornos(expedicao_id, codigo, trouxe, recebeu, final) values ($1, 'R-T', 'Cliente', 'Expedição', true)`, [c.xid]);
  await ex(`insert into exp_linhas(exp_item_id, idx, fase, status, qtd_prevista, qtd) values ($1, 'm', 'r', 'qtd', 2, 1)`, [c.xi]);
  await ex(`update exp_linhas set obs = 'contado' where exp_item_id = $1 and fase = 'r'`, [c.xi]);
  // voltou 1 de 2: a conferência de retorno baixa a quantidade do item
  await ex(`update exp_itens set estado_retorno = 'OK', obs_retorno = 'voltou 1', qtd_retornada = 1, retorno_feito = true, bo_feito = true, qtd = 1, extra = '{"oq":2}'
            where id = $1`, [c.xi]);
  await ex(`insert into bos(codigo, equipamento, expedicao_id, rm) values ('BO-T', $1, $2, '7')`, [c.eq, c.xid]);
  await ex(`update expedicoes set fase = 'ENCERRADA' where id = $1`, [c.xid]);
  await commitAs(db, U.expedicao, tx => rpc(tx, { ...vazio, reservas: [reg(c.rid, 'DEVOLVIDO')], itens: [item(c.iid, c.rid, c.eq)] }));
  const r = await um(db.query(`select r.status, x.fase, i.estado_retorno, i.qtd from reservas r, expedicoes x, exp_itens i where r.id = $1 and x.id = $2 and i.id = $3`, [c.rid, c.xid, c.xi]));
  expect(r).toEqual({ status: 'DEVOLVIDO', fase: 'ENCERRADA', estado_retorno: 'OK', qtd: 1 });
  // depois de devolvida, ainda não reabre
  expect(await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, reservas: [reg(c.rid, 'ALUGADO')] })))).toBe(MSG);
});

test('iniciar retorno de reserva ALUGADO: expedição nova já EM_CAMPO recebe os itens da reserva', async () => {
  const c = await mk('ALUGADO');
  const xid = (await um(commitAs(db, U.expedicao, tx => tx.query(`insert into expedicoes(reserva_id, codigo, rm, job, fase) values ($1, 'EXP-RET', '7', 'Job', 'EM_CAMPO') returning id`, [c.rid])))).id;
  // sem conferência de saída (nenhuma linha 's'): um item por unidade, num envio só
  await commitAs(db, U.expedicao, tx => tx.query(`insert into exp_itens(expedicao_id, codigo, equipamento, qtd, estado_saida) values ($1, '1', $2, 1, 'OK'), ($1, '2', $2, 1, 'OK')`, [xid, c.eq]));
  expect((await um(db.query('select count(*)::int n from exp_itens where expedicao_id = $1', [xid]))).n).toBe(2);
});

test('expedição EM_CAMPO com conferência de saída (linhas s) não recebe item novo', async () => {
  const c = await mk('ALUGADO', 'EM_CAMPO');
  await db.query(`insert into exp_linhas(exp_item_id, idx, fase, status) values ($1, 'm', 's', 'conf')`, [c.xi]);
  expect(await fails(asUser(db, U.expedicao, tx => tx.query(`insert into exp_itens(expedicao_id, equipamento, qtd) values ($1, $2, 1)`, [c.xid, c.eq])))).toBe(MSG);
});

test('quantidade depois da saída: aumentar em EM_CAMPO é recusado; baixar só em CONFERINDO_RETORNO', async () => {
  const c = await mk('ALUGADO', 'EM_CAMPO');
  expect(await fails(asUser(db, U.expedicao, tx => tx.query('update exp_itens set qtd = 3 where id = $1', [c.xi])))).toBe(MSG);
  expect(await fails(asUser(db, U.expedicao, tx => tx.query('update exp_itens set qtd = 1 where id = $1', [c.xi])))).toBe(MSG);
  await db.query(`update expedicoes set fase = 'CONFERINDO_RETORNO' where id = $1`, [c.xid]);
  const q = await asUser(db, U.expedicao, async tx => (await um(tx.query('update exp_itens set qtd = 1 where id = $1 returning qtd', [c.xi]))).qtd);
  expect(q).toBe(1);
  expect(await fails(asUser(db, U.expedicao, tx => tx.query('update exp_itens set qtd = 3 where id = $1', [c.xi])))).toBe(MSG);
  await db.query(`update expedicoes set fase = 'ENCERRADA' where id = $1`, [c.xid]);
  expect(await fails(asUser(db, U.expedicao, tx => tx.query('update exp_itens set qtd = 1 where id = $1', [c.xi])))).toBe(MSG);
});

test('unidade depois da saída: trocar é recusado; apagar a unidade (on delete set null) passa', async () => {
  const c = await mk('ALUGADO', 'EM_CAMPO');
  const eid = (await um(db.query('select id from equipamentos where nome = $1', [c.eq]))).id;
  await db.query(`insert into unidades(id, equipamento_id) values ('NMU' || $1, $2), ('NMV' || $1, $2)`, [String(n), eid]);
  await db.query(`update exp_itens set unidade_id = 'NMU' || $2 where id = $1`, [c.xi, String(n)]);
  expect(await fails(asUser(db, U.expedicao, tx => tx.query(`update exp_itens set unidade_id = 'NMV' || $2 where id = $1`, [c.xi, String(n)])))).toBe(MSG);
  expect(await fails(asUser(db, U.expedicao, tx => tx.query(`update exp_itens set unidade_id = null where id = $1`, [c.xi])))).toBe(MSG);
  const u = await asUser(db, U.estoque, async tx => {
    await tx.query(`delete from unidades where id = 'NMU' || $1`, [String(n)]);
    return (await um(tx.query('select unidade_id from exp_itens where id = $1', [c.xi]))).unidade_id;
  });
  expect(u).toBe(null);
});

test('reserva_id da expedição que saiu: trocar ou desligar é recusado; ligar a que não tinha passa', async () => {
  const c = await mk('ALUGADO', 'EM_CAMPO');
  const outra = await mk('RESERVADO');
  expect(await fails(asUser(db, U.expedicao, tx => tx.query('update expedicoes set reserva_id = $2 where id = $1', [c.xid, outra.rid])))).toBe(MSG);
  expect(await fails(asUser(db, U.expedicao, tx => tx.query('update expedicoes set reserva_id = null where id = $1', [c.xid])))).toBe(MSG);
  const solta = (await um(db.query(`insert into expedicoes(codigo, rm, job, fase) values ('EXP-LIGA', '7', 'Job', 'EM_CAMPO') returning id`))).id;
  await asUser(db, U.expedicao, tx => tx.query('update expedicoes set reserva_id = $2 where id = $1', [solta, outra.rid]));
});

test('reserva RESERVADO sem expedição em campo continua livre para locação', async () => {
  const c = await mk('RESERVADO', 'CONFERINDO_SAIDA');
  const r = await asUser(db, U.locacao, async tx => {
    await rpc(tx, { ...vazio, reservas: [reg(c.rid, 'RESERVADO', { job: 'Outro' })], itens: [item(c.iid, c.rid, c.eq, 3), item(randomUUID(), c.rid, c.eq, 1)] });
    await rpc(tx, { ...vazio, reservas: [reg(c.rid, 'CANCELADO', { job: 'Outro' })] });
    return (await um(tx.query('select job, status from reservas where id = $1', [c.rid])));
  });
  expect(r).toEqual({ job: 'Outro', status: 'CANCELADO' });
  const d = await mk('RESERVADO');
  await asUser(db, U.locacao, tx => rpc(tx, { ...vazio, apagar_reservas: [{ id: d.rid, base: null }] }));
  // e a expedição antes da saída continua livre para a Expedição
  await asUser(db, U.expedicao, async tx => {
    await tx.query(`update expedicoes set job = 'Outro', saida_prevista = '2027-03-11' where id = $1`, [c.xid]);
    await tx.query(`update exp_itens set qtd = 4 where id = $1`, [c.xi]);
    await tx.query(`insert into exp_itens(expedicao_id, equipamento, qtd) values ($1, 'Outro eq', 1)`, [c.xid]);
  });
  // tirar o item: só a Gestão ou a Diretoria (0017)
  expect(await fails(asUser(db, U.expedicao, tx => tx.query('delete from exp_itens where id = $1', [c.xi])))).toBe(EXC);
  await asUser(db, U.gestao, tx => tx.query('delete from exp_itens where id = $1', [c.xi]));
});

test('update sem mudança em reserva ALUGADO passa', async () => {
  const c = await mk('ALUGADO', 'EM_CAMPO');
  for (const u of [U.locacao, U.expedicao, U.estoque]) {
    await asUser(db, u, tx => rpc(tx, { ...vazio, reservas: [reg(c.rid, 'ALUGADO')], itens: [item(c.iid, c.rid, c.eq)] }));
  }
  await asUser(db, U.expedicao, tx => tx.query(`update expedicoes set job = job, rm = rm where id = $1`, [c.xid]));
});

test('locação grava reserva nova já ALUGADO com os itens', async () => {
  const eq = 'Eq trava nova';
  await db.query('insert into equipamentos(nome, qtd) values ($1, 5)', [eq]);
  const rid = randomUUID();
  const k = await asUser(db, U.locacao, async tx => {
    await rpc(tx, { ...vazio, reservas: [reg(rid, 'ALUGADO')], itens: [item(randomUUID(), rid, eq), item(randomUUID(), rid, eq, 1)] });
    return (await um(tx.query('select count(*)::int n from reserva_itens where reserva_id = $1', [rid]))).n;
  });
  expect(k).toBe(2);
});

test('reserva CANCELADO continua com a regra da 0014', async () => {
  const c = await mk('CANCELADO', 'ENCERRADA');
  expect(await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, reservas: [reg(c.rid, 'RESERVADO')] })))).toBe('Reserva cancelada: só a Gestão edita ou reabre');
  expect(await fails(asUser(db, U.locacao, tx => rpc(tx, { ...vazio, itens: [item(c.iid, c.rid, c.eq, 3)] })))).toBe('Reserva cancelada: só a Gestão edita ou reabre');
});

test('Estoque renomeia equipamento de reserva ALUGADO e de expedição EM_CAMPO', async () => {
  const c = await mk('ALUGADO', 'EM_CAMPO');
  const eid = (await um(db.query('select id from equipamentos where nome = $1', [c.eq]))).id;
  const r = await asUser(db, U.estoque, async tx => {
    await tx.query('select renomear_equipamento($1, $2)', [eid, 'Novo ' + c.eq]);
    return {
      ri: (await um(tx.query('select equipamento from reserva_itens where id = $1', [c.iid]))).equipamento,
      xi: (await um(tx.query('select equipamento from exp_itens where id = $1', [c.xi]))).equipamento,
    };
  });
  expect(r).toEqual({ ri: 'Novo ' + c.eq, xi: 'Novo ' + c.eq });
});

test('rm_saiu_reserva: status ALUGADO/DEVOLVIDO ou expedição em campo, em retorno ou encerrada', async () => {
  const saiu = async rid => (await um(asUser(db, U.locacao, tx => tx.query('select public.rm_saiu_reserva($1) v', [rid])))).v;
  expect(await saiu((await mk('RESERVADO')).rid)).toBe(false);
  expect(await saiu((await mk('RESERVADO', 'CONFERINDO_SAIDA')).rid)).toBe(false);
  expect(await saiu((await mk('ALUGADO')).rid)).toBe(true);
  expect(await saiu((await mk('DEVOLVIDO')).rid)).toBe(true);
  for (const f of ['EM_CAMPO', 'CONFERINDO_RETORNO', 'ENCERRADA']) expect(await saiu((await mk('RESERVADO', f)).rid)).toBe(true);
});

test('rodar a 0015 duas vezes não dá erro', async () => {
  const sql = readFileSync('supabase/migrations/0015_expedicao_trava.sql', 'utf8');
  await db.exec(sql);
  await db.exec(sql);
});

// Locação e Comercial: acrescentam, retiram e aprovam parceiro (só extra da expedição, item novo, marca de retirada)
test('locação e comercial mexem só em extra, item novo e marca de retirada', async () => {
  const cm = await mkUser(db, { setor: 'Comercial', login: 'comercial' + (++n) });
  const co = await mkUser(db, { setor: 'Compras', login: 'compras' + n });
  for (const u of [U.locacao, cm]) {
    const c = await mk('RESERVADO', 'SEPARACAO');
    await asUser(db, u, tx => tx.query(`update expedicoes set extra = '{"pend":[{"eq":"X","q":1}]}' where id = $1`, [c.xid]));
    await asUser(db, u, tx => tx.query(`update expedicoes set extra = '{}' where id = $1`, [c.xid]));
    const novo = (await asUser(db, u, tx => tx.query(`insert into exp_itens(expedicao_id, codigo, equipamento, qtd, extra) values ($1, '9', $2, 1, '{"add":{"por":"A"}}') returning id`, [c.xid, c.eq]))).rows[0].id;
    // 0017: marcar retirada e tirar item (mesmo o que acabou de entrar) é só da Gestão ou da Diretoria
    expect(await fails(asUser(db, u, tx => tx.query(`update exp_itens set extra = '{"ret":{"por":"A"}}' where id = $1`, [c.xi])))).toBe(EXC);
    expect(await fails(asUser(db, u, async tx => {
      const id = (await tx.query(`insert into exp_itens(expedicao_id, codigo, equipamento, qtd, extra) values ($1, '9', $2, 1, '{"add":{"por":"A"}}') returning id`, [c.xid, c.eq])).rows[0].id;
      return tx.query('delete from exp_itens where id = $1', [id]);
    }))).toBe(EXC);
    expect(novo).toBeTruthy();
    // o que não pode
    for (const q of [`update expedicoes set fase = 'CONFERINDO_SAIDA' where id = $1`, `update expedicoes set rm = '99' where id = $1`,
      `update expedicoes set cliente = 'Outro' where id = $1`])
      expect((await erro(asUser(db, u, tx => tx.query(q, [c.xid])))).code).toBe('42501');
    await asUser(db, u, tx => tx.query('delete from expedicoes where id = $1', [c.xid]));   // a política não deixa: nenhuma linha some
    expect((await db.query('select 1 from expedicoes where id = $1', [c.xid])).rows.length).toBe(1);
    expect((await erro(asUser(db, u, tx => tx.query(`update exp_itens set qtd = 5 where id = $1`, [c.xi])))).code).toBe('42501');
    expect((await erro(asUser(db, u, tx => tx.query(`insert into exp_itens(expedicao_id, codigo, equipamento, qtd) values ($1, '8', $2, 1)`, [c.xid, c.eq])))).code).toBe('42501');
    expect((await erro(asUser(db, u, tx => tx.query(`insert into exp_linhas(exp_item_id, idx, fase, status) values ($1, 'm', 'p', 'conf')`, [c.xi])))).code).toBe('42501');
    await db.query(`insert into exp_linhas(exp_item_id, idx, fase, status) values ($1, 'm', 'p', 'conf')`, [c.xi]);
    expect((await erro(asUser(db, u, tx => tx.query('delete from exp_itens where id = $1', [c.xi])))).code).toBe('42501');   // já separado: só marca
  }
  // outro setor segue recusado
  const c = await mk('RESERVADO', 'SEPARACAO');
  await asUser(db, co, tx => tx.query(`update expedicoes set extra = '{"x":1}' where id = $1`, [c.xid]));   // a política não deixa: nenhuma linha muda
  expect((await db.query('select extra from expedicoes where id = $1', [c.xid])).rows[0].extra).toEqual({});
  await erro(asUser(db, co, tx => tx.query(`insert into exp_itens(expedicao_id, codigo, equipamento, qtd, extra) values ($1, '9', $2, 1, '{"add":{}}')`, [c.xid, c.eq])));
});

test('locação não acrescenta nem aprova depois da saída', async () => {
  const c = await mk('ALUGADO', 'EM_CAMPO');
  await db.query(`insert into exp_linhas(exp_item_id, idx, fase, status) values ($1, 'm', 's', 'conf')`, [c.xi]);
  expect((await erro(asUser(db, U.locacao, tx => tx.query(`insert into exp_itens(expedicao_id, codigo, equipamento, qtd, extra) values ($1, '9', $2, 1, '{"add":{}}')`, [c.xid, c.eq])))).code).toBe('42501');
});

// correção: Locação só mexe em extra.pend (expedição) e extra.ret objeto (item), antes da saída
test('locação não escreve outras chaves de extra nem depois da saída', async () => {
  const c = await mk('RESERVADO', 'SEPARACAO');
  const ok = (q, p) => asUser(db, U.locacao, tx => tx.query(q, p));
  expect((await erro(ok(`update expedicoes set extra = '{"rk":"outra"}' where id = $1`, [c.xid]))).code).toBe('42501');
  expect((await erro(ok(`update exp_itens set extra = '{"ret":1}' where id = $1`, [c.xi]))).code).toBe('42501');   // ret numérico = devolvido
  expect((await erro(ok(`update exp_itens set extra = '{"ck_r":{"a":1}}' where id = $1`, [c.xi]))).code).toBe('42501');
  expect(await fails(ok(`update exp_itens set extra = '{"ret":{"por":"A","em":1}}' where id = $1`, [c.xi]))).toBe(EXC);   // 0017
  const f = await mk('ALUGADO', 'EM_CAMPO');
  expect((await erro(ok(`update expedicoes set extra = '{"pend":[]}' where id = $1`, [f.xid]))).code).toBe('42501');
  expect((await erro(ok(`update exp_itens set extra = '{"ret":{"por":"A"}}' where id = $1`, [f.xi]))).code).toBe('42501');
  expect((await erro(ok(`update exp_itens set extra = '{"ret":2}' where id = $1`, [f.xi]))).code).toBe('42501');
});

test('Gestão retira item que não é o último: a ordem dos outros muda', async () => {
  const c = await mk('RESERVADO', 'SEPARACAO');
  const e2 = (await um(db.query(`insert into exp_itens(expedicao_id, codigo, equipamento, qtd, ordem) values ($1, '2', $2, 1, 1) returning id`, [c.xid, c.eq]))).id;
  await commitAs(db, U.gestao, async tx => {   // 0017: tirar item é da Gestão ou da Diretoria
    await tx.query('delete from exp_itens where id = $1', [c.xi]);
    await tx.query('update exp_itens set ordem = 0 where id = $1', [e2]);
  });
  expect((await db.query('select ordem from exp_itens where id = $1', [e2])).rows[0].ordem).toBe(0);
});

test('RM de complemento é única: segunda /B recusada, cancelada também ocupa a letra', async () => {
  const ins = (rm, st = 'RESERVADO') => db.query(`insert into reservas(rm, job, status, motivo_cancel) values ($1, 'Job', $2, $3)`, [rm, st, st === 'CANCELADO' ? 'x' : null]);
  await ins('55001/B');
  expect(await fails(ins('55001/B'))).toMatch(/reservas_rm_complemento_uq|duplicate|unique/i);
  await ins('55001/C', 'CANCELADO');
  expect(await fails(ins('55001/C'))).toMatch(/duplicate|unique/i);
  await ins('55002'); await ins('55002'); await ins('55002/A'); await ins('55002/A');                       // RM sem sufixo e /A (da planilha) continuam podendo repetir
  const sql = readFileSync('supabase/migrations/0015_expedicao_trava.sql', 'utf8');
  await db.exec(sql);                                            // reexecução com o índice já criado
});

test('com RM de sufixo repetida a 0015 não cria o índice e não falha', async () => {
  const sql = readFileSync('supabase/migrations/0015_expedicao_trava.sql', 'utf8');
  await db.query('drop index public.reservas_rm_complemento_uq');
  await db.query(`insert into reservas(rm, job, status) values ('55003/B','J','RESERVADO'), ('55003/B','J','RESERVADO')`);
  await db.exec(sql);
  expect((await db.query(`select 1 from pg_indexes where indexname = 'reservas_rm_complemento_uq'`)).rows.length).toBe(0);
});

// revisão final: pedido de parceiro bem formado, item novo só com extra.add, renomear só com pode_cadastrar
test('locação: cada pedido de parceiro é objeto com eq texto e q número > 0', async () => {
  const c = await mk('RESERVADO', 'SEPARACAO');
  const ok = (q, p) => asUser(db, U.locacao, tx => tx.query(q, p));
  await ok(`update expedicoes set extra = '{"pend":[{"eq":"X","q":2,"por":"A","em":1}]}' where id = $1`, [c.xid]);
  for (const pend of ['[{"eq":"X","q":"<img src=x onerror=alert(1)>"}]', '[{"eq":"X","q":0}]', '[{"eq":"X","q":-1}]', '[{"eq":1,"q":1}]',
    '[{"q":1}]', '["texto"]', '[{"eq":"X"}]', '{"eq":"X","q":1}', '"x"'])
    expect((await erro(ok(`update expedicoes set extra = jsonb_build_object('pend', $2::jsonb) where id = $1`, [c.xid, pend]))).code).toBe('42501');
  // Expedição grava como antes (a tela escapa)
  await asUser(db, U.expedicao, tx => tx.query(`update expedicoes set extra = '{"pend":[{"eq":"X","q":"1"}]}' where id = $1`, [c.xid]));
});

test('locação: item novo só leva extra.add (objeto)', async () => {
  const c = await mk('RESERVADO', 'SEPARACAO');
  const ins = extra => asUser(db, U.locacao, tx => tx.query(`insert into exp_itens(expedicao_id, codigo, equipamento, qtd, extra) values ($1, '9', $2, 1, $3::jsonb)`, [c.xid, c.eq, extra]));
  for (const ex of ['{"add":{"por":"A"},"ret":2}', '{"add":{"por":"A"},"ck_r":{"a":1}}', '{"add":1}', '{"add":"x"}'])
    expect((await erro(ins(ex))).code).toBe('42501');
  await ins('{"add":{"por":"A","em":1}}');
});

test('locação com naymovie.renomeando ligado não passa a trava do acréscimo (sem pode_cadastrar)', async () => {
  const c = await mk('RESERVADO', 'SEPARACAO');
  const e = await erro(asUser(db, U.locacao, async tx => {
    await tx.query(`select set_config('naymovie.renomeando', '1', true)`);
    return tx.query(`update expedicoes set rm = '99' where id = $1`, [c.xid]);
  }));
  expect(e.code).toBe('42501');
  const e2 = await erro(asUser(db, U.locacao, async tx => {
    await tx.query(`select set_config('naymovie.renomeando', '1', true)`);
    return tx.query(`update exp_itens set qtd = 7 where id = $1`, [c.xi]);
  }));
  expect(e2.code).toBe('42501');
});
