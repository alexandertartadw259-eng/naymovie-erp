// Estado compartilhado do app. Domínio e telas leem daqui.
export const CO0 = {
  nome: 'Estúdios NMI Ltda',
  end: 'Rua Figueira de melo, n° 283, Sao Cristovao, Rio de Janeiro, RJ',
  cnpj: '06.234.708/0001-93', ie: '', cidade: 'Rio de Janeiro',
  rodape: 'Rua Figueira de melo, 283 - Sao Cristovao - CEP: 20941-001 - TEL: 21 3621-0123',
};

export const st = {
  DATA: null, EQ: [], RES: [], PPL: [],
  S: null, U: null, USERS: [], M: [], P: [], EI: {},
  view: 'dash', cx: null, SQ: {}, store: null, chat: null, fotos: null,
};

export function loadCatalog(DATA) {
  st.DATA = DATA;
  st.EQ = DATA.eq;
  st.EQ.forEach(e => { if (!e.t || e.t == 'nan') e.t = 'Sem tipo'; });
  st.PPL = DATA.ppl || [];
  st.RES = DATA.res.map(a => ({ s: a[0], rm: a[1], job: a[2], v: a[3], eq: a[4], q: a[5], c: a[6], d: a[7] }));
}

export function fix(S) {
  S.res = S.res || []; S.ind = S.ind || st.DATA.ind; S.spec = S.spec || {}; S.chk = S.chk || {};
  S.mode = S.mode || {}; S.units = S.units || {}; S.bo = S.bo || []; S.po = S.po || [];
  S.arch = S.arch || []; S.dem = S.dem || []; S.kitx = S.kitx || {}; S.kmap = S.kmap || {};
  S.rx = S.rx || []; S.orc = S.orc || []; S.co = Object.assign({}, CO0, S.co || {}); S.fk = S.fk || [];
  return S;
}

export function seedState() {
  return fix({ ex: [], mt: st.DATA.mt, ev: [{ ts: Date.now(), eq: 'Sistema', txt: 'Dados importados da planilha', by: 'Sistema' }], ts: 0 });
}

// Catálogo vazio para o modo Supabase: os dados chegam depois do login (aplicarCache).
export function catalogoVazio() {
  return { eq: [], ppl: [], ex: [], mt: [], res: [], bo: [], ind: [], spec: {}, chk: {}, kit: {}, canc: [], unm: {} };
}

// Põe o cache vindo do Supabase no estado das telas. As telas guardam `const DATA = st.DATA, EQ = st.EQ, RES = st.RES`
// e `PPL = DATA.ppl`, então tudo é trocado no lugar. Chaves de S que o cache não traz (expedição, BO, compras…) ficam.
export function aplicarCache(C) {
  const { DATA, EQ, RES } = st;
  EQ.splice(0, EQ.length, ...C.DATA.eq);
  EQ.forEach(e => { if (!e.t || e.t == 'nan') e.t = 'Sem tipo'; });
  for (const k in C.DATA) if (k !== 'eq' && k !== 'ppl') DATA[k] = C.DATA[k];
  DATA.eq = EQ;
  RES.splice(0, RES.length);
  if (!st.S) st.S = {};
  Object.assign(st.S, C.S);
  return st.S;
}
