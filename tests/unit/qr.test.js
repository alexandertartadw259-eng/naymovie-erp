import { test, expect, beforeEach } from 'vitest';
import { mini } from '../fixtures/mini.js';
import { st } from '../../app/src/state.js';
import { setToday } from '../../app/src/domain/dates.js';
import { linkQR, lerEtiqueta, vereditoUnidade, vereditoModelo, motivosAtencao, PARTES, SETORES_QR, QR_PADRAO, partesVisiveis, situacaoAgora, ficha, outraRMcom } from '../../app/src/domain/qr.js';
import { sem } from '../../app/src/domain/status.js';

beforeEach(() => setToday('2026-12-09'));

const U = (over = {}) => ({ units: { X: [{ id: 'NM1', sn: 'SN-77', st: 'ok', hist: [] }, { id: 'NM2', sn: 'SN-78', st: 'ok', hist: [] }] }, mode: { X: 'u' }, ...over });
const rmX = (items, over = {}) => ({ id: 'e1', rm: '100', job: 'J', sp: '2026-12-10', rp: '2026-12-12', phase: 'SEPARACAO', items, ...over });
const it = (o = {}) => ({ id: 1, eq: 'X', qty: 1, unit: null, cf: {}, ...o });
const ck = (v, k) => v.checks.find(c => c.k == k);

test('linkQR', () => {
  expect(linkQR('https://a/b/', 'u', 'NM1')).toBe('https://a/b/#qr/u/NM1');
});

test('lerEtiqueta', () => {
  mini({ S: U() });
  st.EQ[0]._id = 'uuid-1';
  st.EQ.push({ n: 'Refletor X', p: '2', t: 'R', q: 2 });
  expect(lerEtiqueta('https://x/y/#qr/u/NM1')).toMatchObject({ tipo: 'u', eq: 'X', u: { id: 'NM1' } });
  expect(lerEtiqueta('#qr/e/uuid-1')).toEqual({ tipo: 'e', eq: 'X' });
  expect(lerEtiqueta('#qr/e/Refletor%20X')).toEqual({ tipo: 'e', eq: 'Refletor X' });
  expect(lerEtiqueta('NM1')).toMatchObject({ tipo: 'u', u: { id: 'NM1' } });
  expect(lerEtiqueta('sn-77')).toMatchObject({ tipo: 'u', u: { id: 'NM1' } });
  expect(lerEtiqueta('lixo')).toBeNull();
  expect(lerEtiqueta('#qr/u/nao-existe')).toBeNull();
});

test('BO aberto bloqueia, liberado avisa', () => {
  mini({ S: U({ bo: [{ id: 'b1', eq: 'X', unit: 'NM1', st: 'Aberto' }] }) });
  let v = vereditoUnidade('NM1', rmX([it()]));
  expect(v.cor).toBe('bad'); expect(ck(v, 'bo').ok).toBe('bad');
  expect(ck(v, 'bo').txt).toBe('Ocorrência aberta');
  mini({ S: U({ bo: [{ id: 'b1', eq: 'X', unit: 'NM1', st: 'Aberto', lib: 1 }] }) });
  v = vereditoUnidade('NM1', rmX([it()]));
  expect(ck(v, 'bo').ok).toBe('wr'); expect(v.cor).toBe('wr');
  expect(ck(v, 'bo').txt).toBe('Ocorrência liberada pela Gestão');
});

test('manutenção', () => {
  mini({ S: U({ mt: [{ eq: 'X', unit: 'NM1', st: 'Em andamento' }] }) });
  expect(ck(vereditoUnidade('NM1', rmX([it()])), 'mt').ok).toBe('bad');
  mini({ S: U({ mt: [{ eq: 'X', unit: 'NM1', st: 'Concluído', d_fim: '2026-12-02' }] }) });
  const v = vereditoUnidade('NM1', rmX([it()]));
  expect(ck(v, 'mt').ok).toBe('wr'); expect(ck(v, 'mt').txt).toBe('Voltou da manutenção há 7 dia(s)');
  mini({ S: U({ mt: [{ eq: 'X', unit: 'NM1', st: 'Concluído', d_fim: '2026-12-01' }] }) });
  expect(ck(vereditoUnidade('NM1', rmX([it()])), 'mt').ok).toBe('ok');
});

