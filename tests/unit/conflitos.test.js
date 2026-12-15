import { test, expect, beforeEach, vi } from 'vitest';
import { st, loadCatalog, fix } from '../../app/src/state.js';
import { setToday, td } from '../../app/src/domain/dates.js';
import { conflitos, conflitosDoEquip, TIPOS_CONFLITO, sugerirNome, porEquipamento } from '../../app/src/domain/conflitos.js';

// catálogo: X (10 un), Y (4 un), Z (0 un); res = linhas [s,rm,job,v,eq,q,c,d]
function base({ res = [], ex = [], eq, sres = [] } = {}) {
  loadCatalog({ eq: eq || [{ n: 'X', p: '1', t: 'Painel', q: 10 }, { n: 'Y', p: '2', t: 'Painel', q: 4 }, { n: 'Z', p: '3', t: 'Painel', q: 0 }],
    ppl: [], ex: [], mt: [], res, bo: [], ind: [], spec: {}, chk: {}, kit: {}, canc: [], unm: {} });
  st.S = Object.assign({ ex: [], mt: [], ev: [] }, {});
  fix(st.S);
  st.S.ex = ex; st.S.res = sres;
}
const so = k => conflitos().filter(c => c.k === k);

beforeEach(() => setToday('2026-12-15'));

test('tipos na ordem da tela com o nível da spec', () => {
  expect(TIPOS_CONFLITO.map(t => [t.k, t.nivel])).toEqual([
    ['acima', 'critico'], ['vencida', 'critico'], ['saida', 'atencao'], ['cadastro', 'atencao'],
    ['periodo', 'aviso'], ['pre', 'aviso'], ['duplicada', 'aviso']]);
});

test('acima: duas reservas somando mais que o estoque hoje', () => {
  base({ res: [['RESERVADO', '1', 'A', 'v', 'X', 6, '2026-12-14', '2026-12-16'], ['ALUGADO', '2', 'B', 'v', 'X', 5, '2026-12-10', '2026-12-20']] });
  const L = so('acima');
  expect(L).toHaveLength(1);
  expect(L[0]).toMatchObject({ k: 'acima', nivel: 'critico', eq: 'X' });
  expect(L[0].motivo).toContain('Existem 10, há 11');
});

test('acima: futuro dentro de 120 dias entra, depois não', () => {
  base({ res: [['RESERVADO', '1', 'A', 'v', 'X', 11, '2026-12-20', '2026-12-22']] });
  expect(so('acima')[0].motivo).toContain('20/12');
  base({ res: [['RESERVADO', '1', 'A', 'v', 'X', 11, '2027-05-01', '2027-05-02']] });
  expect(so('acima')).toHaveLength(0);
});

test('acima: cadastro com 0 unidades reservado', () => {
  base({ res: [['RESERVADO', '1', 'A', 'v', 'Z', 1, '2026-12-14', '2026-12-16']] });
  expect(so('acima').map(c => c.eq)).toEqual(['Z']);
});

test('vencida: ALUGADO com devolução passada, uma linha por RM', () => {
  base({ res: [['ALUGADO', '7', 'J', 'v', 'X', 1, '2026-12-01', '2026-12-10'], ['ALUGADO', '7', 'J', 'v', 'Y', 1, '2026-12-01', '2026-12-10'],
    ['ALUGADO', '7', 'J', 'v', 'X', 2, '2026-12-01', '2026-12-10']] });
  const L = so('vencida');
  expect(L).toHaveLength(1);
  expect(L[0]).toMatchObject({ nivel: 'critico', rm: '7', chave: '7|J|2026-12-01|2026-12-10' });
  expect(L[0].motivo).toContain('10/12 (5 dias)');
});

