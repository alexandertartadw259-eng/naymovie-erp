// Etapa 6: expedição, BO, faltas, checklists e fotos no Supabase (0009_expedicao.sql).
import { test, expect, beforeAll } from 'vitest';
import { newDb, asUser, commitAs, mkUser, fails } from './harness.js';

let db, loc, exp, adm, ges;
const q = (tx, sql, p) => tx.query(sql, p);
const um = async (p) => (await p).rows[0];

beforeAll(async () => {
  db = await newDb();
  loc = await mkUser(db, { setor: 'Locação', login: 'loc' });
  exp = await mkUser(db, { setor: 'Expedição', login: 'exp' });
  adm = await mkUser(db, { setor: 'Locação', admin: true, login: 'adm' });
  ges = await mkUser(db, { setor: 'Gestão', login: 'ges' });
});

async function novaExp(codigo, fase = 'SEPARACAO') {
  return (await um(commitAs(db, exp, tx => q(tx, `insert into expedicoes(codigo, rm, job, fase) values ($1, '1', 'J', $2) returning id`, [codigo, fase])))).id;
}

test('expedição guarda codigo e extra e devolve igual (item, linha, retorno)', async () => {
  const r = await asUser(db, exp, async tx => {
    const x = (await q(tx, `insert into expedicoes(codigo, rm, job, extra) values ('EXP-1','1','J','{"rk":"1|J|2026-01-01|2026-01-02"}') returning id, codigo, extra`)).rows[0];
    const it = (await q(tx, `insert into exp_itens(expedicao_id, codigo, equipamento, qtd, extra) values ($1,'123','Cam',1,'{"oq":2}') returning id, codigo, extra`, [x.id])).rows[0];
    const ln = (await q(tx, `insert into exp_linhas(exp_item_id, idx, fase, status, extra) values ($1,'m','p','conf','{"k":1}') returning extra`, [it.id])).rows[0];
    const rt = (await q(tx, `insert into retornos(expedicao_id, codigo, extra) values ($1,'R1','{"a":1}') returning codigo, extra`, [x.id])).rows[0];
    return { x, it, ln, rt };
  });
  expect(r.x.codigo).toBe('EXP-1');
  expect(r.x.extra).toEqual({ rk: '1|J|2026-01-01|2026-01-02' });
  expect(r.it).toMatchObject({ codigo: '123', extra: { oq: 2 } });
  expect(r.ln.extra).toEqual({ k: 1 });
  expect(r.rt).toEqual({ codigo: 'R1', extra: { a: 1 } });
});

test('Locação não grava expedição, item, linha nem retorno', async () => {
  const id = await novaExp('EXP-L');
  const it = (await um(commitAs(db, exp, tx => q(tx, `insert into exp_itens(expedicao_id, equipamento, qtd) values ($1,'Cam',1) returning id`, [id])))).id;
  await fails(asUser(db, loc, tx => q(tx, `insert into expedicoes(codigo, rm, job) values ('EXP-X','1','J')`)));
  await fails(asUser(db, loc, tx => q(tx, `insert into exp_itens(expedicao_id, equipamento, qtd) values ($1,'Cam',1)`, [id])));
  await fails(asUser(db, loc, tx => q(tx, `insert into exp_linhas(exp_item_id, idx, fase, status) values ($1,'m','p','conf')`, [it])));
  await fails(asUser(db, loc, tx => q(tx, `insert into retornos(expedicao_id) values ($1)`, [id])));
});

test('fase só anda para frente (pode pular fases num envio só, como depois de ficar sem internet)', async () => {
  const id = await novaExp('EXP-F');
  for (const f of ['CONFERINDO_SAIDA', 'EM_CAMPO', 'CONFERINDO_RETORNO', 'ENCERRADA']) {
    await commitAs(db, exp, tx => q(tx, `update expedicoes set fase = $2 where id = $1`, [id, f]));
  }
  expect((await um(db.query(`select fase from expedicoes where id = $1`, [id]))).fase).toBe('ENCERRADA');
  expect(await fails(asUser(db, exp, tx => q(tx, `update expedicoes set fase = 'EM_CAMPO' where id = $1`, [id])))).toMatch(/fase não permitida/);
  const id2 = await novaExp('EXP-F2');
  await asUser(db, exp, tx => q(tx, `update expedicoes set fase = 'EM_CAMPO' where id = $1`, [id2]));            // pulou a conferência de saída
  await commitAs(db, exp, tx => q(tx, `update expedicoes set fase = 'CONFERINDO_SAIDA' where id = $1`, [id2]));
  expect(await fails(asUser(db, exp, tx => q(tx, `update expedicoes set fase = 'SEPARACAO' where id = $1`, [id2])))).toMatch(/fase não permitida/);
  await asUser(db, exp, tx => q(tx, `insert into expedicoes(codigo, rm, job, fase) values ('EXP-F3','1','J','CONFERINDO_RETORNO')`));  // criada e avançada sem internet
  await asUser(db, exp, tx => q(tx, `update expedicoes set job = 'outro' where id = $1`, [id2]));  // sem mudar fase: livre (antes da saída; depois dela vale a trava da 0015)
});