test('quarentena e avaria leve', () => {
  const s = U(); s.units.X[0].st = 'quar'; mini({ S: s });
  const v = vereditoUnidade('NM1', rmX([it()]));
  expect(ck(v, 'conf').ok).toBe('bad'); expect(v.cor).toBe('bad');
  const s2 = U(); s2.units.X[0].st = 'leve'; mini({ S: s2 });
  const v2 = vereditoUnidade('NM1', rmX([it()]));
  expect(ck(v2, 'avaria').ok).toBe('wr'); expect(v2.cor).toBe('wr');
  expect(motivosAtencao(v2.checks)).toBe('Avaria leve conhecida');
});

test('outra RM / mesma RM', () => {
  const outra = { id: 'e2', rm: '200', job: 'K', sp: '2026-12-10', rp: '2026-12-12', phase: 'SEPARACAO', items: [it({ unit: 'NM1' })] };
  mini({ S: U({ ex: [outra] }) });
  const v = vereditoUnidade('NM1', rmX([it()]));
  expect(ck(v, 'outraRM').ok).toBe('bad'); expect(ck(v, 'outraRM').txt).toBe('Já está na RM 200');
  const x = rmX([it({ unit: 'NM1' })]);
  mini({ S: U({ ex: [x] }) });
  const v2 = vereditoUnidade('NM1', x);
  expect(ck(v2, 'outraRM').ok).not.toBe('bad'); expect(v2.acao.tipo).toBe('nesta');
});

test('modelo fora da RM: período e extra', () => {
  const s = U(); mini({ S: s });
  const x = rmX([it({ eq: 'Y' })]);
  let v = vereditoUnidade('NM1', x);
  expect(ck(v, 'nestaRM').ok).toBe('wr'); expect(v.acao.tipo).toBe('extra');
  expect(ck(v, 'nestaRM').txt).toBe('Fora da lista desta RM (entra como item extra)');
  expect(ck(v, 'periodo').ok).toBe('ok');
  mini({ S: U({ ind: [{ eq: 'X', q: 10 }] }) });
  v = vereditoUnidade('NM1', x);
  expect(ck(v, 'periodo').ok).toBe('bad'); expect(ck(v, 'periodo').txt).toBe('Sem quantidade livre no período');
});

test('ação preencher e trocar', () => {
  mini({ S: U() });
  let v = vereditoUnidade('NM1', rmX([it({ id: 5 }), it({ id: 6, unit: 'NM2' })]));
  expect(v.acao).toEqual({ tipo: 'preencher', tid: 5 });
  v = vereditoUnidade('NM1', rmX([it({ id: 6, unit: 'NM2' })]));
  expect(v.acao).toEqual({ tipo: 'trocar', tid: 6 });
  v = vereditoUnidade('NM1', rmX([it({ id: 6, unit: 'NM2', cf: { p: { st: 'ok' } } })]));
  expect(v.acao.tipo).toBe('extra');
});

test('tudo certo é verde', () => {
  mini({ S: U() });
  const v = vereditoUnidade('NM1', rmX([it()]));
  expect(v.cor).toBe('ok');
  expect(v.checks.map(c => c.k)).toEqual(['bo', 'mt', 'conf', 'ind', 'avaria', 'outraRM', 'periodo', 'nestaRM']);
  expect(ck(v, 'ind').txt).toBe('Disponível');
  expect(v.checks.every(c => c.ok == 'ok')).toBe(true);
});

test('veredito do modelo', () => {
  mini({ S: U() });
  const x = rmX([it({ qty: 4, sep: 3 })]);
  let v = vereditoModelo('X', x, 1);
  expect(v).toMatchObject({ cor: 'ok', sep: 3, pedido: 4, tid: 1 });
  mini({ S: U({ ind: [{ eq: 'X', q: 9 }] }) });
  v = vereditoModelo('X', x, 3);
  expect(v.cor).toBe('bad');
  mini({ S: U() });
  v = vereditoModelo('X', rmX([]), 1);
  expect(v.cor).toBe('wr'); expect(v.tid).toBeNull();
  expect(ck(v, 'nestaRM').ok).toBe('wr');
});

