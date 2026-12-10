import { test, expect } from 'vitest';
import { TIPOS_FICHA, fichaLigada, nomeChave } from '../../app/src/domain/catalog-rules.js';

test('TIPOS_FICHA tem os 8 tipos da Global Constraints', () => {
  expect(TIPOS_FICHA).toEqual(['Focal', 'Painel', 'Tubular', 'Tapete LED', 'Fresnel', 'Maquinas', 'MOVIMENTO', 'Geradores']);
});

test('tipo da lista liga a ficha', () => {
  expect(fichaLigada({ t: 'Focal' })).toBe(true);
});

test('spec com valor não vazio liga a ficha', () => {
  expect(fichaLigada({ t: 'Sem tipo' }, { pot: '300W' })).toBe(true);
});

test('spec só com valores vazios não liga a ficha', () => {
  expect(fichaLigada({ t: 'Sem tipo' }, { pot: '' })).toBe(false);
});

test('spec com espaços e null/undefined não conta como valor', () => {
  expect(fichaLigada({ t: 'Sem tipo' }, { pot: '   ', a: null, b: undefined })).toBe(false);
});

test('ft false desliga mesmo com tipo da lista', () => {
  expect(fichaLigada({ t: 'Focal', ft: false })).toBe(false);
});

test('ft true liga mesmo sem tipo nem spec', () => {
  expect(fichaLigada({ t: 'Sem tipo', ft: true })).toBe(true);
});

test('ft que não é booleano é ignorado', () => {
  expect(fichaLigada({ t: 'Sem tipo', ft: 'não' })).toBe(false);
});

test('nomeChave faz trim, colapsa espaços e põe em minúsculas', () => {
  expect(nomeChave('  Sky  Panel ')).toBe('sky panel');
});
