// Etapa 4: o cache do Supabase entra no estado das telas sem trocar as referências que elas guardam.
import { test, expect } from 'vitest';
import { st, loadCatalog, catalogoVazio, aplicarCache } from '../../app/src/state.js';

function cache() {
  return {
    DATA: { eq: [{ _id: 'e1', n: 'Refletor X', p: '', t: 'Luz', q: 2 }], spec: {}, kit: {}, unm: { K: [['a', 1]] }, bo: [{ eq: 'Refletor X', ent: '2025-01-01', obsE: 'x' }],
      ppl: [], chk: {}, res: [], ind: [], mt: [], canc: [], ex: [] },
    S: { res: [{ _id: 'i1', s: 'RESERVADO', eq: 'Refletor X', q: 1 }], rx: [], ind: [], mt: [], orc: [], spec: {}, mode: {}, units: {}, kitx: {}, kmap: {},
      co: { nome: 'NMI' }, ev: [], dem: [] },
    EI: {},
  };
}

test('aplicarCache mantém as mesmas referências de DATA, EQ e RES', () => {
  loadCatalog(catalogoVazio());
  const { DATA, EQ, RES } = st;
  const ppl = DATA.ppl;
  st.S = { ex: [] };
  aplicarCache(cache());
  expect(st.DATA).toBe(DATA);
  expect(st.EQ).toBe(EQ);
  expect(st.RES).toBe(RES);
  expect(DATA.eq).toBe(EQ);
  expect(DATA.ppl).toBe(ppl);
  expect(EQ.map(e => e.n)).toEqual(['Refletor X']);
  expect(DATA.unm).toEqual({ K: [['a', 1]] });
  expect(DATA.bo).toHaveLength(1);
  expect(RES).toEqual([]);
  expect(st.S.res).toHaveLength(1);
});

test('aplicarCache não apaga chaves locais (ex, bo) nem o que o cache não trouxe', () => {
  loadCatalog(catalogoVazio());
  st.S = { ex: [{ id: 'x' }], bo: [{ id: 'b' }], po: [{ id: 'p' }], res: [{ velho: 1 }] };
  const S = st.S;
  aplicarCache(cache());
  expect(st.S).toBe(S);
  expect(S.ex).toEqual([{ id: 'x' }]);
  expect(S.bo).toEqual([{ id: 'b' }]);
  expect(S.po).toEqual([{ id: 'p' }]);
  expect(S.res).toEqual([{ _id: 'i1', s: 'RESERVADO', eq: 'Refletor X', q: 1 }]);
  expect(S.co).toEqual({ nome: 'NMI' });
});

test('catalogoVazio tem todas as chaves que as telas leem', () => {
  expect(Object.keys(catalogoVazio()).sort()).toEqual(['bo', 'canc', 'chk', 'eq', 'ex', 'ind', 'kit', 'mt', 'ppl', 'res', 'spec', 'unm']);
});

test('etapa 5: compras do cache substituem as compras antigas guardadas no aparelho', () => {
  loadCatalog(catalogoVazio());
  st.S = { ex: [], po: [{ id: 'PO-velho' }] };
  const C = cache();
  C.S.po = [{ _id: 'u1', id: 'PO-1', st: 'Solicitado', hist: [{ ts: 1, st: 'Solicitado', by: '' }] }];
  aplicarCache(C);
  expect(st.S.po.map(p => p.id)).toEqual(['PO-1']);
});

test('etapa 6: expedição, BO, faltas, arquivamentos e checklists do servidor substituem os do aparelho; o backup pendente fica', async () => {
  const { montarCache } = await import('../../app/src/store/adaptadores.js');
  loadCatalog(catalogoVazio());
  st.S = { ex: [{ id: 'EXP-velha' }], exc: [{ rm: 'x' }], bo: [{ id: 'BO-velho' }], fk: [{ id: 'FK-velha' }], arch: [{ id: 'A' }], chk: { k: { 0: true } },
    lastBackup: 5, pend: { ids: ['EXP-velha'], ts: 1 } };
  const C = montarCache({ expedicoes: [{ id: 'u1', codigo: 'EXP-1', rm: '1', job: 'J', fase: 'SEPARACAO', itinerario: {}, extra: {} }] });
  aplicarCache({ ...C, EI: {} });
  expect(st.S.ex.map(x => x.id)).toEqual(['EXP-1']);
  expect(st.S).toMatchObject({ exc: [], bo: [], fk: [], arch: [], chk: {}, pend: { ids: ['EXP-velha'], ts: 1 } });
  expect(st.S.lastBackup).toBeUndefined();
  expect(Object.keys(st.DATA.chk)).toEqual(['Diário', 'Semanal', 'Mensal']);
});
