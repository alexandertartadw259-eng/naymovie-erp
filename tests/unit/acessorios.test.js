import { describe, it, expect } from 'vitest';
import { acessorios, TIPOS_AC } from '../../app/src/domain/acessorios.js';

const eq = (n, q, x = {}) => ({ n, q, t: 'Sem tipo', ...x });
const roda = (EQ, kits) => acessorios(EQ, n => kits[n] || null);
const um = (L, n) => L.find(a => a.n == n);

describe('acessórios: quantidade certa = jogo completo de todos que usam', () => {
  it('soma os equipamentos que compartilham o mesmo acessório', () => {
    const a = um(roda([eq('S60', 12), eq('S30', 4), eq('S120', 3), eq('GARRA', 1)], { S60: [['GARRA', 1]], S30: [['GARRA', 1]], S120: [['GARRA', 1]] }), 'GARRA');
    expect(a).toMatchObject({ tem: 1, precisa: 19, falta: 18, sit: 'acertar' });
    expect(a.usos.map(u => [u.eq, u.qtd, u.por, u.total])).toEqual([['S60', 12, 1, 12], ['S30', 4, 1, 4], ['S120', 3, 1, 3]]);
  });
  it('multiplica pela quantidade no kit e junta a peça repetida no mesmo kit', () => {
    const a = um(roda([eq('TITAN', 9), eq('PINO', 16)], { TITAN: [['PINO', 10], ['PINO', 6]] }), 'PINO');
    expect(a.precisa).toBe(144); expect(a.usos).toHaveLength(1); expect(a.usos[0].por).toBe(16);
  });
  it('quantidade suficiente já está certa, sem precisar conferir', () => {
    expect(um(roda([eq('S60', 2), eq('CASE', 5)], { S60: [['CASE', 1]] }), 'CASE')).toMatchObject({ falta: 0, sit: 'ok' });
  });
  it('conferido com menos que o necessário é falta de verdade', () => {
    expect(um(roda([eq('S60', 12), eq('CABO', 10, { ac: { nec: 12 } })], { S60: [['CABO', 1]] }), 'CABO')).toMatchObject({ falta: 2, sit: 'falta' });
  });
  it('se o necessário aumentar depois da conferência, volta para acertar', () => {
    expect(um(roda([eq('S60', 14), eq('CABO', 12, { ac: { nec: 12 } })], { S60: [['CABO', 1]] }), 'CABO').sit).toBe('acertar');
  });
  it('se o necessário diminuir, a conferência continua valendo', () => {
    expect(um(roda([eq('S60', 11), eq('CABO', 10, { ac: { nec: 12 } })], { S60: [['CABO', 1]] }), 'CABO').sit).toBe('falta');
  });
  it('peça que não está em Equipamentos', () => {
    expect(um(roda([eq('S60', 3)], { S60: [['SUMIDA', 2]] }), 'SUMIDA')).toMatchObject({ tem: null, precisa: 6, sit: 'sem' });
  });
  it('equipamento dentro do próprio kit não conta, e peça sem nome é ignorada', () => {
    expect(roda([eq('S60', 3)], { S60: [['S60', 1], ['  ', 2]] })).toEqual([]);
  });
  it('mais faltas primeiro; empate em ordem alfabética', () => {
    const L = roda([eq('S60', 10), eq('B', 1), eq('A', 1), eq('C', 0)], { S60: [['B', 1], ['A', 1], ['C', 1]] });
    expect(L.map(a => a.n)).toEqual(['C', 'A', 'B']);
  });
  it('as situações têm nome para a tela', () => { expect(TIPOS_AC.map(t => t.k)).toEqual(['acertar', 'falta', 'sem', 'ok']); });
});
