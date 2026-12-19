// Motor de estoque e disponibilidade (versão final do protótipo, v10).
import { st } from '../state.js';
import { td, fd, dmm, addDays } from './dates.js';
import { foraDeUso } from './bo.js';
import { esc } from './text.js';
import { foraDoEstoque } from './procurar.js';
import { jogoRM } from './kits.js';

export const eqf = n => st.EQ.find(e => e.n == n) || { n, p: '', t: '—', q: 0 };
export const ovl = (r, a, b) => r.c && (r.c <= b) && ((r.d || r.c) >= a);
export const isExt = r => r.o == 'TERCEIRO' || r.o == 'PARCEIRO' || r.o == 'terceiro' || r.o == 'parceiro';
export const rk = r => (r.rm || '') + '|' + r.job + '|' + r.c + '|' + r.d;
// t = item de uma RM: se a RM ficou com o próprio jogo (domain/kits.js), vale o dela
export const kitOf = (n, t) => { const j = t && t._id && jogoRM(st.EQ.find(e => e.n == n), t); return j ? (j.length ? j : null) : st.S.kitx[n] || st.DATA.kit[n] || null; };
export const isMode = n => st.S.mode[n] == 'u';
export const units = n => st.S.units[n] || [];
export function findU(id) { for (const n in st.S.units) { const u = st.S.units[n].find(x => x.id == id); if (u) return { u, eq: n }; } return null; }
export const rawUnit = id => { const f = findU(id); return f ? f.u : null; };
export const quar = n => units(n).filter(u => u.st == 'quar').length;
export function quarAll() { const L = []; for (const n in st.S.units) st.S.units[n].forEach(u => { if (u.st == 'quar') L.push({ eq: n, u }); }); return L; }
export const cancS = t => !!(t.cf && t.cf.s && t.cf.s.st == 'canc');

// Reservas da planilha (menos as substituídas por edição em S.rx) + reservas criadas no app.
export function RESA() {
  const { S, RES } = st;
  if (!S.rx || !S.rx.length) return RES.concat(S.res);
  const X = new Set(S.rx);
  return RES.filter(r => !X.has(rk(r))).concat(S.res);
}

export const exByKey = k => {
  const rm = String(k || '').split('|')[0];
  return st.S.ex.find(e => e.rk == k) || (rm ? st.S.ex.find(e => !e.rk && e.rm == rm && e.phase != 'ENCERRADA') : null) || null;
};

export function use(n, a, b) {
  const S = st.S, q = eqf(n).q, hard = [], soft = [];
  const act = S.ex.filter(x => x.phase != 'ENCERRADA');
  const lk = new Set(act.filter(x => x.rk).map(x => x.rk));
  const dn = new Set(S.ex.filter(x => x.phase == 'ENCERRADA' && x.rk).map(x => x.rk));
  const RA = RESA();
  RA.forEach(r => {
    if (r.eq != n || isExt(r) || r.s == 'DEVOLVIDO' || r.s == 'CANCELADO' || !ovl(r, a, b)) return;
    const k = rk(r);
    if (lk.has(k) || (dn.has(k) && !lk.has(k))) return;
    (r.s == 'PRÉ-RESERVA' ? soft : hard).push(r);
  });
  act.forEach(x => {
    x.items.forEach(i => {
      if (i.eq != n || i.ext || cancS(i)) return;
      if (!x.rk && RA.some(r => r.rm && r.rm == x.rm && r.eq == n && !isExt(r))) return;
      const left = i.qty - (typeof i.ret === 'number' ? i.ret : 0);
      if (left <= 0) return;
      if (ovl({ c: x.sp, d: x.rp }, a, b)) hard.push({ rm: x.rm, job: x.job, q: left, c: x.sp, d: x.rp, s: 'EXPEDIÇÃO' });
    });
  });
  const h = hard.reduce((s, r) => s + r.q, 0), sf = soft.reduce((s, r) => s + r.q, 0);
  const man = foraDeUso(S, n, new Set(hard.filter(r => r.rm).map(r => String(r.rm)))) + quar(n);
  const proc = Math.min(Math.max(0, q), foraDoEstoque(S, n));          // acessório em busca ou em compra não está na prateleira
  const ind = S.ind.filter(m => m.eq == n).reduce((s, m) => s + (m.q || 1), 0) + proc;
  return { q, h, sf, man, ind, proc, free: q - h - man - ind, hard, soft };
}

