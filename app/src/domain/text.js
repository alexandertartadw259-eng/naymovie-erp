export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Valor como literal JavaScript pronto para ir dentro de um atributo on...="" (onclick etc.):
// número fica número; texto vira "..." com tudo escapado. Nada do valor vira código.
export const jsv = v => esc(JSON.stringify(v === undefined ? null : v));
// Endereço de imagem/arquivo só passa se for http(s), blob ou imagem embutida; o resto vira vazio.
export const urlSegura = u => /^(https?:|blob:|data:image\/(png|jpe?g|gif|webp|svg\+xml);)/i.test(String(u == null ? '' : u).trim()) ? String(u).trim() : '';
export const nz = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function subseq(t, x) {
  let i = -1, last = -1;
  for (const c of t) { const j = x.indexOf(c, i + 1); if (j < 0 || (last >= 0 && j - last > 3)) return false; i = j; last = j; }
  return true;
}

// Palavras do texto: sem acento, minúsculas, pontuação vira separador e letras/números se separam
// ("SKYPANEL S60-C" → ["skypanel", "s", "60", "c"]).
const palavras = s => nz(s).replace(/([a-z])(?=[0-9])|([0-9])(?=[a-z])/g, '$1$2 ').split(/[^a-z0-9]+/).filter(Boolean);

// Abreviação: o que foi digitado é uma sequência de começos de palavras, em ordem
// ("sky60" = "sky"+"60" em SKYPANEL S60-C; "ls600" = "ls"+"600" em APUTURE LS 600C).
function abrev(t, W, i = 0) {
  if (!t) return true;
  for (let j = i; j < W.length; j++) {
    const w = W[j];
    let k = 0;
    while (k < t.length && k < w.length && t[k] === w[k]) k++;
    for (; k > 0; k--) if (abrev(t.slice(k), W, j + 1)) return true;
  }
  return false;
}

// Pontua a semelhança de q com txt; -1 = não combina.
export function fz(q, txt) {
  const x = nz(txt), W = palavras(txt), T = nz(q).split(/\s+/).filter(Boolean);
  if (!T.length) return 0;
  let s = 0;
  for (const t of T) {
    const i = x.indexOf(t), tt = t.replace(/[^a-z0-9]/g, '');
    if (i >= 0) s += (i == 0 || !/[a-z0-9]/.test(x[i - 1])) ? 4 : 2;
    else if (tt && abrev(tt, W)) s += 2;
    else if (t.length >= 3 && subseq(t, x)) s += 1;             // pequeno erro de digitação ("aputre")
    else return -1;
  }
  return s;
}
export const smart = (q, txt) => fz(q, txt) >= 0;

// Opções de uma lista de escolha ({t: nome, sub: detalhe}) que combinam com q, melhores primeiro:
// mais pontos; nome que começa com a busca; nome mais curto (o equipamento antes dos acessórios dele); ordem alfabética.
export function buscar(q, opts, limite = 60) {
  q = String(q || '').trim();
  const alfa = (a, b) => a.t.localeCompare(b.t, 'pt');
  if (!q) return [...opts].sort(alfa).slice(0, limite);
  const comeco = palavras(q).join('');
  return opts.map(o => {
    let s = fz(q, o.t + ' ' + (o.sub || ''));
    if (s >= 0 && palavras(o.t).join('').startsWith(comeco)) s += 5;
    return { o, s };
  }).filter(x => x.s >= 0)
    .sort((a, b) => b.s - a.s || a.o.t.length - b.o.t.length || alfa(a.o, b.o))
    .slice(0, limite).map(x => x.o);
}
// uma palavra digitada abrevia o texto? ("sky60" em SKYPANEL S60-C)
export const abrevia = (t, txt) => { const x = nz(t).replace(/[^a-z0-9]/g, ''); return !!x && abrev(x, palavras(txt)); };
