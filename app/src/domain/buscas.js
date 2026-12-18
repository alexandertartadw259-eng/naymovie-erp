// Busca de reservas: entende data escrita, período do calendário e prefere o que combina de verdade.
// Spec: docs/superpowers/specs/2026-12-18-buscas-design.md
import { nz, smart, abrevia } from './text.js';

export const MESES_MIN = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const D = s => new Date(s + 'T12:00:00'), p2 = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
export const maisDias = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
const existe = (a, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(a, m, 0).getDate();
const longe = (a, b) => Math.abs(D(a) - D(b));
// sem ano escrito, vale o mais perto de hoje; empate fica com o futuro
const perto = (hoje, fazer) => { const a = +hoje.slice(0, 4); return [a + 1, a, a - 1].map(fazer).filter(Boolean).sort((x, y) => longe(x, hoje) - longe(y, hoje))[0] || null; };
const ano4 = a => a ? (a.length == 2 ? 2000 + +a : +a) : 0;

// "skypanel janeiro", "sai amanhã", "volta 23/12" → {txt, per: {modo, ref}|null, qd: 'sai'|'volta'|null}
// nomes = jobs e clientes: se a busca inteira é parte de um deles ("Rio de Janeiro"), é nome e não data
export function lerBusca(q, { hoje, nomes = [] }) {
  const r = { txt: String(q || '').normalize('NFC').replace(/\s+/g, ' ').trim(), per: null, qd: null }, tudo = nz(r.txt);
  if (!tudo || (tudo.includes(' ') && nomes.some(n => nz(n).includes(tudo)))) return r;
  const corta = m => { r.txt = (r.txt.slice(0, m.index) + ' ' + r.txt.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim(); };
  const tenta = (re, f) => { if (r.per) return; const m = nz(r.txt).match(re), p = m && f(m); if (p) { r.per = p; corta(m); } };
  tenta(/\bdepois de amanha\b/, () => ({ modo: 'dia', ref: maisDias(hoje, 2) }));
  tenta(/\bamanha\b/, () => ({ modo: 'dia', ref: maisDias(hoje, 1) }));
  tenta(/\bontem\b/, () => ({ modo: 'dia', ref: maisDias(hoje, -1) }));
  tenta(/\bhoje\b/, () => ({ modo: 'dia', ref: hoje }));
  tenta(/\b(semana que vem|proxima semana)\b/, () => ({ modo: 'semana', ref: maisDias(hoje, 7) }));
  tenta(/\bsemana passada\b/, () => ({ modo: 'semana', ref: maisDias(hoje, -7) }));
  tenta(/\bn?(esta|essa) semana\b/, () => ({ modo: 'semana', ref: hoje }));
  const mes = n => { const d = D(hoje); return { modo: 'mes', ref: iso(new Date(d.getFullYear(), d.getMonth() + n, 1, 12)) }; };
  tenta(/\b(mes que vem|proximo mes)\b/, () => mes(1)); tenta(/\bmes passado\b/, () => mes(-1)); tenta(/\bn?(este|esse) mes\b/, () => mes(0));
  tenta(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\d/])/, m => {
    const f = a => existe(a, +m[2], +m[1]) ? a + '-' + p2(m[2]) + '-' + p2(m[1]) : null, ref = m[3] ? f(ano4(m[3])) : perto(hoje, f);
    return ref && { modo: 'dia', ref };
  });
  tenta(new RegExp('\\b(?:(\\d{1,2}) de )?(' + MESES_MIN.map(nz).join('|') + ')\\b(?:(?: de |/| )(20\\d\\d|(?<=/)\\d\\d)\\b)?'), m => {
    const n = MESES_MIN.findIndex(x => nz(x) == m[2]) + 1, dia = m[1] ? +m[1] : 1;
    const f = a => existe(a, n, dia) ? a + '-' + p2(n) + '-' + p2(dia) : null, ref = m[3] ? f(ano4(m[3])) : perto(hoje, f);
    return ref && { modo: m[1] ? 'dia' : 'mes', ref };
  });
  // "sai" e "volta" só são pergunta de data quando há uma data junto; sozinhas podem ser nome
  if (r.per) {
    const s = nz(r.txt).match(/\b(saem|sai|saidas?|carregam?)\b/), v = nz(r.txt).match(/\b(voltam?|devolvem?|devolucao)\b/), m = s || v;
    if (m) { r.qd = s ? 'sai' : 'volta'; corta(m); }
    r.txt = r.txt.replace(/(^|\s)(em|de|do|da|no|na|para|dia)(?=\s|$)/gi, ' ').replace(/(^|\s)(em|de|do|da|no|na|para|dia)(?=\s|$)/gi, ' ').replace(/\s+/g, ' ').trim();
  }
  return r;
}

