// Acessório não encontrado: alerta em faltas_conhecidas (S.fk). A quantidade cadastrada não muda; o que está em busca
// ou em compra é descontado pelo alerta aberto, e por isso qualquer pessoa da equipe pode marcar "Encontrei".
// Só leitura. Spec: docs/superpowers/specs/2026-12-18-acessorios-design.md (etapa 20)
export function sitBusca(f, PO) {
  if (!f.open) return f.des ? 'desfeito' : 'encontrado';
  const p = f.po && (PO || []).find(x => x.id == f.po);
  return !p || p.st == 'Recusado' ? 'procurando' : p.st == 'Recebido' ? 'reposto' : 'compra';
}
export const emBusca = (f, PO) => ['procurando', 'compra'].includes(sitBusca(f, PO));
export const foraDoEstoque = (S, n) => (S.fk || []).reduce((s, f) => s + (f.open && f.name == n && emBusca(f, S.po) ? +f.q || 1 : 0), 0);

// contou n, o jogo completo pede `precisa` e `compra` já está pedido: quanto cadastrar e quanto deixar em busca
export function contagem(n, precisa, compra) {
  const buscar = Math.max(0, precisa - n - compra);
  return { q: n + compra + buscar, buscar };
}

export function ondeOlhar(f, usos, S) {
  const eqs = new Set([f.eq, ...usos.map(u => u.eq)]);
  const x = (S.ex || []).filter(x => x.rm && String(x.rm) != String(f.rm || '') && x.items.some(i => eqs.has(i.eq))).sort((a, b) => (b.sp || '').localeCompare(a.sp || ''))[0];
  return { proprio: f.eq, outros: usos.map(u => u.eq).filter(n => n != f.eq), rm: x ? String(x.rm) : '' };
}
