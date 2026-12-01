export const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const nz = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function subseq(t, x) {
  let i = -1, last = -1;
  for (const c of t) { const j = x.indexOf(c, i + 1); if (j < 0 || (last >= 0 && j - last > 3)) return false; i = j; last = j; }
  return true;
}

// Pontua a semelhança de q com txt; -1 = não combina.
export function fz(q, txt) {
  const x = nz(txt), T = nz(q).split(/\s+/).filter(Boolean);
  if (!T.length) return 0;
  let s = 0;
  for (const t of T) {
    const i = x.indexOf(t);
    if (i >= 0) s += (i == 0 || x[i - 1] == ' ') ? 4 : 2;
    else if (t.length >= 3 && subseq(t, x)) s += 1;
    else return -1;
  }
  return s;
}
export const smart = (q, txt) => fz(q, txt) >= 0;
