// Regras do BO (triagem, frentes, fechamento, estoque) — app/src/domain/bo.js
import { test, expect, describe } from 'vitest';
import { bloqueado, foraDeUso, statusFrente, ativa, faseBO, podeFechar, analiseRM, TIPOS, SETOR_PADRAO } from '../../app/src/domain/bo.js';

const B = (o = {}) => ({ id: 'BO-1', eq: 'Cam', qty: 1, st: 'Aberto', hist: [], ...o });
const M = (o = {}) => ({ eq: 'Cam', qty: 1, st: 'Entrada', ...o });

describe('estoque', () => {
  test('bloqueado: aberto, não liberado, não lembrete', () => {
    expect(bloqueado(B())).toBe(true);
    expect(bloqueado(B({ lib: 1 }))).toBe(false);
    expect(bloqueado(B({ st: 'Fechado' }))).toBe(false);
    expect(bloqueado(B({ rem: true }))).toBe(false);
  });

  test('foraDeUso soma BOs bloqueados e manutenções soltas', () => {
    expect(foraDeUso({ bo: [B()], mt: [] }, 'Cam')).toBe(1);
    expect(foraDeUso({ bo: [B({ lib: 1 })], mt: [] }, 'Cam')).toBe(0);
    expect(foraDeUso({ bo: [B({ st: 'Fechado' })], mt: [] }, 'Cam')).toBe(0);
    expect(foraDeUso({ bo: [B({ rem: true })], mt: [] }, 'Cam')).toBe(0);
    expect(foraDeUso({ bo: [B({ qty: 2 })], mt: [M({ bo: 'BO-1', st: 'Em reparo' })] }, 'Cam')).toBe(2);
    expect(foraDeUso({ bo: [B()], mt: [M(), M({ st: 'Concluído' }), M({ eq: 'Outro' })] }, 'Cam')).toBe(2);
    expect(foraDeUso({ bo: [B({ lib: 1 })], mt: [M({ bo: 'BO-1' })] }, 'Cam')).toBe(1);
    expect(foraDeUso({ bo: [B({ eq: 'Outro' })], mt: [] }, 'Cam')).toBe(0);
  });

  test('BO e manutenção de RM já contada como alugada no período não contam de novo', () => {
    const S = { bo: [B({ rm: '8001' })], mt: [M({ rm: '8001' }), M({ rm: '9000' })] };
    expect(foraDeUso(S, 'Cam')).toBe(3);
    expect(foraDeUso(S, 'Cam', new Set(['8001']))).toBe(1);
  });
});

describe('frentes', () => {
  const S = { mt: [{ _id: 'm1', st: 'Entrada' }], po: [{ _id: 'p1', st: 'Solicitado' }] };
  const F = (o = {}) => ({ _id: 'f', tipo: 'Garantia', setor: 'Compras', st: 'Aberta', hist: [], ...o });

  test('tipos e setor padrão', () => {
    expect(TIPOS).toEqual(['Manutenção', 'Compras', 'Reposição de peças', 'Análise com fornecedor', 'Garantia', 'Cobrar do cliente', 'Outra']);
    expect(SETOR_PADRAO).toEqual({ 'Manutenção': 'Manutenção', 'Compras': 'Compras', 'Reposição de peças': 'Estoque', 'Análise com fornecedor': 'Compras',
      'Garantia': 'Compras', 'Cobrar do cliente': 'Financeiro', 'Outra': 'Gestão' });
  });

  test('statusFrente segue manutenção e pedido', () => {
    const st = (mt, po, o = {}) => statusFrente(F({ mt: mt && 'm1', po: po && 'p1', ...o }), { mt: mt ? [{ _id: 'm1', st: mt }] : [], po: po ? [{ _id: 'p1', st: po }] : [] });
    expect(st('Entrada')).toBe('Aberta');
    expect(st('Em reparo')).toBe('Em andamento');
    expect(st('Aguardando peça')).toBe('Em andamento');
    expect(st('Concluído')).toBe('Concluída');
    expect(st(null, 'Solicitado')).toBe('Aberta');
    expect(st(null, 'Comprado')).toBe('Em andamento');
    expect(st(null, 'Recusado')).toBe('Pedido recusado');
    expect(st(null, 'Recebido')).toBe('Concluída');
    expect(st('Concluído', null, { st: 'Cancelada' })).toBe('Cancelada');
    expect(statusFrente(F({ st: 'Em andamento' }), S)).toBe('Em andamento');
    expect(statusFrente(F({ mt: 'sumiu', st: 'Aberta' }), S)).toBe('Aberta');
  });

  test('ativa', () => {
    expect(ativa(F(), S)).toBe(true);
    expect(ativa(F({ st: 'Concluída' }), S)).toBe(false);
    expect(ativa(F({ st: 'Cancelada' }), S)).toBe(false);
    expect(ativa(F({ po: 'p1' }), { po: [{ _id: 'p1', st: 'Recusado' }] })).toBe(true);
  });

  test('faseBO', () => {
    expect(faseBO(B(), S)).toBe('Em triagem');
    expect(faseBO(B({ fr: [F()] }), S)).toBe('Em andamento');
    expect(faseBO(B({ fr: [F({ st: 'Concluída' }), F({ st: 'Cancelada' })] }), S)).toBe('Pronto para fechar');
    expect(faseBO(B({ fr: [F({ st: 'Cancelada' })] }), S)).toBe('Pronto para fechar');
    expect(faseBO(B({ st: 'Fechado', fr: [F()] }), S)).toBe('Fechado');
  });

  test('podeFechar', () => {
    expect(podeFechar(B({ fr: [F()] }), S)).toEqual({ ok: false, motivo: false, texto: 'Há frentes em aberto' });
    expect(podeFechar(B({ fr: [F({ po: 'p1' })] }), { po: [{ _id: 'p1', st: 'Recusado' }] }).ok).toBe(false);
    expect(podeFechar(B(), S)).toEqual({ ok: true, motivo: true, texto: '' });
    expect(podeFechar(B({ fr: [F({ st: 'Cancelada' })] }), S)).toEqual({ ok: true, motivo: true, texto: '' });
    expect(podeFechar(B({ fr: [F({ st: 'Concluída' }), F({ st: 'Cancelada' })] }), S)).toEqual({ ok: true, motivo: false, texto: '' });
  });
});

