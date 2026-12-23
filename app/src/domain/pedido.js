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
  ['gaffer', 'eletric'], ['chefe maquinista', 'maquin'], ['projeto', 'job'], ['nome do projeto', 'job'], ['filme', 'job'], ['cliente', 'cli'], ['produtora', 'cli'], ['versao', ''], ['concluida em', ''], ['peso', ''], ['potencia', ''],
  // cabeçalho da RM da empresa (modelo 2026-12-23)
  ['dir prod', 'dirProd'], ['dir foto', 'dirFoto'], ['dir cena', 'dirCena'], ['produtor', 'produtor'], ['telefone', 'tel'], ['eletric', 'eletric'], ['maquin', 'maquin'], ['resp res', 'resp']];

// RM no modelo da empresa ("Remessa de Equipamentos em Locação"): número, cabeçalho, lista, Observações e
// "ACOMPANHA OS EQUIPAMENTOS"; o resto (cláusulas, assinaturas, cabeçalho de página) não é pedido
const RM_TITULO = /remessa de equipamentos em loca/i;
const RM_COLUNA = /\s+(?=(?:Produtor|Telefone|Eletric\.?|Maquin\.?|Resp\.? Res\.?|Dir\.? (?:Prod|Foto|Cena)\.?)\s*:)/;
const RM_NUM = /^(\d{3,7})\s*\/\s*([A-Z])$/;
const RM_RUIDO = /^\d{1,2}\/\d{1,2}\/\d{4}$|^\d{1,2}:\d{2}(?::\d{2})?$|^p[áa]g\.?\s*\d+$|\bcep:|\btel:|^equipamentos$|^qtde\.?(?:\s|$)|encontram-se segurados|confirma[çc][ãa]o da loca|sujeito a an[áa]lise|responsabilidade do cliente o seguro|^declaro\b|^\[_*\]|^(?:nome|rg):?$|_{4,}/i;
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

// ---------- pedido por e-mail ----------
const EQUIV = /\s*[([]?\s*(?<!\p{L})ou\s+(?:equivalentes?|equiv\.?|similar(?:es)?|semelhantes?|superior(?:es)?)(?!\p{L})\s*[)\]]?/iu;
// equipe e transporte: não são equipamento do estoque
const SERV = /^(?:lider|assistentes?|auxiliar(?:es)?|gaffers?|eletricistas?|maquinistas?|tecnicos?|operador(?:es)?|motoristas?|best boy|chefes?|veiculos?|van|caminh(?:ao|oes)|fretes?|diarias?)(?: |$)/;
const PAGINA = /^(?:Gmail - |\d{1,3} (?:of|de) \d{1,3}\s+\d{1,2}\/\d{1,2}\/\d{4})|^https?:\/\/\S+$/i;                      // cabeçalho e rodapé da impressão
const REMETENTE = /<[^\s<>]+@[^\s<>]+>.*\d{1,2} de \p{L}+\.? de \d{4}/iu;
const DESPEDIDA = /^(?:atenciosamente|att|atte|cordialmente|abracos?|obrigad[oa]|grat[oa]|sds|saudacoes)(?: |$)|uso exclusivo do|informacoes confidenciais|sole use of/;
const CONVERSA = /^(?:prezad|ola |oi |bom dia|boa tarde|boa noite|tudo bem|aguardo|aguardamos|fico no aguardo|desde ja|(?:por )?favor (?:orcar|cotar|retornar|enviar)|gentileza (?:orcar|cotar|retornar|enviar)|horario)|pagamento|(?:segue|seguem|em) anexo/;
const PEDE = /\b(?:precis|inclu|acrescent|adicion|tambem|falt(?:a|ou)|mais (?:um|uma|\d)|ps |quer(?:o|emos) |necessit)/;
const DATA_HORA = /<?[^\s<>]+@[^\s<>]+>?|https?:\/\/\S+|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{1,2} de \p{L}+\.?(?: de \d{4})?|\d{1,2}(?:h(?:rs?|s|oras?)?\d{0,2}|:\d{2})(?!\p{L})/giu;
// pode ter um pedido no meio da frase: nunca vai sozinha para a conversa
function podeSerPedido(t) { const s = t.replace(DATA_HORA, ' '); return PEDE.test(so(s) + ' ') || /(?<![\p{L}\d])\d{1,4}\s*x?\s+\p{L}/iu.test(s) || /\p{L}\d/u.test(s); }

