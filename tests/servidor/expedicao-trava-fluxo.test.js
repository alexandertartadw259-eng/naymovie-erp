// Trava após a saída (0015) com o store de verdade contra o banco de verdade: o que o aparelho junta num envio só
// (sem internet, ou um envio atrasado) — mudanças de antes da saída e a própria saída — tem de ser aceito.
import { test, expect, beforeAll, afterEach } from 'vitest';
import { newDb, mkUser } from '../sql/harness.js';
import { criarPgCliente } from '../fixtures/pg-supabase.js';
import { criarStore } from '../../app/src/store/index.js';

let db, exp, ges, n = 0;
const abertos = [];
const linha = async (sql, p) => (await db.query(sql, p)).rows[0];

beforeAll(async () => {
  db = await newDb();
  exp = await mkUser(db, { setor: 'Expedição', login: 'expedicao' });
  ges = await mkUser(db, { setor: 'Gestão', login: 'gestao' });
}, 60000);
afterEach(() => { while (abertos.length) abertos.pop().parar(); });

async function entrar(uid) {
  const client = criarPgCliente(db, uid), avisos = [];
  const store = criarStore({ client, aviso: m => avisos.push(m), esperaMs: 5 });
  abertos.push(store);
  const C = await store.carregar();
  const enviar = async () => { store.salvar(C.S, C.DATA.eq); return store.descarregar(); };
  return { C, S: C.S, avisos, enviar };
}
const resumo = (r, avisos) => ({ recusas: r.map(x => x.tipo + ':' + x.chaves.join(',') + (x.detalhe ? ' ' + x.detalhe : '')), avisos });

// reserva (2× de um equipamento por unidade) e a expedição ligada, na fase pedida, com o item ainda sem unidade
async function cenario(status, fase) {
  const k = ++n, eq = 'Câmera trava ' + k, rm = String(9000 + k);
  const eid = (await linha(`insert into equipamentos(nome, patrimonio, tipo, qtd, modo) values ($1, $2, 'Câmera', 2, 'q') returning id`, [eq, 'P' + k])).id;
  await db.query(`insert into unidades(id, equipamento_id) values ($1, $3), ($2, $3)`, ['NMT' + k + 'A', 'NMT' + k + 'B', eid]);
  const rid = (await linha(`insert into reservas(rm, job, status, carregamento, devolucao) values ($1, 'Filme', $2, '2027-05-10', '2027-05-12') returning id`, [rm, status])).id;
  await db.query(`insert into reserva_itens(reserva_id, equipamento, qtd) values ($1, $2, 2)`, [rid, eq]);
  const xid = (await linha(`insert into expedicoes(reserva_id, codigo, rm, job, fase, saida_prevista, retorno_previsto) values ($1, $2, $3, 'Filme', $4, '2027-05-10', '2027-05-12') returning id`,
    [rid, 'EXP-TF' + k, rm, fase])).id;
  await db.query(`insert into exp_itens(expedicao_id, codigo, equipamento, qtd, ordem) values ($1, '1', $2, 2, 0)`, [xid, eq]);
  return { eq, rm, rid, xid, ua: 'NMT' + k + 'A' };
}

test('confirmar a saída junto com a leitura do QR (mesmo envio): aceito', async () => {
  const c = await cenario('RESERVADO', 'CONFERINDO_SAIDA');
  const p = await entrar(ges);   // baixar a quantidade antes da saída é só Gestão/Diretoria (0017)
  const x = p.S.ex.find(e => e.id === 'EXP-TF' + n);
  const t = x.items[0];
  // na conferência de saída: QR lido (unidade), quantidade baixada, linha s; e logo a saída confirmada — tudo antes de enviar
  t.unit = c.ua; t.qty = 1; t.oq = 2; t.es = 'OK';
  t.cf = { s: { st: 'conf', by: 'Exp', ts: Date.now() } };
  x.ret_by = 'Motorista'; x.ret_doc = '123'; x.phase = 'EM_CAMPO';
  for (const r of p.S.res) if (r.rm === c.rm) r.s = 'ALUGADO';      // syncRes
  const r = await p.enviar();
  expect(resumo(r, p.avisos)).toEqual({ recusas: [], avisos: [] });
  expect(await linha(`select x.fase, r.status, i.unidade_id, i.qtd from expedicoes x join reservas r on r.id = x.reserva_id join exp_itens i on i.expedicao_id = x.id where x.id = $1`, [c.xid]))
    .toEqual({ fase: 'EM_CAMPO', status: 'ALUGADO', unidade_id: c.ua, qtd: 1 });
}, 60000);

