import { describe, it, expect, beforeEach } from 'vitest';
import { st } from '../../app/src/state.js';
import { use, desconta, saemJunto, livreAte } from '../../app/src/domain/stock.js';

const res = (eq, q, o = {}) => ({ rm: '1', job: 'J', eq, q, o: 'PRÓPRIO', c: '2030-01-10', d: '2030-01-12', s: 'RESERVADO', ...o });
const P = ['2030-01-10', '2030-01-12'];
beforeEach(() => {
  st.EQ = [{ n: 'A', q: 4 }, { n: 'B', q: 2 }, { n: 'GARRA', q: 10 }, { n: 'CABO', q: 1 }, { n: 'CASE', q: 3, ac: { nec: 4 } }];
  st.RES = []; st.DATA = { kit: {} };
  st.S = { kitx: { A: [['GARRA', 2], ['CABO', 1], ['CASE', 1], ['SUMIDO', 1]], B: [['GARRA', 1]] }, res: [], rx: [], ex: [], ind: [], mt: [], bo: [], fk: [], po: [], units: {}, mode: {} };
});

describe('acessórios saem junto', () => {
  it('só desconta o que está certo ou conferido', () => {
    expect(['GARRA', 'CABO', 'CASE', 'SUMIDO', 'A'].map(n => desconta(n))).toEqual([true, false, true, false, false]);
  });
  it('a reserva do equipamento desconta o jogo, somando os que dividem a peça', () => {
    st.S.res = [res('A', 3), res('B', 1), res('GARRA', 1)];
    const u = use('GARRA', ...P);
    expect([u.h, u.kit, u.free]).toEqual([8, 7, 2]);
    expect(u.hard.filter(r => r.via).map(r => [r.via, r.q])).toEqual([['A', 6], ['B', 1]]);
    expect(use('CABO', ...P)).toMatchObject({ kit: 0, free: 1 });
    expect(use('GARRA', '2030-02-01', '2030-02-02').free).toBe(10);
  });
  it('pré-reserva, terceiro e devolvido não descontam', () => {
    st.S.res = [res('A', 1, { s: 'PRÉ-RESERVA' }), res('A', 1, { o: 'TERCEIRO', rm: '2' }), res('A', 1, { s: 'DEVOLVIDO', rm: '3' })];
    expect(use('GARRA', ...P)).toMatchObject({ kit: 0, free: 10, sf: 2 });
  });
  it('na RM vale o jogo da RM, e a peça que não foi não desconta', () => {
    const x = it => ({ id: 'x' + it._id, rm: it._id, job: 'J', phase: 'EM_CAMPO', sp: P[0], rp: P[1], items: [it] });
    st.EQ[0].kv = { l: [[['GARRA', 5]]], m: { v: 0 } };
    st.S.ex = [x({ _id: 'v', eq: 'A', qty: 1 }), x({ _id: 'n', eq: 'A', qty: 1, ac: { 0: { s: { st: 'canc' } } } }), x({ _id: 'm', eq: 'A', qty: 1, ac: { 0: { s: { st: 'qtd', q: 1 } } } })];
    expect(use('GARRA', ...P).kit).toBe(6);
  });
  it('peça não encontrada desconta pelo alerta; encontrada, volta a ir com a RM até a nova conferência', () => {
    const x = (id, L) => ({ id, rm: id, job: 'J', phase: 'SEPARACAO', sp: P[0], rp: P[1], items: [{ id: 1, eq: 'A', qty: 1, ac: { 0: { s: L } } }] });
    const fk = (lk, q) => ({ id: lk, lk, name: 'GARRA', q, open: true });
    st.S.ex = [x('x1', { st: 'qtd', q0: 2, q: 1, m: 'Faltante' }), x('x2', { st: 'canc', m: 'Faltante' })];
    st.S.fk = [fk('x1|1|0|s', 1), fk('x2|1|0|s', 2)];
    // em busca: 1 + 0 vão com as RMs, 3 estão fora da prateleira; 10 − 1 − 3 = 6 (não desconta duas vezes)
    expect(use('GARRA', ...P)).toMatchObject({ kit: 1, proc: 3, free: 6 });
    st.S.fk.forEach(f => { f.open = false; f.ok = 1; });
    // encontradas: voltam ao estoque, mas o jogo das duas RMs ainda vai junto (2 + 2)
    expect(use('GARRA', ...P)).toMatchObject({ kit: 4, proc: 0, free: 6 });
  });
  it('o prazo do livre enxerga a saída do equipamento', () => {
    st.S.res = [res('A', 2)]; expect(livreAte('GARRA')).toMatchObject({ livre: 10, desde: '2030-01-10', depois: 6 });
  });
  it('lista do que sai junto, com a soma do pedido inteiro', () => {
    st.S.res = [res('A', 1)];
    expect(saemJunto([['A', 3], ['B', 2]], ...P)).toEqual([
      { n: 'GARRA', q: 8, total: 10, livre: 8, sit: 'ok', falta: 0 }, { n: 'CABO', q: 3, total: 1, livre: null, sit: 'nao', falta: 0 },
      { n: 'CASE', q: 3, total: 3, livre: 2, sit: 'falta', falta: 1 }, { n: 'SUMIDO', q: 3, total: null, livre: null, sit: 'nao', falta: 0 }]);
  });
});
