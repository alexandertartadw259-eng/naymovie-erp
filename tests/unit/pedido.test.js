import { describe, it, expect } from 'vitest';
import { lerPedido, associar, chaveApelido } from '../../app/src/domain/pedido.js';

const LIMPO = `JOB: Filme Exemplo
Versão: 3 - Atual
Concluída em: 09/12/2026, 17:37
Diretor(a) de Fotografia: Ana Modelo
Gaffer: Beto
Chefe Maquinista: Caio
Peso: 327,2 kg
Potência: 0 W

---- Tripés ----
2 - Tripé Baby Luva/Pino 2 Est.
4 - Tripé Ferro Pino/Luva 3 Est .
4 - Tripé Century Med.

---- Bandeiras ----
2 - Bandeira Preta 40x60cm
2 - Bandeira Preta 1x0,5m
2 - Bandeira Floppy 1x1m

---- Armação de Alumínio ----
1 - Jogos de tecido c/ armação 1.20x1.20m

---- Pano Branco / Preto ----
1 - Pano Preto 2mx2m
1 - Pano Preto 3mx3m

---- Garras ----
2 - Garra Jacaré
4 - Garra Locall
2 - Garra Isopor Peq.
4 - Garra Universal

---- Acessórios ----
2 - Braço Manfrotto com alavanca
1 - Cabeça de Efeito Gde.
10 - Cabeça de Efeito Peq.
4 - Vareta 1/2m
4 - Vareta 1m
15 - Saco de Areia
1 - Kit Proteção

---- 3Tabelas e Banquetas ----
4 - Três Tabelas

---- Tubo 2" ----
1 - Tubo 2de alumínio 2m
1 - Tubo 2de alumínio 3m

---- Algema 2" ----
2 - Algema Espiga 2

---- FIM ----
Lista confeccionada usando o app Cine PRO.
Saiba como obter o app clicando nesse link https://app.cineequipamentos.com.br`;

// saída real do OCR na foto do dono (2026-12-15)
const OCR = `JOB: Filme Exemplo! Ç
”
)
Vorsão: 3 + Atual Caneca: NAÇNY
Concluída em: 09/12/2026, 17:37 wé . Nn (e
Diretor(a) de Fotografia: Ana Modelo 1 Xb | ss
Gaffor: Beto RSI”,
Ghete Maquinista; Caio
Peso: 327,2 kg
Potência: 0 W
ve== Tripés --..
2- Tripé Baby Luva/Pino 2 Est.
4 - Tripé Ferro Pino/Luva 3 Est .
4 - Tripé Century Med.
—-- Bandeiras ----
2 - Bandeira Preta 40x60cm
2 - Bandeira Preta 1x0,5m
2 - Bandeira Floppy 1xX1m
---- Armação de Alumínio ----
1 - Jogos de tecido c/ armação 1.20x1.20m
---- Pano Branco / Preto ----
1- Pano Preto 2mx2m
1- Pano Preto 3êmx3m
---- Garras ----
2 - Garra Jacaré
4 - Garra Local!
2 - Garra Isopor Peq.
4 - Garra Universal
Ç
-——- Acessórios - |
2 - Braço Manfrotto com alavanca
1- Cabeça de Efeito Gde
10 - Cabeça de Efeito Per
4 - Vareta 1/2
2 k
4 -Vareta Im
ó
e coma d
De SEO le Areiz
1- Kit Proteçê 3
i Í .`;
const um = t => { const r = lerPedido(t); return r.itens.map(i => [i.q, i.d]); };

describe('lerPedido', () => {
  it('lista do Cine PRO: 24 itens, cabeçalho e nenhuma dúvida', () => {
    const r = lerPedido(LIMPO);
    expect(r.cab).toEqual({ job: 'Filme Exemplo', dirFoto: 'Ana Modelo', eletric: 'Beto', maquin: 'Caio' });
    expect(r.itens.length).toBe(24);
    expect(r.duvidas).toEqual([]);
    expect(r.itens[0]).toEqual({ q: 2, d: 'Tripé Baby Luva/Pino 2 Est.', sec: 'Tripés' });
    expect(r.itens.find(i => i.d == 'Saco de Areia')).toEqual({ q: 15, d: 'Saco de Areia', sec: 'Acessórios' });
  });
  it('foto real: 19 itens e a linha ilegível do saco de areia vira dúvida', () => {
    const r = lerPedido(OCR);
    expect(r.itens.length).toBe(19);
    expect(r.itens.every(i => i.q > 0 && i.d.length > 3)).toBe(true);
    expect(r.duvidas.map(d => d.txt)).toContain('De SEO le Areiz');
    expect(r.itens.find(i => i.d == 'Garra Jacaré').sec).toBe('Garras');
    expect(r.cab.dirFoto).toContain('Ana Modelo');
    expect(r.cab.maquin).toBe('Caio');
  });
  it.each([
    ['2 - Sky 60', 2, 'Sky 60'], ['2x Sky 60', 2, 'Sky 60'], ['2 x Sky 60', 2, 'Sky 60'], ['02 un Sky 60', 2, 'Sky 60'],
    ['2 unidades de Sky 60', 2, 'Sky 60'], ['• 2 Sky 60', 2, 'Sky 60'], ['- 2 Sky 60', 2, 'Sky 60'],
    ['Sky 60 (2)', 2, 'Sky 60'], ['Sky 60 x2', 2, 'Sky 60'], ['Sky 60 - 2 un', 2, 'Sky 60'], ['2\tSky 60', 2, 'Sky 60'],
  ])('formato %s', (t, q, d) => { expect(um(t)).toEqual([[q, d]]); });
  it.each(['Pano Preto 3mx3m', '3mx3m Pano Preto', '1/2m Vareta', '40x60cm Bandeira', '1,5m Vareta', 'Aputure 600D', '2" Algema'])('medida não vira quantidade: %s', t => {
    const r = lerPedido(t); expect(r.itens).toEqual([]); expect(r.duvidas.map(d => d.txt)).toEqual([t]);
  });
  it('quantidade zero vira dúvida', () => { expect(lerPedido('0 - Sky 60').itens).toEqual([]); expect(lerPedido('0 - Sky 60').duvidas.length).toBe(1); });
  it('duas listas coladas: lê a segunda depois do FIM', () => { expect(lerPedido(LIMPO + '\n' + LIMPO).itens.length).toBe(48); });
  it('vazio', () => { expect(lerPedido(' \n')).toEqual({ cab: {}, itens: [], duvidas: [] }); });
});

