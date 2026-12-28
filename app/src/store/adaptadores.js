// Conversão entre o estado das telas (formato do protótipo: S, EQ, DATA) e as linhas das tabelas do Supabase.
// Funções puras: nada aqui fala com a rede. Campos do protótipo sem coluna própria vão para `extra`/`dados` e voltam iguais.

import { montarExp, extrairExp } from './adaptadores-exp.js';
import { CHECKLISTS } from '../domain/checklists.js';

const uuid = () => globalThis.crypto.randomUUID();
const iso = ms => new Date(ms).toISOString();
const ms = t => (t == null ? undefined : Date.parse(t));
const dia = t => (t ? String(t).slice(0, 10) : '');
const s0 = v => (v == null ? '' : v);                 // nulo do banco → '' na tela
const nul = v => (v === undefined || v === '' ? null : v);
const dt = v => (/^\d{4}-\d{2}-\d{2}/.test(v || '') ? String(v).slice(0, 10) : null);

function sem(o, chaves) { const r = {}; for (const k in o) if (!chaves.includes(k) && k !== '_id' && k !== '_k') r[k] = o[k]; return r; }
// Mais recente primeiro (as telas usam unshift); sem criado_em mantém a ordem do banco.
const recentes = rows => [...rows].sort((a, b) => (ms(b.criado_em) || 0) - (ms(a.criado_em) || 0));
function poe(o, k, v) { if (v !== null && v !== undefined) o[k] = v; }

// ---------------- tabelas → telas ----------------