const ALL = new Set(PARTES.map(p => p[0]));
const cart = (f, k) => f.cartoes.find(c => c.k == k);

test('partesVisiveis', () => {
  expect(PARTES.length).toBe(7); expect(SETORES_QR.length).toBe(9);
  expect([...partesVisiveis({ f: 'Gestão' }, null)]).toEqual([...ALL]);
  expect([...partesVisiveis({ f: 'Outro', admin: true }, null)]).toEqual([...ALL]);
  expect([...partesVisiveis({ f: 'Expedição' }, null)].sort()).toEqual(['agora', 'res', 'mt', 'bo', 'it'].sort());
  expect([...partesVisiveis({ f: 'Financeiro' }, null)].sort()).toEqual(['agora', 'orc', 'ind'].sort());
  expect([...partesVisiveis({ f: 'Outro' }, null)]).toEqual(['agora']);
  expect([...partesVisiveis({ f: 'Desconhecido' }, null)]).toEqual(['agora']);
  expect([...partesVisiveis({ f: 'Expedição' }, { Expedição: ['bo'] })].sort()).toEqual(['agora', 'bo']);
  expect(QR_PADRAO['Comercial']).toEqual(QR_PADRAO['Locação']);
});

test('situacaoAgora', () => {
  mini({ S: U() });
  const a = { tipo: 'u', u: st.S.units.X[0], eq: 'X' };
  expect(situacaoAgora(a)).toMatchObject({ cor: 'ok', onde: 'No depósito' });
  mini({ S: U({ bo: [{ id: 'b1', eq: 'X', unit: 'NM1', st: 'Aberto' }] }) });
  expect(situacaoAgora({ tipo: 'u', u: st.S.units.X[0], eq: 'X' })).toMatchObject({ cor: 'bad', txt: 'Ocorrência aberta', onde: 'Em BO' });
  mini({ S: U({ mt: [{ eq: 'X', unit: 'NM1', st: 'Entrada' }] }) });
  expect(situacaoAgora({ tipo: 'u', u: st.S.units.X[0], eq: 'X' })).toMatchObject({ cor: 'bad', onde: 'Em manutenção' });
  const s = U(); s.units.X[0].st = 'quar'; mini({ S: s });
  expect(situacaoAgora({ tipo: 'u', u: st.S.units.X[0], eq: 'X' })).toMatchObject({ cor: 'bad', onde: 'Aguardando conferência' });
  mini({ S: U({ ex: [{ id: 'e2', rm: '200', job: 'K', sp: '2026-12-10', rp: '2026-12-12', phase: 'SEPARACAO', items: [it({ unit: 'NM1' })] }] }) });
  expect(situacaoAgora({ tipo: 'u', u: st.S.units.X[0], eq: 'X' }).onde).toBe('Na RM 200');
  mini({ S: U({ ex: [{ id: 'e3', rm: '300', job: 'K', sp: '2026-12-08', rp: '2026-12-12', phase: 'SEPARACAO', items: [it()] }] }) });
  expect(situacaoAgora({ tipo: 'e', eq: 'X' }).onde).toBe('No depósito: 9 · Em RM: 1');
});

const resRow = (s, rm, c, d) => [s, rm, 'J', 'V', 'X', 1, c, d];

test('ficha da unidade: reservas, orçamentos', () => {
  mini({
    res: [resRow('RESERVADO', '1', '2026-12-20', '2026-12-22'), resRow('PRÉ-RESERVA', '2', '2026-12-25', '2026-12-26'), resRow('CANCELADO', '3', '2026-12-25', '2026-12-26'), resRow('RESERVADO', '4', '2026-11-01', '2026-11-03')],
    S: U({
      ex: [{ id: 'e9', rm: '90', job: 'Z', sp: '2026-03-01', rp: '2026-03-05', phase: 'ENCERRADA', items: [it({ unit: 'NM1' })] }],
      orc: [{ id: 1, num: 5, rev: 0, cli: 'C', job: 'J', ini: '2026-12-20', fim: '2026-12-21', items: [{ q: 2, d: 'X' }], ts: 1 },
        { id: 2, num: 6, cli: 'C', items: [{ q: 1, d: 'X ' }] }, { id: 3, num: 7, cli: 'C', items: [{ q: 1, d: 'x' }] }],
    }),
  });
  const f = ficha({ tipo: 'u', u: st.S.units.X[0], eq: 'X' }, ALL);
  expect(f.topo.onde).toBe('No depósito');
  expect(cart(f, 'res+').n).toBe(2);
  expect(cart(f, 'res+').itens[0].s).toContain('do modelo');
  expect(cart(f, 'res-').n).toBe(1);
  expect(cart(f, 'orc').n).toBe(1);
  expect(cart(f, 'mt')).toMatchObject({ n: 0, ultimo: 'Nada registrado', cor: 'n' });
});

