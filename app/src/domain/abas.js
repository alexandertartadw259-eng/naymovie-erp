// Regra das abas da expedição: em qual aba cada item aparece. Funções puras.
export const ABAS = [['sep', 'Separação'], ['sai', 'Conferência de saída'], ['alu', 'Alugado'], ['ret', 'Retorno'], ['dev', 'Devolvido']];

const marca = (t, k) => !!(t.cf && t.cf[k]);
// Retirado é t.ret = {por, em}. No retorno, o legado grava t.ret = quantidade devolvida (número), que não é retirada.
export const retirado = t => !!t.ret && typeof t.ret === 'object';

export function abaDoItem(x, t, kit) {
  if (retirado(t)) return 'sep';
  const fase = x && x.phase;
  if (fase === 'EM_CAMPO') return 'alu';
  if (fase === 'CONFERINDO_RETORNO') return marca(t, 'r') ? 'dev' : 'ret';
  if (fase === 'ENCERRADA') return 'dev';
  // SEPARACAO e CONFERINDO_SAIDA
  if (t.cf && t.cf.p && t.cf.p.st === 'canc') return 'sai';
  const semP = !marca(t, 'p') || (kit || []).some((_, i) => !(t.ac && t.ac[i] && t.ac[i].p));
  if (semP) return (fase === 'CONFERINDO_SAIDA' && !t.add) ? 'sai' : 'sep';
  return 'sai';
}

export function resumoAbas(x, kitOf) {
  const r = { sep: 0, sai: 0, saiConf: 0, alu: 0, ret: 0, dev: 0, novos: 0, retirados: 0, aguardando: (x.pend || []).length };
  for (const t of x.items || []) {
    const a = abaDoItem(x, t, kitOf(t.eq, t) || []);
    r[a]++;
    if (a === 'sai' && marca(t, 's')) r.saiConf++;
    if (t.add && a === 'sep') r.novos++;
    if (retirado(t)) r.retirados++;
  }
  return r;
}
