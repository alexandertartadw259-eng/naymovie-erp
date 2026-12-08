// Etapa 4: gravação das reservas e kits por RPC, colunas extras e tempo real.
import { test, expect, beforeAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import { newDb, asUser, commitAs, mkUser, fails } from './harness.js';

let db, loc, bloq, eqId;
const rpc = (tx, plano) => tx.query('select * from public.aplicar_reservas($1::jsonb)', [JSON.stringify(plano)]);
const res = (id, extra = {}) => ({ id, base: null, rm: '100', job: 'Filme', vendedor: 'Ana', carregamento: '2026-12-10', devolucao: '2026-12-12', status: 'RESERVADO', motivo_cancel: null, ...extra });
const item = (id, reserva_id, equipamento = 'Refletor X', qtd = 1) => ({ id, reserva_id, equipamento, qtd, origem: 'PRÓPRIO', fornecedor: null, extra: {} });
const vazio = { reservas: [], itens: [], apagar_itens: [], apagar_reservas: [] };

beforeAll(async () => {
  db = await newDb();
  loc = await mkUser(db, { setor: 'Locação', login: 'loc' });
  bloq = await mkUser(db, { setor: 'Locação', login: 'bloq', ativo: false });
  eqId = (await db.query(`insert into equipamentos(nome, qtd) values ('Refletor X', 1000) returning id`)).rows[0].id;
});

async function criar() {
  const r = randomUUID(), a = randomUUID(), b = randomUUID();
  const out = await commitAs(db, loc, tx => rpc(tx, { ...vazio, reservas: [res(r)], itens: [item(a, r), item(b, r, 'Inexistente', 2)] }));
  return { r, a, b, versao: out.rows.find(x => x.id === r).atualizado_em };
}

test('aplicar_reservas cria reserva com itens e liga equipamento_id pelo nome', async () => {
  const { r, a, b } = await criar();
  const its = (await db.query('select id, equipamento_id from reserva_itens where reserva_id = $1', [r])).rows;
  expect(its.find(x => x.id === a).equipamento_id).toBe(eqId);
  expect(its.find(x => x.id === b).equipamento_id).toBe(null);
});

test("aplicar_reservas recusa base desatualizada com 'conflito'", async () => {
  const { r, a } = await criar();
  const msg = await fails(asUser(db, loc, tx => rpc(tx, { ...vazio, reservas: [res(r, { base: '2000-01-01T00:00:00Z', job: 'Outro' })] })));
  expect(msg).toMatch(/conflito/);
  const msg2 = await fails(asUser(db, loc, tx => rpc(tx, { ...vazio, itens: [{ ...item(a, r), qtd: 3, base: '2000-01-01T00:00:00Z' }], bases: { [r]: '2000-01-01T00:00:00Z' } })));
  expect(msg2).toMatch(/conflito/);
  expect((await db.query('select job from reservas where id = $1', [r])).rows[0].job).toBe('Filme');
});

test('aplicar_reservas renova atualizado_em da reserva quando só um item muda', async () => {
  const { r, a, versao } = await criar();
  await new Promise(ok => setTimeout(ok, 5));
  const out = await commitAs(db, loc, tx => rpc(tx, { ...vazio, itens: [{ ...item(a, r), qtd: 2 }], bases: { [r]: versao } }));
  const nova = out.rows.find(x => x.id === r).atualizado_em;
  expect(new Date(nova).getTime()).toBeGreaterThan(new Date(versao).getTime());
  expect((await db.query('select qtd from reserva_itens where id = $1', [a])).rows[0].qtd).toBe(2);
});

test('aplicar_reservas apaga itens e reserva vazia', async () => {
  const { r, a, b, versao } = await criar();
  await commitAs(db, loc, tx => rpc(tx, { ...vazio, apagar_itens: [a, b], apagar_reservas: [{ id: r, base: versao }] }));
  expect((await db.query('select count(*)::int n from reserva_itens where reserva_id = $1', [r])).rows[0].n).toBe(0);
  expect((await db.query('select count(*)::int n from reservas where id = $1', [r])).rows[0].n).toBe(0);
});

test('aplicar_reservas não altera da_planilha de reserva existente', async () => {
  const r = randomUUID();
  await db.query(`insert into reservas(id, job, status, da_planilha) values ($1, 'Plan', 'RESERVADO', true)`, [r]);
  const v = (await db.query('select atualizado_em from reservas where id = $1', [r])).rows[0].atualizado_em;
  await commitAs(db, loc, tx => rpc(tx, { ...vazio, reservas: [res(r, { base: v, status: 'CANCELADO', motivo_cancel: 'x' })] }));
  expect((await db.query('select da_planilha, status from reservas where id = $1', [r])).rows[0]).toEqual({ da_planilha: true, status: 'CANCELADO' });
});

test('anônimo não executa aplicar_reservas nem salvar_kit', async () => {
  await fails(asUser(db, null, tx => rpc(tx, vazio)));
  await fails(asUser(db, null, tx => tx.query(`select public.salvar_kit($1, '[]'::jsonb)`, [eqId])));
});

test('perfil bloqueado (ativo=false) não grava pela RPC', async () => {
  const r = randomUUID();
  await fails(asUser(db, bloq, tx => rpc(tx, { ...vazio, reservas: [res(r)] })));
});

test('salvar_kit troca as peças e a ordem', async () => {
  await commitAs(db, loc, tx => tx.query(`select public.salvar_kit($1, '[["Cabo",2],["Bolsa",1]]'::jsonb)`, [eqId]));
  await commitAs(db, loc, tx => tx.query(`select public.salvar_kit($1, '[["Bolsa",1],["Tripé",3]]'::jsonb)`, [eqId]));
  const r = (await db.query('select peca, qtd, ordem from kit_itens where equipamento_id = $1 order by ordem', [eqId])).rows;
  expect(r).toEqual([{ peca: 'Bolsa', qtd: 1, ordem: 0 }, { peca: 'Tripé', qtd: 3, ordem: 1 }]);
});

test('colunas extra/bo_ref/dados existem', async () => {
  const r = await db.query(`select table_name || '.' || column_name c from information_schema.columns where table_schema = 'public'
    and column_name in ('extra','bo_ref','dados') order by 1`);
  expect(r.rows.map(x => x.c)).toEqual(['arquivamentos.extra', 'bo_frentes.extra', 'bos.extra', 'demanda_perdida.extra', 'equipamentos.extra', 'eventos.dados', 'exp_itens.extra', 'exp_linhas.extra', 'expedicoes.extra',
    'faltas_conhecidas.extra', 'indisponiveis.extra',
    'manutencoes.bo_ref', 'manutencoes.extra', 'orcamentos.dados', 'pedidos_compra.extra', 'reserva_itens.extra', 'retornos.extra', 'unidades.extra']);
});

test('tabelas novas estão na publicação supabase_realtime', async () => {
  const r = await db.query(`select tablename from pg_publication_tables where pubname = 'supabase_realtime'`);
  const t = r.rows.map(x => x.tablename);
  for (const n of ['equipamentos', 'kit_itens', 'kits_sem_vinculo', 'unidades', 'indisponiveis', 'orcamentos', 'empresa', 'demanda_perdida', 'eventos', 'reservas', 'reserva_itens', 'manutencoes'])
    expect(t).toContain(n);
});

test('0006 pode ser colado e rodado duas vezes sem erro', async () => {
  const { readFileSync } = await import('node:fs');
  await db.exec(readFileSync('supabase/migrations/0006_dados.sql', 'utf8'));
});
