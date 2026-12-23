import { st } from '../state.js';
import { td } from './dates.js';
import { use, findU, cancS, RESA, isExt } from './stock.js';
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
// item cancelado na saída ou na separação
const cancItem = t => cancS(t) || !!(t.cf && t.cf.p && t.cf.p.st == 'canc');
// itens vivos do modelo nesta RM: fora os cancelados na saída e os cancelados na separação
const ativos = (x, eq) => x.items.filter(t => t.eq == eq && !cancItem(t));
// outra RM ativa (não x, por identidade ou id; não encerrada) com a unidade num item não cancelado
export const outraRMcom = (uid, x) => st.S.ex.find(y => y !== x && !(x && x.id != null && y.id == x.id) && y.phase != 'ENCERRADA'
  && (y.items || []).some(t => t.unit == uid && !cancItem(t)));
const diasAtras = iso => Math.round((new Date(td() + 'T00:00:00') - new Date(iso.slice(0, 10) + 'T00:00:00')) / 864e5);
const periodoRM = (eq, x) => use(eq, x.sp || td(), x.rp || x.sp || td());

// Checagens de estado da peça (BO, manutenção, conferência, indisponível, avaria), compartilhadas pelo veredito e pela situação agora.
// bos/mts/inds/us: registros de uma unidade, ou de todas as unidades de um modelo.
function checksEstado(bos, mts, inds, us) {
  const checks = [];
  bos = bos.filter(b => b.st != 'Fechado' && !b.rem);
  checks.push(bos.some(bloqueado) ? { k: 'bo', ok: 'bad', txt: 'Ocorrência aberta' }
    : bos.length ? { k: 'bo', ok: 'wr', txt: 'Ocorrência liberada pela Gestão' } : { k: 'bo', ok: 'ok', txt: 'Sem ocorrência' });
  const aberta = mts.some(m => m.st != 'Concluído');
  const rec = mts.filter(m => m.st == 'Concluído' && m.d_fim).map(m => diasAtras(m.d_fim)).filter(d => d >= 0 && d <= 7).sort((a, b) => a - b)[0];
  checks.push(aberta ? { k: 'mt', ok: 'bad', txt: 'Em manutenção' }
    : rec !== undefined ? { k: 'mt', ok: 'wr', txt: 'Voltou da manutenção há ' + rec + ' dia(s)' } : { k: 'mt', ok: 'ok', txt: 'Sem manutenção' });
  checks.push(us.some(u => u.st == 'quar') ? { k: 'conf', ok: 'bad', txt: 'Aguardando conferência' } : { k: 'conf', ok: 'ok', txt: 'Conferida' });
  checks.push(inds.length ? { k: 'ind', ok: 'bad', txt: 'Marcada como indisponível' } : { k: 'ind', ok: 'ok', txt: 'Disponível' });
  checks.push(us.some(u => u.st == 'leve') ? { k: 'avaria', ok: 'wr', txt: 'Avaria leve conhecida' } : { k: 'avaria', ok: 'ok', txt: 'Sem avaria' });
  return checks;
}

