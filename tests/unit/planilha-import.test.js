// Importação da planilha do dono (.xlsx) para o formato DATA (que vira o seed).
import { test, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { lerPlanilha, dataISO } from '../../scripts/import/planilha-para-data.mjs';

function wb(abas) {
  const w = XLSX.utils.book_new();
  for (const [n, linhas] of Object.entries(abas)) XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet(linhas), n);
  return w;
}
const base = () => ({
  EQUIPAMENTOS: [['EQUIPAMENTOS', 'PATRIMÔNIO', 'ESTOQUE TOTAL', 'TIPO'], ['SKYPANEL S60-C ', '145440', 4, 'Luz'], ['PEÇA SOLTA', '', null, null], ['KIT X', '#N/A', 2, null]],
  RESERVAS: [['STATUS', 'RM', 'JOB / CLIENTE', 'VENDEDOR', 'EQUIPAMENTOS', 'ORIGEM', 'FORNECEDOR', 'PATRIMÔNIO / SERIAL', 'QTD. PREVISTA', 'QTD. CONFIRMADA', 'X', 'Y', 'Z', 'W', 'V', 'DATA DE ORÇAMENTO', 'DATA DE CARREGAMENTO', 'DATA DE DEVOLUÇÃO'],
    ['ALUGADO', 6604, 'CASAMENTO ', 'Francine', 'SKYPANEL  S60-C', 'NAYMOVIE RJ', null, '', 3, 2, '', null, null, null, null, 45273, 45274, 46419],
    ['RETIRANDO HOJE', '10718/A', 'Filme', 'Selma', 'KIT X', null, null, '', 1, '', '', null, null, null, null, null, 46000, 46002],
    ['CANCELADO', 7, 'J', 'S', 'SKYPANEL S60-C', null, null, '', 1, '', '', null, null, null, null, null, 46100, 46101],
    ['PRÉ-RESERVA', null, null, null, null], ['ESQUISITO', 8, 'J', 'S', 'KIT X', null, null, '', 1]],
  COMPOSICAO_KITS: [['KIT PRINCIPAL', 'SUB-ITEM', 'QTD PADRÃO'], [null, 'CABO'], ['KIT X', 'CABO AC', 2], ['KIT X', 'CASE', null], ['KIT FANTASMA', 'PEÇA', 1]],
  'BOLETIM DE OCORRENCIA': [['EQUIPAMENTOS', 'QTD. PREVISTA', 'QTD. CONFIRMADA', 'PATRIMÔNIO', 'OBSERVAÇÕES DA ENTRADA', 'OBSERVAÇÕES DO REPARO', 'JOB/CLIENTE', 'RM', 'DATA DE ENTRADA', 'QUEM ENTREGOU?', 'QUEM RECEBEU?', 'DATA DE SAÍDA', 'QUEM LIBEROU?', 'SERVIÇO CONCLUÍDO'],
    ['SKYPANEL S60-C', 1, 1, '1', 'Defeito', 'Aguardando Pçs', null, null, 45814], ['KIT X', 1, 1, '', 'quebrou', null, null, 13146, 46308, null, null, null, null, 'Liberado'], ['KIT X', 2, 1, '', 'ok', null, null, null, 45000, null, null, 45010]],
  ACESSOS: [['EMAIL', 'SENHA_HASH'], ['chefe@x', 'abc']],
});

test('dataISO aceita serial do Excel, dd/mm/aaaa e ISO', () => {
  expect(dataISO(45274)).toBe('2023-12-14');
  expect(dataISO(46337.40696)).toBe('2026-11-11');
  expect(dataISO('05/03/2026')).toBe('2026-03-05');
  expect(dataISO('2026-03-05T10:00')).toBe('2026-03-05');
  expect(dataISO('')).toBe('');
});

test('equipamentos só com estoque; nomes sem espaços sobrando; #N/A vira vazio', () => {
  const { D } = lerPlanilha(wb(base()));
  expect(D.eq).toEqual([{ n: 'SKYPANEL S60-C', p: '145440', t: 'Luz', q: 4 }, { n: 'KIT X', p: '', t: 'nan', q: 2 }]);
});

test('reservas: quantidade confirmada, RETIRANDO HOJE desconta como RESERVADO, cancelada vira demanda, status estranho avisa', () => {
  const { D, avisos } = lerPlanilha(wb(base()));
  expect(D.res).toEqual([
    ['ALUGADO', '6604', 'CASAMENTO', 'Francine', 'SKYPANEL S60-C', 2, '2023-12-14', '2027-02-01'],
    ['RESERVADO', '10718/A', 'Filme', 'Selma', 'KIT X', 1, '2025-12-09', '2025-12-11'],
  ]);
  expect(D.canc).toEqual([['SKYPANEL S60-C', '2026-03-19']]);
  expect(avisos.join(' ')).toMatch(/ESQUISITO/);
});

test('kits: com equipamento de mesmo nome entram; sem nome igual vão para sem vínculo; qtd vazia = 1', () => {
  const { D } = lerPlanilha(wb(base()));
  expect(D.kit).toEqual({ 'KIT X': [['CABO AC', 2], ['CASE', 1]] });
  expect(D.unm).toEqual({ 'KIT FANTASMA': [['PEÇA', 1]] });
});

test('boletim: tudo vira histórico; aberto (sem saída e não liberado) vira manutenção', () => {
  const { D } = lerPlanilha(wb(base()));
  expect(D.bo.length).toBe(3);
  expect(D.mt).toEqual([{ id: 2000, eq: 'SKYPANEL S60-C', qty: 1, obs: 'Defeito', st: 'Aguardando peça', ent: '2025-06-06', rm: '' }]);
});

test('a aba de senhas nunca entra no resultado', () => {
  const { D } = lerPlanilha(wb(base()));
  expect(JSON.stringify(D)).not.toMatch(/chefe@x|SENHA/);
});

test('aba obrigatória faltando dá erro claro', () => {
  const a = base(); delete a.RESERVAS;
  expect(() => lerPlanilha(wb(a))).toThrow(/RESERVAS/);
});
