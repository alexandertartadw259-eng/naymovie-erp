import { st, loadCatalog, fix } from '../../app/src/state.js';

// Catálogo mínimo: um equipamento X com 10 unidades; res = linhas [s,rm,job,v,eq,q,c,d]
export function mini({ res = [], S = {} } = {}) {
  loadCatalog({ eq: [{ n: 'X', p: '1', t: 'Painel', q: 10 }], ppl: [], ex: [], mt: [], res, bo: [], ind: [], spec: {}, chk: {}, kit: {}, canc: [], unm: {} });
  st.S = Object.assign({ ex: [], mt: [], ev: [], ts: 0 }, S);
  fix(st.S);
  return st;
}
export const A = '2026-12-10', B = '2026-12-12';
