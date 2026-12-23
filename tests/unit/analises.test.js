// Resumo das análises do sistema (conferências da expedição e BOs) que vai no PDF da RM.
import { test, expect } from 'vitest';
import { resumoAnalises } from '../../app/src/domain/analises.js';

const KITS = { Cam: [['Bateria', 2], ['Cabo', 1]] };
const kitOf = n => KITS[n] || null;
const ts = Date.UTC(2026, 11, 5, 17, 30); // 05/12/2026 14:30 em Brasília
const L = (st, x = {}) => ({ st, by: 'Ana', ts, ...x });

test('sem expedição: avisa que a análise ainda não começou', () => {
  expect(resumoAnalises({ rm: '9906', exps: [], bos: [], kitOf })).toEqual([
    'ANÁLISES DO SISTEMA',
    'Expedição ainda não iniciada para esta RM.',
  ]);
});

test('RM vazia não gera resumo', () => {
  expect(resumoAnalises({ rm: '', exps: [{ rm: '', phase: 'SEPARACAO', items: [] }], bos: [], kitOf })).toEqual([]);
});

test('resume cada conferência com situação, contagem, exceções e quem fez', () => {
  const x = {
    rm: '9906', phase: 'CONFERINDO_SAIDA',
    items: [
      { id: 1, eq: 'Cam', qty: 1, cf: { p: L('conf'), s: L('conf', { by: 'Bia' }) }, ac: { 0: { p: L('qtd', { q0: 2, q: 1 }), s: L('qtd', { q0: 2, q: 1, from: 'p' }) }, 1: { p: L('obs', { o: 'cabo curto' }) } } },
      { id: 2, eq: 'Tripé', qty: 2, cf: { p: L('canc', { m: 'Faltante' }), s: L('canc', { m: 'Faltante', from: 'p' }) } },
    ],
  };
  expect(resumoAnalises({ rm: '9906', exps: [x], bos: [], kitOf })).toEqual([
    'ANÁLISES DO SISTEMA',
    'Fase atual: Conferência de saída',
    'CONFERÊNCIA DE SEPARAÇÃO: concluída · 4 de 4 linhas analisadas · por Ana · 05/12 14:30',
    '  - Qtd alterada: Bateria (acessório de Cam) 2 -> 1',
    '  - Observação: Cabo (acessório de Cam): cabo curto',
    '  - Cancelado: Tripé (Faltante)',
    'CONFERÊNCIA DE SAÍDA: em andamento · 3 de 4 linhas analisadas · por Ana, Bia · 05/12 14:30',
    'CONFERÊNCIA DE RETORNO: não iniciada',
    'OCORRÊNCIAS (B.O.): nenhuma',
  ]);
});

test('fase pulada aparece como não realizada; BOs da RM listados', () => {
  const x = { rm: '77', phase: 'ENCERRADA', items: [{ id: 1, eq: 'Luz', qty: 1, cf: { r: L('canc', { m: 'Manutenção' }) } }] };
  const bos = [
    { rm: '77', eq: 'Luz', desc: 'lâmpada queimada', st: 'Aberto' },
    { rm: '77', eq: 'Cabo', desc: '', st: 'Fechado' },
    { rm: '78', eq: 'Outro', st: 'Aberto' },
  ];
  expect(resumoAnalises({ rm: '77', exps: [x], bos, kitOf })).toEqual([
    'ANÁLISES DO SISTEMA',
    'Fase atual: Devolvido',
    'CONFERÊNCIA DE SEPARAÇÃO: não realizada',
    'CONFERÊNCIA DE SAÍDA: não realizada',
    'CONFERÊNCIA DE RETORNO: concluída · 1 de 1 linhas analisadas · por Ana · 05/12 14:30',
    '  - Cancelado: Luz (Manutenção)',
    'OCORRÊNCIAS (B.O.): 2 (1 aberta)',
    '  - Luz: lâmpada queimada · Aberto',
    '  - Cabo · Fechado',
  ]);
});

test('muitas exceções: mostra 5 e resume o resto', () => {
  const items = Array.from({ length: 7 }, (_, i) => ({ id: i, eq: 'E' + i, qty: 1, cf: { p: L('canc', { m: 'Faltante' }) } }));
  const out = resumoAnalises({ rm: '1', exps: [{ rm: '1', phase: 'CONFERINDO_SAIDA', items }], bos: [], kitOf });
  expect(out.filter(l => l.startsWith('  - Cancelado'))).toHaveLength(5);
  expect(out).toContain('  ... e mais 2');
});

test('usa a expedição mais recente quando a RM teve mais de uma', () => {
  const velha = { rm: '5', phase: 'ENCERRADA', items: [] }, nova = { rm: '5', phase: 'SEPARACAO', items: [] };
  expect(resumoAnalises({ rm: 5, exps: [nova, velha], bos: [], kitOf })[1]).toBe('Fase atual: Conferência de separação');
});
