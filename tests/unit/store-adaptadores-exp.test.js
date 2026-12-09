// Etapa 6: conversão da expedição, BO, faltas, cancelamentos, arquivamentos e checklists.
import { test, expect } from 'vitest';
import { montarCache, extrairLinhas } from '../../app/src/store/adaptadores.js';
import { uuidDe } from '../../app/src/store/adaptadores-exp.js';

const clone = x => JSON.parse(JSON.stringify(x));
const T0 = Date.UTC(2026, 11, 7, 12);
const TABS = ['expedicoes', 'exp_itens', 'exp_linhas', 'retornos', 'bos', 'bo_frentes', 'faltas_conhecidas', 'arquivamentos', 'checklist_marcas'];

// Formatos exatos que as telas criam (app/src/legacy/app.js: exFromRes/mk, putL, retRegister, remBO, fkAdd, exCancGo, bkConfirm, chkSet).
function estado() {
  const x = { id: 'EXP-1765100000000', rk: '6604|Filme|2026-12-10|2026-12-12', rm: '6604', job: 'Filme', cli: 'Ana', sp: '2026-12-10', rp: '2026-12-12',
    phase: 'CONFERINDO_RETORNO', ret_by: 'João', ret_doc: '123', it: { trechos: [{ k: 'Saiu do depósito', ts: T0, by: 'Rui' }], veic: 'Van' },
    items: [
      { id: 1765100000000, es: 'OK', er: '', os_o: '', or_o: '', eq: 'Refletor X', qty: 1, unit: 'NMABC',
        cf: { p: { st: 'conf', by: 'Rui', ts: T0 }, s: { st: 'conf', by: 'Rui', ts: T0 + 1, from: 'p' } },
        ac: { 0: { r: { st: 'qtd', q0: 2, q: 1, m: 'Faltando', from: 's', by: 'Rui', ts: T0 + 3 } } } },
      { id: 1765100000001, es: 'OK', er: '', os_o: 'risco', or_o: '', eq: 'Cabo', qty: 3, retDone: true },
    ],
    log: [{ ts: T0, by: 'Rui', t: 'Expedição iniciada a partir da reserva' }, { ts: T0 + 5, by: 'Rui', t: 'Saída liberada' }],
    rets: [{ id: 'Rabc', ts: T0 + 9, trouxe: 'João', recebeu: 'Rui', early: false, final: false, lines: [{ eq: 'Cabo', exp: 3, got: 3, miss: 0 }] }],
  };
  const S = {
    ex: [x],
    exc: [{ ts: T0 + 20, rm: '7000', job: 'B', mot: 'Cliente desistiu', by: 'Ana' }, { ts: T0 + 10, rm: '6999', job: 'A', mot: 'Erro', by: 'Ana' }],
    bo: [{ id: 'BO-k1ab', eq: 'Refletor X', unit: '', rm: '6604', qty: 1, desc: 'Acessório faltando: Bolsa (1)', st: 'Aberto', ts: T0 + 9, by: 'Rui', dev: false, rem: true,
      exid: x.id, hist: [{ ts: T0 + 11, st: 'Em manutenção', by: 'Lia' }, { ts: T0 + 9, st: 'Aberto', by: 'Rui' }] }],
    fk: [{ id: 'FKk1ab', eq: 'Refletor X', idx: '0', name: 'Bolsa', q: 1, rm: '6604', by: 'Rui', ts: T0 + 9, open: true, rid: 'Rabc' }],
    arch: [{ id: 'NMARQ2', ts: T0 + 30, by: 'Gestor', file: 'backup-2.xlsx', rms: [{ rm: '1', job: 'J' }] }, { id: 'NMARQ1', ts: T0 + 1, by: 'Gestor', file: 'backup-1.xlsx', rms: [] }],
    chk: { 'Diário2026-12-07': { 0: true, 1: false, 3: true }, 'Mensal2026-12': { 2: true } },
  };
  return { S, EQ: [] };
}

