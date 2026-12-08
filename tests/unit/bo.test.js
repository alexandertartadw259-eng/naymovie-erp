// Regras do BO (triagem, frentes, fechamento, estoque) — app/src/domain/bo.js
import { test, expect, describe } from 'vitest';
import { bloqueado, foraDeUso } from '../../app/src/domain/bo.js';

const B = (o = {}) => ({ id: 'BO-1', eq: 'Cam', qty: 1, st: 'Aberto', hist: [], ...o });
const M = (o = {}) => ({ eq: 'Cam', qty: 1, st: 'Entrada', ...o });

describe('estoque', () => {
  test('bloqueado: aberto, não liberado, não lembrete', () => {
    expect(bloqueado(B())).toBe(true);
    expect(bloqueado(B({ lib: 1 }))).toBe(false);
    expect(bloqueado(B({ st: 'Fechado' }))).toBe(false);
    expect(bloqueado(B({ rem: true }))).toBe(false);
  });

  test('foraDeUso soma BOs bloqueados e manutenções soltas', () => {
    expect(foraDeUso({ bo: [B()], mt: [] }, 'Cam')).toBe(1);
    expect(foraDeUso({ bo: [B({ lib: 1 })], mt: [] }, 'Cam')).toBe(0);
    expect(foraDeUso({ bo: [B({ st: 'Fechado' })], mt: [] }, 'Cam')).toBe(0);
    expect(foraDeUso({ bo: [B({ rem: true })], mt: [] }, 'Cam')).toBe(0);
    expect(foraDeUso({ bo: [B({ qty: 2 })], mt: [M({ bo: 'BO-1', st: 'Em reparo' })] }, 'Cam')).toBe(2);
    expect(foraDeUso({ bo: [B()], mt: [M(), M({ st: 'Concluído' }), M({ eq: 'Outro' })] }, 'Cam')).toBe(2);
    expect(foraDeUso({ bo: [B({ lib: 1 })], mt: [M({ bo: 'BO-1' })] }, 'Cam')).toBe(1);
    expect(foraDeUso({ bo: [B({ eq: 'Outro' })], mt: [] }, 'Cam')).toBe(0);
  });
});
