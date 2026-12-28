import { st } from '../state.js';
import { DAY, td } from './dates.js';
import { RESA } from './stock.js';

export const LV = { bad: 'Crítico', wr: 'Alto', n: 'Normal' };
export const UR = ['Baixa', 'Normal', 'Alta', 'Urgente', 'Crítica'];
export const URC = { Baixa: 'n', Normal: 'n', Alta: 'wr', Urgente: 'bad', Crítica: 'bad' };
export const SLA = { Baixa: 10, Normal: 5, Alta: 3, Urgente: 2, Crítica: 1 };

export function urg(eq, since) {
  // data (aaaa-mm-dd): dias de calendário até hoje, como a prévia da manutenção; hora exata: dias passados
  const sd = typeof since == 'string' ? new Date(since + 'T00:00:00').getTime() : since;
  const days = typeof since == 'string' ? Math.max(0, Math.round((new Date(td() + 'T00:00:00').getTime() - sd) / DAY)) : Math.max(0, Math.round((Date.now() - sd) / DAY));
  const i180 = new Date(Date.now() - 180 * DAY).toISOString().slice(0, 10), i90 = new Date(Date.now() - 90 * DAY).toISOString().slice(0, 10);
  const n = RESA().filter(r => r.eq == eq && r.c >= i180 && r.s != 'CANCELADO').length;
  const lost = st.S.dem.filter(d => d.eq == eq && d.ts > Date.now() - 90 * DAY).length + st.DATA.canc.filter(c => c[0] == eq && c[1] >= i90).length;
  const gap = n ? Math.max(1, Math.round(180 / n)) : 0, sc = (gap ? days / gap : 0) + lost * .7 + (n >= 12 ? .5 : 0), lvl = sc >= 2 ? 'bad' : sc >= 1 ? 'wr' : 'n';
  return { days, n, gap, lost, sc, lvl, txt: 'parado há ' + days + ' d' + (gap ? ' · costuma sair a cada ' + gap + ' d' : ' · pouca saída') + (lost ? ' · ' + lost + ' pedido(s) perdido(s)' : '') };
}

export const poOpen = p => !['Recebido', 'Recusado'].includes(p.st);

export function poSla(p) {
  const u = urg(p.eq, p.hist[0].ts);
  let d = SLA[p.urg] || 5;
  if (u.lvl == 'bad') d *= .5; else if (u.lvl == 'wr') d *= .75;
  d = Math.max(.5, d);
  const t = (Date.now() - p.hist[0].ts) / DAY, s = t >= d ? 'bad' : t >= d * .7 ? 'wr' : 'ok';
  return { lim: d, t, st: s, txt: (s == 'bad' ? 'Atrasado · ' : s == 'wr' ? 'Perto do prazo · ' : 'No prazo · ') + t.toFixed(1) + ' d de ' + d.toFixed(1) + ' d' };
}

export const unseenPO = () => st.S.po.filter(p => poOpen(p) && poSla(p).st == 'bad' && p.seen != p.st + ':bad');