test('retorno inteiro num envio só (devolução, quantidade baixada, encerrar, DEVOLVIDO): aceito', async () => {
  const c = await cenario('ALUGADO', 'EM_CAMPO');
  const p = await entrar(exp);
  const x = p.S.ex.find(e => e.id === 'EXP-TF' + n);
  const t = x.items[0];
  x.dev_by = 'Cliente'; x.dev_doc = '456'; x.phase = 'CONFERINDO_RETORNO';
  t.qty = 1; t.oq = 2; t.er = 'OK'; t.retDone = true;
  t.cf = { r: { st: 'qtd', q0: 2, q: 1, by: 'Exp', ts: Date.now() } };
  x.phase = 'ENCERRADA';
  for (const r of p.S.res) if (r.rm === c.rm) r.s = 'DEVOLVIDO';
  const r = await p.enviar();
  expect(resumo(r, p.avisos)).toEqual({ recusas: [], avisos: [] });
  expect(await linha(`select x.fase, x.devolveu_nome, r.status, i.qtd, i.estado_retorno from expedicoes x join reservas r on r.id = x.reserva_id join exp_itens i on i.expedicao_id = x.id where x.id = $1`, [c.xid]))
    .toEqual({ fase: 'ENCERRADA', devolveu_nome: 'Cliente', status: 'DEVOLVIDO', qtd: 1, estado_retorno: 'OK' });
}, 60000);

test('depois da saída, a Expedição não muda a unidade (envio próprio): recusado', async () => {
  const c = await cenario('ALUGADO', 'EM_CAMPO');
  const p = await entrar(exp);
  const x = p.S.ex.find(e => e.id === 'EXP-TF' + n);
  x.items[0].unit = c.ua;
  const r = await p.enviar();
  expect(r.map(e => e.tipo)).toEqual(['permissao']);
  expect((await linha('select unidade_id from exp_itens where expedicao_id = $1', [c.xid])).unidade_id).toBe(null);
}, 60000);

// revisão final: o acréscimo leva a linha da reserva junto; recusada a reserva (sem estoque), o item NOVO não vai sozinho
test('reserva recusada por estoque: o item acrescentado não entra na expedição', async () => {
  const c = await cenario('RESERVADO', 'SEPARACAO');                 // equipamento com 2, reserva com os 2
  const p = await entrar(exp);
  const x = p.S.ex.find(e => e.id === 'EXP-TF' + n);
  x.items.push({ id: Date.now(), eq: c.eq, qty: 1, es: '', er: '', os_o: '', or_o: '', add: { por: 'Exp', em: Date.now() } });
  for (const r of p.S.res) if (r.rm === c.rm) r.q += 1;              // resMexe: a reserva passa para 3 (só há 2)
  const r = await p.enviar();
  expect(r.map(e => e.tipo)).toEqual(['estoque']);
  expect((await db.query('select qtd from exp_itens where expedicao_id = $1', [c.xid])).rows).toEqual([{ qtd: 2 }]);
  expect((await db.query('select qtd from reserva_itens where reserva_id = $1', [c.rid])).rows).toEqual([{ qtd: 2 }]);
}, 60000);

test('acréscimo com estoque: o item NOVO e a reserva vão juntos', async () => {
  const c = await cenario('RESERVADO', 'SEPARACAO');
  await db.query('update equipamentos set qtd = 3 where nome = $1', [c.eq]);
  const p = await entrar(exp);
  const x = p.S.ex.find(e => e.id === 'EXP-TF' + n);
  x.items.push({ id: Date.now(), eq: c.eq, qty: 1, es: '', er: '', os_o: '', or_o: '', add: { por: 'Exp', em: Date.now() } });
  for (const r of p.S.res) if (r.rm === c.rm) r.q += 1;
  const r = await p.enviar();
  expect(resumo(r, p.avisos)).toEqual({ recusas: [], avisos: [] });
  expect((await db.query('select qtd from exp_itens where expedicao_id = $1 order by qtd', [c.xid])).rows).toEqual([{ qtd: 1 }, { qtd: 2 }]);
}, 60000);