export const preInfo = n => {
  const L = RESA().filter(r => r.eq == n && r.s == 'PRÉ-RESERVA' && !isExt(r) && (r.d || r.c) >= td()).sort((a, b) => (a.c || '').localeCompare(b.c || ''));
  return L.length ? { q: L.reduce((s, r) => s + r.q, 0), n: L.length, first: L[0] } : null;
};

export function where(n) {
  const u = use(n, td(), td()), w = [];
  u.hard.slice(0, 2).forEach(r => w.push('Alugado: ' + r.job + (r.rm ? ' (RM ' + r.rm + ')' : '') + ' até ' + fd(r.d)));
  if (u.hard.length > 2) w.push('+' + (u.hard.length - 2) + ' locações');
  if (u.man) w.push(u.man + ' un em manutenção');
  if (u.ind > u.proc) w.push(u.ind - u.proc + ' un indisponível');
  if (u.proc) w.push(u.proc + ' un em busca');
  if (u.free > 0) w.push(u.free + ' un no estoque');
  const base = w.join(' · ') || 'Sem estoque cadastrado', p = preInfo(n);
  return p ? base + ' · Pré-reserva: ' + p.first.job + ' (' + fd(p.first.c) + ')' + (p.n > 1 ? ' +' + (p.n - 1) : '') : base;
}

// "Hoje" estruturado: uma linha por situação (reservado/na rua, manutenção, indisponível, estoque, próxima pré-reserva).
export function hojeLista(n) {
  const u = use(n, td(), td()), L = [];
  u.hard.forEach(r => L.push({ k: r.s == 'EXPEDIÇÃO' ? 'Na rua' : 'Reservado', q: r.q, job: r.job || '', rm: r.rm || '', ate: r.d || r.c }));
  if (u.man) L.push({ k: 'Em manutenção', q: u.man });
  if (u.ind > u.proc) L.push({ k: 'Indisponível', q: u.ind - u.proc });
  if (u.proc) L.push({ k: 'Em busca', q: u.proc });
  if (u.free > 0) L.push({ k: 'No estoque', q: u.free });
  const p = preInfo(n);
  if (p) L.push({ k: 'Próxima pré-reserva', q: p.first.q, job: p.first.job || '', rm: p.first.rm || '', de: p.first.c, mais: p.n - 1 });
  return L;
}

// Até quando a quantidade livre de hoje vale: a primeira data futura em que uma reserva ou expedição
// (pré-reserva não desconta) deixa menos livre que hoje. null quando nada pela frente reduz o livre.
export function livreAte(n) {
  const hoje = td(), livre = use(n, hoje, hoje).free;
  const datas = new Set();
  RESA().forEach(r => { if (r.eq == n && r.c > hoje && !isExt(r) && !['DEVOLVIDO', 'CANCELADO', 'PRÉ-RESERVA'].includes(r.s)) datas.add(r.c); });
  st.S.ex.forEach(x => { if (x.phase != 'ENCERRADA' && x.sp > hoje && x.items.some(i => i.eq == n)) datas.add(x.sp); });
  for (const c of [...datas].sort()) {
    const u = use(n, c, c);
    if (u.free >= livre) continue;
    const r = u.hard.find(h => h.c == c) || u.hard[0] || {};
    return { livre, ate: addDays(c, 0), desde: c, depois: u.free, rm: String(r.rm || ''), job: String(r.job || ''), fim: r.d || c };
  }
  return null;
}

// Texto curto para a lista de equipamentos ("3 de 3 · até 10/12"); vazio quando não há prazo ou nada livre hoje.
export function livreSufixo(n) {
  const L = livreAte(n);
  return L && L.livre > 0 ? ' · até ' + dmm(L.ate) : '';
}

// Linha da ficha do equipamento: até quando o livre vale e o que muda depois.
export function livreLinha(n) {
  const L = livreAte(n);
  if (!L || L.livre <= 0) return '';
  const quem = L.rm ? 'RM ' + esc(L.rm) : esc(L.job || 'reserva');
  return `<div class="sub" style="margin-top:6px">Livre ${L.livre} até ${dmm(L.ate)} · a partir de ${dmm(L.desde)}: livre ${Math.max(0, L.depois)} (${quem} até ${dmm(L.fim)})</div>`;
}
