// Orçamento → pré-reserva. A linha da reserva guarda `orc`, o orçamento de onde veio. Funções puras.
export const ligacao = o => o.raiz || o.id;                       // nova revisão aponta para a mesma pré-reserva
export const periodo = o => ({ c: o.car || o.ini || '', d: o.dev || o.fim || '' });
const FIRME = ['RESERVADO', 'ALUGADO', 'DEVOLVIDO'];
const somar = (L, nome) => L.reduce((m, x) => { const n = String(x[nome] || '').trim(), q = +x.q || 0; if (n && q > 0) m.set(n, (m.get(n) || 0) + q); return m; }, new Map());
export const itensDe = o => somar(o.items || [], 'd');
// quanto deste equipamento do cadastro vem de terceiro (escolhido na conferência do pedido)
export const tercDe = (o, n, q) => Math.min(q, Math.max(0, +(o.terc || {})[n] || 0));
const grupo = o => ({ rm: String(o.num ?? ''), job: String(o.job || '').trim(), ...periodo(o) });

// nova: ainda não há · igual · mudou: o orçamento está diferente da pré-reserva · firme: já confirmada · cancelada
export function estadoPre(o, RES) {
  const L = RES.filter(r => r.orc && r.orc == ligacao(o)), vivas = L.filter(r => r.s != 'CANCELADO');
  const firme = vivas.find(r => FIRME.includes(r.s));
  if (firme) return { k: 'firme', linhas: vivas, s: firme.s };
  if (!vivas.length) return { k: L.length ? 'cancelada' : 'nova', linhas: L };
  const g = grupo(o), T = itensDe(o), R = somar(vivas, 'eq');
  const igual = vivas.every(r => (r.rm || '') == g.rm && r.job == g.job && r.c == g.c && r.d == g.d) && T.size == R.size && [...T].every(([n, q]) => R.get(n) == q);
  return { k: igual ? 'igual' : 'mudou', linhas: vivas };
}

// outra reserva do mesmo job nas mesmas datas, que não veio deste orçamento
export function jaExiste(o, RES) {
  const g = grupo(o), j = g.job.toLowerCase(), minhas = new Set(estadoPre(o, RES).linhas.filter(r => r.s != 'CANCELADO'));
  return RES.find(r => !minhas.has(r) && String(r.job || '').trim().toLowerCase() == j && r.c == g.c && (r.d || r.c) == g.d);
}

// Devolve a nova lista de reservas. As linhas que continuam são as mesmas (guardam origem, fornecedor e vendedor).
export function aplicarPre(o, RES, { cadastro, quem }) {
  const { linhas, k } = estadoPre(o, RES), L = k == 'mudou' || k == 'igual' ? linhas : [], g = grupo(o), T = itensDe(o), fora = new Set(), novas = [];
  const base = { s: 'PRÉ-RESERVA', ...g, v: L[0]?.v || quem, orc: ligacao(o) };
  for (const r of L) if (!T.has(r.eq)) fora.add(r); else Object.assign(r, g);
  for (const [n, q] of T) {
    const M = L.filter(r => r.eq == n), proprio = cadastro.has(n);
    let dif = q - M.reduce((s, r) => s + r.q, 0);
    if (dif > 0) { const r = M.find(r => r.o == 'PRÓPRIO') || M[0]; if (r) r.q += dif; else {
      const t = proprio ? tercDe(o, n, dif) : dif;
      if (dif > t) novas.push({ ...base, eq: n, q: dif - t, o: 'PRÓPRIO', fn: '' });
      if (t) novas.push({ ...base, eq: n, q: t, o: 'TERCEIRO', fn: '' });
    } }
    // diminuiu: primeiro sai o que seria alugado de fora
    else for (const r of [...M].sort((a, b) => (a.o == 'PRÓPRIO') - (b.o == 'PRÓPRIO'))) { const t = Math.min(r.q, -dif); if (t <= 0) break; r.q -= t; dif += t; if (!r.q) fora.add(r); }
  }
  return [...RES.filter(r => !fora.has(r)), ...novas];
}
