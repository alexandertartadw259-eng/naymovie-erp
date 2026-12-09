import { test, expect, beforeEach } from 'vitest';
import { mini } from '../fixtures/mini.js';
import { st } from '../../app/src/state.js';
import { setToday } from '../../app/src/domain/dates.js';
import { linkQR, lerEtiqueta, vereditoUnidade, vereditoModelo, motivosAtencao } from '../../app/src/domain/qr.js';

beforeEach(() => setToday('2026-12-09'));

const U = (over = {}) => ({ units: { X: [{ id: 'NM1', sn: 'SN-77', st: 'ok', hist: [] }, { id: 'NM2', sn: 'SN-78', st: 'ok', hist: [] }] }, mode: { X: 'u' }, ...over });
const rmX = (items, over = {}) => ({ id: 'e1', rm: '100', job: 'J', sp: '2026-12-10', rp: '2026-12-12', phase: 'SEPARACAO', items, ...over });
const it = (o = {}) => ({ id: 1, eq: 'X', qty: 1, unit: null, cf: {}, ...o });
const ck = (v, k) => v.checks.find(c => c.k == k);

test('linkQR', () => {
  expect(linkQR('https://a/b/', 'u', 'NM1')).toBe('https://a/b/#qr/u/NM1');
});

test('lerEtiqueta', () => {
  mini({ S: U() });
  st.EQ[0]._id = 'uuid-1';
  st.EQ.push({ n: 'Refletor X', p: '2', t: 'R', q: 2 });
  expect(lerEtiqueta('https://x/y/#qr/u/NM1')).toMatchObject({ tipo: 'u', eq: 'X', u: { id: 'NM1' } });
  expect(lerEtiqueta('#qr/e/uuid-1')).toEqual({ tipo: 'e', eq: 'X' });
  expect(lerEtiqueta('#qr/e/Refletor%20X')).toEqual({ tipo: 'e', eq: 'Refletor X' });
  expect(lerEtiqueta('NM1')).toMatchObject({ tipo: 'u', u: { id: 'NM1' } });
  expect(lerEtiqueta('sn-77')).toMatchObject({ tipo: 'u', u: { id: 'NM1' } });
  expect(lerEtiqueta('lixo')).toBeNull();
  expect(lerEtiqueta('#qr/u/nao-existe')).toBeNull();
});

test('BO aberto bloqueia, liberado avisa', () => {
  mini({ S: U({ bo: [{ id: 'b1', eq: 'X', unit: 'NM1', st: 'Aberto' }] }) });
  let v = vereditoUnidade('NM1', rmX([it()]));
  expect(v.cor).toBe('bad'); expect(ck(v, 'bo').ok).toBe('bad');
  expect(ck(v, 'bo').txt).toBe('Ocorrência aberta');
  mini({ S: U({ bo: [{ id: 'b1', eq: 'X', unit: 'NM1', st: 'Aberto', lib: 1 }] }) });
  v = vereditoUnidade('NM1', rmX([it()]));
  expect(ck(v, 'bo').ok).toBe('wr'); expect(v.cor).toBe('wr');
  expect(ck(v, 'bo').txt).toBe('Ocorrência liberada pela Gestão');
});

test('manutenção', () => {
  mini({ S: U({ mt: [{ eq: 'X', unit: 'NM1', st: 'Em andamento' }] }) });
  expect(ck(vereditoUnidade('NM1', rmX([it()])), 'mt').ok).toBe('bad');
  mini({ S: U({ mt: [{ eq: 'X', unit: 'NM1', st: 'Concluído', d_fim: '2026-12-02' }] }) });
  const v = vereditoUnidade('NM1', rmX([it()]));
  expect(ck(v, 'mt').ok).toBe('wr'); expect(ck(v, 'mt').txt).toBe('Voltou da manutenção há 7 dia(s)');
  mini({ S: U({ mt: [{ eq: 'X', unit: 'NM1', st: 'Concluído', d_fim: '2026-12-01' }] }) });
  expect(ck(vereditoUnidade('NM1', rmX([it()])), 'mt').ok).toBe('ok');
});