const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const dia = (a, m, d) => { const x = new Date(Date.UTC(a, m - 1, d)); return x.getUTCMonth() == m - 1 && x.getUTCDate() == d ? x.toISOString().slice(0, 10) : ''; };
// "18 a 20/12", "30/12 até 02/01" → primeira e última data; o que não der para entender fica vazio
function lerDatas(v, hoje) {
  const s = nz(v).replace(/\s+de\s+(\p{L}{3,})\.?(?:\s+de\s+(\d{4}))?/gu, (t, m, a) => { const i = MESES.findIndex(x => x.startsWith(m)); return i < 0 ? t : '/' + (i + 1) + (a ? '/' + a : ''); })
    .replace(/\d{1,2}(?:h\w*|:\d{2})/g, ' ');
  const T = [...s.matchAll(/(\d{1,2})(?:\/(\d{1,2})(?:\/(\d{4}|\d{2}))?)?/g)].map(m => ({ d: +m[1], m: +m[2] || 0, a: m[3] ? +m[3] + (m[3].length == 2 ? 2000 : 0) : 0 }));
  const b = T.at(-1), a = T[0];
  if (!b || !b.m) return ['', ''];
  for (let i = T.length - 2; i >= 0; i--) if (!T[i].m) { T[i].m = T[i + 1].m; T[i].a ||= T[i + 1].a; }
  const ano = +hoje.slice(0, 4), perto = new Date(Date.parse(hoje) - 30 * 864e5).toISOString().slice(0, 10);
  if (!a.a) a.a = b.a ? b.a - (a.m > b.m ? 1 : 0) : dia(ano, a.m, a.d) < perto ? ano + 1 : ano;         // sem ano: a próxima vez que esse dia chega
  if (!b.a) b.a = a.a + (b.m < a.m ? 1 : 0);
  const x = dia(a.a, a.m, a.d), y = dia(b.a, b.m, b.d);
  return x && y && y >= x ? [x, y] : ['', ''];
}
// undefined = não é linha de data; qual: 'ab' período, 'a' retirada, 'b' devolução
function linhaData(t) {
  const m = t.match(/^([^:;]{3,40})[:;]\s*(.+)$/);
  if (!m) return;
  const r = so(m[1]), qual = /^(?:data (?:d[ae] )?)?(?:retirada|carregamento|carrega)$/.test(r) ? 'a' : /^(?:data (?:d[ae] )?)?(?:devolucao|devolve)$/.test(r) ? 'b'
    : /^periodo( |$)|^datas?( d[aeo]s? (?!envio|emissao).+)?$/.test(r) ? 'ab' : '';
  return qual && { qual, v: m[2] };
}

