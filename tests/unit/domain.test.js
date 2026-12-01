import { test, expect, beforeEach } from 'vitest';
import { mini, A, B } from '../fixtures/mini.js';
import { setToday } from '../../app/src/domain/dates.js';
import { use } from '../../app/src/domain/stock.js';
import { rmStat } from '../../app/src/domain/status.js';
import { poSla } from '../../app/src/domain/urgency.js';
import { fz } from '../../app/src/domain/text.js';
import { docNo } from '../../app/src/domain/catalog-rules.js';

const DAYMS = 864e5;
beforeEach(() => setToday('2026-12-01'));

test('pré-reserva não desconta', () => {
  mini({ res: [['PRÉ-RESERVA', '1', 'J', 'v', 'X', 3, A, B]] });
  const u = use('X', A, B);
  expect(u.free).toBe(10);
  expect(u.sf).toBe(3);
});

test('reservado desconta', () => {
  mini({ res: [['RESERVADO', '1', 'J', 'v', 'X', 4, A, B]] });
  expect(use('X', A, B).free).toBe(6);
});

test('terceiro e cancelado não contam', () => {
  mini({ res: [['CANCELADO', '2', 'K', 'v', 'X', 2, A, B]], S: { res: [{ s: 'RESERVADO', rm: '3', job: 'T', v: 'v', eq: 'X', q: 5, c: A, d: B, o: 'TERCEIRO' }] } });
  expect(use('X', A, B).free).toBe(10);
});

test('expedição vinculada não duplica', () => {
  const ex = [{ id: 'E1', rk: '1|J|' + A + '|' + B, rm: '1', job: 'J', sp: A, rp: B, phase: 'EM_CAMPO', items: [{ id: 1, eq: 'X', qty: 4 }] }];
  mini({ res: [['RESERVADO', '1', 'J', 'v', 'X', 4, A, B]], S: { ex } });
  expect(use('X', A, B).free).toBe(6);
});

test('retorno parcial libera', () => {
  const ex = [{ id: 'E1', rk: '1|J|' + A + '|' + B, rm: '1', job: 'J', sp: A, rp: B, phase: 'CONFERINDO_RETORNO', items: [{ id: 1, eq: 'X', qty: 4, ret: 3 }] }];
  mini({ res: [['RESERVADO', '1', 'J', 'v', 'X', 4, A, B]], S: { ex } });
  expect(use('X', A, B).free).toBe(9);
});

test('manutenção e indisponível ocupam; manutenção concluída não', () => {
  mini({ S: { mt: [{ id: 1, eq: 'X', qty: 1, st: 'Em reparo' }, { id: 2, eq: 'X', qty: 5, st: 'Concluído' }], ind: [{ eq: 'X', q: 1 }] } });
  expect(use('X', A, B).free).toBe(8);
});

test('rmStat sem expedição', () => {
  mini();
  expect(rmStat('9|J|' + A + '|' + B, 'RESERVADO').t).toBe('Aguardando saída');
  expect(rmStat('9|J|' + A + '|' + B, 'PRÉ-RESERVA').t).toBe('Pré-reserva');
});

test('poSla: Normal há 6 dias atrasa, Baixa há 6 dias no prazo', () => {
  mini();
  const ts = Date.now() - 6 * DAYMS;
  expect(poSla({ eq: 'X', urg: 'Normal', hist: [{ ts }] }).st).toBe('bad');
  expect(poSla({ eq: 'X', urg: 'Baixa', hist: [{ ts }] }).st).toBe('ok');
});

test('busca tolerante', () => {
  expect(fz('aputre 600', 'APUTURE LS 600C PRO')).toBeGreaterThanOrEqual(0);
  expect(fz('xyz', 'APUTURE')).toBe(-1);
});

test('docNo', () => {
  expect(docNo({ num: 12479, rev: 'A' })).toBe('012479/A');
  expect(docNo({ num: '', rev: '' })).toBe('000000/A');
});
