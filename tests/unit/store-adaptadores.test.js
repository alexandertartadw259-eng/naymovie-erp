// Etapa 4: conversão entre o estado das telas (formato do protótipo) e as linhas das tabelas.
import { test, expect } from 'vitest';
import { montarCache, extrairLinhas, reservaDe, itemLinha } from '../../app/src/store/adaptadores.js';

const clone = x => JSON.parse(JSON.stringify(x));
const T0 = Date.UTC(2026, 11, 1, 12);
const E1 = '00000000-0000-4000-8000-000000000001', E2 = '00000000-0000-4000-8000-000000000002';
const R1 = '00000000-0000-4000-8000-0000000000a1', I1 = '00000000-0000-4000-8000-0000000000b1', I2 = '00000000-0000-4000-8000-0000000000b2';

// Estado com os formatos exatos que as telas criam (app/src/legacy/app.js).
function estado() {
  const EQ = [{ _id: E2, n: 'Cabo', p: '', t: 'Acessório', q: 10, extraCampo: 1 }, { _id: E1, n: 'Refletor X', p: '8282', t: 'Luz', q: 3 }];   // carregados em ordem alfabética
  const S = {
    spec: { 'Refletor X': { v: '220', w: '600' } },
    mode: { 'Refletor X': 'u' },
    units: { 'Refletor X': [{ id: 'NMABC', sn: 'SN1', st: 'ok', ts: T0, hist: [{ ts: T0 + 2, txt: 'Série atualizada', by: 'Ana' }, { ts: T0 + 1, txt: 'Criada', by: 'Ana' }] },
      { id: 'NMDEF', sn: '', st: 'quar', ts: T0, hist: [] }] },
    kitx: { 'Refletor X': [['Cabo AC', 1], ['Bolsa', 2]] },
    kmap: { 'KIT PLANILHA': 'Refletor X' },
    res: [
      { _id: I1, _rid: R1, s: 'RESERVADO', rm: '6604', job: 'Filme', v: 'Ana', eq: 'Refletor X', q: 2, c: '2026-12-10', d: '2026-12-12', o: 'PRÓPRIO', fn: '' },
      { _id: I2, _rid: R1, s: 'RESERVADO', rm: '6604', job: 'Filme', v: 'Ana', eq: 'Cabo', q: 1, c: '2026-12-10', d: '2026-12-12', o: 'TERCEIRO', fn: 'Loja' },
    ],
    rx: [],
    mt: [
      { id: 1700000000001, eq: 'Refletor X', qty: 1, obs: 'x', st: 'Entrada', ent: '2026-12-01', rm: '' },                                   // mtAdd l.217
      { id: 1700000000002, eq: 'Refletor X', qty: 1, obs: 'quebrou', st: 'Entrada', ent: '2026-12-01', rm: '6604', bo: 'BO-ab12', unit: 'NMABC' }, // openBO l.413
      { id: 1700000000003, eq: 'Cabo', qty: 2, obs: '', st: 'Concluído', ent: '2026-12-01', rm: '', by_in: 'João', rec: 'Rui',                   // l.692 + mtApply
        hist: [{ ts: T0 + 5, st: 'Concluído', by: 'Rui' }, { ts: T0, st: 'Entrada', by: 'Ana' }], d_rep: '2026-12-02', d_fim: '2026-12-03', lib: 'Rui', serv: 'Troca', lnk: 'x|0|m|r' },
    ],
    ind: [{ eq: 'Cabo', q: 1, motivo: 'Guardado', local: 'Almox', ent: '2026-11-01' }],                                                    // indAdd l.220
    orc: [{ id: 'RM-abc', num: 6604, rev: 'A', cli: 'Cliente', cliTel: '', job: 'Filme', ini: '2026-12-10', fim: '2026-12-12', car: '', uti: '', dev: '',
      apres: '', obs: '', acc: true, items: [{ q: 1, d: 'Refletor X' }], ts: T0, by: 'Ana' }],                                               // orcBlank l.764
    co: { nome: 'Estúdios NMI Ltda', end: 'Rua A', cnpj: '1', ie: '', cidade: 'Rio', rodape: 'Rodapé', qrv: null },
    ev: [{ ts: T0 + 9, eq: 'Refletor X', txt: 'Ficha técnica atualizada', by: 'Ana' }],
    dem: [{ ts: T0, eq: 'Cabo', q: 2, mot: 'Sem disponibilidade', job: 'Filme', a: '2026-12-10', b: '2026-12-12' }],                        // demAdd l.477
  };
  return { S, EQ };
}

