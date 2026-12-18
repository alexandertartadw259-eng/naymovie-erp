import { describe, it, expect } from 'vitest';
import { lerBusca, faixa, faixaTxt, diasDoMes, noPeriodo, combina, destacar } from '../../app/src/domain/buscas.js';
import { tiposPeloNome, classificar, tipoChave, especie, marca } from '../../app/src/domain/tipos.js';

const hoje = '2026-12-18', ler = (q, nomes = []) => lerBusca(q, { hoje, nomes });

describe('ler a busca', () => {
  it.each([
    ['skypanel janeiro', 'skypanel', 'mes', '2027-01-01', null],
    ['novembro', '', 'mes', '2026-11-01', null],
    ['vortex em junho de 2025', 'vortex', 'mes', '2025-06-01', null],
    ['março/26', '', 'mes', '2026-03-01', null],
    ['15 de março', '', 'dia', '2027-03-15', null],
    ['sai amanhã', '', 'dia', '2026-12-19', 'sai'],
    ['o que volta no dia 23/12', 'o que', 'dia', '2026-12-23', 'volta'],
    ['devolução 02/01/2027', '', 'dia', '2027-01-02', 'volta'],
    ['S60 semana que vem', 'S60', 'semana', '2026-12-25', null],
    ['mês que vem', '', 'mes', '2027-01-01', null],
  ])('%s', (q, txt, modo, ref, qd) => expect(ler(q)).toEqual({ txt, per: { modo, ref }, qd }));
  it('o que não é data continua texto', () => {
    for (const q of ['skypanel', '2098', '2098/B', '31/02', '40/13', 'volta', '1/2/3/4', '']) expect(ler(q)).toEqual({ txt: q, per: null, qd: null });
  });
  it('nome de job com mês dentro é nome; o mês sozinho é mês', () => {
    expect(ler('rio de janeiro', ['Doc Rio de Janeiro']).per).toBeNull();
    expect(ler('janeiro', ['Doc Rio de Janeiro']).per).toEqual({ modo: 'mes', ref: '2027-01-01' });
  });
  it('acento decomposto (teclado do Mac) não corta a palavra errada', () => expect(ler('maré amanhã'.normalize('NFD')).txt).toBe('maré'));
});

describe('período', () => {
  it('semana vai de segunda a domingo e cruza o ano', () => {
    expect(faixa({ modo: 'semana', ref: '2027-01-03' })).toEqual(['2026-12-28', '2027-01-03']);
    expect(faixa({ modo: 'mes', ref: '2028-02-10' })).toEqual(['2028-02-01', '2028-02-29']);
    expect(faixaTxt({ modo: 'dia', ref: '2027-01-12' })).toBe('ter, 12/01');
    expect(diasDoMes('2027-01-01')).toHaveLength(35); expect(diasDoMes('2027-01-01')[0]).toBe('2026-12-28');
  });
  it('fora, sai e volta; atrasada ainda está fora', () => {
    const g = { c: '2026-12-10', d: '2026-12-15', s: 'ALUGADO' }, dia = x => [x, x];
    expect(noPeriodo(g, dia('2026-12-12'), 'uso', hoje)).toBe(true); expect(noPeriodo(g, dia('2026-12-12'), 'sai', hoje)).toBe(false);
    expect(noPeriodo(g, dia('2026-12-15'), 'volta', hoje)).toBe(true); expect(noPeriodo(g, dia(hoje), 'uso', hoje)).toBe(true);
    expect(noPeriodo({ ...g, s: 'DEVOLVIDO' }, dia(hoje), 'uso', hoje)).toBe(false); expect(noPeriodo({ ...g, d: '' }, dia('2026-12-10'), 'volta', hoje)).toBe(true);
    expect(noPeriodo({ s: 'RESERVADO' }, dia(hoje), 'uso', hoje)).toBe(false);
  });
});

