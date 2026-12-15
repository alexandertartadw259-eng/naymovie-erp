import { test, expect } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { openAs } from './helpers.js';

// Leitura de um arquivo de cada tipo no navegador (spec docs/superpowers/specs/2026-12-15-orcamento-por-arquivo-design.md)
const LINHAS = ['JOB: Filme Exemplo', '---- Garras ----', '2 - Garra Universal', '15 - Saco de Areia', '---- FIM ----'];
async function pdf(linhas, imagem) {
  const d = await PDFDocument.create(), p = d.addPage([595, 842]);
  if (imagem) { const i = await d.embedPng(imagem); p.drawImage(i, { x: 20, y: 400, width: 555, height: 555 * i.height / i.width }); }
  else { const f = await d.embedFont(StandardFonts.Helvetica); linhas.forEach((l, i) => p.drawText(l, { x: 50, y: 780 - i * 22, size: 12, font: f })); }
  return Buffer.from(await d.save());
}
const foto = async page => Buffer.from(await page.evaluate(L => { const c = document.createElement('canvas'); c.width = 1000; c.height = 480; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1000, 480); g.fillStyle = '#111'; g.font = '40px Arial'; L.forEach((t, i) => g.fillText(t, 40, 70 + i * 80)); return c.toDataURL('image/png').split(',')[1]; }, LINHAS), 'base64');
const planilha = (tipo) => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['JOB: Filme Exemplo'], ['Item', 'Qtd'], ['Garra Universal', 2], ['Saco de Areia', 15]]), 'P'); return XLSX.write(wb, { type: 'buffer', bookType: tipo }); };
async function docx() {
  const z = new JSZip(), p = t => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`, c = t => `<w:tc>${p(t)}</w:tc>`;
  z.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  z.file('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  z.file('word/document.xml', `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${p('JOB: Filme Exemplo')}${p('2 - Garra Universal')}<w:tbl><w:tr>${c('Qtd')}${c('Item')}</w:tr><w:tr>${c('15')}${c('Saco de Areia')}</w:tr></w:tbl></w:body></w:document>`);
  return z.generateAsync({ type: 'nodebuffer' });
}
const ler = (page, arqs) => page.evaluate(async A => {
  const { lerArquivos } = await import('/src/ui/leitor.js'), { lerPedido } = await import('/src/domain/pedido.js');
  const F = A.map(a => new File([Uint8Array.from(atob(a.b), c => c.charCodeAt(0))], a.n));
  try { const r = await lerArquivos(F); const p = lerPedido(r.texto); return { foto: r.foto, n: r.imagens.length, job: p.cab.job, itens: p.itens.map(i => i.q + ' ' + i.d) }; } catch (e) { return { erro: e.message }; }
}, arqs.map(([n, b]) => ({ n, b: Buffer.from(b).toString('base64') })));
const CERTO = { foto: false, n: 0, job: 'Filme Exemplo', itens: ['2 Garra Universal', '15 Saco de Areia'] };

test('texto, planilhas, Word e PDF', async ({ page }) => {
  const erros = await openAs(page, 'locacao');
  expect(await ler(page, [['l.txt', LINHAS.join('\r\n')]])).toEqual(CERTO);
  for (const t of ['xlsx', 'xls', 'ods', 'csv']) expect(await ler(page, [['l.' + t, planilha(t)]]), t).toEqual(CERTO);
  expect(await ler(page, [['l.docx', await docx()]])).toEqual(CERTO);
  expect(await ler(page, [['l.pdf', await pdf(LINHAS)]])).toEqual(CERTO);
  expect(erros).toEqual([]);
});
test('foto e PDF escaneado são lidos por imagem, sem sair do site', async ({ page }) => {
  await openAs(page, 'locacao');
  const fora = []; page.on('request', r => { if (!/^(http:\/\/localhost|blob:|data:)/.test(r.url())) fora.push(r.url()); });
  const f = await foto(page);
  const ok = { ...CERTO, foto: true, n: 1 };
  expect(await ler(page, [['f.png', f]])).toEqual(ok);
  expect(await ler(page, [['scan.pdf', await pdf(null, f)]])).toEqual(ok);
  expect(fora).toEqual([]);
});
test('vazio, tipo não aceito e PDF estragado dão mensagem clara', async ({ page }) => {
  await openAs(page, 'locacao');
  expect((await ler(page, [['v.pdf', '']])).erro).toContain('está vazio');
  expect((await ler(page, [['x.zip', Buffer.from([80, 75, 3, 4, 1, 2])]])).erro).toContain('Não sei ler');
  expect((await ler(page, [['r.pdf', '%PDF-1.7 lixo']])).erro).toContain('PDF');
  expect((await ler(page, [['b.txt', '  \n ']])).erro).toContain('Não encontrei texto');
});
