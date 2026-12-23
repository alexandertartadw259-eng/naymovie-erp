// Motor de estoque e disponibilidade (versão final do protótipo, v10).
import { st } from '../state.js';
import { td, fd, dmm, addDays } from './dates.js';
import { foraDeUso } from './bo.js';
import { esc } from './text.js';
import { foraDoEstoque, emBusca } from './procurar.js';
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

// quem usa a peça no kit: [equipamento, quantos por unidade]. O equipamento dentro do próprio kit não conta
function quemUsa(n) {
  const L = [], A = st.S.kitx || {}, B = (st.DATA && st.DATA.kit) || {};
  const ve = (e, K) => { if (e == n || !K) return; let q = 0; for (const k of K) if (k[0] == n) q += +k[1] || 0; if (q) L.push([e, q]); };
  for (const e in A) ve(e, A[e] || B[e]);
  for (const e in B) if (!(e in A)) ve(e, B[e]);
  return L;
}
// o acessório só desconta junto quando a quantidade dele merece confiança (situação ok ou falta em domain/acessorios.js)
export function desconta(n, usa = quemUsa(n)) {
  const e = st.EQ.find(x => x.n == n);
  if (!e || !usa.length) return false;
  const precisa = usa.reduce((s, [p, q]) => s + eqf(p).q * q, 0);
  return (e.q || 0) >= precisa || !!(e.ac && e.ac.nec >= precisa);
}
// alertas ainda em busca ou em compra da linha (chave igual a lnKey em legacy/app.js: exp|item|peça|fase)
function buscaDaLinha(x, i, j, k, L) {
  const ks = [k].concat(L.from && L.from != k ? [L.from] : []).map(f => x.id + '|' + i.id + '|' + j + '|' + f);
  return (st.S.fk || []).reduce((s, f) => s + (f.open && ks.includes(f.lk) && emBusca(f, st.S.po) ? +f.q || 1 : 0), 0);
}
// quantos da peça foram com este item da RM: vale o jogo da RM e o que a conferência disse.
// Peça que não apareceu (Faltante): em busca, desconta pelo alerta (foraDoEstoque), não aqui; encontrada, volta a
// ir com a RM até a conferência confirmar de novo, senão fica livre e outra pessoa reserva.
function comItem(i, n, x) {
  return (kitOf(i.eq, i) || []).reduce((s, [p, q], j) => {
    if (p != n) return s;
    const m = (i.ac && i.ac[j]) || {}, F = ['r', 's', 'p'], a = F.findIndex(k => m[k]), L = a < 0 ? null : m[F[a]], cheio = q * i.qty;
    if (x && L && L.m == 'Faltante' && (L.st == 'qtd' || L.st == 'canc')) {
      const ant = F.slice(a + 1).map(k => m[k]).find(Boolean);
      const base = L.st == 'qtd' ? +L.q0 || 0 : !ant ? cheio : ant.st == 'canc' ? 0 : ant.st == 'qtd' ? +ant.q || 0 : cheio;
      return s + Math.max(0, base - buscaDaLinha(x, i, j, F[a], L));
    }
    return s + (L && L.st == 'canc' ? 0 : L && L.st == 'qtd' ? +L.q || 0 : cheio);
  }, 0);
}

