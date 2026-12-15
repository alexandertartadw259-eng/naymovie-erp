import { describe, it, expect } from 'vitest';
import { tipoArquivo, linhasPlanilha, linhasPdf, textoDe } from '../../app/src/ui/leitor.js';
import { lerPedido } from '../../app/src/domain/pedido.js';
const B = (...p) => new Uint8Array(p.flatMap(x => typeof x == 'string' ? [...x].map(c => c.charCodeAt(0)) : [x]));

describe('tipoArquivo: decide pelo conteúdo', () => {
  it.each([
    ['pdf', B('%PDF-1.7'), 'lista.txt'], ['docx', B('PK', 3, 4, '....word/document.xml'), 'a.zip'], ['planilha', B('PK', 3, 4, '....xl/workbook.xml'), 'a.docx'],
    ['planilha', B('PK', 3, 4, 'mimetypeapplication/vnd.oasis.opendocument.spreadsheet'), 'a.ods'],
    ['planilha', B(0xD0, 0xCF, 0x11, 0xE0), 'velha.xls'], ['', B(0xD0, 0xCF, 0x11, 0xE0), 'velho.doc'],
    ['imagem', B(0xFF, 0xD8, 0xFF), 'foto'], ['imagem', B(0x89, 'PNG'), 'foto.pdf'], ['imagem', B('RIFF', 1, 1, 1, 1, 'WEBP'), 'f'],
    ['texto', B('2 - Sky 60'), 'lista.txt'], ['planilha', B('Qtd;Item'), 'lista.csv'], ['', B(1, 0, 2, 0), 'x.bin'], ['', B('PK', 3, 4, 'outra coisa'), 'x.zip'], ['', B(), 'vazio.txt'],
  ])('%s', (tipo, bytes, nome) => { expect(tipoArquivo(bytes, nome)).toBe(tipo); });
});
it('textoDe lê UTF-8 e o texto antigo do Windows', () => {
  expect(textoDe(new TextEncoder().encode('Tripé'))).toBe('Tripé');
  expect(textoDe(B('Trip', 0xE9))).toBe('Tripé');
});
describe('linhasPlanilha', () => {
  it('acha as colunas em qualquer ordem e ignora as outras', () => {
    const L = linhasPlanilha([['JOB: Filme X'], ['Código', 'Descrição', 'Diária', 'Qtde'], [101, 'Sky 60', 250, 2], [102, 'Saco de Areia', 5, 15], ['', 'Sem quantidade', 5, '']]);
    const r = lerPedido(L.join('\n'));
    expect(r.cab.job).toBe('Filme X');
    expect(r.itens.map(i => [i.q, i.d])).toEqual([[2, 'Sky 60'], [15, 'Saco de Areia']]);
    expect(r.duvidas.map(d => d.txt)).toEqual(['Sem quantidade']);
  });
  it('sem cabeçalho: o número inteiro e o texto da linha', () => { expect(linhasPlanilha([[2, 'Sky 60'], ['Saco de Areia', 15]])).toEqual(['2 - Sky 60', '15 - Saco de Areia']); });
  it('tudo numa coluna só', () => { expect(linhasPlanilha([['2 - Sky 60'], [null]])).toEqual(['2 - Sky 60']); });
  it('quantidade escrita como texto', () => { expect(linhasPlanilha([['Equipamento', 'Quantidade'], ['Sky 60', ' 2 un ']])).toEqual(['2 - Sky 60']); });
});
it('linhasPdf remonta as linhas pela posição', () => {
  const t = (str, x, y, w = 10) => ({ str, transform: [10, 0, 0, 10, x, y], width: w, height: 10 });
  expect(linhasPdf([t('Sky 60', 40, 700, 30), t('2 -', 20, 700.8, 14), t('15 -', 20, 680, 16), t('Saco de', 40, 680, 35), t('Areia', 79, 680, 20), t(' ', 5, 5)])).toEqual(['2 - Sky 60', '15 - Saco de Areia']);
});

describe('planilhas reais', () => {
  it('Qtd. solicitada, número da linha e modelo em coluna separada', () => {
    expect(linhasPlanilha([['Item', 'Descrição', 'Modelo', 'Qtd. solicitada'], [1, 'Skypanel', 'S60-C', 2], [2, 'Saco de Areia', '', 15]])).toEqual(['2 - Skypanel S60-C', '15 - Saco de Areia']);
  });
  it('sem cabeçalho e com dois números: não adivinha', () => {
    const r = lerPedido(linhasPlanilha([[1, 'Skypanel S60', 2]]).join('\n'));
    expect(r.itens).toEqual([]); expect(r.duvidas).toHaveLength(1);
  });
});