// mês, semana (segunda a domingo) ou dia → [início, fim]
export function faixa({ modo, ref }) {
  if (modo == 'dia') return [ref, ref];
  if (modo == 'semana') { const a = maisDias(ref, -((D(ref).getDay() + 6) % 7)); return [a, maisDias(a, 6)]; }
  const d = D(ref);
  return [iso(new Date(d.getFullYear(), d.getMonth(), 1, 12)), iso(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12))];
}
const dm = s => s.slice(8, 10) + '/' + s.slice(5, 7);
export function faixaTxt(p) {
  const [a, b] = faixa(p), d = D(p.ref);
  return p.modo == 'dia' ? SEM[d.getDay()] + ', ' + dm(a) : p.modo == 'semana' ? dm(a) + ' a ' + dm(b) : MESES_MIN[d.getMonth()] + ' de ' + d.getFullYear();
}
// semanas completas do mês, começando na segunda
export function diasDoMes(ref) {
  const d = D(ref), um = new Date(d.getFullYear(), d.getMonth(), 1, 12), antes = (um.getDay() + 6) % 7, n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return Array.from({ length: Math.ceil((antes + n) / 7) * 7 }, (_, i) => maisDias(iso(um), i - antes));
}

// g = {c, d, s}: alugada que passou do prazo ainda está fora
export function noPeriodo(g, [a, b], qd, hoje) {
  const c = g.c || g.d, d = g.d || g.c;
  if (!c) return false;
  if (qd == 'sai') return c >= a && c <= b;
  if (qd == 'volta') return d >= a && d <= b;
  return c <= b && (g.s == 'ALUGADO' && d < hoje ? hoje : d) >= a;
}

// 2 = combina de verdade; 1 = só parecido (erro de digitação); 0 = não. campos = [rm, job, cliente, equipamentos...]
export function combina(txt, campos) {
  const T = nz(txt).split(/\s+/).filter(Boolean);
  if (!T.length) return 2;
  if (T.length == 1 && /^\d{3,}$/.test(T[0]) && nz(campos[0]).startsWith(T[0])) return 2;
  const C = campos.filter(Boolean).map(nz);
  if (T.every(t => C.some(c => c.includes(t)) || (/[a-z]/.test(t) && campos.some(c => c && abrevia(t, c))))) return 2;
  return T.every(t => campos.some(c => c && smart(t, c))) ? 1 : 0;
}

// texto com o que foi buscado marcado; esc escapa cada pedaço
export function destacar(s, txt, esc) {
  s = String(s == null ? '' : s).normalize('NFC');
  const N = nz(s), on = new Array(s.length).fill(false);
  if (N.length != s.length) return esc(s);                      // alguma letra mudou de tamanho: melhor não marcar no lugar errado
  nz(txt).split(/\s+/).filter(t => t.length > 1).forEach(t => { for (let i = N.indexOf(t); i >= 0; i = N.indexOf(t, i + t.length)) on.fill(true, i, i + t.length); });
  let h = '', i = 0;
  while (i < s.length) { let j = i; while (j < s.length && on[j] == on[i]) j++; h += on[i] ? '<mark>' + esc(s.slice(i, j)) + '</mark>' : esc(s.slice(i, j)); i = j; }
  return h;
}
