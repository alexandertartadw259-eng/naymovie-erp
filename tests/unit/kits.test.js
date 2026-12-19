import { describe, it, expect } from 'vitest';
import { lerPeca, acharPecas, contaPeca, problemas, mudancas, kitDaRM, fixaKits, jogoRM, copiaveis } from '../../app/src/domain/kits.js';
import { kitOf } from '../../app/src/domain/stock.js';
import { st } from '../../app/src/state.js';
import { resumoAbas } from '../../app/src/domain/abas.js';

const EQ = [['PAINEL A', 12], ['PAINEL B', 4], ['GARRA UNIVERSAL', 13], ['GARRA B', 5], ['CABO AC', 11], ['CASE A', 12]].map(([n, q]) => ({ n, q }));
const KIT = { 'PAINEL A': [['CABO AC', 1]], 'PAINEL B': [['CABO AC', 1], ['GARRA B', 2]] }, kits = n => KIT[n] || null;

describe('busca de peças', () => {
  it('número na frente é quantidade; medida e código não', () => {
    expect(lerPeca('2 garra')).toEqual({ n: 2, t: 'garra' });
    expect(lerPeca('3x cabo ac')).toEqual({ n: 3, t: 'cabo ac' });
    expect(lerPeca('garra')).toEqual({ n: 1, t: 'garra' });
    for (const t of ['20 x 20', '4x4', '600', '0 garra', '2 ']) expect(lerPeca(t)).toEqual({ n: 1, t: t.trim() });
  });
  it('mostra primeiro o que serve no equipamento e nunca o próprio equipamento', () => {
    const x = { eq: 'PAINEL A', serve: n => n == 'GARRA UNIVERSAL', acessorio: n => !n.startsWith('PAINEL') };
    expect(acharPecas('garra', EQ, x).map(e => e.n)).toEqual(['GARRA UNIVERSAL', 'GARRA B']);
    expect(acharPecas('painel', EQ, x).map(e => e.n)).toEqual(['PAINEL B']);
    expect(acharPecas('cabo', [...EQ, { n: 'CABO AC', q: 1 }], x)).toHaveLength(1);   // cadastro com nome repetido
  });
});

describe('quantidades antes de adicionar', () => {
  it('total, uso nos outros kits, sobra e falta', () => {
    expect(contaPeca('CABO AC', 1, 'PAINEL A', EQ, kits)).toEqual({ total: 11, outros: 4, sobra: 7, precisa: 12, falta: 5 });
    expect(contaPeca('GARRA B', 1, 'PAINEL B', EQ, kits, () => 2)).toEqual({ total: 3, outros: 0, sobra: 3, precisa: 4, falta: 1 });
    expect(contaPeca('NÃO EXISTE', 1, 'PAINEL A', EQ, kits)).toBe(null);
  });
});

describe('conferência antes de salvar', () => {
  it('aponta nome que não existe, peça repetida e o próprio equipamento', () => {
    expect(problemas([['CABO AC', 1], ['XIS', 1], ['CABO AC', 2], ['PAINEL A', 1]], 'PAINEL A', EQ)).toEqual(['', 'fora', 'rep', 'proprio']);
  });
  it('diz o que entra, sai e muda', () => {
    expect(mudancas([['A', 1], ['B', 1], ['C', 1]], [['B', 2], ['C', 1], ['D', 3]])).toEqual([['Entra', '3× D'], ['Muda', 'B: de 1 para 2'], ['Sai', '1× A']]);
    expect(mudancas([['A', 1]], [['A', 1]])).toEqual([]);
  });
  it('copiar: a peça própria do outro equipamento vem desmarcada', () => {
    const serve = p => new Set(p == 'GARRA B' ? ['PAINEL B'] : ['PAINEL A', 'PAINEL B']);
    expect(copiaveis([['CABO AC', 1], ['GARRA B', 2], ['XIS', 1], ['CASE A', 1]], 'PAINEL A', [['CASE A', 1]], EQ, serve)).toEqual(['sim', 'propria', 'fora', 'ja']);
  });
});