export function montarCache(T) {
  const tab = n => T[n] || [];
  const nomeEq = new Map(tab('equipamentos').map(e => [e.id, e.nome]));
  const DATA = { eq: [], spec: {}, kit: {}, unm: {}, bo: [], ppl: [], chk: structuredClone(CHECKLISTS), res: [], ind: [], mt: [], canc: [], ex: [] };
  const S = { res: [], rx: [], ind: [], mt: [], orc: [], spec: {}, mode: {}, units: {}, kitx: {}, kmap: {}, co: {}, ev: [], dem: [], po: [], ape: [] };
  const EI_PATHS = {};

  for (const e of [...tab('equipamentos')].sort((a, b) => a.nome.localeCompare(b.nome, 'pt'))) {
    DATA.eq.push({ ...(e.extra || {}), _id: e.id, n: e.nome, p: s0(e.patrimonio), t: e.tipo, q: e.qtd });
    if (e.spec && Object.keys(e.spec).length) S.spec[e.nome] = e.spec;
    if (e.modo === 'u') S.mode[e.nome] = 'u';
    if (e.imagem) EI_PATHS[e.nome] = e.imagem;
  }

  [...tab('kit_itens')].sort((a, b) => a.ordem - b.ordem).forEach(k => {
    const n = nomeEq.get(k.equipamento_id); if (!n) return;
    (S.kitx[n] = S.kitx[n] || []).push([k.peca, k.qtd]);
  });
  for (const k of tab('kits_sem_vinculo')) {
    DATA.unm[k.nome] = k.pecas;
    if (k.vinculado_a && nomeEq.has(k.vinculado_a)) S.kmap[k.nome] = nomeEq.get(k.vinculado_a);
  }

  // eventos: mais novo primeiro
  const evs = [...tab('eventos')].sort((a, b) => ms(b.em) - ms(a.em) || b.id - a.id);
  const hist = new Map();
  for (const e of evs) {
    if (e.tipo === 'geral') { if (S.ev.length < 400) S.ev.push({ _id: e.id, ts: ms(e.em), eq: e.equipamento, txt: e.texto, by: e.autor_nome }); }
    else if (['unidade', 'manutencao', 'compra', 'bo', 'bo_frente', 'expedicao', 'exp_cancelada'].includes(e.tipo)) {
      const k = e.tipo + '|' + e.ref_id;
      if (!hist.has(k)) hist.set(k, []);
      hist.get(k).push({ ...(e.dados || { ts: ms(e.em), txt: e.texto, by: e.autor_nome }), _id: e.id });
    } else if (e.tipo === 'manutencao_historico') {
      DATA.bo.push({ eq: e.equipamento, ent: dia(e.em), obsE: String(e.texto || '').replace(/^Manutenção · /, '') });
    }
  }

  for (const u of tab('unidades')) {
    const n = nomeEq.get(u.equipamento_id); if (!n) continue;
    (S.units[n] = S.units[n] || []).push({ ...(u.extra || {}), id: u.id, sn: s0(u.serie), st: u.estado, ts: ms(u.desde),
      hist: (hist.get('unidade|' + u.id) || []).slice(0, 30) });
  }

  const R = new Map(tab('reservas').map(r => [r.id, r]));
  for (const i of tab('reserva_itens')) {
    const r = R.get(i.reserva_id); if (!r) continue;
    const o = { ...(i.extra || {}), _id: i.id, _rid: r.id, s: r.status, rm: s0(r.rm), job: r.job, v: s0(r.vendedor), eq: i.equipamento, q: i.qtd,
      c: s0(r.carregamento), d: s0(r.devolucao), o: i.origem || 'PRÓPRIO', fn: s0(i.fornecedor) };
    poe(o, 'mot', r.motivo_cancel);
    S.res.push(o);
  }

  for (const m of recentes(tab('manutencoes'))) {
    // registros da planilha não têm o id numérico do protótipo (as telas usam onclick="mtEdit(id)"): deriva um fixo do uuid
    const o = { id: parseInt(String(m.id).replace(/-/g, '').slice(-12), 16), ...(m.extra || {}), _id: m.id, eq: m.equipamento, qty: m.qtd, st: m.status, ent: dia(m.entrada), rm: s0(m.rm), obs: s0(m.ocorrido) };
    poe(o, 'unit', m.unidade_id); poe(o, 'bo', m.bo_ref); poe(o, 'lnk', m.ref_linha);
    poe(o, 'd_rep', m.inicio_reparo && dia(m.inicio_reparo)); poe(o, 'd_fim', m.conclusao && dia(m.conclusao));
    poe(o, 'by_in', m.entregou); poe(o, 'rec', m.recebeu); poe(o, 'lib', m.liberou); poe(o, 'serv', m.servico);
    const h = hist.get('manutencao|' + m.id); if (h) o.hist = h;
    S.mt.push(o);
  }

  for (const m of recentes(tab('indisponiveis'))) S.ind.push({ ...(m.extra || {}), _id: m.id, eq: m.equipamento, q: m.qtd, motivo: s0(m.motivo), local: s0(m.local), ent: dia(m.desde) });

  for (const o of recentes(tab('orcamentos'))) S.orc.push({ ...(o.dados || {}), _id: o.id, num: o.numero == null ? '' : o.numero, rev: o.revisao, items: o.itens, acc: !!o.listar_acessorios });

  for (const p of recentes(tab('pedidos_compra'))) {
    const o = { ...(p.extra || {}), _id: p.id, id: p.codigo, eq: p.equipamento, piece: p.peca, qty: p.qtd, urg: p.urgencia || 'Normal', desc: s0(p.descricao),
      st: p.etapa, mot: s0(p.motivo_espera), val: s0(p.valor) };
    poe(o, 'seen', p.visto); poe(o, 'parecer', p.parecer); poe(o, 'alD', p.alerta_dia && dia(p.alerta_dia));
    o.hist = hist.get('compra|' + p.id) || [{ ts: ms(p.etapa_desde) || ms(p.criado_em) || Date.now(), st: p.etapa, by: '' }];
    S.po.push(o);
  }

  const c = tab('empresa')[0];
  if (c) S.co = { nome: s0(c.nome), end: s0(c.endereco), cnpj: s0(c.cnpj), ie: s0(c.ie), cidade: s0(c.cidade), rodape: s0(c.rodape), qrv: c.qr_ver ?? null };

  for (const d of [...tab('demanda_perdida')].sort((a, b) => (ms(a.em) || 0) - (ms(b.em) || 0))) {
    // cancelamentos da planilha valem pela data em que aconteceram, não pela data da carga
    const ts = d.motivo === 'Cancelamento (planilha)' && d.inicio ? Date.parse(dia(d.inicio) + 'T12:00:00') : ms(d.em);
    const o = { ...(d.extra || {}), _id: d.id, ts, eq: d.equipamento, q: d.qtd };
    poe(o, 'mot', d.motivo); poe(o, 'job', d.job); poe(o, 'a', d.inicio && dia(d.inicio)); poe(o, 'b', d.fim && dia(d.fim));
    S.dem.push(o);
  }

  // nomes que os clientes usam nos pedidos: do mais antigo para o mais novo (vale o último)
  for (const a of [...tab('pedido_apelidos')].sort((a, b) => (ms(a.em) || 0) - (ms(b.em) || 0))) {
    const n = nomeEq.get(a.equipamento_id); if (n) S.ape.push({ _id: a.id, chave: a.chave, eq: n });
  }

  // tipos de equipamento (0019): sem a tabela (SQL não rodado) fica indefinido e o app usa os de fábrica
  const tipos = tab('tipos_equipamento');
  if (tipos.length) S.tipos = [...tipos].sort((a, b) => a.ordem - b.ordem || a.chave.localeCompare(b.chave)).map(t => ({ _id: t.id, k: t.chave, t: t.rotulo, n: t.nome, o: t.ordem }));

  Object.assign(S, montarExp(T, hist));
  return { DATA, S, EI_PATHS };
}