test('quarentena e avaria leve', () => {
  const s = U(); s.units.X[0].st = 'quar'; mini({ S: s });
  const v = vereditoUnidade('NM1', rmX([it()]));
  expect(ck(v, 'conf').ok).toBe('bad'); expect(v.cor).toBe('bad');
  const s2 = U(); s2.units.X[0].st = 'leve'; mini({ S: s2 });
  const v2 = vereditoUnidade('NM1', rmX([it()]));
  expect(ck(v2, 'avaria').ok).toBe('wr'); expect(v2.cor).toBe('wr');
  expect(motivosAtencao(v2.checks)).toBe('Avaria leve conhecida');
});

test('outra RM / mesma RM', () => {
  const outra = { id: 'e2', rm: '200', job: 'K', sp: '2026-12-10', rp: '2026-12-12', phase: 'SEPARACAO', items: [it({ unit: 'NM1' })] };
  mini({ S: U({ ex: [outra] }) });
  const v = vereditoUnidade('NM1', rmX([it()]));
  expect(ck(v, 'outraRM').ok).toBe('bad'); expect(ck(v, 'outraRM').txt).toBe('Já está na RM 200');
  const x = rmX([it({ unit: 'NM1' })]);
  mini({ S: U({ ex: [x] }) });
  const v2 = vereditoUnidade('NM1', x);
  expect(ck(v2, 'outraRM').ok).not.toBe('bad'); expect(v2.acao.tipo).toBe('nesta');
});

test('modelo fora da RM: período e extra', () => {
  const s = U(); mini({ S: s });
  const x = rmX([it({ eq: 'Y' })]);
  let v = vereditoUnidade('NM1', x);
  expect(ck(v, 'nestaRM').ok).toBe('wr'); expect(v.acao.tipo).toBe('extra');
  expect(ck(v, 'nestaRM').txt).toBe('Fora da lista desta RM (entra como item extra)');
  expect(ck(v, 'periodo').ok).toBe('ok');
  mini({ S: U({ ind: [{ eq: 'X', q: 10 }] }) });
  v = vereditoUnidade('NM1', x);
  expect(ck(v, 'periodo').ok).toBe('bad'); expect(ck(v, 'periodo').txt).toBe('Sem quantidade livre no período');
});

test('ação preencher e trocar', () => {
  mini({ S: U() });
  let v = vereditoUnidade('NM1', rmX([it({ id: 5 }), it({ id: 6, unit: 'NM2' })]));
  expect(v.acao).toEqual({ tipo: 'preencher', tid: 5 });
  v = vereditoUnidade('NM1', rmX([it({ id: 6, unit: 'NM2' })]));
  expect(v.acao).toEqual({ tipo: 'trocar', tid: 6 });
  v = vereditoUnidade('NM1', rmX([it({ id: 6, unit: 'NM2', cf: { p: { st: 'ok' } } })]));
  expect(v.acao.tipo).toBe('extra');
});

test('tudo certo é verde', () => {
  mini({ S: U() });
  const v = vereditoUnidade('NM1', rmX([it()]));
  expect(v.cor).toBe('ok');
  expect(v.checks.map(c => c.k)).toEqual(['bo', 'mt', 'conf', 'avaria', 'outraRM', 'periodo', 'nestaRM']);
  expect(v.checks.every(c => c.ok == 'ok')).toBe(true);
});

test('veredito do modelo', () => {
  mini({ S: U() });
  const x = rmX([it({ qty: 4, sep: 3 })]);
  let v = vereditoModelo('X', x, 1);
  expect(v).toMatchObject({ cor: 'ok', sep: 3, pedido: 4, tid: 1 });
  mini({ S: U({ ind: [{ eq: 'X', q: 9 }] }) });
  v = vereditoModelo('X', x, 3);
  expect(v.cor).toBe('bad');
  mini({ S: U() });
  v = vereditoModelo('X', rmX([]), 1);
  expect(v.cor).toBe('wr'); expect(v.tid).toBeNull();
  expect(ck(v, 'nestaRM').ok).toBe('wr');
});