test('ficha da unidade: manutenção, BO, itinerário, indicadores', () => {
  mini({
    S: U({
      mt: [{ eq: 'X', unit: 'NM1', st: 'Concluído', ent: '2026-01-01', d_fim: '2026-01-11', serv: 'Troca', lib: 'Ana' },
        { eq: 'X', unit: 'NM1', st: 'Em reparo', ent: '2026-12-01' }, { eq: 'X', unit: 'NM2', st: 'Em reparo', ent: '2026-12-05' }],
      bo: [{ id: 'B1', eq: 'X', unit: 'NM1', st: 'Aberto', desc: 'queimou', ts: 5 }],
      ex: [{ id: 'e9', rm: '90', job: 'Z', sp: '2026-03-01', rp: '2026-03-10', phase: 'ENCERRADA', ret_by: 'Rui', dev_by: 'Teo', it: { local: 'Estúdio' }, items: [it({ unit: 'NM1' })] },
        { id: 'e8', rm: '91', job: 'W', sp: '2025-03-01', rp: '2025-03-10', phase: 'ENCERRADA', items: [it({ unit: 'NM1' })] }],
    }),
  });
  const f = ficha({ tipo: 'u', u: st.S.units.X[0], eq: 'X' }, ALL);
  expect(cart(f, 'mt')).toMatchObject({ n: 2, cor: 'wr' });
  expect(cart(f, 'mt').ultimo).toBe(cart(f, 'mt').itens[0].t);
  expect(cart(f, 'mt').itens[0].t).toContain('2026-12-01');
  expect(cart(f, 'bo')).toMatchObject({ n: 1, cor: 'bad' });
  const itn = cart(f, 'it');
  expect(itn.n).toBe(2);
  expect(itn.itens[0].t).toBe('RM 90 · Z');
  expect(itn.itens[0].s).toBe('Saída 2026-03-01 · Retorno 2026-03-10 · Estúdio');
  expect(itn.itens[0].d).toContain('Rui'); expect(itn.itens[0].d).toContain('Teo');
  const ind = cart(f, 'ind').itens;
  expect(ind[0].s).toBe('1');
  // 10 dias de 1/jan a 9/dez (343 dias): 10/343 = 3%
  expect(ind[1].s).toBe('3%');
  // 10 dias (jan) + 8 dias (1/dez a 9/dez)
  expect(ind[2].s).toBe('18');
});

test('ficha do modelo e filtro de partes', () => {
  mini({
    res: [resRow('RESERVADO', '4', '2026-11-01', '2026-11-03')],
    S: U({ bo: [{ id: 'B1', eq: 'X', unit: 'NM1', st: 'Fechado' }, { id: 'B2', eq: 'X', unit: 'NM2', st: 'Aberto' }],
      mt: [{ eq: 'X', unit: 'NM1', st: 'Concluído', ent: '2026-02-01', d_fim: '2026-02-02' }, { eq: 'X', unit: 'NM2', st: 'Entrada', ent: '2026-02-03' }] }),
  });
  const f = ficha({ tipo: 'e', eq: 'X' }, ALL);
  expect(cart(f, 'res-').n).toBe(1);
  expect(cart(f, 'bo').n).toBe(2);
  expect(cart(f, 'mt').n).toBe(2);
  const g = ficha({ tipo: 'e', eq: 'X' }, new Set(['agora', 'bo']));
  expect(g.cartoes.map(c => c.k)).toEqual(['bo']);
});