// ---------------- telas → tabelas ----------------

// Garante _id único em cada objeto da lista (cópias feitas com JSON levam o mesmo _id: a cópia ganha um novo).
// Percorre do fim para o começo: as telas põem cópias no início da lista (unshift), então o original (mais antigo) mantém o id.
function ids(lista, vistos) {
  for (const o of [...lista].reverse()) { if (!o._id || vistos.has(o._id)) o._id = uuid(); vistos.add(o._id); }
}

// Campos de grupo (a reserva) e do item, para o plano de gravação das reservas.
export function reservaDe(it) {
  return { rm: nul(it.rm), job: it.job || '(sem job)', vendedor: nul(it.v), carregamento: dt(it.c), devolucao: dt(it.d), status: it.s, motivo_cancel: nul(it.mot) };
}
const CAMPOS_RES = ['_rid', 's', 'rm', 'job', 'v', 'eq', 'q', 'c', 'd', 'o', 'fn', 'mot'];
export function itemLinha(it) {
  return { id: it._id, equipamento: it.eq, qtd: it.q, origem: it.o || 'PRÓPRIO', fornecedor: nul(it.fn), extra: sem(it, CAMPOS_RES) };
}

const CAMPOS_PO = ['id', 'eq', 'piece', 'qty', 'urg', 'desc', 'st', 'mot', 'val', 'seen', 'parecer', 'alD', 'hist'];
const CAMPOS_MT = ['eq', 'qty', 'st', 'ent', 'rm', 'obs', 'unit', 'bo', 'lnk', 'd_rep', 'd_fim', 'by_in', 'rec', 'lib', 'serv', 'hist'];