test('vencida: expedição ativa manda', () => {
  const r = ['ALUGADO', '7', 'J', 'v', 'X', 1, '2026-12-01', '2026-12-10'], rkk = '7|J|2026-12-01|2026-12-10';
  base({ res: [r], ex: [{ id: 1, rm: '7', job: 'J', rk: rkk, phase: 'EM_CAMPO', sp: '2026-12-01', rp: '2026-12-20', items: [{ eq: 'X', qty: 1 }] }] });
  expect(so('vencida')).toHaveLength(0);
  base({ res: [r], ex: [{ id: 1, rm: '7', job: 'J', rk: rkk, phase: 'EM_CAMPO', sp: '2026-12-01', rp: '2026-12-10', items: [{ eq: 'X', qty: 1 }] }] });
  expect(so('vencida')).toHaveLength(1);
});

test('saida: RESERVADO com saída passada; DEVOLVIDO e CANCELADO não', () => {
  base({ res: [['RESERVADO', '8', 'K', 'v', 'X', 1, '2026-12-10', '2026-12-20']] });
  expect(so('saida')).toHaveLength(1);
  expect(so('saida')[0].nivel).toBe('atencao');
  base({ res: [['DEVOLVIDO', '8', 'K', 'v', 'X', 1, '2026-12-10', '2026-12-20'], ['CANCELADO', '9', 'K', 'v', 'X', 1, '2026-12-10', '2026-12-20']] });
  expect(conflitos()).toHaveLength(0);
});

test('cadastro: nome fora do cadastro; parceiro não conta', () => {
  base({ res: [['RESERVADO', '3', 'C', 'v', 'NAO EXISTE', 1, '2026-12-20', '2026-12-22']] });
  expect(so('cadastro')).toMatchObject([{ eq: 'NAO EXISTE', rm: '3' }]);
  base({ sres: [{ s: 'RESERVADO', rm: '3', job: 'C', v: 'v', eq: 'NAO EXISTE', q: 1, c: '2026-12-20', d: '2026-12-22', o: 'PARCEIRO', fn: 'F' }] });
  expect(so('cadastro')).toHaveLength(0);
});

test('periodo: data vazia não quebra; período longo', () => {
  base({ res: [['ALUGADO', '4', 'D', 'v', 'X', 1, '2026-12-01', '']] });
  expect(() => conflitos()).not.toThrow();
  expect(so('periodo')).toHaveLength(1);
  base({ res: [['ALUGADO', '4', 'D', 'v', 'X', 1, '2026-01-01', '2026-12-31']] });
  expect(so('periodo')).toHaveLength(1);
});

test('pre: pré-reserva que estoura, sem acima', () => {
  base({ res: [['RESERVADO', '5', 'E', 'v', 'X', 8, '2026-12-14', '2026-12-20'], ['PRÉ-RESERVA', '6', 'F', 'v', 'X', 3, '2026-12-15', '2026-12-16']] });
  expect(so('pre')).toHaveLength(1);
  expect(so('acima')).toHaveLength(0);
});

test('duplicada: mesma linha duas vezes', () => {
  const l = ['RESERVADO', '9', 'G', 'v', 'X', 1, '2026-12-20', '2026-12-22'];
  base({ res: [l, [...l]] });
  expect(so('duplicada')).toHaveLength(1);
});

test('conflitosDoEquip só traz os do modelo', () => {
  base({ res: [['RESERVADO', '1', 'A', 'v', 'Y', 5, '2026-12-15', '2026-12-16'], ['ALUGADO', '7', 'J', 'v', 'X', 1, '2026-12-01', '2026-12-10']] });
  expect(conflitosDoEquip('Y').map(c => c.k)).toEqual(['acima']);
  expect(conflitosDoEquip('X').map(c => c.k)).toEqual(['vencida']);
});

test('desempenho: 700 modelos e 1500 linhas em menos de 300 ms', () => {
  const eq = Array.from({ length: 700 }, (_, i) => ({ n: 'M' + i, p: String(i), t: 'Painel', q: 5 }));
  const res = Array.from({ length: 1500 }, (_, i) => ['RESERVADO', String(i % 400), 'J' + (i % 400), 'v', 'M' + (i % 700), 2,
    '2026-12-' + String(10 + (i % 15)).padStart(2, '0'), '2027-01-' + String(1 + (i % 20)).padStart(2, '0')]);
  base({ eq, res });
  // melhor de 5: mede o código, não o computador ocupado na hora
  const ms = Array.from({ length: 5 }, () => { const t = performance.now(); conflitos(); return performance.now() - t; });
  expect(Math.min(...ms)).toBeLessThan(300);
});