// Simula o servidor: transforma o resultado de extrairLinhas em tabelas, dando ids aos eventos novos.
function linhasDe(L, { unm = { 'KIT PLANILHA': [['Peça', 1]] } } = {}) {
  let evId = 1;
  const eventos = L.eventos.map(({ linha, obj }) => { const id = evId++; obj._id = id; return { id, em: new Date(obj.ts).toISOString(), ...linha }; });
  const R = new Map();
  const itens = L.reservaItens.map(it => { R.set(it._rid, { id: it._rid, ...reservaDe(it) }); return { ...itemLinha(it), reserva_id: it._rid }; });
  const nomeDe = id => [...L.equipamentos.values()].find(e => e.id === id).nome;
  return {
    equipamentos: [...L.equipamentos.values()],
    kit_itens: [...L.kits].flatMap(([eid, pecas]) => pecas.map(([peca, qtd], ordem) => ({ equipamento_id: eid, peca, qtd, ordem }))).reverse(),
    kits_sem_vinculo: Object.entries(unm).map(([nome, pecas]) => ({ nome, pecas, vinculado_a: L.vinculos.get(nome) ?? null })),
    unidades: [...L.unidades.values()],
    reservas: [...R.values()], reserva_itens: itens,
    manutencoes: [...L.manutencoes.values()], indisponiveis: [...L.indisponiveis.values()], orcamentos: [...L.orcamentos.values()],
    empresa: [L.empresa], eventos, demanda_perdida: [...L.demanda_perdida.values()].map(d => ({ em: new Date(T0).toISOString(), ...d })),
    _nomeDe: nomeDe,
  };
}

test('ida e volta de cada coleção', () => {
  const { S, EQ } = estado();
  const L = extrairLinhas(S, EQ);
  const C = montarCache(linhasDe(L));
  // ids gerados para objetos novos ficam nos próprios objetos (o original já foi mutado)
  expect(C.DATA.eq).toEqual(EQ);
  for (const k of ['spec', 'mode', 'units', 'kitx', 'kmap', 'res', 'mt', 'ind', 'orc', 'co', 'ev', 'dem']) expect(C.S[k], k).toEqual(S[k]);
  expect(C.S.rx).toEqual([]);
  expect(C.DATA.unm).toEqual({ 'KIT PLANILHA': [['Peça', 1]] });
  expect(C.DATA.res).toEqual([]);
});

test('extrairLinhas dá _id a objetos novos e as linhas usam esse id', () => {
  const { S, EQ } = estado();
  const L = extrairLinhas(S, EQ);
  expect(S.mt[0]._id).toMatch(/^[0-9a-f-]{36}$/);
  expect(L.manutencoes.get(S.mt[0]._id)).toMatchObject({ id: S.mt[0]._id, equipamento: 'Refletor X', status: 'Entrada', extra: { id: 1700000000001 } });
  expect(L.manutencoes.get(S.mt[1]._id)).toMatchObject({ bo_ref: 'BO-ab12', unidade_id: 'NMABC' });
  expect(L.orcamentos.get(S.orc[0]._id)).toMatchObject({ numero: 6604, revisao: 'A', listar_acessorios: true, dados: { id: 'RM-abc', cli: 'Cliente' } });
  expect(L.unidades.get('NMABC')).toMatchObject({ equipamento_id: E1, serie: 'SN1', estado: 'ok' });
  expect(L.kits.get(E1)).toEqual([['Cabo AC', 1], ['Bolsa', 2]]);
  expect(L.vinculos.get('KIT PLANILHA')).toBe(E1);
  expect(L.empresa).toMatchObject({ id: 1, endereco: 'Rua A' });
});

test('eventos já gravados não voltam como novos', () => {
  const { S, EQ } = estado();
  const L1 = extrairLinhas(S, EQ);
  expect(L1.eventos.length).toBe(1 + 2 + 2); // geral + hist da unidade + hist da manutenção
  linhasDe(L1);                              // o "servidor" deu _id a todos
  S.ev.unshift({ ts: T0 + 10, eq: 'Cabo', txt: 'Novo', by: 'Ana' });
  const L2 = extrairLinhas(S, EQ);
  expect(L2.eventos.map(e => e.linha.texto)).toEqual(['Novo']);
  expect(L1.eventos.find(e => e.linha.tipo === 'manutencao')).toMatchObject({ linha: { ref_id: S.mt[2]._id, dados: { st: 'Concluído', by: 'Rui' } } });
});

