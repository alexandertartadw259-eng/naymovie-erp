// Resumo das análises feitas no sistema para uma RM (conferências da expedição e BOs).
// Vai no PDF da RM, depois das observações. Só texto: quem desenha é o rmPdf.

const FASES = ['SEPARACAO', 'CONFERINDO_SAIDA', 'EM_CAMPO', 'CONFERINDO_RETORNO', 'ENCERRADA'];
const NOME_FASE = {
  SEPARACAO: 'Conferência de separação', CONFERINDO_SAIDA: 'Conferência de saída', EM_CAMPO: 'Alugado',
  CONFERINDO_RETORNO: 'Conferência de retorno', ENCERRADA: 'Devolvido',
};
// cada conferência: chave da linha, fase em que acontece, título no PDF
const CONF = [['p', 'SEPARACAO', 'SEPARAÇÃO'], ['s', 'CONFERINDO_SAIDA', 'SAÍDA'], ['r', 'CONFERINDO_RETORNO', 'RETORNO']];
const MAX = 5;

const quando = t => new Date(t).toLocaleString('pt-BR', {
  timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
}).replace(',', '');

function linhas(x, k, kitOf) {
  const out = [];
  (x.items || []).forEach(t => {
    const m = (t.cf || {})[k] || null;
    out.push({ nome: t.eq, L: m });
    if (m && m.st === 'canc') return;
    (kitOf(t.eq, t) || []).forEach((a, j) => out.push({ nome: a[0] + ' (acessório de ' + t.eq + ')', L: (((t.ac || {})[j] || {})[k]) || null }));
  });
  return out;
}

function excecao({ nome, L }) {
  if (L.st === 'canc') return 'Cancelado: ' + nome + (L.m ? ' (' + L.m + ')' : '');
  if (L.st === 'qtd') return 'Qtd alterada: ' + nome + ' ' + L.q0 + ' -> ' + L.q;
  if (L.st === 'obs') return 'Observação: ' + nome + (L.o ? ': ' + L.o : '');
  return null;
}

const limitar = l => (l.length > MAX ? l.slice(0, MAX) : l).map(s => '  - ' + s).concat(l.length > MAX ? ['  ... e mais ' + (l.length - MAX)] : []);

function conferencia(x, [k, fase, titulo], kitOf) {
  const ls = linhas(x, k, kitOf), feitas = ls.filter(l => l.L);
  const pos = FASES.indexOf(x.phase), alvo = FASES.indexOf(fase);
  let sit;
  if (pos > alvo) sit = feitas.length ? 'concluída' : 'não realizada';
  else if (pos === alvo) sit = 'em andamento';
  else sit = 'não iniciada';
  const cab = 'CONFERÊNCIA DE ' + titulo + ': ' + sit;
  if (!feitas.length) return [cab];
  const por = [...new Set(feitas.map(l => l.L.by).filter(Boolean))].sort().join(', ');
  const ult = Math.max(...feitas.map(l => l.L.ts || 0));
  const exc = feitas.filter(l => !l.L.from).map(excecao).filter(Boolean);
  return [cab + ' · ' + feitas.length + ' de ' + ls.length + ' linhas analisadas' + (por ? ' · por ' + por : '') + (ult ? ' · ' + quando(ult) : '')]
    .concat(limitar(exc));
}

function ocorrencias(rm, bos) {
  const B = (bos || []).filter(b => String(b.rm || '') === rm);
  if (!B.length) return ['OCORRÊNCIAS (B.O.): nenhuma'];
  const ab = B.filter(b => b.st !== 'Fechado').length;
  return ['OCORRÊNCIAS (B.O.): ' + B.length + ' (' + ab + ' aberta' + (ab === 1 ? '' : 's') + ')']
    .concat(limitar(B.map(b => b.eq + (b.desc ? ': ' + b.desc : '') + ' · ' + b.st)));
}

export function resumoAnalises({ rm, exps, bos, kitOf }) {
  rm = String(rm == null ? '' : rm).trim();
  if (!rm) return [];
  const x = (exps || []).find(e => String(e.rm || '') === rm);   // a lista vem da mais nova para a mais velha
  if (!x) return ['ANÁLISES DO SISTEMA', 'Expedição ainda não iniciada para esta RM.'];
  return ['ANÁLISES DO SISTEMA', 'Fase atual: ' + (NOME_FASE[x.phase] || x.phase)]
    .concat(...CONF.map(c => conferencia(x, c, kitOf)), ocorrencias(rm, bos));
}