test('sugerirNome acha o nome cadastrado mais próximo', () => {
  base({ eq: [{ n: 'PAINEL GEM 2x1 MX - LED COM BANDOOR', p: '1', t: 'Painel', q: 8 }, { n: 'KINO FLO LED CELEB 200W', p: '2', t: 'Painel', q: 5 }] });
  expect(sugerirNome('PAINEL GEM 2X1')).toBe('PAINEL GEM 2x1 MX - LED COM BANDOOR');
  expect(sugerirNome('zzzz')).toBe('');
});

test('sugerirNome não chuta: potência diferente ou dois candidatos dão vazio', () => {
  base({ eq: [{ n: 'HMI FRESNEL 18.000W ARRI', p: '1', t: 'Refletor', q: 2 }, { n: 'TRILHO PANTHER CURVO', p: '2', t: 'Maq', q: 2 },
    { n: 'PAINEL GEM 2x1 MX', p: '3', t: 'Painel', q: 1 }, { n: 'PAINEL GEM 2x1 RGB', p: '4', t: 'Painel', q: 1 }] });
  expect(sugerirNome('FRESNEL 1.000W ARRI')).toBe('');
  expect(sugerirNome('TRILHO CURVO 45º')).toBe('');
  expect(sugerirNome('PAINEL GEM 2X1')).toBe('');
  expect(sugerirNome('painel gem 2x1 mx')).toBe('PAINEL GEM 2x1 MX');
});

test('porEquipamento junta o conflito da RM em cada modelo dela', () => {
  base({ res: [['ALUGADO', '7', 'J', 'v', 'X', 1, '2026-12-01', '2026-12-10'], ['ALUGADO', '7', 'J', 'v', 'Y', 1, '2026-12-01', '2026-12-10']] });
  const G = porEquipamento(conflitos());
  expect(G.map(g => g.eq)).toEqual(['X', 'Y']);
  expect(G[0].itens.map(c => c.k)).toEqual(['vencida']);
  expect(G[1].itens.map(c => c.k)).toEqual(['vencida']);
});

// ---- achados da revisão final (2026-12-15) ----
const lin = o => ({ rm: '7', job: 'J', v: 'v', eq: 'X', q: 1, o: 'PRÓPRIO', fn: '', c: '2026-12-10', d: '2026-12-12', ...o });
test('duplicada: parceiros diferentes não são repetição', () => {
  base({ sres: [lin({ s: 'ALUGADO', d: '2026-12-20', o: 'PARCEIRO', fn: 'A' }), lin({ s: 'ALUGADO', d: '2026-12-20', o: 'PARCEIRO', fn: 'B' })] });
  expect(so('duplicada')).toHaveLength(0);
});
test('saída: com expedição ainda em separação aponta para ela', () => {
  base({ sres: [lin({ s: 'RESERVADO', d: '2026-12-20' })], ex: [{ id: 'E1', rk: '7|J|2026-12-10|2026-12-20', rm: '7', phase: 'SEPARACAO', sp: '2026-12-10', rp: '2026-12-20', items: [] }] });
  expect(so('saida')).toHaveLength(1);
  expect(so('saida')[0].exId).toBe('E1');
});
test('RM com situações misturadas: a linha ALUGADO vencida aparece mesmo depois de uma pré-reserva', () => {
  base({ sres: [lin({ s: 'PRÉ-RESERVA' }), lin({ s: 'ALUGADO', eq: 'Y' })] });
  expect(so('vencida')).toHaveLength(1);
  expect(so('vencida')[0].eqs).toEqual(['Y']);
});
test('hoje é a data daqui, não a de Londres: às 22h30 ainda é o mesmo dia', () => {
  const tz = process.env.TZ; process.env.TZ = 'America/Sao_Paulo';
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-16T01:30:00Z')); setToday(null);
  try { expect(td()).toBe('2026-12-15'); } finally { vi.useRealTimers(); if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
});