// Simula o servidor: linhas de extrairLinhas viram tabelas; eventos ganham id e hora.
function servidor(L) {
  let evId = 1;
  const eventos = L.eventos.map(({ linha, obj }) => { const id = evId++; obj._id = id; return { id, em: new Date(obj.ts || T0).toISOString(), ...linha }; });
  const T = { eventos };
  let n = 0;
  for (const t of TABS) T[t] = [...L[t].values()].map(r => ({ criado_em: new Date(T0 + 1000 * n++).toISOString(), em: new Date(T0).toISOString(), ...r }));
  return T;
}

test('uuidDe é determinístico e tem formato de UUID', () => {
  const a = uuidDe('x|m|p'), b = uuidDe('x|m|p'), c = uuidDe('x|m|s');
  expect(a).toBe(b);
  expect(a).not.toBe(c);
  expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('expedição completa vai e volta igual', () => {
  const { S, EQ } = estado();
  const L = extrairLinhas(S, EQ);
  const C = montarCache(servidor(L));
  expect(C.S.ex).toEqual(S.ex);                 // S já recebeu os _id (mutado por extrairLinhas)
  expect(C.S.ex[0].items[0].id).toBe(1765100000000);
  expect(L.expedicoes.get(S.ex[0]._id)).toMatchObject({ codigo: 'EXP-1765100000000', cliente: 'Ana', fase: 'CONFERINDO_RETORNO', retirou_nome: 'João',
    itinerario: { veic: 'Van' }, extra: { rk: '6604|Filme|2026-12-10|2026-12-12' } });
  expect(L.exp_linhas.size).toBe(3);
  const ac = L.exp_linhas.get(uuidDe(S.ex[0].items[0]._id + '|0|r'));
  expect(ac).toMatchObject({ exp_item_id: S.ex[0].items[0]._id, idx: '0', fase: 'r', status: 'qtd', qtd_prevista: 2, qtd: 1, motivo: 'Faltando', veio_de: 's' });
});

test('trocar a decisão de uma linha mantém o id da linha', () => {
  const { S, EQ } = estado();
  const t = S.ex[0].items[0];
  const L1 = extrairLinhas(S, EQ);
  t.cf.s = { st: 'qtd', q0: 1, q: 0, by: 'Rui', ts: T0 + 8 };
  const L2 = extrairLinhas(S, EQ);
  const id = uuidDe(t._id + '|m|s');
  expect(L1.exp_linhas.get(id).status).toBe('conf');
  expect(L2.exp_linhas.get(id).status).toBe('qtd');
});

test('BO liga à expedição pelo exid e guarda o histórico em eventos tipo bo', () => {
  const { S, EQ } = estado();
  const L = extrairLinhas(S, EQ);
  expect(L.bos.get(S.bo[0]._id)).toMatchObject({ codigo: 'BO-k1ab', expedicao_id: S.ex[0]._id, status: 'Aberto', lembrete: true, pecas_devolvidas: false,
    descricao: 'Acessório faltando: Bolsa (1)', extra: { exid: S.ex[0].id } });
  expect(L.eventos.filter(e => e.linha.tipo === 'bo').map(e => e.linha.texto)).toEqual(['BO: Aberto', 'BO: Em manutenção']);
  const C = montarCache(servidor(L));
  expect(C.S.bo).toEqual(S.bo);
});

test('BO sem expedição (exid de RM arquivada) fica com expedicao_id nulo', () => {
  const { S, EQ } = estado();
  S.bo[0].exid = 'EXP-arquivada';
  expect(extrairLinhas(S, EQ).bos.get(S.bo[0]._id).expedicao_id).toBeNull();
});

test('falta conhecida liga ao retorno pelo rid e volta igual', () => {
  const { S, EQ } = estado();
  const L = extrairLinhas(S, EQ);
  expect(L.faltas_conhecidas.get(S.fk[0]._id)).toMatchObject({ codigo: 'FKk1ab', idx: '0', peca: 'Bolsa', aberta: true, retorno_id: S.ex[0].rets[0]._id });
  expect(montarCache(servidor(L)).S.fk).toEqual(S.fk);
});

test('checklist: S.chk vira uma linha por item e volta igual', () => {
  const { S, EQ } = estado();
  const L = extrairLinhas(S, EQ);
  expect(L.checklist_marcas.get('Diário2026-12-07|3')).toEqual({ id: 'Diário2026-12-07|3', chave: 'Diário2026-12-07', idx: 3, feito: true });
  expect(L.checklist_marcas.size).toBe(4);
  expect(montarCache(servidor(L)).S.chk).toEqual(S.chk);
});

test('arquivamentos voltam iguais e lastBackup é o mais recente', () => {
  const { S, EQ } = estado();
  const C = montarCache(servidor(extrairLinhas(S, EQ)));
  expect(C.S.arch).toEqual(S.arch);
  expect(C.S.lastBackup).toBe(T0 + 30);
  expect(montarCache({}).S.lastBackup).toBeUndefined();
});

test('S.exc vai para eventos exp_cancelada e volta mais novo primeiro', () => {
  const { S, EQ } = estado();
  const L = extrairLinhas(S, EQ);
  expect(L.eventos.filter(e => e.linha.tipo === 'exp_cancelada').map(e => e.linha.texto)).toEqual(['Expedição cancelada: RM 6999', 'Expedição cancelada: RM 7000']);
  expect(montarCache(servidor(L)).S.exc).toEqual(S.exc);
});

test('log da expedição vai para eventos expedicao, do mais antigo para o mais novo', () => {
  const { S, EQ } = estado();
  const L = extrairLinhas(S, EQ);
  expect(L.eventos.filter(e => e.linha.tipo === 'expedicao').map(e => e.linha)).toEqual([
    expect.objectContaining({ ref_id: S.ex[0]._id, texto: 'Expedição iniciada a partir da reserva' }),
    expect.objectContaining({ ref_id: S.ex[0]._id, texto: 'Saída liberada' }),
  ]);
  // já gravados (o servidor deu _id a todos) não voltam como novos
  servidor(L);
  const L2 = extrairLinhas(S, EQ);
  expect(L2.eventos.length).toBe(0);
});

test('sem tabelas da etapa 6, as coleções vêm vazias', () => {
  const C = montarCache({});
  expect(C.S).toMatchObject({ ex: [], exc: [], bo: [], fk: [], arch: [], chk: {} });
});

test('expedição sem log, rets e itinerário ganha listas vazias e sem it', () => {
  const x = { id: 'EXP-2', rm: '1', job: 'J', cli: '', sp: '', rp: '', phase: 'SEPARACAO', items: [] };
  const L = extrairLinhas({ ex: [clone(x)] }, []);
  const C = montarCache(servidor(L));
  expect(C.S.ex[0]).toEqual({ ...x, _id: expect.any(String), log: [], rets: [] });
});

test('no modo Supabase as listas de checklist do protótipo vêm no DATA.chk', () => {
  const C = montarCache({});
  expect(Object.keys(C.DATA.chk)).toEqual(['Diário', 'Semanal', 'Mensal']);
  expect(C.DATA.chk['Diário'][0]).toBe('Abrir planilha');
  expect(C.DATA.chk['Mensal']).toHaveLength(8);
});

// ---------- triagem de BO: frentes, parecer, liberação ----------
function comFrentes() {
  const { S, EQ } = estado();
  const b = S.bo[0];
  delete b.rem;
  Object.assign(b, { parecer: 'Acionar garantia', lib: T0 + 50, libBy: 'Gestor',
    fr: [
      { _id: '11111111-1111-4111-8111-111111111111', tipo: 'Manutenção', setor: 'Manutenção', st: 'Aberta', mt: '22222222-2222-4222-8222-222222222222', ts: T0 + 12,
        hist: [{ ts: T0 + 13, by: 'Lia', t: 'Chegou na bancada' }, { ts: T0 + 12, by: 'Gestor', t: 'Frente criada' }] },
      { _id: '33333333-3333-4333-8333-333333333333', tipo: 'Cobrar do cliente', setor: 'Financeiro', pessoa: 'p-1', st: 'Em andamento', valor: 150.5, ts: T0 + 14, hist: [] },
    ] });
  S.mt = [{ id: 1, _id: '22222222-2222-4222-8222-222222222222', eq: 'Refletor X', qty: 1, st: 'Entrada', ent: '2026-12-08', rm: '6604', obs: 'x', bo: b.id }];
  return { S, EQ };
}

test('frentes do BO vão para bo_frentes, com histórico em eventos, e voltam iguais', () => {
  const { S, EQ } = comFrentes();
  const L = extrairLinhas(S, EQ);
  const b = S.bo[0];
  expect(L.bo_frentes.size).toBe(2);
  expect(L.bo_frentes.get(b.fr[0]._id)).toMatchObject({ bo_id: b._id, tipo: 'Manutenção', setor: 'Manutenção', status: 'Aberta',
    manutencao_id: S.mt[0]._id, pedido_id: null, pessoa: null, titulo: null, valor: null, extra: { ts: T0 + 12 } });
  expect(L.bo_frentes.get(b.fr[1]._id)).toMatchObject({ pessoa: 'p-1', valor: 150.5, status: 'Em andamento' });
  expect(L.eventos.filter(e => e.linha.tipo === 'bo_frente').map(e => e.linha.texto)).toEqual(['Frente: Frente criada', 'Frente: Chegou na bancada']);
  expect(L.bos.get(b._id)).toMatchObject({ parecer: 'Acionar garantia', liberado_em: new Date(T0 + 50).toISOString(), extra: { libBy: 'Gestor' } });
  const C = montarCache(servidor(L));
  expect(C.S.bo).toEqual(S.bo);
});

test('BO sem frentes nem parecer não ganha campos novos', () => {
  const { S, EQ } = estado();
  const C = montarCache(servidor(extrairLinhas(S, EQ)));
  expect(C.S.bo[0]).not.toHaveProperty('fr');
  expect(C.S.bo[0]).not.toHaveProperty('lib');
  expect(C.S.bo[0]).not.toHaveProperty('parecer');
});

test('BO fechado traz motivo e data de fechamento; quem fechou e liberou não é enviado', () => {
  const { S, EQ } = estado();
  Object.assign(S.bo[0], { st: 'Fechado', motivo: 'Item apareceu' });
  const L = extrairLinhas(S, EQ);
  const r = L.bos.get(S.bo[0]._id);
  expect(r).toMatchObject({ status: 'Fechado', motivo_fechamento: 'Item apareceu' });
  for (const k of ['fechado_por', 'fechado_em', 'liberado_por']) expect(r).not.toHaveProperty(k);
  const T = servidor(L);
  T.bos[0].fechado_em = new Date(T0 + 60).toISOString();
  T.bos[0].liberado_por = 'u-ges';
  expect(montarCache(T).S.bo[0]).toMatchObject({ motivo: 'Item apareceu', fechado: T0 + 60, libPor: 'u-ges' });
  expect(extrairLinhas(montarCache(T).S, EQ).bos.values().next().value).not.toHaveProperty('liberado_por');
});

test('manutenção de BO grava bo_id do BO pelo código', () => {
  const { S, EQ } = comFrentes();
  const L = extrairLinhas(S, EQ);
  expect(L.manutencoes.get(S.mt[0]._id)).toMatchObject({ bo_ref: S.bo[0].id, bo_id: S.bo[0]._id });
  S.mt[0].bo = 'BO-inexistente';
  expect(extrairLinhas(S, EQ).manutencoes.get(S.mt[0]._id).bo_id).toBeNull();
});

test('o que o forçar liberou (o.lib) vai e volta na linha', () => {
  const { S, EQ } = estado();
  const lib = { bo: ['BO-k1ab', 'b6f0c1de-0000-4000-8000-000000000001'], mt: [1765100000123], conf: false, outraRM: null };
  S.ex[0].items[0].cf.p = { st: 'conf', by: 'Gestor', ts: T0, o: 'Liberação forçada por Gestor: cliente aceitou', lib };
  const L = extrairLinhas(S, EQ);
  const id = uuidDe(S.ex[0].items[0]._id + '|m|p');
  expect(L.exp_linhas.get(id)).toMatchObject({ status: 'conf', obs: 'Liberação forçada por Gestor: cliente aceitou', extra: { lib } });
  const C = montarCache(servidor(L));
  expect(C.S.ex[0].items[0].cf.p).toEqual(S.ex[0].items[0].cf.p);
});