// → cab, itens (equiv: aceita equivalente; serv: equipe ou transporte), duvidas (uma pessoa resolve), conversa (texto do e-mail, só para consulta), datas
export function lerPedido(texto, { hoje = new Date().toISOString().slice(0, 10) } = {}) {
  const r = { cab: {}, itens: [], duvidas: [], conversa: [], datas: { a: '', b: '', txt: '' } };
  const rm = RM_TITULO.test(String(texto || ''));
  if (rm) { r.obs = []; r.acomp = []; }
  // na RM as duas colunas do cabeçalho podem vir na mesma linha ("Cliente: X   Produtor: Y")
  const linhas = String(texto || '').split(/\r?\n/).flatMap(l => rm ? l.split(RM_COLUNA) : [l]), topo = linhas.findIndex(l => REMETENTE.test(l));
  let sec = '', fim = false, ret = '', dev = '';
  let zona = '', vimProd = false, posCli = false;                 // zona da RM: '' | 'obs' | 'acomp' | 'fim'
  for (const [nl, linha] of linhas.entries()) {
    if (rm) {
      const t0 = linha.trim(), cont = posCli; posCli = false;
      if (!t0) continue;
      if (zona == 'fim' || RM_TITULO.test(t0)) { r.conversa.push(limpa(t0)); continue; }
      const mn = t0.match(RM_NUM);
      if (mn) { if (!r.cab.num) { r.cab.num = String(+mn[1]); r.cab.rev = mn[2]; } r.conversa.push(t0); continue; }
      if (/^retirada\s*:/i.test(t0)) { zona = 'fim'; r.conversa.push(limpa(t0)); continue; }
      if (RM_RUIDO.test(t0)) { r.conversa.push(limpa(t0)); continue; }
      if (/^observa[çc][õo]es\s*:?$/i.test(t0)) { zona = 'obs'; sec = ''; continue; }
      if (zona && /^acompanha(?:m)? os equipamentos\s*:?$/i.test(t0)) { zona = 'acomp'; continue; }
      if (cont && /^[A-ZÀ-Ú][A-ZÀ-Ú.&\- ]{1,24}$/.test(t0) && !campo(t0) && r.cab.cli) { r.cab.cli += ' ' + limpa(t0); continue; }   // "LTDA" na linha de baixo
      if (zona == 'acomp' && !linhaData(t0)) { r.acomp.push(limpa(t0)); continue; }
      if (zona == 'obs' && !linhaData(t0)) { r.obs.push(limpa(t0)); continue; }
      const c = zona ? null : campo(t0);
      if (c) {
        let k = c.k;
        if (k == 'produtor') vimProd = true;
        if (k == 'tel') k = vimProd ? 'prodTel' : 'cliTel';
        if (k && c.v && !r.cab[k]) r.cab[k] = c.v;
        if (k == 'cli') posCli = true;
        continue;
      }
    }
    const t = linha.trim().replace(/^[\uE000-\uF8FF•▪●○◦‣]\s*|^o\s+(?=\d)/, '').replace(/^\d{1,3}[.)]\s+(?=\S*\p{L}|\d|\()/u, ''), n = so(t);   // "3) 2x Tripé": o 3 é da lista
    if (!n || (n.length < 3 && !/\d/.test(n))) continue;         // sujeira de 1 ou 2 letras
    if (/lista confeccionada usando|cineequipamentos|saiba como obter o app/.test(nz(t))) continue;
    const s = t.match(/^\w{0,2}[-–—=]{2,}\s*(.+?)\s*[-–—=|][\s\-–—=.|]*$/);
    if (s && !item(s[1])) { sec = /^fim$/i.test(s[1]) ? '' : limpa(s[1]); continue; }
    if (PAGINA.test(t)) { r.conversa.push(limpa(t)); continue; }
    const dt = linhaData(t);
    if (dt) {
      const [a, b] = lerDatas(dt.v, hoje);
      if (!a) { r.conversa.push(limpa(t)); continue; }
      if (dt.qual == 'a') ret = a; else if (dt.qual == 'b') dev = b; else if (!r.datas.a) { r.datas.a = a; r.datas.b = b; if (rm) { r.datas.pa = a; r.datas.pb = b; } }
      r.datas.txt += (r.datas.txt ? ' · ' : '') + limpa(t);
      continue;
    }
    const c = campo(t);
    if (c) { if (c.k && c.v && !r.cab[c.k]) r.cab[c.k] = c.v; continue; }
    const te = t.replace(EQUIV, ' ').trim(), i = item(te);
    if (i) { r.itens.push({ ...i, sec, ...(te != t && { equiv: true }), ...(SERV.test(so(i.d)) && { serv: true }) }); fim = false; continue; }
    if (!podeSerPedido(t)) {
      if (/^[^\d:]{3,40}:$|^\([^\d()]{3,40}\)$/.test(t) && !CONVERSA.test(n)) { sec = limpa(t.replace(/^\(|[:)]$/g, '')); fim = false; r.conversa.push(limpa(t)); continue; }
      if (DESPEDIDA.test(n)) { fim = true; sec = ''; }
      if (fim || nl <= topo && topo < 10 || CONVERSA.test(n + ' ') || /^(?:de|para|cc|assunto|enviad[oa](?: em)?|data)\s*:/i.test(t) || !so(t.replace(DATA_HORA, ' ')).replace(/\b(?:as|a|ate|o|e|das)\b/g, '').trim() || /\.(?:pdf|docx?|xlsx?|jpe?g|png|zip)$/i.test(t)) { r.conversa.push(limpa(t)); continue; }
    }
    r.duvidas.push({ txt: limpa(t), sec });
  }
  if (ret) r.datas.a = ret;
  if (dev) r.datas.b = dev;
  return r;
}

