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
  it('vazio', () => { expect(lerPedido(' \n')).toEqual({ cab: {}, itens: [], duvidas: [], conversa: [], datas: { a: '', b: '', txt: '' } }); });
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

// Pedido por e-mail salvo em PDF, a forma mais usada pelos clientes (nomes fictícios; formato do e-mail real de 2026-12-16)
const EMAIL = `Gmail - [URGENTE] COTAÇÃO - Aluguel de Equipamento - Filme... https://mail.google.com/mail/u/0/?ik=abc&view=pt&search=...
fulana exemplo <contato@exemplo.com>
[URGENTE] COTAÇÃO - Aluguel de Equipamento - Filme Exemplo Verão -
18/12 - Eventos - XX
Beltrano de Tal <beltrano@exemplo.com> 16 de dezembro de 2026 às 15:36
Prezados, boa tarde!
Favor orçar e nos retornar até dia 17/12, às 12hs.
Considerar o Prazo Padrão de Pagamentos, cujos detalhes seguem em anexo.
 PROJETO : FILME EXEMPLO VERÃO
 PERÍODO: 18/12
 HORÁRIO ESTIMADO DE JORNADA:
o 10h às 21h
ESCOPO:
(CI DE ILUMINAÇÃO)
1x Veículo para transporte de material
2x EVOKE 2400b (ou equivalente)
1x KIT ASTERA TITAN 8 LÂMPADAS
1x KIT APUTURE MC PRO (2 LUZES)
1x SIDUS ONE + TABLET
4x ECOFLOW DELTA PRO 3.6 Kwh (ou equivalente)
EQUIPE:
1x LIDER DE ILUMINAÇÃO
3x ASSISTENTES DE ILUMINAÇÃO
Aguardo retorno!
Atenciosamente,
1 of 2 16/12/2026, 17:21
Gmail - [URGENTE] COTAÇÃO - Aluguel de Equipamento - Filme... https://mail.google.com/mail/u/0/?ik=abc&view=pt&search=...
******************** Este e-mail e seus anexos são para uso exclusivo do
destinatário e podem conter informações confidenciais e/ou legalmente privilegiadas. Não podem ser parcial ou
in error, please immediately delete it and notify the sender by return e-mail. ******************************
***********************************
Prazo e Fluxo de Pagamentos.pdf
660K
2 of 2 16/12/2026, 17:21`;

describe('pedido por e-mail', () => {
  const r = lerPedido(EMAIL, { hoje: '2026-12-16' });
  it('só os itens do pedido, sem rodapé de página e sem pendência de conversa', () => {
    expect(r.itens.map(i => [i.q, i.d])).toEqual([[1, 'Veículo para transporte de material'], [2, 'EVOKE 2400b'], [1, 'KIT ASTERA TITAN 8 LÂMPADAS'],
      [1, 'KIT APUTURE MC PRO (2 LUZES)'], [1, 'SIDUS ONE + TABLET'], [4, 'ECOFLOW DELTA PRO 3.6 Kwh'], [1, 'LIDER DE ILUMINAÇÃO'], [3, 'ASSISTENTES DE ILUMINAÇÃO']]);
    expect(r.duvidas).toEqual([]);
  });
  it('guarda o que aceita equivalente', () => { expect(r.itens.filter(i => i.equiv).map(i => i.d)).toEqual(['EVOKE 2400b', 'ECOFLOW DELTA PRO 3.6 Kwh']); });
  it('equipe e veículo são serviço, não equipamento', () => { expect(r.itens.filter(i => i.serv).map(i => i.q)).toEqual([1, 1, 3]); });
  it('projeto vira o job e o período vira as datas', () => {
    expect(r.cab).toEqual({ job: 'FILME EXEMPLO VERÃO' });
    expect(r.datas).toEqual({ a: '2026-12-18', b: '2026-12-18', txt: 'PERÍODO: 18/12' });
  });
  it('nada some: a conversa fica guardada à parte', () => {
    expect(r.conversa).toContain('Favor orçar e nos retornar até dia 17/12, às 12hs.');
    expect(r.conversa).toContain('Prazo e Fluxo de Pagamentos.pdf');
  });
  it('seção pelo título com dois pontos', () => { expect(r.itens.at(-1).sec).toBe('EQUIPE'); });
  it.each(['Precisamos também de um Skypanel S60', 'PS: incluir mais um tripé', 'Favor incluir Skypanel S60', 'Bom dia, preciso de 2 Skypanel', 'Skypanel S60:'])('frase que pode ser pedido continua pendente: %s', t => {
    for (const antes of ['', 'Atenciosamente,\n']) expect(lerPedido(antes + t).duvidas.map(d => d.txt)).toEqual([t]);
  });
  it('item depois da assinatura (e-mail encaminhado) é lido', () => { expect(lerPedido('Atenciosamente,\nAna Modelo\n2x Skypanel S60').itens.length).toBe(1); });
  it.each([
    ['PERÍODO: 18/12 a 20/12', '2026-12-18', '2026-12-20'], ['Período: 18 a 20/12', '2026-12-18', '2026-12-20'], ['Período: 30/12 até 02/01', '2026-12-30', '2027-01-02'],
    ['Período: 05/01', '2027-01-05', '2027-01-05'], ['Período: 18/12/2026 a 20/12/2026', '2026-12-18', '2026-12-20'], ['Retirada: 17/12\nDevolução: 19/12', '2026-12-17', '2026-12-19'],
    ['Data da locação: 18, 19 e 20/12', '2026-12-18', '2026-12-20'],
  ])('datas: %s', (t, a, b) => { expect(lerPedido(t, { hoje: '2026-12-16' }).datas).toMatchObject({ a, b }); });
  it.each(['Período: a confirmar', 'Período: 31/02'])('data que não dá para ler não é inventada: %s', t => {
    const x = lerPedido(t, { hoje: '2026-12-16' }); expect([x.datas.a, x.datas.b]).toEqual(['', '']); expect(x.conversa).toEqual([t]);
  });
});

describe('sugestões: o equipamento antes dos acessórios dele', () => {
  const EQ = [['BALLAST EVOKE 1200 BICOLOR', 'Sem tipo'], ['CASE FORZA 60C', 'nan'], ['Tecido Seda EVOKE 900 / 1200B / 5000B', 'Sem tipo'], ['NANLUX EVOKE 1200 BICOLOR', 'Focal'], ['NANLUX EVOKE 5000B', 'Focal'], ['NANLITE NANLITE FORZA 60C LED', 'Painel']].map(([n, t]) => ({ n, t }));
  const sug = d => associar(d, { EQ }).sug;
  it('1200b é 1200 bicolor', () => { expect(sug('EVOKE 1200b')[0]).toBe('NANLUX EVOKE 1200 BICOLOR'); });
  it('modelo que não temos sugere só equipamentos parecidos', () => { expect(sug('EVOKE 2400b').sort()).toEqual(['NANLUX EVOKE 1200 BICOLOR', 'NANLUX EVOKE 5000B']); });
  it('acessório pedido pelo nome continua aparecendo', () => { expect(sug('Case da Forza 60C')[0]).toBe('CASE FORZA 60C'); });
});