test('linha de conferência é única por item, idx e fase; update funciona', async () => {
  const id = await novaExp('EXP-U');
  const it = (await um(commitAs(db, exp, tx => q(tx, `insert into exp_itens(expedicao_id, equipamento, qtd) values ($1,'Cam',1) returning id`, [id])))).id;
  await commitAs(db, exp, tx => q(tx, `insert into exp_linhas(exp_item_id, idx, fase, status) values ($1,'m','s','conf')`, [it]));
  expect(await fails(asUser(db, exp, tx => q(tx, `insert into exp_linhas(exp_item_id, idx, fase, status) values ($1,'m','s','qtd')`, [it])))).toMatch(/duplicate|unique/i);
  const r = await asUser(db, exp, tx => q(tx, `update exp_linhas set status = 'qtd', qtd = 1 where exp_item_id = $1 returning status`, [it]));
  expect(r.rows[0].status).toBe('qtd');
});

test('apagar a expedição apaga itens, linhas e retornos; o BO fica sem expedicao_id', async () => {
  const id = await novaExp('EXP-D');
  const it = (await um(commitAs(db, exp, tx => q(tx, `insert into exp_itens(expedicao_id, equipamento, qtd) values ($1,'Cam',1) returning id`, [id])))).id;
  await commitAs(db, exp, tx => q(tx, `insert into exp_linhas(exp_item_id, idx, fase, status) values ($1,'m','p','conf'); `, [it]));
  await commitAs(db, exp, tx => q(tx, `insert into retornos(expedicao_id, codigo) values ($1,'R-D')`, [id]));
  await commitAs(db, loc, tx => q(tx, `insert into bos(codigo, equipamento, expedicao_id) values ('BO-D','Cam',$1)`, [id]));
  await commitAs(db, adm, tx => q(tx, `delete from expedicoes where id = $1`, [id]));
  const n = await um(db.query(`select (select count(*) from exp_itens where expedicao_id = $1)::int i,
    (select count(*) from exp_linhas where exp_item_id = $2)::int l, (select count(*) from retornos where expedicao_id = $1)::int r`, [id, it]));
  expect(n).toEqual({ i: 0, l: 0, r: 0 });
  const bo = await um(db.query(`select expedicao_id, status from bos where codigo = 'BO-D'`));
  expect(bo).toEqual({ expedicao_id: null, status: 'Aberto' });
});

test('Locação grava BO (com extra) e falta conhecida (com codigo e extra)', async () => {
  const b = await asUser(db, loc, tx => q(tx, `insert into bos(codigo, equipamento, extra) values ('BO-L','Cam','{"ts":1}') returning extra`));
  expect(b.rows[0].extra).toEqual({ ts: 1 });
  const f = await asUser(db, loc, tx => q(tx, `insert into faltas_conhecidas(codigo, equipamento, idx, peca, extra) values ('FK1','Cam','0','Bateria','{"rid":"R1"}') returning codigo, extra`));
  expect(f.rows[0]).toEqual({ codigo: 'FK1', extra: { rid: 'R1' } });
});

test('foto: por_nome vem do servidor; contexto mt aceito', async () => {
  const r = await asUser(db, loc, tx => q(tx, `insert into fotos(contexto, ref_id, tipo, caminho, por_nome) values ('mt','12','mt','mt/12/a.jpg','Outro') returning por_nome`));
  expect(r.rows[0].por_nome).toBe('Teste Locação');
});

test('checklist: perfil ativo marca; anônimo não lê', async () => {
  await commitAs(db, loc, tx => q(tx, `insert into checklist_marcas(id, chave, idx) values ('Diário2026-12-07|0','Diário2026-12-07',0)`));
  const r = await asUser(db, exp, tx => q(tx, `select feito, por from checklist_marcas where id = 'Diário2026-12-07|0'`));
  expect(r.rows[0]).toEqual({ feito: true, por: loc });
  const a = await asUser(db, null, tx => q(tx, `select * from checklist_marcas`).catch(() => ({ rows: [] })));
  expect(a.rows).toEqual([]);
});

test('arquivamento guarda extra', async () => {
  const r = await asUser(db, adm, tx => q(tx, `insert into arquivamentos(arquivo, rms, extra) values ('b.xlsx','[]','{"id":"NM1"}') returning extra`));
  expect(r.rows[0].extra).toEqual({ id: 'NM1' });
});

test('tabelas da etapa 6 estão no tempo real', async () => {
  const t = (await db.query(`select tablename from pg_publication_tables where pubname = 'supabase_realtime'`)).rows.map(r => r.tablename);
  expect(t).toEqual(expect.arrayContaining(['expedicoes', 'exp_itens', 'exp_linhas', 'bos', 'retornos', 'faltas_conhecidas', 'fotos', 'checklist_marcas', 'arquivamentos']));
});

test('0009 pode ser rodada de novo sem erro', async () => {
  const { readFileSync } = await import('node:fs');
  await db.exec(readFileSync('supabase/migrations/0009_expedicao.sql', 'utf8'));
});