describe('análise da RM', () => {
  const kitOf = n => (n == 'Cam' ? [['Bateria', 2]] : null);
  const x = { id: 'EXP-1', rm: '6604', job: 'Filme', cli: 'Ana', sp: '2026-12-10', rp: '2026-12-12', it: { veic: 'Van' }, ret_by: 'João', ret_doc: '123', dev_by: 'Pedro',
    items: [
      { id: 7, eq: 'Cam', qty: 1, unit: 'NM1', cf: { p: { st: 'conf', by: 'Rui', ts: 1 }, s: { st: 'conf', by: 'Lia', ts: 2 }, r: { st: 'canc', m: 'Manutenção', o: 'tela trincada', by: 'Rui', ts: 3 } },
        ac: { 0: { r: { st: 'qtd', q0: 2, q: 1, m: 'Faltando', by: 'Rui', ts: 4 } } } },
      { id: 8, eq: 'Cabo', qty: 3 },
    ],
    rets: [{ id: 'R1', ts: 5, trouxe: 'Pedro', recebeu: 'Rui', early: true, final: true, lines: [] }] };
  const P = [{ ex: 'EXP-1', item: 7, kind: 'retorno', d: 'url-r', ts: 6 }, { ex: 'EXP-1', item: 8, kind: 'saida', d: 'url-x', ts: 1 }, { ex: 'EXP-2', item: 7, kind: 'saida', d: 'y', ts: 1 }];
  const resumo = ({ rm }) => ['RM ' + rm + ': 1 BO'];

  test('BO sem RM', () => {
    expect(analiseRM(B({ rm: '' }), { ex: [x], P, kitOf, resumo })).toEqual({ semRM: true });
    expect(analiseRM(B({ rm: '9999' }), { ex: [x], P, kitOf, resumo })).toEqual({ semRM: true });
  });

  test('BO ligado à expedição traz liberação, retornos, linhas e fotos do item', () => {
    const a = analiseRM(B({ eq: 'Cam', rm: '6604', exid: 'EXP-1', unit: 'NM1' }), { ex: [x], P, kitOf, resumo });
    expect(a).toMatchObject({ rm: '6604', job: 'Filme', cli: 'Ana', sp: '2026-12-10', rp: '2026-12-12', it: { veic: 'Van' },
      liberou: { nome: 'João', doc: '123', conferiu: 'Lia', em: 2 }, devolveu: 'Pedro',
      retornos: [{ trouxe: 'Pedro', recebeu: 'Rui', ts: 5, early: true, final: true }], resumo: ['RM 6604: 1 BO'] });
    expect(a.linhas).toEqual([
      { fase: 'p', nome: 'Cam', st: 'conf', m: '', q: null, q0: null, o: '', by: 'Rui', ts: 1 },
      { fase: 's', nome: 'Cam', st: 'conf', m: '', q: null, q0: null, o: '', by: 'Lia', ts: 2 },
      { fase: 'r', nome: 'Cam', st: 'canc', m: 'Manutenção', q: null, q0: null, o: 'tela trincada', by: 'Rui', ts: 3 },
      { fase: 'r', nome: 'Bateria', st: 'qtd', m: 'Faltando', q: 1, q0: 2, o: '', by: 'Rui', ts: 4 },
    ]);
    expect(a.fotos.map(f => f.d)).toEqual(['url-r']);
  });

  test('sem exid, acha a expedição pela RM', () => {
    expect(analiseRM(B({ eq: 'Cabo', rm: '6604' }), { ex: [x], P, kitOf, resumo }).fotos.map(f => f.d)).toEqual(['url-x']);
  });
});