describe('RM que já usa o kit', () => {
  const velho = [['A', 1], ['B', 1], ['C', 1]], novo = [['C', 2], ['D', 1]];
  const conf = i => ({ eq: 'X', ac: { [i]: { p: { st: 'conf' } } } });
  it('sem nada conferido segue o kit novo', () => {
    expect(kitDaRM({ eq: 'X' }, true, velho, novo)).toBe(null);
    expect(kitDaRM({ eq: 'X', ac: { 0: {} } }, true, velho, novo)).toBe(null);
  });
  it('com peça conferida, nenhuma muda de lugar e a nova entra no fim', () => {
    expect(kitDaRM(conf(2), true, velho, novo)).toEqual([['A', 1], ['B', 1], ['C', 1], ['D', 1]]);
    expect(kitDaRM(conf(0), true, velho, novo)).toEqual([['A', 1], ['B', 1], ['C', 2], ['D', 1]]);
    expect(kitDaRM({ eq: 'X', ck_s: { 1: true } }, true, velho, novo)[3]).toEqual(['D', 1]);
  });
  it('só peça nova no fim: continua seguindo o kit, sem cópia', () => {
    expect(kitDaRM(conf(0), true, velho, [...velho, ['D', 1]])).toBe(null);
  });
  it('o que já saiu fica com o jogo que saiu', () => {
    expect(kitDaRM({ eq: 'X' }, false, velho, novo)).toEqual(velho);
    expect(kitDaRM({ eq: 'X' }, false, null, novo)).toEqual([]);
  });
  it('troca de nome vale no lugar, inclusive no que já foi conferido', () => {
    expect(kitDaRM(conf(0), true, velho, [['Z', 1], ['B', 1], ['C', 1]], { A: 'Z' })).toBe(null);
  });
  it('o jogo de cada RM fica no equipamento, aguenta nova mudança e some com a RM', () => {
    const e = { n: 'X' }, a = { ...conf(2), _id: 'a' }, b = { eq: 'X' }, c = { eq: 'Y', _id: 'c' }, b2 = { eq: 'X', _id: 'b2' };
    const ex = [{ phase: 'SEPARACAO', items: [a, c] }, { phase: 'ENCERRADA', items: [b] }, { phase: 'EM_CAMPO', items: [b2] }];
    fixaKits(ex, e, velho, novo);
    expect(jogoRM(e, a)).toHaveLength(4); expect(jogoRM(e, b)).toEqual(velho); expect(jogoRM(e, c)).toBe(null); expect(b._id).toBeTruthy();
    expect(e.kv.l).toHaveLength(2);                                   // jogos iguais são guardados uma vez só
    fixaKits(ex, e, novo, [['Q', 1]]);
    expect(jogoRM(e, b2)).toEqual(velho); expect(jogoRM(e, a).map(x => x[0])).toEqual(['A', 'B', 'C', 'D', 'Q']);
    fixaKits([], e, novo, []); expect('kv' in e).toBe(false);
  });
  it('kitOf e as abas respeitam o jogo da RM', () => {
    st.S = { kitx: { X: novo } }; st.DATA = { kit: {} };
    st.EQ = [{ n: 'X', q: 1, kv: { l: [[['A', 1]], []], m: { a: 0, v: 1 } } }];
    expect(kitOf('X')).toEqual(novo); expect(kitOf('X', { _id: 'a' })).toEqual([['A', 1]]); expect(kitOf('X', { _id: 'v' })).toBe(null); expect(kitOf('X', { _id: 'z' })).toEqual(novo);
    const x = { phase: 'SEPARACAO', items: [{ _id: 'a', eq: 'X', cf: { p: { st: 'conf' } }, ac: { 0: { p: { st: 'conf' } } } }] };
    expect(resumoAbas(x, kitOf)).toMatchObject({ sep: 0, sai: 1 });
  });
});