export function vereditoUnidade(uid, x) {
  const f = findU(uid);
  const u = f ? f.u : { id: uid }, eq = f ? f.eq : '';
  const S = st.S;
  const checks = checksEstado((S.bo || []).filter(b => b.unit == uid), (S.mt || []).filter(m => m.unit == uid), (S.ind || []).filter(m => m.unit == uid), [u]);
  const b = outraRMcom(uid, x);
  checks.push(b ? { k: 'outraRM', ok: 'bad', txt: 'Já está na RM ' + b.rm } : { k: 'outraRM', ok: 'ok', txt: 'Livre' });

  const its = ativos(x, eq);
  let acao;
  const mesma = its.find(t => t.unit == uid);
  if (mesma) acao = { tipo: 'nesta', tid: mesma.id };
  else {
    const vazio = its.find(t => !t.unit);
    // trocar só na separação, e nunca um item que já tem linha decidida: na saída a peça nova entra como extra
    const troca = x.phase == 'SEPARACAO' && its.find(t => t.unit && t.unit != uid && !(t.cf && (t.cf.p || t.cf.s)));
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
  // informativo (nunca muda a cor): BO e manutenção abertos do modelo
  const nBo = (st.S.bo || []).filter(b => b.eq == n && b.st != 'Fechado' && !b.rem).length;
  const nMt = (st.S.mt || []).filter(m => m.eq == n && m.st != 'Concluído').length;
  const info = [nBo ? 'Ocorrência aberta no modelo: ' + nBo : '', nMt ? 'Em manutenção no modelo: ' + nMt : ''].filter(Boolean);
  // a separação vai para o primeiro item com espaço (sep < qty); se todos estão completos, o excedente vai para o último
  const alvo = its.find(t => (t.sep || 0) < (t.qty || 0)) || its[its.length - 1];
  return { cor: pior(checks), checks, livre, sep, pedido, info, tid: alvo ? alvo.id : null };
}

export const motivosAtencao = checks => checks.filter(c => c.ok == 'wr').map(c => c.txt).join('; ');

// ---- Ficha e quadro de visibilidade ----
export const PARTES = [['agora', 'Situação agora'], ['res', 'Reservas e pré-reservas'], ['orc', 'Orçamentos'], ['mt', 'Manutenções'], ['bo', 'Ocorrências (B.O.)'], ['it', 'Itinerários'], ['ind', 'Indicadores']];
export const SETORES_QR = ['Locação', 'Comercial', 'Expedição', 'Estoque', 'Manutenção', 'Compras', 'Diretoria', 'Financeiro', 'Outro'];
const LOC = ['agora', 'res', 'orc', 'bo', 'it', 'ind'];
export const QR_PADRAO = {
  'Locação': LOC.slice(), 'Comercial': LOC.slice(),
  'Expedição': ['agora', 'res', 'mt', 'bo', 'it'],
  'Estoque': ['agora', 'res', 'mt', 'bo', 'it', 'ind'],
  'Manutenção': ['agora', 'mt', 'bo', 'ind'],
  'Compras': ['agora', 'mt', 'bo'],
  'Diretoria': ['agora', 'res', 'orc', 'mt', 'bo', 'ind'],
  'Financeiro': ['agora', 'orc', 'ind'],
  'Outro': ['agora'],
};

export function partesVisiveis(U, qrv) {
  if (U && (U.admin || U.f == 'Gestão')) return new Set(PARTES.map(p => p[0]));
  const L = (qrv && U && qrv[U.f]) || (U && QR_PADRAO[U.f]) || ['agora'];
  return new Set(['agora', ...L]);
}

const eh = (S, a) => ({
  bos: (S.bo || []).filter(b => a.tipo == 'u' ? b.unit == a.u.id : b.eq == a.eq),
  mts: (S.mt || []).filter(m => a.tipo == 'u' ? m.unit == a.u.id : m.eq == a.eq),
  inds: (S.ind || []).filter(m => a.tipo == 'u' ? m.unit == a.u.id : m.eq == a.eq),
  us: a.tipo == 'u' ? [a.u] : (S.units[a.eq] || []),
});

export function situacaoAgora(alvo) {
  const S = st.S, { bos, mts, inds, us } = eh(S, alvo);
  if (alvo.tipo == 'e') {
    const hoje = td(), r = use(alvo.eq, hoje, hoje);
    const nMt = mts.filter(m => m.st != 'Concluído').length, nBo = bos.filter(bloqueado).length, nQ = us.filter(u => u.st == 'quar').length;
    const cor = r.free < 1 ? 'bad' : (nBo || nMt || nQ) ? 'wr' : 'ok';
    const txt = [r.free + ' livre(s) hoje', nMt ? nMt + ' em manutenção' : '', nBo ? nBo + ' em BO' : '', nQ ? nQ + ' aguardando conferência' : ''].filter(Boolean).join(' · ');
    return { cor, txt, onde: 'No depósito: ' + r.free + ' · Em RM: ' + r.h };
  }
  const checks = checksEstado(bos, mts, inds, us);
  const cor = pior(checks);
  const pr = checks.find(c => c.ok == cor && cor != 'ok');
  const txt = pr ? pr.txt : 'Disponível';
  const bz = busy(alvo.u.id);
  const g = k => checks.find(c => c.k == k).ok;
  const onde = bz ? 'Na RM ' + bz.rm : g('mt') == 'bad' ? 'Em manutenção' : g('bo') == 'bad' ? 'Em BO' : g('conf') == 'bad' ? 'Aguardando conferência' : g('ind') == 'bad' ? 'Indisponível' : 'No depósito';
  return { cor, txt, onde };
}

const dia = iso => iso ? String(iso).slice(0, 10) : '';
const ms = iso => { const [y, m, d] = dia(iso).split('-').map(Number); return Date.UTC(y, m - 1, d); };
const porData = (f, desc = true) => (a, b) => (desc ? -1 : 1) * String(f(a) || '').localeCompare(String(f(b) || ''));

const SAIU = new Set(['EM_CAMPO', 'CONFERINDO_RETORNO', 'ENCERRADA']);

export function ficha(alvo, partes) {
  const S = st.S, eq = alvo.eq, hoje = td(), uid = alvo.tipo == 'u' ? alvo.u.id : null;
  const { bos, mts } = eh(S, alvo);
  const rms = S.ex.filter(x => SAIU.has(x.phase) && (x.items || []).some(t => !cancS(t) && (uid ? t.unit == uid : t.eq == eq)));
  const resm = RESA().filter(r => r.eq == eq && !isExt(r) && r.s != 'CANCELADO');
  const per = r => (r.c || '') + (r.d && r.d != r.c ? ' a ' + r.d : '');
  const rItem = r => ({ t: 'RM ' + (r.rm || '—') + ' · ' + r.job, s: r.s + (uid ? ' · do modelo' : ''), d: per(r) });
  const rmItem = x => ({ t: 'RM ' + x.rm + ' · ' + x.job, s: 'Saída ' + (x.sp || '—') + ' · Retorno ' + (x.rp || '—') + (x.it && x.it.local ? ' · ' + x.it.local : ''),
    d: [x.ret_by ? 'Retirou: ' + x.ret_by : '', x.dev_by ? 'Devolveu: ' + x.dev_by : ''].filter(Boolean).join(' · ') });
  // próximas reservas em ordem crescente: o resumo do cartão é a próxima
  const futuras = resm.filter(r => (r.d || r.c) >= hoje).sort(porData(r => r.c, false)).map(rItem);
  const passadas = (uid ? rms.slice().sort(porData(x => x.sp)).map(x => ({ t: 'RM ' + x.rm + ' · ' + x.job, s: 'Saiu ' + (x.sp || '—') + ' · Retorno ' + (x.rp || '—'), d: x.cli || '' }))
    : resm.filter(r => (r.d || r.c) < hoje).sort(porData(r => r.c)).map(rItem));
  const orcs = (S.orc || []).filter(o => (o.items || []).some(i => i.d === eq)).sort(porData(o => (o.ini || '') + String(o.ts || '')))
    .map(o => ({ t: 'Orçamento ' + o.num + (o.rev ? ' rev ' + o.rev : ''), s: [o.cli, o.job].filter(Boolean).join(' · '), d: (o.fim || o.ini) >= hoje ? 'Futuro' : 'Passado' }));
  const mtl = mts.slice().sort(porData(m => m.ent)).map(m => ({ t: dia(m.ent) + ' · ' + (m.st || ''), s: m.serv || m.obs || '', d: m.lib ? 'Liberou: ' + m.lib : '' }));
  const bol = bos.slice().sort((a, b) => (b.ts || 0) - (a.ts || 0)).map(b => ({ t: 'BO ' + b.id, s: (b.desc || '') + (b.st == 'Fechado' ? ' · Fechado' : ' · Aberto'), d: b.lib ? 'Liberou: ' + b.lib : '' }));
  const itl = rms.slice().sort(porData(x => x.sp)).map(rmItem);
  // indicadores do ano corrente
  const ano = hoje.slice(0, 4), ini = Date.UTC(+ano, 0, 1), fimAno = Date.UTC(+ano, 11, 31), agora = ms(hoje);
  const decorridos = Math.round((agora - ini) / 864e5) + 1;
  const dias = new Set();
  rms.forEach(x => {
    if (!x.sp) return;
    const a = Math.max(ms(x.sp), ini), b = Math.min(ms(x.rp || x.sp), agora);
    for (let t = a; t <= b; t += 864e5) dias.add(t);
  });
  const saidas = rms.filter(x => dia(x.sp).slice(0, 4) == ano).length;
  const parado = mts.reduce((s, m) => {
    if (!m.ent) return s;
    const a = Math.max(ms(m.ent), ini), b = Math.min(m.d_fim ? ms(m.d_fim) : agora, fimAno);
    return s + Math.max(0, Math.round((b - a) / 864e5));
  }, 0);
  const indl = [{ t: 'Saídas no ano', s: String(saidas), d: '' }, { t: '% do tempo alugado', s: Math.round(100 * dias.size / decorridos) + '%', d: '' }, { t: 'Dias em manutenção', s: String(parado), d: '' }];

  const card = (k, titulo, itens, cor = 'n', n = itens.length) => ({ k, titulo, n, ultimo: itens.length ? itens[0].t : 'Nada registrado', cor, itens });
  const L = [];
  if (partes.has('res')) { L.push(card('res+', 'Próximas reservas', futuras)); L.push(card('res-', 'Reservas passadas', passadas)); }
  if (partes.has('orc')) L.push(card('orc', 'Orçamentos', orcs));
  if (partes.has('mt')) L.push(card('mt', 'Manutenções', mtl, mts.some(m => m.st != 'Concluído') ? 'wr' : 'n'));
  if (partes.has('bo')) L.push(card('bo', 'Ocorrências (B.O.)', bol, bos.some(bloqueado) ? 'bad' : 'n'));
  if (partes.has('it')) L.push(card('it', 'Itinerários', itl));
  if (partes.has('ind')) L.push(card('ind', 'Indicadores', indl, 'n', saidas));
  return { topo: situacaoAgora(alvo), cartoes: L };
}
