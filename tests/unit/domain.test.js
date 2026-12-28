import { test, expect, beforeEach } from 'vitest';
import { mini, A, B } from '../fixtures/mini.js';
import { setToday } from '../../app/src/domain/dates.js';
import { use } from '../../app/src/domain/stock.js';
import { rmStat } from '../../app/src/domain/status.js';
import { poSla, urg } from '../../app/src/domain/urgency.js';
import { vi } from 'vitest';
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

// "parado há N d" conta dias de calendário (como a prévia da manutenção), não horas arredondadas (2026-12-28)
test('urg: entrada hoje ao meio-dia é parado há 0 d; ontem é 1 d', () => {
  mini({});
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-01T12:40:00'));
  try {
    expect(urg('X', '2026-12-01').days).toBe(0);
    expect(urg('X', '2026-12-01').txt).toMatch(/^parado há 0 d/);
    expect(urg('X', '2026-11-30').days).toBe(1);
    vi.setSystemTime(new Date('2026-12-01T23:50:00'));
    expect(urg('X', '2026-11-30').days).toBe(1);
  } finally { vi.useRealTimers(); }
});
