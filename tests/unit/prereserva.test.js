import { describe, it, expect } from 'vitest';
import { estadoPre, jaExiste, aplicarPre } from '../../app/src/domain/prereserva.js';
import { termosBusca, parecidos } from '../../app/src/domain/pedido.js';

const orc = (x = {}) => ({ id: 'O1', num: '', job: 'Filme A', ini: '2027-01-01', fim: '2027-01-01', car: '2027-03-10', dev: '2027-03-12', items: [{ q: 2, d: 'LUZ' }, { q: 1, d: 'TRIPÉ' }, { q: 1, d: '' }], ...x });
const op = { cadastro: new Set(['LUZ', 'TRIPÉ']), quem: 'Ana' };
const ver = R => R.map(r => [r.s, r.eq, r.q, r.o, r.c, r.d]);

describe('pré-reserva a partir do orçamento', () => {
  it('cria uma linha por equipamento com as datas de carregar e devolver, e não duplica', () => {
    const R = aplicarPre(orc(), [], op);
    expect(ver(R)).toEqual([['PRÉ-RESERVA', 'LUZ', 2, 'PRÓPRIO', '2027-03-10', '2027-03-12'], ['PRÉ-RESERVA', 'TRIPÉ', 1, 'PRÓPRIO', '2027-03-10', '2027-03-12']]);
    expect(estadoPre(orc(), R).k).toBe('igual');
    expect(estadoPre(orc(), R).linhas.length).toBe(2);
  });
  it('sem carregar e devolver usa o período da locação; linhas repetidas somam; fora do cadastro é terceiro', () => {
    const R = aplicarPre(orc({ car: '', dev: '', items: [{ q: 1, d: 'LUZ' }, { q: 2, d: 'LUZ' }, { q: 1, d: 'GRUA' }] }), [], op);
    expect(ver(R)).toEqual([['PRÉ-RESERVA', 'LUZ', 3, 'PRÓPRIO', '2027-01-01', '2027-01-01'], ['PRÉ-RESERVA', 'GRUA', 1, 'TERCEIRO', '2027-01-01', '2027-01-01']]);
  });
  it('orçamento mudou: atualiza as mesmas linhas, tira e acrescenta', () => {
    const R = aplicarPre(orc(), [{ s: 'RESERVADO', job: 'Outro', eq: 'LUZ', q: 1 }], op); R[1]._id = 'x1'; R[1].v = 'Bia';
    const o2 = orc({ job: 'Filme B', dev: '2027-03-15', items: [{ q: 5, d: 'LUZ' }, { q: 1, d: 'GRUA' }] });
    expect(estadoPre(o2, R).k).toBe('mudou');
    const N = aplicarPre(o2, R, op);
    expect(N.length).toBe(3); expect(N[0].job).toBe('Outro');
    expect(N[1]).toMatchObject({ _id: 'x1', v: 'Bia', job: 'Filme B', q: 5, d: '2027-03-15' });
    expect(N[2]).toMatchObject({ eq: 'GRUA', o: 'TERCEIRO', v: 'Bia' });
    expect(estadoPre(o2, N).k).toBe('igual');
  });
  it('parte própria e parte de terceiro: diminuir tira primeiro do terceiro', () => {
    const R = [{ s: 'PRÉ-RESERVA', orc: 'O1', eq: 'LUZ', q: 3, o: 'PRÓPRIO' }, { s: 'PRÉ-RESERVA', orc: 'O1', eq: 'LUZ', q: 2, o: 'TERCEIRO', fn: 'X' }];
    expect(aplicarPre(orc({ items: [{ q: 2, d: 'LUZ' }] }), R, op).map(r => [r.o, r.q])).toEqual([['PRÓPRIO', 2]]);
  });
  it('confirmada não é mexida; cancelada permite gerar de novo', () => {
    const R = s => [{ s, orc: 'O1', job: 'Filme A', c: '2027-03-10', d: '2027-03-12', eq: 'LUZ', q: 9, o: 'PRÓPRIO' }];
    for (const s of ['RESERVADO', 'ALUGADO', 'DEVOLVIDO']) expect(estadoPre(orc(), R(s)).k).toBe('firme');
    expect(estadoPre(orc(), R('CANCELADO')).k).toBe('cancelada');
  });
  it('revisão segue ligada à mesma pré-reserva', () => { const R = aplicarPre(orc(), [], op); expect(estadoPre(orc({ id: 'O2', raiz: 'O1' }), R).k).toBe('igual'); expect(estadoPre(orc({ id: 'O3' }), R).k).toBe('nova'); });
  it('mesmo job e datas em outra reserva é apontado, a própria não', () => {
    expect(jaExiste(orc(), [{ s: 'RESERVADO', job: 'filme a', c: '2027-03-10', d: '2027-03-12' }])).toBeTruthy();
    expect(jaExiste(orc(), aplicarPre(orc(), [], op))).toBeUndefined();
    expect(jaExiste(orc(), [{ s: 'RESERVADO', job: 'filme a', c: '2027-04-10', d: '2027-04-12' }])).toBeUndefined();
  });
});

describe('busca em massa', () => {
  it.each([
    ['evoke 900, titan,ecoflow', [['evoke 900', 0], ['titan', 0], ['ecoflow', 0]]],
    ['2 evoke 900\n1x titan 1,20m (ou equivalente)\n\n', [['evoke 900', 2], ['titan 1,20m', 1]]],
    ['skypanel; tripé', [['skypanel', 0], ['tripé', 0]]], ['evoke 900', [['evoke 900', 0]]], ['', []],
  ])('%j', (t, r) => { expect(termosBusca(t).map(x => [x.d, x.q])).toEqual(r); });
});

describe('parte de terceiro escolhida no pedido', () => {
  it('a pré-reserva separa o nosso do terceiro, sem passar da quantidade do orçamento', () => {
    const o = orc({ items: [{ q: 3, d: 'LUZ' }, { q: 1, d: 'LUZ' }, { q: 2, d: 'TRIPÉ' }], terc: { LUZ: 1, 'TRIPÉ': 5 } });
    const R = aplicarPre(o, [], op);
    expect(R.map(r => [r.eq, r.q, r.o])).toEqual([['LUZ', 3, 'PRÓPRIO'], ['LUZ', 1, 'TERCEIRO'], ['TRIPÉ', 2, 'TERCEIRO']]);
    expect(estadoPre(o, R).k).toBe('igual');
  });
});

describe('parecidos', () => {
  const EQ = [['EVOKE 900', 'LED'], ['EVOKE 1200 BICOLOR', 'LED'], ['EVOKE 600', 'LED'], ['PAINEL LED 900', 'LED'], ['EVOKE CASE', 'Sem tipo'], ['LENTE EVOKE', 'LENTE'], ['SKYPANEL S60', 'LED']].map(([n, t]) => ({ n, t }));
  it('mesmo tipo e nome em comum; número sozinho não conta; peça não entra', () => {
    expect(parecidos('EVOKE 900', EQ)).toEqual(['EVOKE 1200 BICOLOR', 'EVOKE 600']);
    expect(parecidos('NÃO EXISTE', EQ)).toEqual([]);
  });
  it('palavra rara vale mais que palavra comum', () => {
    const L = ['KIT LUZ TITAN', 'KIT LUZ A', 'KIT LUZ B', 'LUZ TITAN X'].map(n => ({ n, t: 'L' }));
    expect(parecidos('KIT LUZ TITAN', L)[0]).toBe('LUZ TITAN X');
  });
});
