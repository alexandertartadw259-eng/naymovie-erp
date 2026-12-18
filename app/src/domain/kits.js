// Montar o kit de um equipamento: busca de peças, quantidades, conferência do que muda e proteção das RMs que já usam o kit.
// Spec: docs/superpowers/specs/2026-12-18-kits-busca-design.md
import { buscar } from './text.js';

// "2 garra" → 2 por unidade; "20 x 20" e "600" são texto
export function lerPeca(q) {
  const t = String(q || '').replace(/\s+/g, ' ').trim(), m = t.match(/^(\d{1,2}) ?x? (?!x \d)(?=\D)(.*[a-zà-ú]{2}.*)$/i);
  return m && +m[1] > 0 ? { n: +m[1], t: m[2] } : { n: 1, t };
}

// peças que combinam, na ordem: as que servem neste equipamento, os outros acessórios, o resto
export function acharPecas(t, EQ, { eq, serve, acessorio }) {
  const vi = new Set([eq]), U = EQ.filter(e => !vi.has(e.n) && vi.add(e.n)), L = buscar(t, U.map(e => ({ t: e.n, e }))).map(o => o.e);
  const g = e => (acessorio(e.n) ? (serve(e.n) ? 0 : 1) : 2);
  return [0, 1, 2].flatMap(k => L.filter(e => g(e) == k));
}

// conta para a pessoa ver antes de adicionar; fora(n) = quantos estão em busca ou em compra
export function contaPeca(p, por, eq, EQ, kitOf, fora = () => 0) {
  const e = EQ.find(x => x.n == p);
  if (!e) return null;
  const total = Math.max(0, (e.q || 0) - fora(p)), precisa = por * (EQ.find(x => x.n == eq)?.q || 0);
  let outros = 0;
  for (const x of EQ) if (x.n != eq && x.n != p) for (const [n, q] of kitOf(x.n) || []) if (n == p) outros += (x.q || 0) * q;
  const sobra = Math.max(0, total - outros);
  return { total, outros, sobra, precisa, falta: Math.max(0, precisa - sobra) };
}

// '' | 'fora' (não existe em Equipamentos) | 'rep' (já está em linha anterior) | 'proprio' (é o próprio equipamento)
export function problemas(L, eq, EQ) {
  const cad = new Set(EQ.map(e => e.n)), vi = new Set();
  return L.map(([p]) => { const r = p == eq ? 'proprio' : vi.has(p) ? 'rep' : cad.has(p) ? '' : 'fora'; vi.add(p); return r; });
}

const soma = L => { const m = new Map(); for (const [p, q] of L || []) m.set(p, (m.get(p) || 0) + q); return m; };
export function mudancas(de, para) {
  const a = soma(de), b = soma(para), E = [], M = [], X = [];
  b.forEach((q, p) => { if (!a.has(p)) E.push(['Entra', q + '× ' + p]); else if (a.get(p) != q) M.push(['Muda', p + ': de ' + a.get(p) + ' para ' + q]); });
  a.forEach((q, p) => { if (!b.has(p)) X.push(['Sai', q + '× ' + p]); });
  return [...E, ...M, ...X];
}

// para cada peça do outro kit: 'ja' | 'fora' | 'propria' (só serve no outro) | 'sim' (vem marcada)
export function copiaveis(L, eq, atual, EQ, serveDe) {
  const cad = new Set(EQ.map(e => e.n));
  return L.map(([p]) => { const s = serveDe(p); return p == eq || !cad.has(p) ? 'fora' : atual.some(x => x[0] == p) ? 'ja' : s.size < 2 && !s.has(eq) ? 'propria' : 'sim'; });
}

// As marcas da conferência são guardadas pela posição da peça no kit. Então:
// o que já saiu ou encerrou fica com o jogo que saiu; antes da saída, com alguma peça conferida, as posições ficam e a peça nova
// entra no fim; sem nada conferido, a RM segue o kit novo. null = segue o kit do equipamento.
export function kitDaRM(t, antes, velho, novo, ren = {}) {
  const base = (t.kit || velho || []).map(([p, q]) => [Object.hasOwn(ren, p) ? ren[p] : p, q]);
  if (!antes) return base;
  const feito = i => Object.values(t.ac?.[i] || {}).some(Boolean) || !!t.ck_s?.[i] || !!t.ck_r?.[i];
  if (!base.some((_, i) => feito(i))) return null;
  const L = base.map(([p, q], i) => [p, feito(i) ? q : novo.find(x => x[0] == p)?.[1] ?? q]);
  for (const [p, q] of novo) if (!base.some(x => x[0] == p)) L.push([p, q]);
  return JSON.stringify(L) == JSON.stringify(novo) ? null : L;
}
const ANTES = ['SEPARACAO', 'CONFERINDO_SAIDA'];
export function fixaKits(ex, eq, velho, novo, ren) {
  for (const x of ex || []) for (const t of x.items || []) if (t.eq == eq) {
    const k = kitDaRM(t, ANTES.includes(x.phase), velho, novo, ren);
    if (k) t.kit = k; else delete t.kit;
  }
}
