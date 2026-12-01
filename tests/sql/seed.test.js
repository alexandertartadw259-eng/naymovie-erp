import { test, expect, beforeAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { newDb } from './harness.js';
import { buildSeed } from '../../scripts/import/make-seed.mjs';

const DATA_JSON = 'scripts/import/out/data.json';
const tem = existsSync(DATA_JSON);
let db, D;

beforeAll(async () => {
  if (!tem) return;
  D = JSON.parse(readFileSync(DATA_JSON, 'utf8'));
  db = await newDb({ seed: buildSeed(D) });
});

const n = async sql => (await db.query(sql)).rows[0].n;

test.skipIf(!tem)('equipamentos, kits e empresa', async () => {
  expect(await n('select count(*)::int n from equipamentos')).toBe(new Set(D.eq.map(e => e.n)).size);
  expect(await n('select count(*)::int n from kits_sem_vinculo')).toBe(Object.keys(D.unm).length);
  expect(await n('select count(distinct equipamento_id)::int n from kit_itens')).toBeGreaterThan(60);
  expect(await n(`select count(*)::int n from empresa where cnpj = '06.234.708/0001-93'`)).toBe(1);
});

test.skipIf(!tem)('todas as linhas de reserva da planilha viram itens', async () => {
  expect(await n('select count(*)::int n from reserva_itens')).toBe(D.res.length);
  expect(await n('select count(*)::int n from reservas where da_planilha')).toBeGreaterThan(100);
});

test.skipIf(!tem)('item fora do catálogo importa sem vínculo', async () => {
  const fora = D.res.map(r => r[4]).find(nm => !D.eq.some(e => e.n == nm));
  const r = await db.query('select equipamento_id from reserva_itens where equipamento = $1 limit 1', [fora]);
  expect(r.rows[0].equipamento_id).toBeNull();
});

test.skipIf(!tem)('apóstrofos e datas vazias preservados', async () => {
  const comApostrofo = D.res.find(r => r[2].includes("'"));
  expect(await n(`select count(*)::int n from reservas where job = '${comApostrofo[2].replace(/'/g, "''")}'`)).toBeGreaterThan(0);
  expect(await n('select count(*)::int n from reservas where carregamento is null')).toBe(new Set(D.res.filter(r => !r[6]).map(r => [r[1], r[2], r[6], r[7], r[0]].join('|'))).size);
});

test.skipIf(!tem)('manutenções abertas, indisponíveis, histórico e demanda perdida', async () => {
  expect(await n('select count(*)::int n from manutencoes')).toBe(D.mt.length);
  expect(await n('select count(*)::int n from indisponiveis')).toBe(D.ind.length);
  expect(await n(`select count(*)::int n from eventos where tipo = 'manutencao_historico'`)).toBe(D.bo.length);
  expect(await n('select count(*)::int n from demanda_perdida')).toBe(D.canc.length);
});

test.skipIf(!tem)('seed não cria expedições nem usuários', async () => {
  expect(await n('select count(*)::int n from expedicoes')).toBe(0);
  expect(await n('select count(*)::int n from perfis')).toBe(0);
});
