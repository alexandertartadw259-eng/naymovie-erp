// Regras do BO (ocorrência): triagem, frentes de trabalho, fechamento e bloqueio de estoque.
// Funções puras: recebem o estado (S) por parâmetro. Mesmas regras do banco (0010_triagem_bo.sql).

// BO que tira o equipamento de uso: aberto, não liberado pela Gestão e não é lembrete de acessório.
export const bloqueado = b => b.st != 'Fechado' && !b.lib && !b.rem;

// Quantidade fora de uso por BO e manutenção (sem quarentena nem indisponíveis, que o estoque soma à parte).
// Manutenção ligada a BO bloqueado (m.bo = código do BO) não conta de novo.
export function foraDeUso(S, n) {
  const bos = (S.bo || []).filter(bloqueado);
  const preso = new Set(bos.map(b => b.id));
  return bos.filter(b => b.eq == n).reduce((s, b) => s + (+b.qty || 1), 0)
    + (S.mt || []).filter(m => m.eq == n && m.st != 'Concluído' && !(m.bo && preso.has(m.bo))).reduce((s, m) => s + (+m.qty || 0), 0);
}
