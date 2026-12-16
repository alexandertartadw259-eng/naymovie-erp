// Orçamento por arquivo: transforma o texto de um pedido em cabeçalho, itens e linhas não entendidas.
import { nz } from './text.js';

const so = s => nz(s).replace(/[^a-z0-9]+/g, ' ').trim();
const limpa = s => String(s).replace(/\s+/g, ' ').trim();

// Letras de diferença entre dois textos, parando quando passa do máximo
export function letrasTrocadas(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let L = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const N = [i];
    for (let j = 1; j <= b.length; j++) N[j] = Math.min(L[j] + 1, N[j - 1] + 1, L[j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1));
    if (Math.min(...N) > max) return max + 1;
    L = N;
  }
  return L[b.length];
}

const CAMPOS = [['job', 'job'], ['diretor a de fotografia', 'dirFoto'], ['diretor de fotografia', 'dirFoto'], ['diretora de fotografia', 'dirFoto'],
  ['gaffer', 'eletric'], ['chefe maquinista', 'maquin'], ['versao', ''], ['concluida em', ''], ['peso', ''], ['potencia', '']];
function campo(t) {                                              // undefined = não é cabeçalho; campo '' = cabeçalho sem uso
  const m = t.match(/^([^:;]{3,40})[:;]\s*(.*)$/);
  if (!m) return;
  const r = so(m[1]), c = CAMPOS.find(([n]) => letrasTrocadas(r, n) <= (n.length >= 10 ? 2 : n.length >= 6 ? 1 : 0));
  return c && { k: c[1], v: limpa(m[2]).replace(/[^\p{L}\p{N})]+$/u, '') };
}

const UN = '(?:unidades?|unid|und|un|pe[çc]as?|p[çc]s?)\\.?';
const ANTES = new RegExp('^[•*·▪\\-–—]?\\s*(\\d{1,4})\\s*(?:[x×]\\s+|' + UN + '\\s+(?:de\\s+)?|[-–—:=]+\\s*|\\s)(.+)$', 'i');
const DEPOIS = [/^(.+?)\s*\((\d{1,4})\)$/, /^(.+?)\s+[x×]\s*(\d{1,4})$/i, new RegExp('^(.+?)\\s*[-–—:]?\\s+(\\d{1,4})\\s*' + UN + '$', 'i')];
const MEDIDA = /^(?:m|mm|cm|mts?|metros?|kg|w|kw|v|amp[eè]res?)\b/i;
const MES = /^de (?:janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)/i;

// duas quantidades na linha ("2 X e 3 Y", "12 x 12", "1 - 2x X") ou colunas sem título: uma pessoa decide
const OUTRO = /(?:\s(?:e|mais)\s+|[,;]\s+|\+\s*)\d{1,4}\s*(?:x\s*)?[-–—]?\s*\p{L}{2,}/iu;
const ehDuvidosa = (d, vezes, depois) => OUTRO.test(d) || /^\d{1,4}\s*x\s/i.test(d) || (vezes && /^\d+(?:[.,]\d+)?\s*(?:mm|cm|mts?|m)?(?:\s|$)/i.test(d)) || (depois && /\sx\s?\d+\b/i.test(d));

function item(t) {
  let q, d, vezes = false, depois = false;
  if (t.includes('|')) return;
  const par = t.match(/^\((\d{1,4})\)\s*(.+)$/);
  if (par) t = par[1] + ' - ' + par[2];
  const a = t.match(ANTES);
  if (a) { q = +a[1]; d = a[2]; vezes = /^\D*\d+\s*[x×]\s/i.test(t); if (MEDIDA.test(d) || MES.test(d)) return; }
  else for (const re of DEPOIS) { const m = t.match(re); if (m) { q = +m[2]; d = m[1].replace(/\s*[-–—:]$/, ''); depois = true; if (/\s\d+$/.test(d) && (/[x×]\s+\d+$/i.test(t) || q >= 10)) return; break; } }
  d = limpa(d || '');
  if (ehDuvidosa(d, vezes, depois)) return;
  if (q > 0 && /\p{L}/u.test(d) && d.replace(/[^\p{L}\p{N}]/gu, '').length >= 3) return { q, d };
}