describe('combinar texto', () => {
  const c = ['2098', 'Clipe Horizonte', 'Bia', 'SKYPANEL S60-C', 'APUTURE LS 600D PRO'];
  it('de verdade, parecido e não', () => {
    for (const q of ['2098', 'horizonte s60', 'sky60', 'ls600', 'bia', '']) expect(combina(q, c)).toBe(2);
    expect(combina('aputre', c)).toBe(1); expect(combina('evoke', c)).toBe(0);
  });
  it('marca o trecho e escapa o resto', () => {
    const esc = s => s.replace(/</g, '&lt;');
    expect(destacar('Maré <b> MARE', 'mare', esc)).toBe('<mark>Maré</mark> &lt;b> <mark>MARE</mark>');
  });
});

describe('tipo pelo nome', () => {
  it.each([
    ['SKYPANEL S60-C', ['painel']], ['APUTURE NOVA P600C', ['painel']], ['APUTURE LS 600D PRO', ['focal']], ['FRESNEL LED L7 ARRI', ['fresnel']],
    ['HMI FRESNEL 18.000W ARRI', ['hmi', 'fresnel']], ['HMI PAR 6.000W/9.000W ARRI - M90', ['hmi']], ['GERADOR HONDA 3KVA', ['energia']], ['DOLLY PANTHER CLASSIC PLUS', ['movimento']],
    ['ASTERA KIT TITAN TUBE 1,20M', ['tubular']], ['KIT ASTERA KIT ASTERA KIT ASTERA NYX', ['lampada']], ['LENTE FRESNEL 2X APUTURE 120/300', ['acessorio']], ['CABO AC SKYPANEL', ['acessorio']],
    ['Godox KNOWLED AM1600R RGB Tapete De luz LED Inflável ( 8 x 8 )', ['tapete']], ['BARNDOOR PARA APUTURE CS15', ['acessorio']], ['COISA QUALQUER', []],
  ])('%s', (n, t) => expect(tiposPeloNome(n)).toEqual(t));
  it('peça de kit é acessório, menos lâmpada avulsa e quem tem kit próprio', () => {
    expect(tiposPeloNome('PINO X', { peca: true })).toEqual(['acessorio']);
    expect(tiposPeloNome('LÂMPADA ASTERA TITAN 1.20 (AVULSA)', { peca: true })).toEqual(['tubular']);
    expect(tiposPeloNome('SKYPANEL S60-C', { peca: true, kit: true })).toEqual(['painel']);
  });
  it('conferido vale mais que o nome; acessório sem tipo não pede conferência; serve em', () => {
    const EQ = [{ n: 'SKYPANEL S60-C', t: 'Movimento' }, { n: 'GARRA X', t: 'Sem tipo' }, { n: 'Chimera SKYPANEL S60-C', t: 'Sem tipo' }, { n: 'COISA', t: 'Focal', tp: ['energia'] }, { n: 'COLMEIA Y', t: 'Focal' }, { n: 'ESTRANHO', t: 'Sem tipo' }];
    const M = classificar(EQ, n => n == 'SKYPANEL S60-C' ? [['GARRA X', 1]] : null);
    expect(EQ.map(e => M.get(e.n).tp[0])).toEqual(['painel', 'acessorio', 'acessorio', 'energia', 'acessorio', undefined]);
    expect(EQ.map(e => M.get(e.n).pend)).toEqual([true, false, false, false, true, true]);
    expect([...M.get('GARRA X').serve]).toEqual(['SKYPANEL S60-C']); expect([...M.get('Chimera SKYPANEL S60-C').serve]).toEqual(['SKYPANEL S60-C']);
  });
  it('nome digitado, espécie e marca', () => {
    expect([tipoChave('painéis'), tipoChave(' Tapete LED'), tipoChave('HMI'), tipoChave('outra')]).toEqual(['painel', 'tapete', 'hmi', '']);
    expect([especie('Colmeia do SOFTBOX X'), especie('Bolsa do SOFTBOX'), especie('Tecido Seda')]).toEqual(['Colmeias e grids', 'Cases e bolsas', 'Softbox e dome']);
    expect([marca('AMARAN 100X'), marca('SKYPANEL S30-C'), marca('MANTA')]).toEqual(['Amaran', 'ARRI', '']);
  });
});
