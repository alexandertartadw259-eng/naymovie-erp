// Conflitos de reservas e estoque (aba Conflitos em Equipamentos). Só leitura: calcula com os dados atuais.
// Spec: docs/superpowers/specs/2026-12-15-conflitos-design.md
import { st } from '../state.js';
import { td, dias, addDays, dmm } from './dates.js';
import { RESA, use, isExt, rk } from './stock.js';

export const TIPOS_CONFLITO = [
  { k: 'acima', t: 'Reservado acima do estoque', nivel: 'critico' },
  { k: 'vencida', t: 'Devolução vencida', nivel: 'critico' },
  { k: 'saida', t: 'Saída não registrada', nivel: 'atencao' },
  { k: 'cadastro', t: 'Fora do cadastro', nivel: 'atencao' },
  { k: 'periodo', t: 'Período suspeito', nivel: 'aviso' },
  { k: 'pre', t: 'Pré-reserva estoura', nivel: 'aviso' },
  { k: 'duplicada', t: 'Linha duplicada', nivel: 'aviso' },
];
const NIVEL = Object.fromEntries(TIPOS_CONFLITO.map(t => [t.k, t.nivel]));
const JANELA = 120;
const ativa = r => r.s != 'CANCELADO' && r.s != 'DEVOLVIDO';
// linhas iguais em tudo (fornecedor também) são repetição
export const chaveLinha = x => [x.eq, x.q, x.o || 'PRÓPRIO', x.o == 'PARCEIRO' || x.o == 'TERCEIRO' ? x.fn || '' : '', x.s].join('|');
const passou = (a, b) => dias(a, b) - 1;          // dias corridos de a até b
const plural = n => n + (n == 1 ? ' dia' : ' dias');

