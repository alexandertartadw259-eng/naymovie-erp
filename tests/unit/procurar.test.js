import { describe, it, expect } from 'vitest';
import { sitBusca, emBusca, foraDoEstoque, contagem, ondeOlhar } from '../../app/src/domain/procurar.js';
import { acessorios } from '../../app/src/domain/acessorios.js';
import { use, hojeLista, where } from '../../app/src/domain/stock.js';
import { st } from '../../app/src/state.js';

const f = (o = {}) => ({ id: 'F1', eq: 'S60', idx: '0', name: 'GARRA', q: 1, open: true, ...o });
const po = s => [{ id: 'PO-1', st: s }];

describe('situação do acessório não encontrado', () => {
  it('segue o pedido de compra ligado, sem depender de ninguém marcar', () => {
    expect(sitBusca(f(), [])).toBe('procurando');
    expect(sitBusca(f({ po: 'PO-1' }), po('Comprado'))).toBe('compra');
    expect(sitBusca(f({ po: 'PO-1' }), po('Recebido'))).toBe('reposto');
    expect(sitBusca(f({ open: false }), [])).toBe('encontrado');
    expect(sitBusca(f({ open: false, des: true }), [])).toBe('desfeito');
  });
  it('compra recusada ou apagada volta a procurar', () => {
    expect(sitBusca(f({ po: 'PO-1' }), po('Recusado'))).toBe('procurando');
    expect(sitBusca(f({ po: 'PO-1' }), [])).toBe('procurando');
  });
  it('só o que falta de verdade sai do estoque', () => {
    const S = { fk: [f({ q: 2 }), f({ po: 'PO-1' }), f({ open: false }), f({ name: 'CABO' })], po: po('Comprado') };
    expect(foraDoEstoque(S, 'GARRA')).toBe(3);
    S.po[0].st = 'Recebido';
    expect(foraDoEstoque(S, 'GARRA')).toBe(2);
    expect(S.fk.filter(x => emBusca(x, S.po)).length).toBe(2);
  });
});

describe('contagem', () => {
  it('a diferença para o jogo completo fica em busca, e o cadastro guarda o jogo completo', () => {
    expect(contagem(14, 16, 0)).toEqual({ q: 16, buscar: 2 });
    expect(contagem(16, 16, 0)).toEqual({ q: 16, buscar: 0 });
    expect(contagem(20, 16, 0)).toEqual({ q: 20, buscar: 0 });
    expect(contagem(0, 16, 0)).toEqual({ q: 16, buscar: 16 });
  });
  it('o que já está em compra não é procurado de novo nem somado ao contado', () => {
    expect(contagem(14, 16, 1)).toEqual({ q: 16, buscar: 1 });
    expect(contagem(16, 16, 1)).toEqual({ q: 17, buscar: 0 });   // quando a compra chegar, serão 17
  });
});

describe('na lista de acessórios e no livre', () => {
  const EQ = [{ n: 'S60', q: 12 }, { n: 'GARRA', q: 12, ac: { nec: 12 } }], kit = n => n == 'S60' ? [['GARRA', 1]] : null;
  it('o perdido desconta e é falta de verdade', () => {
    expect(acessorios(EQ, kit, () => 2).find(a => a.n == 'GARRA')).toMatchObject({ tem: 10, fora: 2, falta: 2, sit: 'falta' });
  });
  it('quantidade ainda não conferida continua a acertar', () => {
    const L = [EQ[0], { n: 'GARRA', q: 1 }];
    expect(acessorios(L, kit, () => 1).find(a => a.n == 'GARRA')).toMatchObject({ tem: 0, sit: 'acertar' });
  });
  it('Disponibilidade não conta o que está em busca, nem fica negativa por isso', () => {
    const antes = { EQ: st.EQ, S: st.S, RES: st.RES, DATA: st.DATA };
    st.EQ = EQ; st.RES = []; st.DATA = { kit: {} };
    st.S = { ex: [], res: [], rx: [], ind: [], mt: [], bo: [], units: {}, mode: {}, kitx: {}, fk: [f({ q: 2 })], po: [] };
    try {
      expect(use('GARRA', '2026-12-18', '2026-12-18')).toMatchObject({ q: 12, proc: 2, ind: 2, free: 10 });
      expect(hojeLista('GARRA')).toEqual([{ k: 'Em busca', q: 2 }, { k: 'No estoque', q: 10 }]);
      expect(where('GARRA')).toContain('2 un em busca');
      st.S.fk[0].q = 50; expect(use('GARRA', '2026-12-18', '2026-12-18').free).toBe(0);
    } finally { Object.assign(st, antes); }
  });
});

it('onde olhar: o próprio equipamento, quem divide o acessório e a última RM', () => {
  const usos = [{ eq: 'S60' }, { eq: 'S30' }];
  const S = { ex: [{ rm: '10', sp: '2026-12-01', items: [{ eq: 'S30' }] }, { rm: '11', sp: '2026-12-05', items: [{ eq: 'S60' }] }, { rm: '12', sp: '2026-12-09', items: [{ eq: 'OUTRO' }] }] };
  expect(ondeOlhar(f({ rm: '99' }), usos, S)).toEqual({ proprio: 'S60', outros: ['S30'], rm: '11' });
  expect(ondeOlhar(f({ rm: '11' }), usos, S).rm).toBe('10');     // a RM em que faltou não ajuda a procurar
  expect(ondeOlhar(f({ eq: 'X' }), [], { ex: [] })).toEqual({ proprio: 'X', outros: [], rm: '' });
});
