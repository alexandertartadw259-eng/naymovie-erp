// "Hoje" da janela do item em Disponibilidade: uma linha por situação, no mesmo formato da lista do período.
import { test, expect, beforeEach } from 'vitest';
import { mini } from '../fixtures/mini.js';
import { setToday } from '../../app/src/domain/dates.js';
import { hojeLista } from '../../app/src/domain/stock.js';

const H = '2026-12-01';
beforeEach(() => setToday(H));

test('reserva de hoje, expedição na rua, manutenção, indisponível e estoque viram linhas separadas', () => {
  const ex = [{ id: 'E1', rk: '', rm: '77', job: 'Novela', sp: '2026-11-28', rp: '2026-12-05', phase: 'EM_CAMPO', items: [{ id: 1, eq: 'X', qty: 1 }] }];
  mini({
    res: [['RESERVADO', '6604', 'Filme', 'v', 'X', 2, H, '2026-12-03']],
    S: { ex, mt: [{ id: 1, eq: 'X', qty: 1, st: 'Em reparo' }], ind: [{ eq: 'X', q: 1 }] },
  });
  expect(hojeLista('X')).toEqual([
    { k: 'Reservado', q: 2, job: 'Filme', rm: '6604', ate: '2026-12-03' },
    { k: 'Alugado', q: 1, job: 'Novela', rm: '77', ate: '2026-12-05' },
    { k: 'Em manutenção', q: 1 },
    { k: 'Indisponível', q: 1 },
    { k: 'No estoque', q: 5 },
  ]);
});

test('linhas com zero somem e a próxima pré-reserva aparece por último', () => {
  mini({ res: [['PRÉ-RESERVA', '', 'Clipe', 'v', 'X', 3, '2026-12-09', '2026-12-10'], ['PRÉ-RESERVA', '', 'Show', 'v', 'X', 1, '2026-12-20', '2026-12-21']] });
  expect(hojeLista('X')).toEqual([
    { k: 'No estoque', q: 10 },
    { k: 'Próxima pré-reserva', q: 3, job: 'Clipe', rm: '', de: '2026-12-09', mais: 1 },
  ]);
});

test('sem estoque cadastrado devolve lista vazia', () => {
  mini();
  expect(hojeLista('Nada')).toEqual([]);
});
