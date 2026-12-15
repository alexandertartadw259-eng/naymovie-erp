// Orçamento por arquivo: transforma arquivos (planilha, Word, PDF, foto, texto) em texto, uma linha por item.
// Tudo acontece no aparelho: nada é enviado. As bibliotecas pesadas só baixam quando o tipo precisa delas.
const MB = 1048576, MAX = 20 * MB, MAX_ARQ = 10, MAX_PAG = 20, LADO = 2400;
export class ErroLeitura extends Error {}

const ascii = (b, de, n) => String.fromCharCode(...b.subarray(de, de + n));
function contem(b, txt) {
  const c = [...txt].map(x => x.charCodeAt(0));
  for (let i = b.indexOf(c[0]); i >= 0; i = b.indexOf(c[0], i + 1)) if (c.every((x, j) => b[i + j] === x)) return true;
  return false;
}
// O conteúdo decide; o nome só desempata (.csv e o Excel antigo)
export function tipoArquivo(b, nome = '') {
  const n = nome.toLowerCase();
  if (!b.length) return '';
  if (ascii(b, 0, 4) === '%PDF') return 'pdf';
  if ((b[0] === 0xFF && b[1] === 0xD8) || ascii(b, 1, 3) === 'PNG' || (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP')) return 'imagem';
  if (ascii(b, 0, 2) === 'PK') return contem(b, 'word/document.xml') ? 'docx' : contem(b, 'xl/workbook') || contem(b, 'opendocument.spreadsheet') ? 'planilha' : '';
  if (b[0] === 0xD0 && b[1] === 0xCF) return n.endsWith('.xls') ? 'planilha' : '';
  if (b.subarray(0, 2000).includes(0)) return '';
  return /\.(csv|tsv)$/.test(n) ? 'planilha' : 'texto';
}

export function textoDe(b) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}

const COL_Q = /^(qtde?s?|quant\p{L}*|qt|q)(?!\p{L})/iu, COL_M = /^(modelo|marca|vers[ãa]o|tamanho|medidas?|complemento)(?!\p{L})/iu;
// da mais certa para a menos certa: "Item" muitas vezes é só o número da linha
const COL_D = [/^descri/i, /^(equipamentos?|produtos?|materia(l|is))(?!\p{L})/iu, /^nome(?!\p{L})/iu, /^ite(m|ns)(?!\p{L})/iu];
const cel = v => String(v ?? '').replace(/\s+/g, ' ').trim();
const inteiro = v => { const m = cel(v).match(/^(\d{1,4})(?:[.,]0+)?\s*(?:x|un|und|unid|unidades?|p[çc]s?)?\.?$/i); return m ? +m[1] : 0; };
export function linhasPlanilha(A) {
  let q = -1, d = -1, mais = [];
  const out = [];
  for (const linha of A) {
    const L = (linha || []).map(cel);
    const iq = L.findIndex(c => COL_Q.test(c)), id = COL_D.map(r => L.findIndex((c, i) => i !== iq && r.test(c))).find(i => i >= 0) ?? -1;
    if (iq >= 0 && id >= 0) { q = iq; d = id; mais = L.flatMap((c, i) => i !== d && COL_M.test(c) ? [i] : []); continue; }
    const cheias = L.filter(Boolean);
    if (!cheias.length) continue;
    if (d >= 0 && L[d]) { const n = inteiro(L[q]), nome = [L[d], ...mais.map(i => L[i])].filter(Boolean).join(' '); out.push(n ? n + ' - ' + nome : nome); continue; }
    if (cheias.length === 2) {                                   // sem cabeçalho: um número inteiro e um texto
      const i = cheias.findIndex(inteiro);
      if (i >= 0 && !inteiro(cheias[1 - i])) { out.push(inteiro(cheias[i]) + ' - ' + cheias[1 - i]); continue; }
    }
    out.push(cheias.join(cheias.length > 2 && cheias.filter(inteiro).length > 1 ? ' | ' : ' '));   // dois números: não dá para saber qual é a quantidade
  }
  return out;
}

// Pedaços de texto do PDF → linhas, pela altura na página; espaço onde há vão entre os pedaços
export function linhasPdf(itens) {
  const L = [];
  for (const t of itens) {
    if (!t.str || !t.str.trim()) continue;
    const x = t.transform[4], y = t.transform[5], h = t.height || Math.abs(t.transform[3]) || 10;
    let l = L.find(l => Math.abs(l.y - y) < h * 0.5);
    if (!l) L.push(l = { y, p: [] });
    l.p.push({ x, fim: x + (t.width || 0), h, s: t.str });
  }
  return L.sort((a, b) => b.y - a.y).map(l => l.p.sort((a, b) => a.x - b.x)
    .reduce((s, p, i, P) => s + (i && p.x - P[i - 1].fim > p.h * 0.1 ? ' ' : '') + p.s, '').replace(/\s+/g, ' ').trim());
}

// ---------- um leitor por tipo ----------
async function lerPlanilha(b) {
  const X = await import('xlsx');
  const texto = b[0] !== 0x50 && b[0] !== 0xD0;
  const wb = texto ? X.read(textoDe(b), { type: 'string' }) : X.read(b, { type: 'array' });
  return wb.SheetNames.flatMap(n => linhasPlanilha(X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '' }))).join('\n');
}
async function lerDocx(b) {
  const m = await import('mammoth/mammoth.browser.min.js');
  const { value } = await (m.default || m).convertToHtml({ arrayBuffer: b.slice().buffer }, { convertImage: (m.default || m).images.imgElement(async () => ({ src: '' })) });
  const D = new DOMParser().parseFromString(value, 'text/html');       // documento solto: nada é executado nem mostrado
  const tabelas = [...D.querySelectorAll('table')].flatMap(t => { const A = [...t.rows].map(r => [...r.cells].map(c => c.textContent)); t.remove(); return linhasPlanilha(A); });
  D.querySelectorAll('br').forEach(x => x.replaceWith('\n'));
  return [...[...D.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6')].map(p => { const c = p.cloneNode(true); c.querySelectorAll('ul,ol,p').forEach(x => x.remove()); return c.textContent; }), ...tabelas].join('\n');
}

const url = u => new URL(u, document.baseURI).href;
async function tela(origem, w, h) {
  const k = Math.min(1, LADO / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  if (origem) c.getContext('2d').drawImage(origem, 0, 0, c.width, c.height);
  return c;
}
const png = c => new Promise((ok, er) => c.toBlob(b => b ? ok(b) : er(new ErroLeitura('Não consegui abrir esta imagem.')), 'image/jpeg', 0.9));

// Leitura de imagem (OCR): um só trabalhador para todas as páginas do pedido
function criarOcr(sinal) {
  let w = null;
  const fim = () => { const x = w; w = null; if (x) x.then(y => y.terminate()).catch(() => {}); };
  sinal?.addEventListener('abort', fim);
  return {
    fim,
    async ler(img) {
      if (!w) w = (async () => {
        const [T, wk, core] = await Promise.all([import('tesseract.js'), import('tesseract.js/dist/worker.min.js?url'), import('tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url')]);
        return (T.createWorker || T.default.createWorker)('por', 1, { workerPath: url(wk.default), corePath: url(core.default), langPath: url('ocr'), workerBlobURL: false, cacheMethod: 'none' });
      })();
      return (await (await w).recognize(img)).data.text;
    },
  };
}

async function lerPdf(b, ctx) {
  const [P, wk] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.min.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]);
  P.GlobalWorkerOptions.workerSrc = url(wk.default);
  let doc;
  try { doc = await P.getDocument({ data: b.slice(), isEvalSupported: false }).promise; }
  catch (e) { throw new ErroLeitura(e && e.name === 'PasswordException' ? 'Este PDF tem senha. Peça uma versão sem senha ou cole o texto.' : 'Não consegui abrir este PDF. Ele pode estar danificado.'); }
  try {
    if (doc.numPages > MAX_PAG) throw new ErroLeitura('Este PDF tem ' + doc.numPages + ' páginas. O máximo é ' + MAX_PAG + '.');
    const out = [];
    for (let n = 1; n <= doc.numPages; n++) {
      ctx.parar();
      const pg = await doc.getPage(n), L = linhasPdf((await pg.getTextContent()).items);
      if (L.join('').replace(/[^\p{L}\p{N}]/gu, '').length >= 10) { out.push(...L); continue; }
      const v1 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: Math.min(3, LADO / Math.max(v1.width, v1.height)) });
      const c = await tela(null, v.width, v.height);
      await pg.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: v }).promise;
      out.push(await ctx.foto(c, 'página ' + n));
    }
    return out.join('\n');
  } finally { doc.destroy?.(); }
}