export function lerPedido(texto) {
  const r = { cab: {}, itens: [], duvidas: [] };
  let sec = '';
  for (const linha of String(texto || '').split(/\r?\n/)) {
    const t = linha.trim().replace(/^\d{1,3}[.)]\s+(?=\S*\p{L}|\d|\()/u, ''), n = so(t);   // "3) 2x Tripé": o 3 é da lista
    if (!n || (n.length < 3 && !/\d/.test(n))) continue;         // sujeira de 1 ou 2 letras
    if (/lista confeccionada usando|cineequipamentos|saiba como obter o app/.test(nz(t))) continue;
    const s = t.match(/^\w{0,2}[-–—=]{2,}\s*(.+?)\s*[-–—=|][\s\-–—=.|]*$/);
    if (s && !item(s[1])) { sec = /^fim$/i.test(s[1]) ? '' : limpa(s[1]); continue; }
    const c = campo(t);
    if (c) { if (c.k && c.v && !r.cab[c.k]) r.cab[c.k] = c.v; continue; }
    const i = item(t);
    if (i) r.itens.push({ ...i, sec }); else r.duvidas.push({ txt: limpa(t), sec });
  }
  return r;
}

// ---------- associar ao cadastro ----------
export const chaveApelido = so;
const LIGACAO = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'c', 'p', 'e', 'para', 'em', 'a', 'o']);
const palavras = s => so(String(s).replace(/(\p{L})(?=\d)|(\d)(?=\p{L})/gu, '$1$2 ')).split(' ').filter(p => p && !LIGACAO.has(p));
// 1 = igual; 0,7 = abreviação ou uma letra trocada; 0 = nada a ver
function parecida(a, b) {
  if (a == b) return 1;
  if (/\d/.test(a + b)) return 0;                                // número não é "parecido": 60 não é 600
  if (a.length >= 3 && b.startsWith(a) || b.length >= 3 && a.startsWith(b)) return 0.7;
  return a.length >= 5 && letrasTrocadas(a, b, 1) <= 1 ? 0.7 : 0;
}

// cor: 'ok' (certo), 'duv' (uma pessoa confirma entre as sugestões) ou 'nao' (nada parecido no cadastro)
export function associar(d, { EQ, apelidos = [], foto = false }) {
  const k = chaveApelido(d), tem = new Set(EQ.map(e => e.n));
  const ap = apelidos.filter(a => tem.has(a.eq));
  const a = ap.findLast(x => x.chave == k);
  if (a) return { cor: 'ok', eq: a.eq, sug: [] };
  const igual = EQ.filter(e => chaveApelido(e.n) == k);
  if (igual.length == 1) return { cor: 'ok', eq: igual[0].n, sug: [] };
  const sug = igual.map(e => e.n);
  if (foto && k.length >= 8) ap.map(x => ({ eq: x.eq, n: letrasTrocadas(k, x.chave) })).filter(x => x.n <= 2).sort((x, y) => x.n - y.n).forEach(x => sug.push(x.eq));
  const Q = palavras(d), peso = p => /\d/.test(p) ? 2 : Math.min(p.length, 6), total = Q.reduce((s, p) => s + peso(p), 0);
  EQ.map(e => {
    const W = palavras(e.n);
    let pts = 0, letras = false;
    for (const p of Q) { const m = Math.max(0, ...W.map(w => parecida(p, w))); pts += m * peso(p); if (m && /\p{L}{3}/u.test(p)) letras = true; }
    return { n: e.n, r: letras && total ? pts / total : 0, t: W.length };
  }).filter(x => x.r >= 0.5).sort((x, y) => y.r - x.r || x.t - y.t || x.n.localeCompare(y.n, 'pt')).slice(0, 3).forEach(x => sug.push(x.n));
  const S = [...new Set(sug)].slice(0, 3);
  return { cor: S.length ? 'duv' : 'nao', eq: '', sug: S };
}