test('planilha com campos vazios volta como string vazia', () => {
  const C = montarCache({
    equipamentos: [{ id: E1, nome: 'Refletor X', patrimonio: null, tipo: 'Luz', qtd: 1, modo: 'q', spec: {}, imagem: null, extra: {} }],
    kit_itens: [], kits_sem_vinculo: [], unidades: [],
    reservas: [{ id: R1, rm: null, job: '(sem job)', vendedor: null, carregamento: null, devolucao: null, status: 'RESERVADO', motivo_cancel: null }],
    reserva_itens: [{ id: I1, reserva_id: R1, equipamento: 'Refletor X', qtd: 1, origem: 'PRÓPRIO', fornecedor: null, extra: {} }],
    manutencoes: [{ id: I2, equipamento: 'Refletor X', qtd: 1, status: 'Entrada', entrada: '2026-11-13', rm: null, ocorrido: null, extra: {} }],
    indisponiveis: [{ id: I2, equipamento: 'Refletor X', qtd: 1, motivo: null, local: null, desde: '2026-06-01', extra: {} }],
    orcamentos: [{ id: I1, numero: null, revisao: 'A', dados: {}, itens: [], listar_acessorios: false }],
    empresa: [{ id: 1, nome: 'NMI', endereco: null, cnpj: null, ie: null, cidade: null, rodape: null }],
    eventos: [], demanda_perdida: [],
  });
  expect(C.DATA.eq[0].p).toBe('');
  expect(C.S.res[0]).toEqual({ _id: I1, _rid: R1, s: 'RESERVADO', rm: '', job: '(sem job)', v: '', eq: 'Refletor X', q: 1, c: '', d: '', o: 'PRÓPRIO', fn: '' });
  expect(C.S.mt[0]).toMatchObject({ rm: '', obs: '' });
  expect(C.S.ind[0]).toMatchObject({ motivo: '', local: '' });
  expect(C.S.orc[0].num).toBe('');
  expect(C.S.co).toEqual({ nome: 'NMI', end: '', cnpj: '', ie: '', cidade: '', rodape: '', qrv: null });
});

test('objeto duplicado com o mesmo _id ganha id novo', () => {
  const { S, EQ } = estado();
  extrairLinhas(S, EQ);
  const orig = S.orc[0]._id;
  S.orc.unshift(clone(S.orc[0]));           // orcRev / orcDup copiam com JSON
  const L = extrairLinhas(S, EQ);
  expect(S.orc[1]._id).toBe(orig);           // o primeiro visto (mais antigo na lista) mantém
  expect(S.orc[0]._id).not.toBe(orig);
  expect(L.orcamentos.size).toBe(2);
});

test('S.mode só guarda u, kits ordenados por ordem, hist da unidade limitado a 30', () => {
  const ev = Array.from({ length: 35 }, (_, i) => ({ id: i + 1, tipo: 'unidade', ref_id: 'NM1', texto: 't', em: new Date(T0 + i).toISOString(), dados: { ts: T0 + i, txt: 't' + i, by: 'A' } }));
  const C = montarCache({
    equipamentos: [{ id: E1, nome: 'A', tipo: 'Luz', qtd: 1, modo: 'q', spec: {}, extra: {} }, { id: E2, nome: 'B', tipo: 'Luz', qtd: 1, modo: 'u', spec: {}, extra: {} }],
    kit_itens: [{ equipamento_id: E1, peca: 'Z', qtd: 1, ordem: 1 }, { equipamento_id: E1, peca: 'Y', qtd: 2, ordem: 0 }],
    kits_sem_vinculo: [], unidades: [{ id: 'NM1', equipamento_id: E2, serie: null, estado: 'ok', desde: new Date(T0).toISOString(), extra: {} }],
    reservas: [], reserva_itens: [], manutencoes: [], indisponiveis: [], orcamentos: [], empresa: [], eventos: ev, demanda_perdida: [],
  });
  expect(C.S.mode).toEqual({ B: 'u' });
  expect(C.S.kitx).toEqual({ A: [['Y', 2], ['Z', 1]] });
  expect(C.S.units.B[0].hist.length).toBe(30);
  expect(C.S.units.B[0].hist[0].txt).toBe('t34');
  expect(C.S.units.B[0].sn).toBe('');
});

