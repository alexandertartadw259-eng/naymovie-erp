// Regra das abas da expedição: em qual aba cada item aparece. Funções puras.
export const ABAS = [['sep', 'Separação'], ['sai', 'Conferência de saída'], ['alu', 'Alugado'], ['ret', 'Retorno'], ['dev', 'Devolvido']];

const marca = (t, k) => !!(t.cf && t.cf[k]);
// Retirado é t.ret = {por, em}. No retorno, o legado grava t.ret = quantidade devolvida (número), que não é retirada.
export const retirado = t => !!t.ret && typeof t.ret === 'object';

// Retorno: Devolvido só com o equipamento e todo o kit decididos e nada ainda com o cliente.
// Antes do prazo (hoje < x.rp) cada item é registrado um por vez: só vai para Devolvido registrado (rd).
function devolvido(x, t, kit, hoje) {
  const m = t.cf && t.cf.r;
  const L = [m].concat(m && m.st === 'canc' ? [] : (kit || []).map((_, i) => {
    const a = t.ac && t.ac[i];
    return a && a.s && a.s.st === 'canc' ? 'fora' : a && a.r;
  })).filter(l => l !== 'fora');
  if (L.some(l => !l || (l.st === 'qtd' && l.parc === 'cli' && !l.rd))) return false;
  if (L.every(l => l.rd)) return true;
  return !(x.rp && hoje && hoje < x.rp);
}

export function abaDoItem(x, t, kit, hoje) {
  if (retirado(t)) return 'sep';
  const fase = x && x.phase;
  if (fase === 'EM_CAMPO') return 'alu';
  if (fase === 'CONFERINDO_RETORNO') return devolvido(x, t, kit, hoje) ? 'dev' : 'ret';
  if (fase === 'ENCERRADA') return 'dev';
  // SEPARACAO e CONFERINDO_SAIDA
  if (t.cf && t.cf.p && t.cf.p.st === 'canc') return 'sai';
  const semP = !marca(t, 'p') || (kit || []).some((_, i) => !(t.ac && t.ac[i] && t.ac[i].p));
  if (semP) return (fase === 'CONFERINDO_SAIDA' && !t.add) ? 'sai' : 'sep';
  return 'sai';
}

export function resumoAbas(x, kitOf, hoje) {
  const r = { sep: 0, sai: 0, saiConf: 0, alu: 0, ret: 0, dev: 0, novos: 0, retirados: 0, aguardando: (x.pend || []).length };
  for (const t of x.items || []) {
    const a = abaDoItem(x, t, kitOf(t.eq, t) || [], hoje);
    r[a]++;
    if (a === 'sai' && marca(t, 's')) r.saiConf++;
    if (t.add && a === 'sep') r.novos++;
    if (retirado(t)) r.retirados++;
  }
  return r;
}