// lerArquivos(files, {aviso, sinal}) → {texto, foto, imagens}. foto = alguma parte veio de imagem (pedir conferência com o papel).
export async function lerArquivos(files, { aviso = () => {}, sinal } = {}) {
  files = [...files];
  if (!files.length) throw new ErroLeitura('Escolha um arquivo.');
  if (files.length > MAX_ARQ) throw new ErroLeitura('Escolha no máximo ' + MAX_ARQ + ' arquivos por vez.');
  const ocr = criarOcr(sinal), r = { texto: '', foto: false, imagens: [] }, partes = [];
  const parar = () => { if (sinal?.aborted) throw new ErroLeitura('Leitura cancelada.'); };
  const foto = async (canvas, qual) => {
    parar(); aviso('Lendo a imagem (' + qual + '). Pode levar até um minuto…');
    const b = await png(canvas);
    r.foto = true; r.imagens.push(URL.createObjectURL(b));
    const lendo = ocr.ler(b);
    // cancelar não espera a leitura terminar
    return sinal ? Promise.race([lendo, new Promise((_, er) => sinal.addEventListener('abort', () => er(new ErroLeitura('Leitura cancelada.')), { once: true }))]) : lendo;
  };
  try {
    for (const f of files) {
      parar(); aviso('Lendo ' + f.name + '…');
      if (!f.size) throw new ErroLeitura('O arquivo "' + f.name + '" está vazio.');
      if (f.size > MAX) throw new ErroLeitura('O arquivo "' + f.name + '" passa de 20 MB.');
      const b = new Uint8Array(await f.arrayBuffer()), tipo = tipoArquivo(b, f.name);
      if (tipo === 'pdf') partes.push(await lerPdf(b, { parar, foto }));
      else if (tipo === 'planilha') partes.push(await lerPlanilha(b));
      else if (tipo === 'docx') partes.push(await lerDocx(b));
      else if (tipo === 'texto') partes.push(textoDe(b));
      else if (tipo === 'imagem') {
        const bmp = await createImageBitmap(f).catch(() => { throw new ErroLeitura('Não consegui abrir a imagem "' + f.name + '".'); });
        partes.push(await foto(await tela(bmp, bmp.width, bmp.height), f.name)); bmp.close();
      } else throw new ErroLeitura('Não sei ler "' + f.name + '". Use PDF, planilha, Word (.docx) ou foto JPG/PNG, ou cole o texto do pedido.');
    }
    parar();
    r.texto = partes.join('\n');
    if (!r.texto.trim()) throw new ErroLeitura('Não encontrei texto neste arquivo. Confira se é o arquivo certo ou cole o texto do pedido.');
    return r;
  } catch (e) {
    r.imagens.forEach(u => URL.revokeObjectURL(u));
    if (e instanceof ErroLeitura) throw e;
    console.warn('[leitor]', e);
    throw new ErroLeitura('Não consegui ler o arquivo. Tente de novo ou cole o texto do pedido.');
  } finally { ocr.fim(); }
}
