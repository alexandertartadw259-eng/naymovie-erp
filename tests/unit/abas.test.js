import { test, expect } from 'vitest';
import { ABAS, abaDoItem, resumoAbas, retirado } from '../../app/src/domain/abas.js';

const P = { st: 'conf' };
const sep = { phase: 'SEPARACAO' };
const sai = { phase: 'CONFERINDO_SAIDA' };

test('ABAS tem as cinco abas na ordem', () => {
  expect(ABAS).toEqual([['sep', 'Separação'], ['sai', 'Conferência de saída'], ['alu', 'Alugado'], ['ret', 'Retorno'], ['dev', 'Devolvido']]);
});

test('item sem marca p em SEPARACAO fica na separação', () => {
  expect(abaDoItem(sep, { eq: 'A', cf: {}, ac: {} }, [])).toBe('sep');
});

test('item com p em todas as linhas vai para a saída', () => {
  expect(abaDoItem(sep, { eq: 'A', cf: { p: P }, ac: {} }, [])).toBe('sai');
  expect(abaDoItem(sep, { eq: 'K', cf: { p: P }, ac: { 0: { p: P }, 1: { p: P } } }, ['a', 'b'])).toBe('sai');
});

test('kit com acessório sem p fica na separação', () => {
  expect(abaDoItem(sep, { eq: 'K', cf: { p: P }, ac: { 0: { p: P } } }, ['a', 'b'])).toBe('sep');
});

test('p cancelado vai para a saída', () => {
  expect(abaDoItem(sep, { eq: 'A', cf: { p: { st: 'canc' } }, ac: {} }, ['a'])).toBe('sai');
});

test('item antigo sem marca p fica na saída', () => {
  expect(abaDoItem(sai, { eq: 'A', cf: {}, ac: {} }, [])).toBe('sai');
});

test('acréscimo (add) em CONFERINDO_SAIDA sem p fica na separação', () => {
  expect(abaDoItem(sai, { eq: 'A', cf: {}, ac: {}, add: { por: 'x', em: 1 } }, [])).toBe('sep');
});

test('retirado fica na separação', () => {
  expect(abaDoItem({ phase: 'EM_CAMPO' }, { eq: 'A', cf: { p: P }, ret: { por: 'x', em: 1 } }, [])).toBe('sep');
});

test('EM_CAMPO é alugado', () => {
  expect(abaDoItem({ phase: 'EM_CAMPO' }, { eq: 'A', cf: {}, ac: {} }, [])).toBe('alu');
});

test('retorno com r vai para devolvido, sem r fica em retorno', () => {
  const x = { phase: 'CONFERINDO_RETORNO' };
  expect(abaDoItem(x, { eq: 'A', cf: { r: P } }, [])).toBe('dev');
  expect(abaDoItem(x, { eq: 'A', cf: {} }, [])).toBe('ret');
  expect(abaDoItem({ phase: 'ENCERRADA' }, { eq: 'A', cf: {} }, [])).toBe('dev');
});

test('resumo conta novos, retirados, saiConf e aguardando', () => {
  const x = {
    phase: 'CONFERINDO_SAIDA',
    pend: [{ eq: 'Z', q: 1 }],
    items: [
      { eq: 'A', cf: { p: P, s: P }, ac: {} },
      { eq: 'B', cf: { p: P }, ac: {} },
      { eq: 'C', cf: {}, ac: {}, add: { por: 'x', em: 1 } },
      { eq: 'D', cf: { p: P }, ac: {}, ret: { por: 'x', em: 1 } },
    ],
  };
  expect(resumoAbas(x, () => null)).toEqual({ sep: 2, sai: 2, saiConf: 1, alu: 0, ret: 0, dev: 0, novos: 1, retirados: 1, aguardando: 1 });
});

test('t.ret numérico (quantidade devolvida no retorno) não é retirado', () => {
  const x = { phase: 'CONFERINDO_RETORNO', items: [{ eq: 'A', qty: 2, ret: 2, cf: { r: P } }, { eq: 'B', qty: 1, ret: 1, cf: {} }] };
  expect(abaDoItem(x, x.items[0], [])).toBe('dev');
  expect(abaDoItem(x, x.items[1], [])).toBe('ret');
  expect(resumoAbas(x, () => null).retirados).toBe(0);
  expect(retirado({ ret: 3 })).toBe(false);
  expect(retirado({ ret: { por: 'x', em: 1 } })).toBe(true);
});

// retorno 2026-12-22: o item só vai para Devolvido com o kit inteiro decidido; antes do prazo, só depois de registrado
test('retorno: kit sem decisão segura o item no Retorno', () => {
  const x = { phase: 'CONFERINDO_RETORNO' };
  expect(abaDoItem(x, { eq: 'K', cf: { r: P }, ac: { 0: { r: P } } }, ['a', 'b'])).toBe('ret');
  expect(abaDoItem(x, { eq: 'K', cf: { r: P }, ac: { 0: { r: P }, 1: { r: P } } }, ['a', 'b'])).toBe('dev');
});

test('retorno: acessório cancelado na saída não conta', () => {
  const x = { phase: 'CONFERINDO_RETORNO' };
  expect(abaDoItem(x, { eq: 'K', cf: { r: P }, ac: { 0: { r: P }, 1: { s: { st: 'canc' } } } }, ['a', 'b'])).toBe('dev');
});

test('retorno: parte ainda com o cliente segura o item no Retorno', () => {
  const x = { phase: 'CONFERINDO_RETORNO' };
  expect(abaDoItem(x, { eq: 'A', cf: { r: { st: 'qtd', q0: 2, q: 1, parc: 'cli' } } }, [])).toBe('ret');
  expect(abaDoItem(x, { eq: 'A', cf: { r: { st: 'qtd', q0: 2, q: 1, parc: 'falta' } } }, [])).toBe('dev');
});

test('retorno antes do prazo: só vai para Devolvido depois de registrado', () => {
  const x = { phase: 'CONFERINDO_RETORNO', rp: '2027-04-12' };
  expect(abaDoItem(x, { eq: 'A', cf: { r: P } }, [], '2027-04-01')).toBe('ret');
  expect(abaDoItem(x, { eq: 'A', cf: { r: { st: 'conf', rd: 'R1' } } }, [], '2027-04-01')).toBe('dev');
  expect(abaDoItem(x, { eq: 'A', cf: { r: P } }, [], '2027-04-12')).toBe('dev');
  expect(resumoAbas({ ...x, items: [{ eq: 'A', cf: { r: P } }] }, () => null, '2027-04-01').ret).toBe(1);
});