// junto = Map equipamento → quantos de n vão em cada unidade dele
function ocupa(n, a, b, junto) {
  const S = st.S, hard = [], soft = [];
  const act = S.ex.filter(x => x.phase != 'ENCERRADA');
  const lk = new Set(act.filter(x => x.rk).map(x => x.rk));
  const dn = new Set(S.ex.filter(x => x.phase == 'ENCERRADA' && x.rk).map(x => x.rk));
  const RA = RESA();
  RA.forEach(r => {
    const por = r.eq == n ? 1 : junto.get(r.eq);
    if (!por || isExt(r) || r.s == 'DEVOLVIDO' || r.s == 'CANCELADO' || !ovl(r, a, b)) return;
    const k = rk(r);
    if (lk.has(k) || (dn.has(k) && !lk.has(k))) return;
    (r.s == 'PRÉ-RESERVA' ? soft : hard).push(r.eq == n ? r : { ...r, q: r.q * por, via: r.eq });
  });
  act.forEach(x => {
    x.items.forEach(i => {
      const eu = i.eq == n;
      if (!eu && !junto.has(i.eq) || i.ext || cancS(i)) return;
      if (!x.rk && RA.some(r => r.rm && r.rm == x.rm && r.eq == i.eq && !isExt(r))) return;
      const volta = i.qty - (typeof i.ret === 'number' ? i.ret : 0), left = volta <= 0 || eu ? volta : comItem(i, n, x);
      if (left <= 0) return;
      if (ovl({ c: x.sp, d: x.rp }, a, b)) hard.push({ rm: x.rm, job: x.job, q: left, c: x.sp, d: x.rp, s: 'EXPEDIÇÃO', ...(eu ? {} : { via: i.eq }) });
    });
  });
  return { hard, soft };
}

// kit = quantos saem junto com outros equipamentos (já somados em h). direto = só o que foi reservado com o próprio nome
export function use(n, a, b, direto) {
  const S = st.S, q = eqf(n).q, usa = direto ? [] : quemUsa(n);
  const { hard, soft } = ocupa(n, a, b, new Map(desconta(n, usa) ? usa : []));
  const kit = hard.reduce((s, r) => s + (r.via ? r.q : 0), 0);
  const h = hard.reduce((s, r) => s + r.q, 0), sf = soft.reduce((s, r) => s + r.q, 0);
  const man = foraDeUso(S, n, new Set(hard.filter(r => r.rm && !r.via).map(r => String(r.rm)))) + quar(n);
  const proc = Math.min(Math.max(0, q), foraDoEstoque(S, n));          // acessório em busca ou em compra não está na prateleira
  const ind = S.ind.filter(m => m.eq == n).reduce((s, m) => s + (m.q || 1), 0) + proc;
  return { q, h, kit, sf, man, ind, proc, free: q - h - man - ind, hard, soft };
}
// falta de acessório avisa, nunca bloqueia: a trava olha só a ocupação direta, como o banco
export const livreTrava = (n, a, b) => use(n, a, b, true).free;

// o que sai junto com [[equipamento, quantidade, item da RM?], ...] no período. livre = quantos há antes deste pedido
export function saemJunto(itens, a, b) {
  const M = new Map(), leva = new Map(itens.map(([n]) => [n, 0]));
  for (const [n, q, t] of itens) {
    leva.set(n, leva.get(n) + q);
    const K = kitOf(n, t) || [];
    if (t) new Set(K.map(k => k[0])).forEach(p => { const v = p != n ? comItem(t, p) : 0; if (v) M.set(p, (M.get(p) || 0) + v); });
    else for (const [p, k] of K) if (p != n) M.set(p, (M.get(p) || 0) + k * q);
  }
  return [...M].map(([n, q]) => {
    const e = st.EQ.find(x => x.n == n), sim = desconta(n);
    if (!sim) return { n, q, total: e ? e.q || 0 : null, livre: null, sit: 'nao', falta: 0 };
    const livre = Math.max(0, use(n, a, b).free - (leva.get(n) || 0)), falta = Math.max(0, q - livre);
    return { n, q, total: e.q || 0, livre, sit: falta ? 'falta' : 'ok', falta };
  });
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
  u.hard.forEach(r => L.push({ k: r.s == 'EXPEDIÇÃO' ? 'Alugado' : 'Reservado', q: r.q, job: r.job || '', rm: r.rm || '', ate: r.d || r.c }));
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
  const datas = new Set(), usa = quemUsa(n), eu = new Set(desconta(n, usa) ? [n, ...usa.map(x => x[0])] : [n]);
  RESA().forEach(r => { if (eu.has(r.eq) && r.c > hoje && !isExt(r) && !['DEVOLVIDO', 'CANCELADO', 'PRÉ-RESERVA'].includes(r.s)) datas.add(r.c); });
  st.S.ex.forEach(x => { if (x.phase != 'ENCERRADA' && x.sp > hoje && x.items.some(i => eu.has(i.eq))) datas.add(x.sp); });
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