test('RM que ainda não saiu não entra em res-, it e indicadores', () => {
  const ex = ph => ({ id: 'e5', rm: '50', job: 'P', sp: '2026-12-01', rp: '2026-12-20', phase: ph, items: [it({ unit: 'NM1' })] });
  for (const ph of ['SEPARACAO', 'CONFERINDO_SAIDA']) {
    mini({ S: U({ ex: [ex(ph)] }) });
    const f = ficha({ tipo: 'u', u: st.S.units.X[0], eq: 'X' }, ALL);
    expect(cart(f, 'res-').n).toBe(0); expect(cart(f, 'it').n).toBe(0);
    expect(cart(f, 'ind').itens[0].s).toBe('0');
  }
  for (const ph of ['EM_CAMPO', 'CONFERINDO_RETORNO', 'ENCERRADA']) {
    mini({ S: U({ ex: [ex(ph)] }) });
    const f = ficha({ tipo: 'u', u: st.S.units.X[0], eq: 'X' }, ALL);
    expect(cart(f, 'res-').n).toBe(1); expect(cart(f, 'it').n).toBe(1);
    expect(cart(f, 'ind').itens[0].s).toBe('1');
  }
  mini({ S: U({ ex: [{ id: 'e6', rm: '60', job: 'P', sp: '2026-12-01', rp: '2026-12-20', phase: 'SEPARACAO', items: [it()] }] }) });
  expect(cart(ficha({ tipo: 'e', eq: 'X' }, ALL), 'it').n).toBe(0);
});

test('situação do modelo depende da quantidade', () => {
  mini({ S: U({ bo: [{ id: 'b1', eq: 'X', unit: 'NM1', st: 'Aberto' }], mt: [{ eq: 'X', unit: 'NM2', st: 'Entrada' }] }) });
  let r = situacaoAgora({ tipo: 'e', eq: 'X' });
  expect(r.cor).toBe('wr');
  expect(r.txt).toContain('livre(s) hoje'); expect(r.txt).toContain('1 em manutenção'); expect(r.txt).toContain('1 em BO');
  expect(r.onde).toMatch(/^No depósito: \d+ · Em RM: 0$/);
  mini({ S: U({ ind: [{ eq: 'X', q: 10 }] }) });
  r = situacaoAgora({ tipo: 'e', eq: 'X' });
  expect(r.cor).toBe('bad'); expect(r.txt).toBe('0 livre(s) hoje');
  mini({ S: U() });
  expect(situacaoAgora({ tipo: 'e', eq: 'X' })).toMatchObject({ cor: 'ok', txt: '10 livre(s) hoje', onde: 'No depósito: 10 · Em RM: 0' });
});

test('manutenção com d_fim no futuro não conta como "voltou"', () => {
  mini({ S: U({ mt: [{ eq: 'X', unit: 'NM1', st: 'Concluído', d_fim: '2026-12-12' }] }) });
  expect(ck(vereditoUnidade('NM1', rmX([it()])), 'mt').ok).toBe('ok');
});

test('modelo: separa no primeiro item ativo com espaço', () => {
  mini({ S: {} });
  const canc = it({ id: 1, qty: 2, cf: { s: { st: 'canc' } } }), cancP = it({ id: 2, qty: 2, cf: { p: { st: 'canc' } } });
  const cheio = it({ id: 3, qty: 2, sep: 2 }), livre = it({ id: 4, qty: 3, sep: 1 });
  let v = vereditoModelo('X', rmX([canc, cancP, cheio, livre]), 1);
  expect(v.tid).toBe(4); expect(v).toMatchObject({ sep: 3, pedido: 5 });
  v = vereditoModelo('X', rmX([canc, cheio]), 1);
  expect(v.tid).toBe(3);
});

test('modelo: a própria RM em S.ex não conta duas vezes', () => {
  const x = rmX([it({ qty: 4, sep: 3 })]);
  mini({ S: { ex: [x] } });
  let v = vereditoModelo('X', x, 7);
  expect(v.livre).toBe(6); expect(v.cor).toBe('ok');
  v = vereditoModelo('X', x, 8);
  expect(v.cor).toBe('bad');
});