export function extrairLinhas(S, EQ) {
  const vistos = new Set();
  ids(EQ, vistos);
  const idEq = new Map(EQ.map(e => [e.n, e._id]));
  const L = { equipamentos: new Map(), unidades: new Map(), manutencoes: new Map(), indisponiveis: new Map(), orcamentos: new Map(), pedidos_compra: new Map(),
    demanda_perdida: new Map(), pedido_apelidos: new Map(), tipos_equipamento: new Map(), empresa: null, kits: new Map(), vinculos: new Map(), eventos: [], reservaItens: [] };
  const novo = (obj, linha) => { if (!obj._id) L.eventos.push({ linha, obj }); };

  for (const e of EQ) {
    L.equipamentos.set(e._id, { id: e._id, nome: e.n, patrimonio: e.p ?? null, tipo: e.t || 'Sem tipo', qtd: e.q,
      modo: S.mode?.[e.n] === 'u' ? 'u' : 'q', spec: S.spec?.[e.n] || {}, extra: sem(e, ['n', 'p', 't', 'q']) });
  }

  for (const n in S.units || {}) {
    const eid = idEq.get(n); if (!eid) continue;
    for (const u of S.units[n]) {
      L.unidades.set(u.id, { id: u.id, equipamento_id: eid, serie: nul(u.sn), estado: u.st, desde: iso(u.ts || Date.now()), extra: sem(u, ['id', 'sn', 'st', 'ts', 'hist']) });
      for (const h of u.hist || []) novo(h, { tipo: 'unidade', ref_id: u.id, equipamento: n, texto: h.txt || '', dados: sem(h, []) });
    }
  }

  for (const n in S.kitx || {}) { const eid = idEq.get(n); if (eid) L.kits.set(eid, S.kitx[n].map(([p, q]) => [p, q])); }
  for (const k in S.kmap || {}) L.vinculos.set(k, idEq.get(S.kmap[k]) ?? null);

  ids(S.res || [], vistos);
  L.reservaItens = S.res || [];

  ids(S.mt || [], vistos);
  for (const m of S.mt || []) {
    L.manutencoes.set(m._id, { id: m._id, equipamento: m.eq, qtd: m.qty, status: m.st, entrada: dt(m.ent), rm: m.rm ?? null, ocorrido: m.obs ?? null,
      unidade_id: nul(m.unit), bo_ref: nul(m.bo), ref_linha: nul(m.lnk), inicio_reparo: dt(m.d_rep), conclusao: dt(m.d_fim),
      entregou: m.by_in ?? null, recebeu: m.rec ?? null, liberou: m.lib ?? null, servico: m.serv ?? null, extra: sem(m, CAMPOS_MT) });
    for (const h of m.hist || []) novo(h, { tipo: 'manutencao', ref_id: m._id, equipamento: m.eq, texto: 'Manutenção: ' + (h.st || ''), dados: sem(h, []) });
  }

  ids(S.ind || [], vistos);
  for (const m of S.ind || []) L.indisponiveis.set(m._id, { id: m._id, equipamento: m.eq, qtd: m.q || 1, motivo: nul(m.motivo), local: nul(m.local),
    desde: dt(m.ent), extra: sem(m, ['eq', 'q', 'motivo', 'local', 'ent']) });

  ids(S.orc || [], vistos);
  for (const o of S.orc || []) L.orcamentos.set(o._id, { id: o._id, numero: o.num === '' || o.num == null ? null : +o.num || null, revisao: o.rev || 'A',
    itens: o.items || [], listar_acessorios: !!o.acc, dados: sem(o, ['num', 'rev', 'items', 'acc']) });

  ids(S.po || [], vistos);
  for (const p of S.po || []) {
    L.pedidos_compra.set(p._id, { id: p._id, codigo: p.id, equipamento: p.eq, peca: p.piece, qtd: p.qty, urgencia: p.urg || 'Normal', descricao: nul(p.desc),
      etapa: p.st, motivo_espera: nul(p.mot), valor: nul(p.val), visto: nul(p.seen), parecer: nul(p.parecer), alerta_dia: dt(p.alD), extra: sem(p, CAMPOS_PO) });
    for (const h of [...(p.hist || [])].reverse()) novo(h, { tipo: 'compra', ref_id: p._id, equipamento: p.eq, texto: 'Compra: ' + (h.st || ''), dados: sem(h, []) });
  }

  if (S.co) L.empresa = { id: 1, nome: S.co.nome || '', endereco: S.co.end ?? null, cnpj: S.co.cnpj ?? null, ie: S.co.ie ?? null, cidade: S.co.cidade ?? null, rodape: S.co.rodape ?? null, qr_ver: S.co.qrv ?? null };

  ids(S.dem || [], vistos);
  for (const d of S.dem || []) L.demanda_perdida.set(d._id, { id: d._id, equipamento: d.eq, qtd: d.q || 1, motivo: nul(d.mot), job: nul(d.job),
    inicio: dt(d.a), fim: dt(d.b), extra: sem(d, ['ts', 'eq', 'q', 'mot', 'job', 'a', 'b']) });

  ids(S.ape || [], vistos);
  for (const a of S.ape || []) { const e = idEq.get(a.eq); if (e) L.pedido_apelidos.set(a._id, { id: a._id, chave: a.chave, equipamento_id: e }); }
  ids(S.tipos || [], vistos);
  for (const t of S.tipos || []) L.tipos_equipamento.set(t._id, { id: t._id, chave: t.k, nome: t.n, rotulo: t.t, ordem: t.o ?? 0 });

  extrairExp(S, L, novo, lista => ids(lista, vistos));

  for (const e of S.ev || []) novo(e, { tipo: 'geral', equipamento: e.eq ?? null, texto: e.txt || '', autor_nome: e.by ?? null });

  return L;
}
