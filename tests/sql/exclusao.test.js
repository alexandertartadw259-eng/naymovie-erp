// 0017: tirar equipamento de uma expedição (antes da saída) é só da Gestão ou da Diretoria.
import { test, expect, beforeAll } from 'vitest';
import { newDb, asUser, mkUser, fails } from './harness.js';

const MSG = 'Só a Gestão ou a Diretoria tiram item da expedição: use Pedir exclusão';
let db, U, n = 0;
const um = async p => (await p).rows[0];

// expedição nessa fase com um item 4× (e, se pedido, a linha da separação já gravada)
async function mk(fase = 'SEPARACAO', linha = null) {
  const eq = 'Eq exclusão ' + (++n);
  await db.query('insert into equipamentos(nome, qtd) values ($1, 9)', [eq]);
  const xid = (await um(db.query(`insert into expedicoes(codigo, rm, job, fase, saida_prevista, retorno_previsto) values ($1, '8', 'Job', $2, '2027-03-10', '2027-03-12') returning id`, ['EXC-' + n, fase]))).id;
  const xi = (await um(db.query(`insert into exp_itens(expedicao_id, codigo, equipamento, qtd) values ($1, '1', $2, 4) returning id`, [xid, eq]))).id;
  if (linha) await db.query(`insert into exp_linhas(exp_item_id, idx, fase, status, motivo, qtd_prevista, qtd) values ($1, 'm', 'p', $2, $3, $4, $5)`, [xi, linha.status, linha.motivo ?? null, linha.q0 ?? null, linha.q ?? null]);
  return { xid, xi };
}
const linha = (tx, xi, o) => tx.query(`insert into exp_linhas(exp_item_id, idx, fase, status, motivo, qtd_prevista, qtd, veio_de) values ($1, $2, $3, $4, $5, $6, $7, $8)`,
  [xi, o.idx ?? 'm', o.fase ?? 'p', o.status, o.motivo ?? null, o.q0 ?? null, o.q ?? null, o.veio ?? null]);

beforeAll(async () => {
  db = await newDb();
  U = {
    expedicao: await mkUser(db, { setor: 'Expedição', login: 'expedicao' }),
    locacao: await mkUser(db, { setor: 'Locação', login: 'locacao' }),
    gestao: await mkUser(db, { setor: 'Gestão', login: 'gestao' }),
    diretoria: await mkUser(db, { setor: 'Diretoria', login: 'diretoria' }),
  };
});

test('expedição e locação não apagam item nem baixam a quantidade antes da saída', async () => {
  const c = await mk();
  expect(await fails(asUser(db, U.expedicao, tx => tx.query('delete from exp_itens where id = $1', [c.xi])))).toBe(MSG);
  expect(await fails(asUser(db, U.locacao, tx => tx.query('delete from exp_itens where id = $1', [c.xi])))).toBe(MSG);
  expect(await fails(asUser(db, U.expedicao, tx => tx.query('update exp_itens set qtd = 3 where id = $1', [c.xi])))).toBe(MSG);
  expect(await fails(asUser(db, U.locacao, tx => tx.query(`update exp_itens set extra = '{"ret":{"por":"x"}}' where id = $1`, [c.xi])))).toBe(MSG);
  // aumentar continua livre
  const r = await asUser(db, U.expedicao, tx => tx.query('update exp_itens set qtd = 5 where id = $1 returning qtd', [c.xi]));
  expect(r.rows[0].qtd).toBe(5);
});

test('expedição não decide Cancelado nem baixa a quantidade na conferência; Não encontrei (Faltante) passa', async () => {
  const c = await mk('CONFERINDO_SAIDA');
  expect(await fails(asUser(db, U.expedicao, tx => linha(tx, c.xi, { status: 'canc', motivo: 'Cancelado pelo cliente' })))).toBe(MSG);
  expect(await fails(asUser(db, U.expedicao, tx => linha(tx, c.xi, { status: 'qtd', q0: 4, q: 2 })))).toBe(MSG);
  const ok = await asUser(db, U.expedicao, tx => linha(tx, c.xi, { idx: '0', status: 'qtd', motivo: 'Faltante', q0: 2, q: 0 }).then(() => 'ok'));
  expect(ok).toBe('ok');
  // "Não encontrei" de acessório de 1 unidade grava canc + Faltante: também é falta, passa
  const ok1 = await asUser(db, U.expedicao, tx => linha(tx, c.xi, { idx: '1', status: 'canc', motivo: 'Faltante' }).then(() => 'ok'));
  expect(ok1).toBe('ok');
  const conf = await asUser(db, U.expedicao, tx => linha(tx, c.xi, { status: 'conf' }).then(() => 'ok'));
  expect(conf).toBe('ok');
});

test('Gestão e Diretoria excluem; a decisão copiada da separação e a regravação sem mudança passam para a expedição', async () => {
  for (const quem of [U.gestao, U.diretoria]) {
    const c = await mk();
    const r = await asUser(db, quem, async tx => {
      await linha(tx, c.xi, { status: 'canc', motivo: 'Manutenção' });
      await tx.query('update exp_itens set qtd = 2 where id = $1', [c.xi]);
      await tx.query('delete from exp_itens where id = $1', [c.xi]);
      return 'ok';
    });
    expect(r).toBe('ok');
  }
  const c = await mk('CONFERINDO_SAIDA', { status: 'canc', motivo: 'Manutenção' });
  const r = await asUser(db, U.expedicao, async tx => {
    await linha(tx, c.xi, { fase: 's', status: 'canc', veio: 'p' });                                       // copiada da separação
    await tx.query(`update exp_linhas set status = 'canc', motivo = 'Manutenção' where exp_item_id = $1 and fase = 'p'`, [c.xi]);   // regravada igual
    return 'ok';
  });
  expect(r).toBe('ok');
});

test('guardar na prateleira o item que a Gestão retirou, apagar a expedição inteira e mexer depois da saída seguem a regra antiga', async () => {
  const c = await mk();
  await asUser(db, U.gestao, tx => tx.query(`update exp_itens set extra = '{"ret":{"por":"Gestão"}}' where id = $1`, [c.xi]));
  await db.query(`update exp_itens set extra = '{"ret":{"por":"Gestão"}}' where id = $1`, [c.xi]);
  expect(await asUser(db, U.expedicao, tx => tx.query('delete from exp_itens where id = $1', [c.xi]).then(() => 'ok'))).toBe('ok');
  const d = await mk();
  expect(await asUser(db, U.gestao, tx => tx.query('delete from expedicoes where id = $1', [d.xid]).then(() => 'ok'))).toBe('ok');
  const e = await mk('CONFERINDO_RETORNO');
  expect(await asUser(db, U.expedicao, tx => tx.query('update exp_itens set qtd = 3 where id = $1', [e.xi]).then(() => 'ok'))).toBe('ok');
});

test('a Diretoria pode soltar a reserva (aplicar_reservas) e gravar o histórico da RM', async () => {
  const c = await mk();
  const r = await asUser(db, U.diretoria, tx => tx.query(`update expedicoes set extra = '{"log":[]}' where id = $1 returning id`, [c.xid]));
  expect(r.rows).toHaveLength(1);
  const v = await asUser(db, U.diretoria, tx => tx.query(`select * from public.aplicar_reservas('{"reservas":[],"itens":[],"apagar_itens":[],"apagar_reservas":[]}'::jsonb)`).then(() => 'ok'));
  expect(v).toBe('ok');
});
