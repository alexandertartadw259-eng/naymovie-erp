import { st } from '../state.js';
import { td } from './dates.js';
import { use, findU, cancS } from './stock.js';
import { busy } from './status.js';
import { bloqueado } from './bo.js';

// Etiquetas QR do equipamento e regras do veredito da separação (funções puras sobre st.S / st.EQ).
export const linkQR = (base, tipo, id) => base + '#qr/' + tipo + '/' + id;

const dec = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };

export function lerEtiqueta(txt) {
  const t = String(txt || '').trim();
  if (!t) return null;
  const m = t.match(/#qr\/([ue])\/(.+)$/);
  if (m) {
    const id = dec(m[2]);
    if (m[1] == 'u') { const f = findU(id); return f ? { tipo: 'u', u: f.u, eq: f.eq } : null; }
    const e = st.EQ.find(e => e._id && e._id == id) || st.EQ.find(e => e.n == id);
    return e ? { tipo: 'e', eq: e.n } : null;
  }
  const f = findU(t);
  if (f) return { tipo: 'u', u: f.u, eq: f.eq };
  const low = t.toLowerCase();
  for (const n in st.S.units) {
    const u = st.S.units[n].find(x => x.sn && String(x.sn).toLowerCase() == low);
    if (u) return { tipo: 'u', u, eq: n };
  }
  return null;
}

const pior = L => L.some(c => c.ok == 'bad') ? 'bad' : L.some(c => c.ok == 'wr') ? 'wr' : 'ok';
const ativos = (x, eq) => x.items.filter(t => t.eq == eq && !cancS(t));
const diasAtras = iso => Math.round((new Date(td() + 'T00:00:00') - new Date(iso.slice(0, 10) + 'T00:00:00')) / 864e5);
const periodoRM = (eq, x) => use(eq, x.sp || td(), x.rp || x.sp || td());

export function vereditoUnidade(uid, x) {
  const f = findU(uid);
  const u = f ? f.u : { id: uid }, eq = f ? f.eq : '';
  const S = st.S, checks = [];
  const bos = (S.bo || []).filter(b => b.unit == uid && b.st != 'Fechado' && !b.rem);
  checks.push(bos.some(bloqueado) ? { k: 'bo', ok: 'bad', txt: 'Ocorrência aberta' }
    : bos.length ? { k: 'bo', ok: 'wr', txt: 'Ocorrência liberada pela Gestão' } : { k: 'bo', ok: 'ok', txt: 'Sem ocorrência' });
  const mts = (S.mt || []).filter(m => m.unit == uid);
  const aberta = mts.some(m => m.st != 'Concluído');
  const rec = mts.filter(m => m.st == 'Concluído' && m.d_fim).map(m => diasAtras(m.d_fim)).filter(d => d <= 7).sort((a, b) => a - b)[0];
  checks.push(aberta ? { k: 'mt', ok: 'bad', txt: 'Em manutenção' }
    : rec !== undefined ? { k: 'mt', ok: 'wr', txt: 'Voltou da manutenção há ' + rec + ' dia(s)' } : { k: 'mt', ok: 'ok', txt: 'Sem manutenção' });
  checks.push(u.st == 'quar' ? { k: 'conf', ok: 'bad', txt: 'Aguardando conferência' } : { k: 'conf', ok: 'ok', txt: 'Conferida' });
  checks.push(u.st == 'leve' ? { k: 'avaria', ok: 'wr', txt: 'Avaria leve conhecida' } : { k: 'avaria', ok: 'ok', txt: 'Sem avaria' });
  const b = busy(uid);
  checks.push(b && b !== x && !(x.id != null && b.id == x.id) ? { k: 'outraRM', ok: 'bad', txt: 'Já está na RM ' + b.rm } : { k: 'outraRM', ok: 'ok', txt: 'Livre' });

  const its = ativos(x, eq);
  let acao;
  const mesma = its.find(t => t.unit == uid);
  if (mesma) acao = { tipo: 'nesta', tid: mesma.id };
  else {
    const vazio = its.find(t => !t.unit);
    const troca = its.find(t => t.unit && t.unit != uid && !(t.cf && t.cf.p));
    acao = vazio ? { tipo: 'preencher', tid: vazio.id } : troca ? { tipo: 'trocar', tid: troca.id } : { tipo: 'extra' };
  }
  const per = acao.tipo == 'extra' && periodoRM(eq, x).free < 1;
  checks.push(per ? { k: 'periodo', ok: 'bad', txt: 'Sem quantidade livre no período' } : { k: 'periodo', ok: 'ok', txt: 'Há quantidade no período' });
  checks.push(its.length ? { k: 'nestaRM', ok: 'ok', txt: 'Na lista desta RM' } : { k: 'nestaRM', ok: 'wr', txt: 'Fora da lista desta RM (entra como item extra)' });
  return { cor: pior(checks), checks, acao };
}

export function vereditoModelo(n, x, q) {
  const its = ativos(x, n);
  const sep = its.reduce((s, t) => s + (t.sep || 0), 0), pedido = its.reduce((s, t) => s + (t.qty || 0), 0);
  const livre = periodoRM(n, x).free;
  const checks = [];
  const exc = Math.max(0, sep + q - pedido);
  checks.push(exc > livre ? { k: 'periodo', ok: 'bad', txt: 'Sem quantidade livre no período' } : { k: 'periodo', ok: 'ok', txt: 'Há quantidade no período' });
  checks.push(its.length ? { k: 'nestaRM', ok: 'ok', txt: 'Na lista desta RM' } : { k: 'nestaRM', ok: 'wr', txt: 'Fora da lista desta RM (entra como item extra)' });
  return { cor: pior(checks), checks, livre, sep, pedido, tid: its.length ? its[0].id : null };
}

export const motivosAtencao = checks => checks.filter(c => c.ok == 'wr').map(c => c.txt).join('; ');