test('histórico antigo da planilha vira DATA.bo e imagens viram EI_PATHS', () => {
  const C = montarCache({
    equipamentos: [{ id: E1, nome: 'A', tipo: 'Luz', qtd: 1, modo: 'q', spec: {}, imagem: 'eq/x.jpg', extra: {} }],
    kit_itens: [], kits_sem_vinculo: [], unidades: [], reservas: [], reserva_itens: [], manutencoes: [], indisponiveis: [], orcamentos: [], empresa: [],
    eventos: [{ id: 1, tipo: 'manutencao_historico', equipamento: 'A', texto: 'Manutenção · Defeito · saída 2026-09-10', em: '2025-06-06T00:00:00+00:00' }],
    demanda_perdida: [],
  });
  expect(C.DATA.bo).toEqual([{ eq: 'A', ent: '2025-06-06', obsE: 'Defeito · saída 2026-09-10' }]);
  expect(C.EI_PATHS).toEqual({ A: 'eq/x.jpg' });
  expect(C.S.ev).toEqual([]);
});

const vazioT = over => ({ equipamentos: [], kit_itens: [], kits_sem_vinculo: [], unidades: [], reservas: [], reserva_itens: [], manutencoes: [],
  indisponiveis: [], orcamentos: [], empresa: [], eventos: [], demanda_perdida: [], ...over });

test('manutenção da planilha (sem id do protótipo) ganha id numérico estável e único', () => {
  const linhas = [{ id: 'a0b1c2d3-0000-4000-8000-000000000001', equipamento: 'A', qtd: 1, status: 'Entrada', entrada: '2026-11-13', extra: {} },
    { id: 'a0b1c2d3-0000-4000-8000-000000000002', equipamento: 'B', qtd: 1, status: 'Entrada', entrada: '2026-11-13', extra: {} }];
  const C1 = montarCache(vazioT({ manutencoes: linhas })), C2 = montarCache(vazioT({ manutencoes: linhas }));
  const ids1 = C1.S.mt.map(m => m.id), ids2 = C2.S.mt.map(m => m.id);
  expect(ids1.every(n => Number.isSafeInteger(n) && n > 0)).toBe(true);
  expect(new Set(ids1).size).toBe(2);
  expect(ids1).toEqual(ids2);
  expect(C1.S.mt.find(m => m.id == ids1[1]).eq).toBe(linhas.find(l => l.equipamento === C1.S.mt.find(m => m.id == ids1[1]).eq).equipamento);
});

test('cancelamento da planilha conta na data do cancelamento, não na data da carga', () => {
  const C = montarCache(vazioT({ demanda_perdida: [{ id: 'd1', equipamento: 'A', qtd: 1, motivo: 'Cancelamento (planilha)', inicio: '2024-03-05', em: '2026-12-02T12:00:00Z', extra: {} }] }));
  expect(C.S.dem[0].ts).toBe(Date.parse('2024-03-05T12:00:00'));
});

test('equipamentos em ordem alfabética', () => {
  const eq = (id, nome) => ({ id, nome, tipo: 'Luz', qtd: 1, modo: 'q', spec: {}, extra: {} });
  const C = montarCache(vazioT({ equipamentos: [eq('3', 'Zoom'), eq('1', 'Árvore'), eq('2', 'Banco')] }));
  expect(C.DATA.eq.map(e => e.n)).toEqual(['Árvore', 'Banco', 'Zoom']);
});

// ---------- etapa 5: compras ----------
test('pedido de compra vai e volta igual; histórico vai para eventos', () => {
  const { S, EQ } = estado();
  S.po = [
    { id: 'PO-a1', eq: 'Refletor X', piece: 'Fonte', qty: 2, urg: 'Alta', desc: 'queimou', st: 'Em análise', mot: 'Em cotação', val: '150', by: 'Ana',
      hist: [{ ts: T0 + 5, st: 'Em análise', by: 'Rui', mot: 'Em cotação' }, { ts: T0, st: 'Solicitado', by: 'Ana' }],
      seen: 'Em análise:bad', seenBy: 'Rui', seenTs: T0 + 9, parecer: 'ok', alD: '2026-12-02', al: 'x' },                                      // poGo l.462 + poMark
    { id: 'PO-a2', eq: 'Cabo', piece: 'Plug', qty: 1, urg: 'Normal', desc: '', st: 'Solicitado', mot: '', val: '', by: 'Ana', hist: [{ ts: T0, st: 'Solicitado', by: 'Ana' }] },
  ];
  const L = extrairLinhas(S, EQ);
  expect(L.pedidos_compra.get(S.po[0]._id)).toEqual({ id: S.po[0]._id, codigo: 'PO-a1', equipamento: 'Refletor X', peca: 'Fonte', qtd: 2, urgencia: 'Alta',
    descricao: 'queimou', etapa: 'Em análise', motivo_espera: 'Em cotação', valor: '150', visto: 'Em análise:bad', parecer: 'ok', alerta_dia: '2026-12-02',
    extra: { by: 'Ana', seenBy: 'Rui', seenTs: T0 + 9, al: 'x' } });
  expect(L.eventos.filter(e => e.linha.tipo === 'compra').map(e => e.linha.ref_id)).toEqual([S.po[0]._id, S.po[0]._id, S.po[1]._id]);
  const T = linhasDe(L);
  T.pedidos_compra = [...L.pedidos_compra.values()].map((p, i) => ({ ...p, criado_em: new Date(T0 - i).toISOString(), etapa_desde: new Date(T0).toISOString() }));
  expect(montarCache(T).S.po).toEqual(S.po);
});

