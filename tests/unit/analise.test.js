import { describe, it, expect } from 'vitest';
import { analisar, textoModelo, aplicarAjuste } from '../../app/src/domain/analise.js';

const EQ = [
  { n: 'Câmera A', t: 'Câmera', q: 2 },
  { n: 'Lente 50', t: 'Lente', q: 4 },
  { n: 'Lente 35', t: 'Lente', q: 4 },
  { n: 'Lente 85', t: 'Lente', q: 1 },
  { n: 'Bateria', t: 'Energia', q: 20 },
  { n: 'Tripé', t: 'Suporte', q: 10 },
];
const LIV = { 'Câmera A': 2, 'Lente 50': 2, 'Lente 35': 4, 'Lente 85': 1, Bateria: 20, 'Tripé': 10 };
const base = (extra = {}) => ({ EQ, livre: n => LIV[n] ?? 0, quem: n => (n == 'Lente 50' ? [{ rm: '139', job: 'X', d: '2027-01-13', q: 2 }] : []), junto: () => [], hist: [], ...extra });
const ped = (itens, rec = '') => ({ itens, ini: '2027-01-12', fim: '2027-01-15', rec });

describe('analisar', () => {
  it('falta: diz quantas há, com quem está e sugere substituto do mesmo tipo com livre suficiente', () => {
    const r = analisar(ped([{ d: 'Lente 50', q: 4 }, { d: 'Câmera A', q: 2 }]), base());
    const f = r.achados.find(a => a.tipo == 'falta');
    expect(f.t).toBe('Lente 50: faltam 2');
    expect(f.x).toContain('Pediram 4, há 2 livres. As outras estão na RM 139 até 13/01.');
    expect(f.x).toContain('2× Lente 35');
    expect(f.x).not.toContain('Lente 85');            // só 1 livre, não cobre a falta
    expect(r.ajustes).toEqual([{ k: 'troca', de: 'Lente 50', para: 'Lente 35', q: 2 }]);
    expect(r.resumo).toMatchObject({ itens: 2, livres: 1, faltas: 1 });
  });

  it('com parecidos: segue a ordem de parecença e ignora o que não cobre a falta', () => {
    const r = analisar(ped([{ d: 'Lente 50', q: 4 }]), base({ parecidos: () => ['Lente 85', 'Tripé', 'Lente 35'] }));
    expect(r.ajustes).toEqual([{ k: 'troca', de: 'Lente 50', para: 'Lente 35', q: 2 }]);
    expect(r.achados[0].x).toContain('Sugestão: completar com 2× Lente 35.');   // tripé não tem palavra em comum
  });

  it('bemParecido: duas palavras em comum (ou todas, se o nome tem uma só)', async () => {
    const { bemParecido } = await import('../../app/src/domain/analise.js');
    expect(bemParecido('AIR TUBE GODOX S4A', 'AIR TUBE GODOX S6A')).toBe(true);
    expect(bemParecido('AIR TUBE GODOX S4A', 'COLCHÃO GODOX KNOWLED F800R')).toBe(false);
    expect(bemParecido('Lente 50', 'Lente 35')).toBe(true);
  });

  it('soma a mesma linha repetida e não sugere substituto que já está no pedido', () => {
    const r = analisar(ped([{ d: 'Lente 50', q: 2 }, { d: 'Lente 50', q: 2 }, { d: 'Lente 35', q: 1 }]), base());
    expect(r.achados.find(a => a.tipo == 'falta').x).toContain('Não há substituto livre');
  });

  it('item fora do cadastro e orçamento sem datas viram atenção', () => {
    const r = analisar({ itens: [{ d: 'Coisa X', q: 1 }, { d: 'Tripé', q: 1 }] }, base());
    expect(r.achados.map(a => a.t)).toEqual(['Orçamento sem datas', 'Coisa X: fora do cadastro']);
    expect(r.resumo.faltas).toBe(0);
  });

  it('acessório do kit em falta vira atenção', () => {
    const r = analisar(ped([{ d: 'Câmera A', q: 2 }]), base({ junto: () => [{ n: 'Cabo', q: 4, livre: 1, falta: 3, sit: 'falta' }, { n: 'Placa', q: 2, livre: 9, falta: 0, sit: 'ok' }] }));
    const a = r.achados.filter(x => x.tipo == 'atencao');
    expect(a).toHaveLength(1);
    expect(a[0].o).toBe('Acessório Cabo: faltam 3 para os kits. Avisem a Expedição.');
  });

  it('esquecido: aparece em 60% ou mais de 3+ pedidos antigos com o item; quantidade proporcional', () => {
    const h = [
      [{ n: 'Câmera A', q: 1 }, { n: 'Bateria', q: 4 }],
      [{ n: 'Câmera A', q: 2 }, { n: 'Bateria', q: 8 }, { n: 'Tripé', q: 1 }],
      [{ n: 'Câmera A', q: 1 }, { n: 'Bateria', q: 4 }],
      [{ n: 'Câmera A', q: 1 }],
    ];
    const r = analisar(ped([{ d: 'Câmera A', q: 2 }]), base({ hist: h }));
    const e = r.achados.filter(a => a.tipo == 'esquecido');
    expect(e.map(x => x.t)).toEqual(['Bateria']);      // tripé só em 1 de 4
    expect(e[0].x).toContain('em 3 de 4 pedidos');
    expect(r.ajustes).toContainEqual({ k: 'add', n: 'Bateria', q: 8 });
  });

  it('nunca sugere preço: pedido de desconto vira [SUA DECISÃO]', () => {
    const r = analisar(ped([{ d: 'Tripé', q: 1 }], 'cliente pediu desconto'), base());
    expect(r.achados.find(a => a.t == 'Preço ou desconto').o).toBe('Desconto: [SUA DECISÃO]');
    expect(textoModelo(r)).toBe('Pode fechar o orçamento, com estes ajustes:\n1. Desconto: [SUA DECISÃO]');
  });

  it('tudo livre: texto curto', () => {
    expect(textoModelo(analisar(ped([{ d: 'Tripé', q: 2 }]), base()))).toBe('Pode fechar o orçamento: está tudo livre nas datas.');
  });
});

describe('aplicarAjuste', () => {
  it('troca parte da quantidade pelo substituto', () => {
    expect(aplicarAjuste([{ d: 'Lente 50', q: 4 }], { k: 'troca', de: 'Lente 50', para: 'Lente 35', q: 2 })).toEqual([{ d: 'Lente 50', q: 2 }, { d: 'Lente 35', q: 2 }]);
  });
  it('troca tudo tira a linha; add soma na linha que existe', () => {
    expect(aplicarAjuste([{ d: 'Lente 50', q: 2 }, { d: 'Lente 35', q: 1 }], { k: 'troca', de: 'Lente 50', para: 'Lente 35', q: 2 })).toEqual([{ d: 'Lente 35', q: 3 }]);
    expect(aplicarAjuste([{ d: 'Bateria', q: 2 }], { k: 'add', n: 'Bateria', q: 4 })).toEqual([{ d: 'Bateria', q: 6 }]);
  });
});
