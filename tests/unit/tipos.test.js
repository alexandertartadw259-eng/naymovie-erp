import { test, expect, afterEach } from 'vitest';
import { TIPOS_EQ, TIPOS_PADRAO, definirTipos, novaChave, tipoRepetido, tipoNome, classificar } from '../../app/src/domain/tipos.js';

afterEach(() => definirTipos(null));
const semKit = () => [];

test('definirTipos troca a lista e tipoNome acompanha', () => {
  definirTipos([{ k: 'acessorio', t: 'Acessórios', n: 'Acessório' }, { k: 'u-lentes', t: 'Lentes', n: 'Lentes' }]);
  expect(TIPOS_EQ.map(x => x.k)).toEqual(['acessorio', 'u-lentes']);
  expect(tipoNome('u-lentes')).toBe('Lentes');
  expect(tipoNome('painel')).toBe('');
});
test('definirTipos(null) volta aos padrões', () => {
  definirTipos([{ k: 'acessorio', t: 'Acessórios', n: 'Acessório' }]);
  definirTipos(null);
  expect(TIPOS_EQ).toHaveLength(13);
  expect(TIPOS_PADRAO).toHaveLength(13);
  expect(tipoNome('painel')).toBe('Painel');
});
test('novaChave gera u-lentes e u-lentes-2', () => {
  expect(novaChave('Lentes', [])).toBe('u-lentes');
  expect(novaChave('Lentes', ['u-lentes'])).toBe('u-lentes-2');
  expect(novaChave('Câmeras & Óticas', [])).toBe('u-cameras-oticas');
});
test('tipoRepetido ignora acento e caixa', () => {
  expect(tipoRepetido('paineis')?.k).toBe('painel');
  expect(tipoRepetido('FOCAL')?.k).toBe('focal');
  expect(tipoRepetido('Lentes')).toBeUndefined();
});
test('sugestão de tipo excluído some', () => {
  definirTipos(TIPOS_PADRAO.filter(x => x.k != 'movimento'));
  expect(classificar([{ n: 'DOLLY X', t: 'Sem tipo' }], semKit).get('DOLLY X').tp).toEqual([]);
});
test('tp conferido com chave nova vale', () => {
  definirTipos([...TIPOS_PADRAO, { k: 'u-lentes', t: 'Lentes', n: 'Lentes' }]);
  const x = classificar([{ n: 'ZEISS 50MM', t: 'Lentes', tp: ['u-lentes'] }], semKit).get('ZEISS 50MM');
  expect(x).toMatchObject({ tp: ['u-lentes'], conf: true });
});
