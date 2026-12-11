import { test, expect, beforeEach } from 'vitest';
import { mini } from '../fixtures/mini.js';
import { setToday } from '../../app/src/domain/dates.js';
import { livreAte } from '../../app/src/domain/stock.js';

beforeEach(() => setToday('2026-12-10'));

test('sem nada pela frente: sem data', () => {
  mini();
  expect(livreAte('X')).toBe(null);
});

test('reserva começando amanhã: livre até hoje, depois cai', () => {
  mini({ res: [['RESERVADO', '13614', 'START', 'v', 'X', 2, '2026-12-11', '2026-12-21']] });
  expect(livreAte('X')).toMatchObject({ livre: 10, ate: '2026-12-10', desde: '2026-12-11', depois: 8, rm: '13614', fim: '2026-12-21' });
});

test('pré-reserva não encurta o prazo', () => {
  mini({ res: [['PRÉ-RESERVA', '1', 'J', 'v', 'X', 3, '2026-12-11', '2026-12-12']] });
  expect(livreAte('X')).toBe(null);
});

test('reserva já em curso não conta como próxima; a seguinte sim', () => {
  mini({ res: [
    ['RESERVADO', '1', 'J', 'v', 'X', 4, '2026-12-08', '2026-12-12'],
    ['RESERVADO', '2', 'K', 'v', 'X', 7, '2026-12-15', '2026-12-16'],
  ] });
  expect(livreAte('X')).toMatchObject({ livre: 6, ate: '2026-12-14', desde: '2026-12-15', depois: 3, rm: '2', fim: '2026-12-16' });
});

test('outra reserva que começa depois mas não reduz abaixo de hoje é pulada', () => {
  mini({ res: [
    ['RESERVADO', '1', 'J', 'v', 'X', 4, '2026-12-08', '2026-12-12'],
    ['RESERVADO', '2', 'K', 'v', 'X', 2, '2026-12-13', '2026-12-14'],
    ['RESERVADO', '3', 'L', 'v', 'X', 5, '2026-12-14', '2026-12-20'],
  ] });
  expect(livreAte('X')).toMatchObject({ livre: 6, ate: '2026-12-13', desde: '2026-12-14', depois: 3, rm: '3', fim: '2026-12-20' });
});

test('expedição futura também conta', () => {
  mini({ S: { ex: [{ id: 'E', rm: '9', job: 'J', sp: '2026-12-12', rp: '2026-12-13', phase: 'SEPARACAO', items: [{ eq: 'X', qty: 1 }] }] } });
  expect(livreAte('X')).toMatchObject({ livre: 10, ate: '2026-12-11', desde: '2026-12-12', depois: 9, rm: '9', fim: '2026-12-13' });
});

test('cancelada não conta', () => {
  mini({ res: [['CANCELADO', '1', 'J', 'v', 'X', 2, '2026-12-11', '2026-12-12']] });
  expect(livreAte('X')).toBe(null);
});

import { livreSufixo, livreLinha } from '../../app/src/domain/stock.js';

test('textos: sufixo da lista e linha da ficha', () => {
  mini({ res: [['RESERVADO', '13614', 'START', 'v', 'X', 2, '2026-12-11', '2026-12-21']] });
  expect(livreSufixo('X')).toBe(' · até 10/12');
  expect(livreLinha('X')).toBe('<div class="sub" style="margin-top:6px">Livre 10 até 10/12 · a partir de 11/12: livre 8 (RM 13614 até 21/12)</div>');
});

test('textos vazios sem nada pela frente ou sem livre hoje', () => {
  mini();
  expect(livreSufixo('X')).toBe('');
  expect(livreLinha('X')).toBe('');
  mini({ res: [['RESERVADO', '1', 'J', 'v', 'X', 10, '2026-12-08', '2026-12-12'], ['RESERVADO', '2', 'K', 'v', 'X', 3, '2026-12-14', '2026-12-15']] });
  expect(livreSufixo('X')).toBe('');
});

test('RM é escapado e reserva sem RM mostra o job', () => {
  mini({ res: [['RESERVADO', '<b>', 'J', 'v', 'X', 2, '2026-12-11', '2026-12-12'], ['RESERVADO', '', 'FILME', 'v', 'X', 1, '2026-12-20', '2026-12-21']] });
  expect(livreLinha('X')).toContain('RM &lt;b&gt;');
});