describe('associar', () => {
  const EQ = ['SACO DE AREIA', 'CABEÇA DE EFEITO PEQUENA', 'CABEÇA DE EFEITO GRANDE', 'GARRA APUTURE NOVA P300C', 'SKYPANEL S60-C', 'SKYPANEL S120-C', 'TRIPÉ CENTURY'].map(n => ({ n }));
  const ver = (d, o = {}) => associar(d, { EQ, apelidos: [], ...o });
  it('chave ignora acento, caixa e pontuação', () => { expect(chaveApelido(' Tripé  Ferro Pino/Luva 3 Est .')).toBe('tripe ferro pino luva 3 est'); });
  it('nome igual ao do cadastro: certo', () => { expect(ver('Saco de areia')).toMatchObject({ cor: 'ok', eq: 'SACO DE AREIA' }); });
  it('apelido memorizado: certo; o mais novo vale', () => {
    const apelidos = [{ chave: 'sky 60', eq: 'SKYPANEL S120-C' }, { chave: 'sky 60', eq: 'SKYPANEL S60-C' }];
    expect(ver('Sky 60', { apelidos })).toMatchObject({ cor: 'ok', eq: 'SKYPANEL S60-C' });
  });
  it('apelido de equipamento que saiu do cadastro não vale', () => { expect(ver('zzz', { apelidos: [{ chave: 'zzz', eq: 'SUMIU' }] }).cor).toBe('nao'); });
  it('parecido nunca associa sozinho: sugere até 3, o melhor primeiro', () => {
    const r = ver('Cabeça de Efeito Peq.');
    expect(r.cor).toBe('duv'); expect(r.eq).toBe(''); expect(r.sug[0]).toBe('CABEÇA DE EFEITO PEQUENA'); expect(r.sug.length).toBeLessThanOrEqual(3);
  });
  it('abreviação com número: Sky 120', () => { expect(ver('Sky 120')).toMatchObject({ cor: 'duv' }); expect(ver('Sky 120').sug[0]).toBe('SKYPANEL S120-C'); });
  it('nada parecido: não temos', () => { expect(ver('Kit Proteção')).toEqual({ cor: 'nao', eq: '', sug: [] }); });
  it('só palavra de ligação em comum não sugere', () => { expect(ver('Jogos de tecido').cor).toBe('nao'); });
  it('foto: até 2 letras trocadas do apelido viram dúvida com a sugestão certa', () => {
    const apelidos = [{ chave: 'pano preto grande', eq: 'SACO DE AREIA' }];
    expect(ver('Pano Prelo Grende', { apelidos, foto: true })).toMatchObject({ cor: 'duv', sug: ['SACO DE AREIA'] });
    expect(ver('Pano Prelo Grende', { apelidos }).cor).toBe('nao');
  });
});

describe('achados da revisão: nada some e quantidade duvidosa não passa', () => {
  const duv = t => { const r = lerPedido(t); return [r.itens.map(i => [i.q, i.d]), r.duvidas.map(d => d.txt)]; };
  it('traços no começo sem fechar não viram título', () => {
    expect(duv('-- Skypanel S60')).toEqual([[], ['-- Skypanel S60']]);
    expect(duv('15-- Saco de Areia')).toEqual([[[15, 'Saco de Areia']], []]);
    expect(duv('1-— Tripé')).toEqual([[[1, 'Tripé']], []]);
  });
  it.each(['2 Skypanel S60 e 3 Aputure 600', '2 tripés, 3 bandeiras', '2 tripés + 3 bandeiras', '12 x 12 Butterfly', 'Bandeira 40 x 60', '1 - 2x Skypanel', 'Skypanel x2 e Aputure x3', '1 | Skypanel S60 | 2'])('vira dúvida: %s', t => {
    expect(duv(t)).toEqual([[], [t]]);
  });
  it('lista numerada: o número da lista não é quantidade nem fica no nome', () => {
    expect(duv('1. Skypanel S60')).toEqual([[], ['Skypanel S60']]);
    expect(duv('3) 2x Tripé Century')).toEqual([[[2, 'Tripé Century']], []]);
    expect(duv('(2) Tripé Century')).toEqual([[[2, 'Tripé Century']], []]);
  });
});