test('pedido sem histórico usa etapa_desde como início da etapa', () => {
  const C = montarCache(vazioT({ pedidos_compra: [{ id: 'u1', codigo: 'PO-z', equipamento: 'A', peca: 'P', qtd: 1, urgencia: 'Normal', descricao: null,
    etapa: 'Solicitado', etapa_desde: '2026-12-01T10:00:00.000Z', motivo_espera: null, valor: null, visto: null, parecer: null, alerta_dia: null, extra: {} }] }));
  expect(C.S.po).toEqual([{ _id: 'u1', id: 'PO-z', eq: 'A', piece: 'P', qty: 1, urg: 'Normal', desc: '', st: 'Solicitado', mot: '', val: '',
    hist: [{ ts: Date.parse('2026-12-01T10:00:00.000Z'), st: 'Solicitado', by: '' }] }]);
});

test('qr_ver vai e volta', () => {
  const qrv = { Expedição: ['agora', 'bo'] };
  const C = montarCache(vazioT({ empresa: [{ id: 1, nome: 'N', qr_ver: qrv }] }));
  expect(C.S.co.qrv).toEqual(qrv);
  expect(extrairLinhas(C.S, C.DATA.eq).empresa.qr_ver).toEqual(qrv);
  const C2 = montarCache(vazioT({ empresa: [{ id: 1, nome: 'N' }] }));
  expect(C2.S.co.qrv).toBeNull();
  expect(extrairLinhas(C2.S, C2.DATA.eq).empresa.qr_ver).toBeNull();
});

// tipos de equipamento editáveis (0019)
const T1 = '00000000-0000-4000-8000-0000000000c1', T2 = '00000000-0000-4000-8000-0000000000c2';
const linhasTipos = [{ id: T2, chave: 'u-lentes', nome: 'Lentes', rotulo: 'Lentes', ordem: 13 }, { id: T1, chave: 'acessorio', nome: 'Acessório', rotulo: 'Acessórios', ordem: 6 }];
test('tipos_equipamento vira S.tipos ordenado', () => {
  const C = montarCache(vazioT({ tipos_equipamento: linhasTipos }));
  expect(C.S.tipos).toEqual([{ _id: T1, k: 'acessorio', t: 'Acessórios', n: 'Acessório', o: 6 }, { _id: T2, k: 'u-lentes', t: 'Lentes', n: 'Lentes', o: 13 }]);
});
test('sem tabela, S.tipos indefinido', () => {
  expect(montarCache(vazioT({})).S.tipos).toBeUndefined();
});
test('S.tipos volta às linhas', () => {
  const C = montarCache(vazioT({ tipos_equipamento: linhasTipos }));
  C.S.tipos.push({ k: 'u-gruas', t: 'Gruas', n: 'Gruas', o: 14 });
  const L = extrairLinhas(C.S, C.DATA.eq);
  expect(L.tipos_equipamento.get(T2)).toEqual({ id: T2, chave: 'u-lentes', nome: 'Lentes', rotulo: 'Lentes', ordem: 13 });
  const novo = [...L.tipos_equipamento.values()].find(r => r.chave == 'u-gruas');
  expect(novo).toMatchObject({ nome: 'Gruas', rotulo: 'Gruas', ordem: 14 });
  expect(novo.id).toMatch(/^[0-9a-f-]{36}$/);
  expect(extrairLinhas(montarCache(vazioT({})).S, []).tipos_equipamento.size).toBe(0);
});