test('modelo: BO e manutenção abertos são só informativos', () => {
  mini({ S: { bo: [{ id: 'b1', eq: 'X', st: 'Aberto', qty: 1 }], mt: [{ eq: 'X', st: 'Entrada', qty: 1 }] } });
  const v = vereditoModelo('X', rmX([it({ qty: 1 })]), 1);
  expect(v.cor).toBe('ok');
  expect(v.info).toEqual(['Ocorrência aberta no modelo: 1', 'Em manutenção no modelo: 1']);
  mini({ S: {} });
  expect(vereditoModelo('X', rmX([it({ qty: 1 })]), 1).info).toEqual([]);
});

// ---------- revisão final ----------
test('na saída nunca troca: item com linha da saída (ou sem linha) não é alvo, entra como extra', () => {
  mini({ S: U() });
  const sai = items => rmX(items, { phase: 'CONFERINDO_SAIDA' });
  expect(vereditoUnidade('NM1', sai([it({ id: 6, unit: 'NM2', cf: { s: { st: 'conf' } } })])).acao.tipo).toBe('extra');
  expect(vereditoUnidade('NM1', sai([it({ id: 6, unit: 'NM2', cf: { s: { st: 'obs', o: 'x' } } })])).acao.tipo).toBe('extra');
  expect(vereditoUnidade('NM1', sai([it({ id: 6, unit: 'NM2' })])).acao.tipo).toBe('extra');
  // preencher continua valendo na saída
  expect(vereditoUnidade('NM1', sai([it({ id: 5 })])).acao).toEqual({ tipo: 'preencher', tid: 5 });
});

test('unidade marcada como indisponível é vermelha', () => {
  mini({ S: U({ ind: [{ eq: 'X', q: 1, motivo: 'm', unit: 'NM1', _id: 'i1' }] }) });
  const v = vereditoUnidade('NM1', rmX([it()]));
  expect(ck(v, 'ind')).toEqual({ k: 'ind', ok: 'bad', txt: 'Marcada como indisponível' });
  expect(v.cor).toBe('bad');
  expect(ck(vereditoUnidade('NM2', rmX([it()])), 'ind').ok).toBe('ok');
  expect(situacaoAgora({ tipo: 'u', u: st.S.units.X[0], eq: 'X' })).toMatchObject({ cor: 'bad', txt: 'Marcada como indisponível', onde: 'Indisponível' });
  expect(sem(st.S.units.X[0])[0]).toBe('bad');
  expect(sem(st.S.units.X[1])[0]).toBe('ok');
});

test('outra RM não depende da ordem de S.ex', () => {
  const x = rmX([it({ unit: 'NM1' })]);
  const outra = { id: 'e2', rm: '200', job: 'K', phase: 'CONFERINDO_SAIDA', items: [it({ unit: 'NM1' })] };
  mini({ S: U({ ex: [x, outra] }) });
  let v = vereditoUnidade('NM1', x);
  expect(ck(v, 'outraRM')).toMatchObject({ ok: 'bad', txt: 'Já está na RM 200' });
  expect(outraRMcom('NM1', x)).toBe(outra);
  // a mesma RM por id (cópia), encerrada ou item cancelado não contam
  mini({ S: U({ ex: [{ ...x }, { ...outra, phase: 'ENCERRADA' }, { ...outra, id: 'e3', items: [it({ unit: 'NM1', cf: { s: { st: 'canc' } } })] }, { ...outra, id: 'e4', items: [it({ unit: 'NM1', cf: { p: { st: 'canc' } } })] }] }) });
  v = vereditoUnidade('NM1', x);
  expect(ck(v, 'outraRM').ok).toBe('ok');
  expect(outraRMcom('NM1', x)).toBeUndefined();
});

test('próximas reservas em ordem crescente: o resumo é a próxima', () => {
  mini({ res: [resRow('RESERVADO', '9', '2027-02-01', '2027-02-02'), resRow('RESERVADO', '7', '2026-12-15', '2026-12-16'), resRow('PRÉ-RESERVA', '8', '2027-01-05', '2027-01-06')], S: U() });
  const c = cart(ficha({ tipo: 'e', eq: 'X' }, ALL), 'res+');
  expect(c.itens.map(i => i.t.split(' · ')[0])).toEqual(['RM 7', 'RM 8', 'RM 9']);
  expect(c.ultimo).toBe(c.itens[0].t);
});
