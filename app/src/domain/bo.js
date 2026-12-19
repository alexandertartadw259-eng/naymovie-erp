// Regras do BO (ocorrência): triagem, frentes de trabalho, fechamento e bloqueio de estoque.
// Funções puras: recebem o estado (S) por parâmetro. Mesmas regras do banco (0010_triagem_bo.sql).

// BO que tira o equipamento de uso: aberto, não liberado pela Gestão e não é lembrete de acessório.
export const bloqueado = b => b.st != 'Fechado' && !b.lib && !b.rem;

// Quantidade fora de uso por BO e manutenção (sem quarentena nem indisponíveis, que o estoque soma à parte).
// Manutenção ligada a BO bloqueado (m.bo = código do BO) não conta de novo.
// rms: RMs já contadas como reservadas/alugadas no período (o BO ou a manutenção delas não conta de novo). Mesma regra de fora_de_uso no banco.
export function foraDeUso(S, n, rms = null) {
  const bos = (S.bo || []).filter(bloqueado);
  const preso = new Set(bos.map(b => b.id));
  const daRM = x => !!(rms && x.rm && rms.has(String(x.rm)));
  return bos.filter(b => b.eq == n && !daRM(b)).reduce((s, b) => s + (+b.qty || 1), 0)
    + (S.mt || []).filter(m => m.eq == n && m.st != 'Concluído' && !(m.bo && preso.has(m.bo)) && !daRM(m)).reduce((s, m) => s + (+m.qty || 0), 0);
}

// ---------------- frentes de trabalho ----------------
export const TIPOS = ['Manutenção', 'Compras', 'Reposição de peças', 'Análise com fornecedor', 'Garantia', 'Cobrar do cliente', 'Outra'];
export const SITUACOES = ['Aberta', 'Em andamento', 'Concluída', 'Cancelada'];
export const SETOR_PADRAO = { 'Manutenção': 'Manutenção', 'Compras': 'Compras', 'Reposição de peças': 'Estoque', 'Análise com fornecedor': 'Compras',
  'Garantia': 'Compras', 'Cobrar do cliente': 'Financeiro', 'Outra': 'Gestão' };

// Situação efetiva: frente ligada segue a manutenção (f.mt) ou o pedido (f.po). Mesma regra de frente_status no banco.
export function statusFrente(f, S) {
  if (f.st == 'Cancelada') return 'Cancelada';
  if (f.mt) {
    const m = (S.mt || []).find(x => x._id == f.mt);
    if (m) return m.st == 'Entrada' ? 'Aberta' : m.st == 'Concluído' ? 'Concluída' : 'Em andamento';
  } else if (f.po) {
    const p = (S.po || []).find(x => x._id == f.po);
    if (p) return p.st == 'Solicitado' ? 'Aberta' : p.st == 'Recebido' ? 'Concluída' : p.st == 'Recusado' ? 'Pedido recusado' : 'Em andamento';
  }
  return f.st || 'Aberta';
}
export const ativa = (f, S) => !['Concluída', 'Cancelada'].includes(statusFrente(f, S));

// Sem frentes: espera a Gestão (triagem). Com frentes em aberto: em andamento. Todas terminadas: a Gestão fecha.
export const faseBO = (b, S) => (b.st == 'Fechado' ? 'Fechado' : !(b.fr || []).length ? 'Em triagem'
  : (b.fr || []).some(f => ativa(f, S)) ? 'Em andamento' : 'Pronto para fechar');

// Só fecha sem frente ativa; sem nenhuma concluída, pede o motivo.
export function podeFechar(b, S) {
  const F = b.fr || [];
  if (F.some(f => ativa(f, S))) return { ok: false, motivo: false, texto: 'Há frentes em aberto' };
  return { ok: true, motivo: !F.some(f => statusFrente(f, S) == 'Concluída'), texto: '' };
}

// ---------------- análise da RM ----------------
// Junta o que a Gestão precisa ver para decidir: itinerário, quem retirou/liberou, quem devolveu/recebeu,
// conferências do item (separação, saída, retorno, com acessórios), fotos do item e o resumo das análises da RM.
// ctx: { ex: S.ex, P: fotos, kitOf, resumo: ({rm}) => string[] }.
export function analiseRM(b, { ex = [], P = [], kitOf = () => null, resumo = () => [] }) {
  const x = (b.exid && ex.find(e => e.id == b.exid)) || (b.rm ? ex.find(e => e.rm == b.rm) : null);
  if (!x) return { semRM: true };
  const t = (x.items || []).find(i => i.eq == b.eq && (!b.unit || !i.unit || i.unit == b.unit));
  const linha = (fase, nome, o) => ({ fase, nome, st: o.st, m: o.m || '', q: o.q ?? null, q0: o.q0 ?? null, o: o.o || '', by: o.by || '', ts: o.ts ?? null });
  const linhas = [];
  if (t) {
    for (const k of ['p', 's', 'r']) if (t.cf && t.cf[k]) linhas.push(linha(k, t.eq, t.cf[k]));
    const kit = kitOf(t.eq, t) || [];
    for (const idx of Object.keys(t.ac || {}).sort((a, c) => a - c)) for (const k of ['p', 's', 'r'])
      if (t.ac[idx] && t.ac[idx][k]) linhas.push(linha(k, kit[+idx] ? kit[+idx][0] : 'Acessório ' + (+idx + 1), t.ac[idx][k]));
  }
  const s = t && t.cf && t.cf.s;
  return {
    rm: x.rm, job: x.job, cli: x.cli || '', sp: x.sp || '', rp: x.rp || '', it: x.it || {},
    liberou: { nome: x.ret_by || '', doc: x.ret_doc || '', conferiu: s ? s.by || '' : '', em: s ? s.ts ?? null : null },
    devolveu: x.dev_by || '',
    retornos: (x.rets || []).map(r => ({ trouxe: r.trouxe || '', recebeu: r.recebeu || '', ts: r.ts ?? null, early: !!r.early, final: !!r.final })),
    linhas,
    fotos: t ? P.filter(p => p.ex == x.id && p.item == t.id) : [],
    resumo: resumo({ rm: x.rm }),
  };
}