// ---------- associar ao cadastro ----------
export const chaveApelido = so;
const LIGACAO = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'c', 'p', 'e', 'para', 'em', 'a', 'o']);
const palavras = s => so(String(s).replace(/(\p{L})(?=\d)|(\d)(?=\p{L})/gu, '$1$2 ')).split(' ').filter(p => p && !LIGACAO.has(p));
// 1 = igual; 0,7 = abreviação ou uma letra trocada; 0 = nada a ver
function parecida(a, b) {
  if (a == b) return 1;
  if (a == 'b' && b == 'bicolor') return 1;                      // 1200b = 1200 bicolor
  if (/\d/.test(a + b)) return 0;                                // número não é "parecido": 60 não é 600
  if (a.length >= 3 && b.startsWith(a) || b.length >= 3 && a.startsWith(b)) return 0.7;
  return a.length >= 5 && letrasTrocadas(a, b, 1) <= 1 ? 0.7 : 0;
}

// peça ou acessório avulso: no cadastro vem sem tipo
export const ehPeca = e => e.tp?.length ? e.tp[0] == 'acessorio' : !e.t || e.t == 'nan' || e.t == 'Sem tipo';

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
  const R = EQ.map(e => {
    const W = palavras(e.n);
    let pts = 0, letras = false;
    for (const p of Q) { const m = Math.max(0, ...W.map(w => parecida(p, w))); pts += m * peso(p); if (m && /\p{L}{3}/u.test(p)) letras = true; }
    return { n: e.n, r: letras && total ? pts / total : 0, t: W.length, peca: ehPeca(e) };
  }).filter(x => x.r >= 0.5), melhor = Math.max(0, ...R.filter(x => !x.peca).map(x => x.r));
  // peça (sem tipo no cadastro) só aparece quando combina mais que o próprio equipamento
  R.filter(x => !x.peca || x.r > melhor).sort((x, y) => y.r - x.r || x.t - y.t || x.n.localeCompare(y.n, 'pt')).slice(0, 3).forEach(x => sug.push(x.n));
  const S = [...new Set(sug)].slice(0, 3);
  return { cor: S.length ? 'duv' : 'nao', eq: '', sug: S };
}

// outros do mesmo tipo com palavra do nome em comum, para cobrir uma falta; palavra rara no cadastro vale mais
export function parecidos(nome, EQ) {
  const e = EQ.find(x => x.n == nome);
  if (!e) return [];
  const pal = EQ.map(x => ({ x, W: new Set(palavras(x.n)) })), Q = [...new Set(palavras(nome))].filter(p => /^\p{L}{3,}$/u.test(p));
  const peso = new Map(Q.map(p => [p, 1 / pal.filter(y => y.W.has(p)).length]));
  return pal.filter(({ x }) => x.n != nome && ehPeca(x) == ehPeca(e) && (ehPeca(e) || x.t == e.t))
    .map(({ x, W }) => ({ n: x.n, p: Q.reduce((s, p) => s + (W.has(p) ? peso.get(p) : 0), 0) }))
    .filter(x => x.p).sort((x, y) => y.p - x.p || x.n.localeCompare(y.n, 'pt')).map(x => x.n);
}

// ---------- busca em massa na Disponibilidade ----------
// "evoke 900, 2 titan" ou uma lista colada → [{d, q}]; q 0 = sem quantidade. A vírgula de "1,20m" não separa.
export function termosBusca(txt) {
  return String(txt || '').split(/(?<!\d),|,(?!\d)|[;\n]/).map(limpa).filter(Boolean).map(t => { const i = item(t.replace(EQUIV, ' ').trim()); return i ? { d: i.d, q: i.q } : { d: t, q: 0 }; });
}
