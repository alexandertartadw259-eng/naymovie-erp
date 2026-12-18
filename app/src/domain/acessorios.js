// Acessórios: cada equipamento tem o seu jogo completo, então o necessário é a soma dos jogos de todos que usam a peça.
// Só leitura. Spec: docs/superpowers/specs/2026-12-18-acessorios-design.md
export const TIPOS_AC = [
  { k: 'acertar', t: 'Com quantidade a acertar' },
  { k: 'falta', t: 'Faltando de verdade' },
  { k: 'sem', t: 'Fora de Equipamentos' },
  { k: 'ok', t: 'Certos' },
];

// fora(n) = quantos estão em busca ou em compra (domain/procurar.js): continuam no cadastro, mas não estão na prateleira
export function acessorios(EQ, kitOf, fora = () => 0) {
  const cad = new Map(EQ.map(e => [e.n, e])), M = new Map();
  for (const e of EQ) {
    const por = new Map();                             // a mesma peça pode estar em duas linhas do kit
    for (const [p, q] of kitOf(e.n) || []) if (String(p || '').trim() && p != e.n) por.set(p, (por.get(p) || 0) + (+q || 0));
    for (const [p, q] of por) {
      if (!M.has(p)) M.set(p, []);
      M.get(p).push({ eq: e.n, qtd: e.q || 0, por: q, total: (e.q || 0) * q });
    }
  }
  return [...M].map(([n, usos]) => {
    const e = cad.get(n), q = e ? e.q || 0 : 0, perd = e ? Math.min(q, fora(n)) : 0, tem = e ? q - perd : null, precisa = usos.reduce((s, u) => s + u.total, 0), falta = Math.max(0, precisa - (tem || 0));
    const conferido = !!(e && e.ac && e.ac.nec >= precisa);      // o jogo cresceu depois da conferência: conta de novo
    return { n, tem, fora: perd, precisa, falta, usos, conferido, sit: !e ? 'sem' : !falta ? 'ok' : conferido || q >= precisa ? 'falta' : 'acertar' };
  }).sort((a, b) => b.falta - a.falta || a.n.localeCompare(b.n, 'pt'));
}