export function conflitos(hoje = td()) {
  const S = st.S, out = [], fim = addDays(hoje, JANELA + 1);
  const cad = new Set(st.EQ.map(e => e.n));
  const RA = RESA().filter(ativa);
  const grupos = new Map();                          // rk → linhas ativas da RM
  RA.forEach(r => { const k = rk(r); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(r); });
  const exAtiva = new Map(), exSaiu = new Set();
  S.ex.forEach(x => {
    if (!x.rk) return;
    if (x.phase != 'ENCERRADA') exAtiva.set(x.rk, x);
    if (['EM_CAMPO', 'CONFERINDO_RETORNO', 'ENCERRADA'].includes(x.phase)) exSaiu.add(x.rk);
  });
  const add = (k, o) => out.push({ k, nivel: NIVEL[k], ...o });
  const daRM = (L, k, motivo, extra = {}) => {
    const r = L[0];
    add(k, { rm: String(r.rm || ''), job: r.job || '', c: r.c || '', d: r.d || '', chave: rk(r), motivo,
      eqs: [...new Set(L.map(x => x.eq))], ...extra });
  };

  // por RM: vencida, saída, período, cadastro, duplicada
  for (const [k, L] of grupos) {
    const r = L[0], prop = L.filter(x => !isExt(x));
    const alug = prop.filter(x => x.s == 'ALUGADO'), reserv = prop.filter(x => x.s == 'RESERVADO');   // a RM pode ter situações misturadas
    if (alug.length && r.d && r.d < hoje && !exAtiva.has(k)) {
      const n = passou(r.d, hoje);
      daRM(alug, 'vencida', `Devolução era ${dmm(r.d)} (${plural(n)}). O sistema já conta como livre.`);
    }
    if (reserv.length && r.c && r.c < hoje && !exSaiu.has(k))
      daRM(reserv, 'saida', `Saída era ${dmm(r.c)} e a reserva continua RESERVADO.`, exAtiva.has(k) ? { exId: exAtiva.get(k).id } : {});
    if (!r.c || !r.d) daRM(L, 'periodo', 'Data de carregamento ou de devolução vazia.');
    else if (r.d < r.c) daRM(L, 'periodo', 'Devolução antes do carregamento.');
    else if (passou(r.c, r.d) > JANELA) daRM(L, 'periodo', `Período de ${plural(passou(r.c, r.d))}.`);
    const fora = new Set();
    prop.forEach(x => { if (!cad.has(x.eq) && !fora.has(x.eq)) { fora.add(x.eq);
      daRM([x], 'cadastro', 'Nome não existe no cadastro: não desconta estoque.', { eq: x.eq, q: x.q }); } });
    const vistos = new Map();
    L.forEach(x => { const c = chaveLinha(x); vistos.set(c, (vistos.get(c) || 0) + 1); });
    for (const [c, n] of vistos) if (n > 1) {
      const eq = c.split('|')[0];
      daRM(L.filter(x => x.eq == eq), 'duplicada', `${eq} aparece ${n} vezes nesta reserva.`, { eq });
    }
  }

  // expedição que já saiu com retorno vencido
  S.ex.forEach(x => {
    if (!['EM_CAMPO', 'CONFERINDO_RETORNO'].includes(x.phase) || !x.rp || x.rp >= hoje) return;
    add('vencida', { rm: String(x.rm || ''), job: x.job || '', c: x.sp || '', d: x.rp, chave: x.rk || '', exId: x.id,
      eqs: [...new Set((x.items || []).map(i => i.eq))],
      motivo: `Retorno era ${dmm(x.rp)} (${plural(passou(x.rp, hoje))}). O sistema já conta como livre.` });
  });

  // por modelo: acima do estoque e pré-reserva que estoura (dias testados: hoje e cada início na janela)
  const dias_ = new Map(), pres = [];
  const marca = (n, c) => { if (!cad.has(n) || !c) return; if (!dias_.has(n)) dias_.set(n, new Set([hoje])); if (c > hoje && c <= fim) dias_.get(n).add(c); };
  RA.forEach(r => { if (isExt(r)) return; if ((r.d || r.c) >= hoje) marca(r.eq, r.c); if (r.s == 'PRÉ-RESERVA' && (r.d || r.c) >= hoje && r.c <= fim) pres.push(r); });
  S.ex.forEach(x => { if (x.phase != 'ENCERRADA' && (x.rp || x.sp) >= hoje) (x.items || []).forEach(i => marca(i.eq, x.sp)); });
  // estimativa rápida (reserva + itens de expedição, sem descontar nada): nunca menor que o ocupado de use();
  // use() só roda quando a estimativa estoura o estoque. Acessório que sai junto não entra aqui: falta dele avisa na reserva
  const porEq = new Map(), pega = (n, o) => { if (!porEq.has(n)) porEq.set(n, []); porEq.get(n).push(o); };
  RA.forEach(r => { if (!isExt(r) && r.s != 'PRÉ-RESERVA') pega(r.eq, { c: r.c, d: r.d || r.c, q: +r.q || 0 }); });
  S.ex.forEach(x => { if (x.phase != 'ENCERRADA') (x.items || []).forEach(i => { if (!i.ext) pega(i.eq, { c: x.sp, d: x.rp || x.sp, q: +i.qty || 0 }); }); });
  // modelos com manutenção, ocorrência, indisponível ou unidade em quarentena: a estimativa não basta, use() decide
  const fora = new Set([...(S.mt || []), ...(S.bo || []), ...(S.ind || [])].map(m => m.eq));
  for (const n in (S.units || {})) if (S.units[n].some(u => u.st == 'quar')) fora.add(n);
  for (const f of S.fk || []) if (f.open) fora.add(f.name);
  const qtd = new Map(st.EQ.map(e => [e.n, +e.q || 0]));
  for (const [n, D] of dias_) {
    let pior = null;
    const q = qtd.get(n) || 0, L = porEq.get(n) || [];
    for (const dia of D) {
      const est = L.reduce((s, o) => s + (o.c && o.c <= dia && o.d >= dia ? o.q : 0), 0);
      if (est <= q && !fora.has(n)) continue;
      const u = use(n, dia, dia, true); if (u.free < 0 && (!pior || u.free < pior.u.free)) pior = { dia, u };
    }
    if (!pior) continue;
    const { u, dia } = pior, rms = [...new Set(u.hard.map(h => h.rm).filter(Boolean))];
    let motivo = `Existem ${u.q}, há ${u.h} reservados em ${dmm(dia)}` + (rms.length ? ` (RMs ${rms.join(', ')})` : '');
    if (u.man + u.ind > 0) motivo += ` · ${u.man + u.ind} em manutenção/indisponível`;
    add('acima', { eq: n, rm: rms.join(', '), job: '', c: dia, d: dia, q: -u.free, motivo, eqs: [n] });
  }
  const preVisto = new Set();
  pres.forEach(r => {
    const dia = r.c > hoje ? r.c : hoje, chave = rk(r) + '|' + r.eq;
    if (preVisto.has(chave) || !cad.has(r.eq)) return; preVisto.add(chave);
    const u = use(r.eq, dia, dia, true);
    if (u.free >= 0 && u.free - u.sf < 0)
      add('pre', { eq: r.eq, rm: String(r.rm || ''), job: r.job || '', c: r.c || '', d: r.d || '', chave: rk(r), q: r.q, eqs: [r.eq],
        motivo: `Se confirmada, faltam ${u.sf - u.free} de ${r.eq} em ${dmm(dia)}.` });
  });

  const ordem = Object.fromEntries(TIPOS_CONFLITO.map((t, i) => [t.k, i]));
  return out.sort((a, b) => ordem[a.k] - ordem[b.k] || String(a.eq || a.rm).localeCompare(String(b.eq || b.rm), 'pt'));
}

export function conflitosDoEquip(n, lista = conflitos()) {
  return lista.filter(c => c.eq == n || (c.eqs || []).includes(n));
}

// Nome do cadastro para trocar com um clique: só quando todas as palavras do nome (sem acento, maiúscula ou pontuação)
// estão num único equipamento do cadastro. Na dúvida, '' (o botão vira "Abrir reserva").
const palavrasDe = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
export function sugerirNome(nome) {
  const w = palavrasDe(nome);
  if (!w.length) return '';
  const C = st.EQ.filter(e => { const p = new Set(palavrasDe(e.n)); return w.every(x => p.has(x)); });
  return C.length == 1 ? C[0].n : '';
}

// Conflitos agrupados por modelo: cada conflito entra em todos os modelos que cita (eq e eqs), modelos em ordem alfabética.
export function porEquipamento(lista) {
  const m = new Map();
  lista.forEach(c => new Set([c.eq, ...(c.eqs || [])].filter(Boolean)).forEach(e => { if (!m.has(e)) m.set(e, []); m.get(e).push(c); }));
  return [...m].sort((a, b) => a[0].localeCompare(b[0], 'pt')).map(([eq, itens]) => ({ eq, itens }));
}
