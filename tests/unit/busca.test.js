// Busca de equipamentos nas listas de escolha (reserva, orçamento…): abreviações e ordem dos resultados.
import { test, expect } from 'vitest';
import { fz, buscar } from '../../app/src/domain/text.js';

const op = (t, p = '', tipo = 'Luz') => ({ t, sub: (p ? 'Patrimônio ' + p + ' · ' : '') + tipo });
const CAT = [
  op('Armação da Chimera SKYPANEL S60-C', '', 'Acessório'), op('Armação do OCTODOME SKYPANEL S60-C', '', 'Acessório'),
  op('Colmeia do Chemera Chimera SKYPANEL S60-C', '', 'Acessório'), op('SKYPANEL S60-C', '7001'), op('SKYPANEL S30-C', '7002'),
  op('SKYPANEL S120-C', '7003'), op('APUTURE LS 600C PRO', '8001'), op('APUTURE LS 600D PRO', '8002'), op('AMARAN F22C LED', '8282'),
  ...Array.from({ length: 120 }, (_, i) => op('APUTURE ACESSÓRIO ' + String(i).padStart(3, '0'), '', 'Acessório')),
];

test('abreviação com letras e números acha o equipamento', () => {
  expect(fz('sky60', 'SKYPANEL S60-C')).toBeGreaterThanOrEqual(0);
  expect(fz('sk60', 'SKYPANEL S60-C')).toBeGreaterThanOrEqual(0);
  expect(fz('s60c', 'SKYPANEL S60-C')).toBeGreaterThanOrEqual(0);
  expect(fz('ls600', 'APUTURE LS 600C PRO')).toBeGreaterThanOrEqual(0);
});

test('continua recusando o que não tem nada a ver', () => {
  expect(fz('xyz', 'APUTURE')).toBe(-1);
  expect(fz('60sky', 'SKYPANEL S60-C')).toBe(-1);            // ordem das letras importa
  expect(fz('cstand', 'Case de Transporte APUTURE STORM 80C - LED COB')).toBe(-1);   // letras soltas espalhadas não contam
  expect(fz('tripe', 'Case de Transporte APUTURE STORM 80C - LED COB')).toBe(-1);
});

test('erro de digitação pequeno continua aceito', () => {
  expect(fz('aputre 600', 'APUTURE LS 600C PRO')).toBeGreaterThanOrEqual(0);
});

test('o equipamento cujo nome começa com a busca vem antes dos acessórios', () => {
  expect(buscar('skypanel60', CAT)[0].t).toBe('SKYPANEL S60-C');
  expect(buscar('sky60', CAT)[0].t).toBe('SKYPANEL S60-C');
  expect(buscar('skypanel', CAT).slice(0, 3).map(o => o.t)).toEqual(['SKYPANEL S30-C', 'SKYPANEL S60-C', 'SKYPANEL S120-C']);
});

test('busca curta mostra muito mais que 8 opções (a lista rola)', () => {
  const L = buscar('aput', CAT);
  expect(L.length).toBe(60);
  expect(L.slice(0, 2).map(o => o.t)).toEqual(['APUTURE LS 600C PRO', 'APUTURE LS 600D PRO']);
});

test('busca pelo patrimônio', () => {
  expect(buscar('8282', CAT)[0].t).toBe('AMARAN F22C LED');
});

test('busca vazia lista em ordem alfabética', () => {
  expect(buscar('', CAT.slice(0, 3)).map(o => o.t)).toEqual(['Armação da Chimera SKYPANEL S60-C', 'Armação do OCTODOME SKYPANEL S60-C', 'Colmeia do Chemera Chimera SKYPANEL S60-C']);
});
