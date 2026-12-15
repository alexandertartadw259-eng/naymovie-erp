export const DAY = 864e5;
let today = null;
export function setToday(iso) { today = iso; }
export const td = () => today || isoD(new Date());          // data daqui, não a de Londres (à noite já seria amanhã)
export const fd = s => s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(2, 4) : '—';
export const hm = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const isoD = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
export const dias = (c, d) => c && d ? Math.round((new Date(d + 'T00:00:00') - new Date(c + 'T00:00:00')) / DAY) + 1 : 0;
export const addDays = (c, n) => { const d = new Date(c + 'T00:00:00'); d.setDate(d.getDate() + n - 1); return isoD(d); };
export const d8 = i => i && i.length >= 10 ? i.slice(8, 10) + '/' + i.slice(5, 7) + '/' + i.slice(0, 4) : '';
export const dmm = i => i && i.length >= 10 ? i.slice(8, 10) + '/' + i.slice(5, 7) : '';
export const dAgo = ms => Math.max(0, Math.round((Date.now() - ms) / DAY));
