import { st } from '../state.js';
import { td, fd } from './dates.js';
import { exByKey, cancS } from './stock.js';

export const late = x => x.phase == 'EM_CAMPO' && x.rp && x.rp < td();

// ocorrências ainda abertas desta RM
export const pendRM = x => (st.S.bo || []).filter(b => b.exid == x.id && b.st != 'Fechado');

// c = classe da cor; cada status tem a sua (styles.css .s-*); vermelho (bad) só para o que pede atenção
export function rmStatEx(x) {
  const lt = late(x);
  if (x.phase == 'SEPARACAO') return { t: 'Em separação', c: 's-sep', d: 'Separando os itens da RM' };
  if (x.phase == 'CONFERINDO_SAIDA') return { t: 'Conferindo saída', c: 's-ini', d: 'Itens separados, conferindo antes de sair' };
  if (x.phase == 'EM_CAMPO') return { t: lt ? 'Na rua · atrasada' : 'Na rua (alocado)', c: lt ? 'bad' : 's-rua', d: 'Retorno previsto ' + fd(x.rp) };
  if (x.phase == 'CONFERINDO_RETORNO') { const n = (x.rets || []).length; return { t: n ? 'Retorno parcial' : 'Retorno iniciado', c: n ? 's-par' : 's-ret', d: n ? n + ' retorno(s) registrado(s)' : 'Conferindo a devolução' }; }
  const pb = pendRM(x).length;
  return { t: pb ? 'Devolvida com pendências' : 'Devolvida', c: pb ? 'bad' : 'ok', d: pb ? pb + ' ocorrência(s) em aberto' : 'RM concluída' };
}

export function rmStat(k, s) {
  const x = exByKey(k);
  if (x) return rmStatEx(x);
  if (s == 'DEVOLVIDO') return { t: 'Devolvida', c: 'ok', d: '' };
  if (s == 'ALUGADO') return { t: 'Na rua', c: 's-rua', d: 'Alugada' };
  if (s == 'CANCELADO') return { t: 'Cancelada', c: 's-can', d: '' };
  if (s == 'PRÉ-RESERVA') return { t: 'Pré-reserva', c: 's-pre', d: 'Não desconta do estoque' };
  return { t: 'Aguardando saída', c: 's-agu', d: 'Reservada · já descontada do estoque' };
}

// Semáforo de uma unidade rastreada.
export function sem(u) {
  if (st.S.bo.some(b => b.unit == u.id && b.st != 'Fechado')) return ['bad', 'Bloqueada · ocorrência aberta'];
  if (st.S.mt.some(m => m.unit == u.id && m.st != 'Concluído')) return ['bad', 'Bloqueada · em manutenção'];
  if (u.st == 'quar') return ['bad', 'Aguardando conferência'];
  if ((st.S.ind || []).some(m => m.unit == u.id)) return ['bad', 'Indisponível'];
  if (u.st == 'leve') return ['wr', 'Avaria leve conhecida'];
  return ['ok', 'Liberada'];
}

export const busy = uid => st.S.ex.find(x => x.phase != 'ENCERRADA' && x.items.some(t => t.unit == uid && !cancS(t)));
