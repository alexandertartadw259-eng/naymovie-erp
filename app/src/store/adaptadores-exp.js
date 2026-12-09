// Etapa 6: conversão da expedição (itens, conferência por linha, retornos, histórico), BO, faltas conhecidas,
// expedições canceladas, arquivamentos e checklists entre o formato do protótipo e as linhas das tabelas.
// Funções puras. O que não tem coluna própria vai para `extra` e volta igual.

const ms = t => (t == null ? undefined : Date.parse(t));
const dia = t => (t ? String(t).slice(0, 10) : '');
const s0 = v => (v == null ? '' : v);
const nul = v => (v === undefined || v === '' ? null : v);
const dt = v => (/^\d{4}-\d{2}-\d{2}/.test(v || '') ? String(v).slice(0, 10) : null);
function sem(o, chaves) { const r = {}; for (const k in o) if (!chaves.includes(k) && k !== '_id' && k !== '_k') r[k] = o[k]; return r; }
function poe(o, k, v) { if (v !== null && v !== undefined) o[k] = v; }
const num = c => (/^\d+$/.test(String(c)) ? Number(c) : c);
const tsDe = r => (r.extra && r.extra.ts) ?? ms(r.criado_em) ?? ms(r.em) ?? 0;

// UUID determinístico (versão 8): o mesmo texto dá sempre o mesmo id. Quatro FNV-1a de 32 bits com sementes diferentes.
export function uuidDe(texto) {
  const s = String(texto);
  let hex = '';
  for (const semente of [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b]) {
    let h = semente >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12;
    hex += (h >>> 0).toString(16).padStart(8, '0');
  }
  const v = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${v}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const CAMPOS_EX = ['id', 'rm', 'job', 'cli', 'sp', 'rp', 'phase', 'ret_by', 'ret_doc', 'dev_by', 'dev_doc', 'it', 'items', 'log', 'rets', '_rsv'];
// chave da reserva (a mesma de domain/stock.js rk): a expedição guarda em x.rk de qual reserva saiu
const rkDe = r => (r.rm || '') + '|' + r.job + '|' + r.c + '|' + r.d;
const CAMPOS_IT = ['id', 'eq', 'qty', 'unit', 'es', 'er', 'os_o', 'or_o', 'retDone', 'boDone', 'cf', 'ac'];
const CAMPOS_LN = ['st', 'q0', 'q', 'm', 'o'];
const CAMPOS_RET = ['id', 'trouxe', 'recebeu', 'early', 'final', 'lines'];
const CAMPOS_BO = ['id', 'eq', 'unit', 'pat', 'rm', 'qty', 'desc', 'st', 'rem', 'dev', 'hist', 'fr', 'parecer', 'motivo', 'lib', 'libPor', 'fechado'];
const CAMPOS_FR = ['tipo', 'titulo', 'setor', 'pessoa', 'st', 'valor', 'mt', 'po', 'hist'];
const CAMPOS_FK = ['id', 'eq', 'idx', 'name', 'q', 'rm', 'open'];
const CAMPOS_ARQ = ['file', 'rms', 'by'];

// ---------------- tabelas → telas ----------------
// hist: Map 'tipo|ref_id' → entradas (mais novo primeiro), montado por montarCache a partir de `eventos`.
export function montarExp(T, hist) {
  const tab = n => T[n] || [];
  const porPai = (rows, campo) => { const m = new Map(); for (const r of rows) { if (!m.has(r[campo])) m.set(r[campo], []); m.get(r[campo]).push(r); } return m; };
  const linhas = porPai(tab('exp_linhas'), 'exp_item_id');
  const itens = porPai(tab('exp_itens'), 'expedicao_id');
  const rets = porPai(tab('retornos'), 'expedicao_id');

  const item = i => {
    const t = { ...(i.extra || {}), _id: i.id, id: num(i.codigo), eq: i.equipamento, qty: i.qtd, es: s0(i.estado_saida), er: s0(i.estado_retorno),
      os_o: s0(i.obs_saida), or_o: s0(i.obs_retorno) };
    poe(t, 'unit', i.unidade_id);
    if (i.retorno_feito) t.retDone = true;
    if (i.bo_feito) t.boDone = true;
    for (const l of linhas.get(i.id) || []) {
      const o = { ...(l.extra || {}), st: l.status };
      poe(o, 'q0', l.qtd_prevista); poe(o, 'q', l.qtd); poe(o, 'm', l.motivo); poe(o, 'o', l.obs); poe(o, 'from', l.veio_de);
      if (l.idx === 'm') (t.cf = t.cf || {})[l.fase] = o;
      else { t.ac = t.ac || {}; (t.ac[l.idx] = t.ac[l.idx] || {})[l.fase] = o; }
    }
    return t;
  };

  const ex = [...tab('expedicoes')].sort((a, b) => (ms(b.criado_em) || 0) - (ms(a.criado_em) || 0)).map(e => {
    const x = { ...(e.extra || {}), _id: e.id, id: e.codigo, rm: s0(e.rm), job: e.job, cli: s0(e.cliente), sp: dia(e.saida_prevista), rp: dia(e.retorno_previsto), phase: e.fase };
    if (e.reserva_id) x._rsv = e.reserva_id;              // reserva ligada no banco (fica se a chave deixar de achar a reserva)
    poe(x, 'ret_by', e.retirou_nome); poe(x, 'ret_doc', e.retirou_doc); poe(x, 'dev_by', e.devolveu_nome); poe(x, 'dev_doc', e.devolveu_doc);
    if (e.itinerario && Object.keys(e.itinerario).length) x.it = e.itinerario;
    x.items = [...(itens.get(e.id) || [])].sort((a, b) => a.ordem - b.ordem).map(item);
    x.log = [...(hist.get('expedicao|' + e.id) || [])].reverse();
    x.rets = [...(rets.get(e.id) || [])].sort((a, b) => tsDe(a) - tsDe(b)).map(r => ({ ...(r.extra || {}), _id: r.id, id: r.codigo,
      trouxe: s0(r.trouxe), recebeu: s0(r.recebeu), early: !!r.antes_do_prazo, final: !!r.final, lines: r.linhas || [] }));
    return x;
  });

  const frentes = porPai(tab('bo_frentes'), 'bo_id');
  const frente = f => {
    const o = { ...(f.extra || {}), _id: f.id, tipo: f.tipo, setor: f.setor, st: f.status };
    poe(o, 'titulo', f.titulo); poe(o, 'pessoa', f.pessoa); poe(o, 'valor', f.valor == null ? null : Number(f.valor));
    poe(o, 'mt', f.manutencao_id); poe(o, 'po', f.pedido_id);
    o.hist = hist.get('bo_frente|' + f.id) || [];
    return o;
  };
  const bo = [...tab('bos')].sort((a, b) => tsDe(b) - tsDe(a)).map(b => {
    const o = { ...(b.extra || {}), _id: b.id, id: b.codigo, eq: b.equipamento, unit: s0(b.unidade_id), rm: s0(b.rm), qty: b.qtd, desc: s0(b.descricao),
      st: b.status, dev: !!b.pecas_devolvidas, hist: hist.get('bo|' + b.id) || [] };
    poe(o, 'pat', b.patrimonio);
    if (b.lembrete) o.rem = true;
    poe(o, 'parecer', b.parecer); poe(o, 'motivo', b.motivo_fechamento); poe(o, 'lib', ms(b.liberado_em)); poe(o, 'libPor', b.liberado_por); poe(o, 'fechado', ms(b.fechado_em));
    const F = frentes.get(b.id);
    if (F) o.fr = [...F].sort((x, y) => tsDe(x) - tsDe(y)).map(frente);
    return o;
  });

  const fk = [...tab('faltas_conhecidas')].sort((a, b) => tsDe(a) - tsDe(b)).map(f => ({ ...(f.extra || {}), _id: f.id, id: f.codigo, eq: f.equipamento,
    idx: f.idx, name: f.peca, q: f.qtd, rm: s0(f.rm), open: !!f.aberta }));

  const arch = [...tab('arquivamentos')].sort((a, b) => tsDe(b) - tsDe(a)).map(a => ({ ...(a.extra || {}), _id: a.id, by: s0(a.autorizado_nome), file: a.arquivo, rms: a.rms || [] }));
  const lastBackup = arch.length ? Math.max(...arch.map(a => a.ts || 0)) : undefined;

  const chk = {};
  for (const c of tab('checklist_marcas')) (chk[c.chave] = chk[c.chave] || {})[c.idx] = !!c.feito;

  const exc = hist.get('exp_cancelada|null') || [];
  return { ex, exc, bo, fk, arch, chk, lastBackup };
}

// ---------------- telas → tabelas ----------------
// L: objeto de extrairLinhas; novo(obj, linha): registra evento ainda não gravado; ids(lista): garante _id único.
export function extrairExp(S, L, novo, ids) {
  for (const t of ['expedicoes', 'exp_itens', 'exp_linhas', 'retornos', 'bos', 'bo_frentes', 'faltas_conhecidas', 'arquivamentos', 'checklist_marcas']) L[t] = new Map();
  const exDe = new Map(), retDe = new Map();

  ids(S.ex || []);
  const rid = new Map();
  for (const r of S.res || []) if (r._rid && !rid.has(rkDe(r))) rid.set(rkDe(r), r._rid);
  for (const x of S.ex || []) {
    exDe.set(x.id, x._id);
    L.expedicoes.set(x._id, { id: x._id, codigo: x.id, rm: nul(x.rm), job: x.job || '(sem job)', cliente: nul(x.cli), saida_prevista: dt(x.sp), retorno_previsto: dt(x.rp),
      fase: x.phase, retirou_nome: nul(x.ret_by), retirou_doc: nul(x.ret_doc), devolveu_nome: nul(x.dev_by), devolveu_doc: nul(x.dev_doc),
      itinerario: x.it || {}, reserva_id: (x.rk && rid.get(x.rk)) || x._rsv || null, extra: sem(x, CAMPOS_EX) });

    ids(x.items || []);
    (x.items || []).forEach((t, ordem) => {
      L.exp_itens.set(t._id, { id: t._id, expedicao_id: x._id, codigo: String(t.id), equipamento: t.eq, qtd: t.qty, unidade_id: nul(t.unit),
        estado_saida: nul(t.es), estado_retorno: nul(t.er), obs_saida: nul(t.os_o), obs_retorno: nul(t.or_o),
        retorno_feito: !!t.retDone, bo_feito: !!t.boDone, ordem, extra: sem(t, CAMPOS_IT) });
      const decisoes = [];
      for (const k in t.cf || {}) decisoes.push(['m', k, t.cf[k]]);
      for (const idx in t.ac || {}) for (const k in t.ac[idx] || {}) decisoes.push([idx, k, t.ac[idx][k]]);
      for (const [idx, k, o] of decisoes) {
        if (!o) continue;
        const veio = (o.from === 'p' || o.from === 's') && o.from !== k;
        const id = uuidDe(t._id + '|' + idx + '|' + k);
        L.exp_linhas.set(id, { id, exp_item_id: t._id, idx: String(idx), fase: k, status: o.st, qtd_prevista: o.q0 ?? null, qtd: o.q ?? null,
          motivo: nul(o.m), obs: nul(o.o), veio_de: veio ? o.from : null, extra: sem(o, veio ? [...CAMPOS_LN, 'from'] : CAMPOS_LN) });
      }
    });

    ids(x.rets || []);
    for (const r of x.rets || []) {
      retDe.set(r.id, r._id);
      L.retornos.set(r._id, { id: r._id, expedicao_id: x._id, codigo: r.id, trouxe: nul(r.trouxe), recebeu: nul(r.recebeu), antes_do_prazo: !!r.early,
        final: !!r.final, linhas: r.lines || [], extra: sem(r, CAMPOS_RET) });
    }
    for (const l of x.log || []) novo(l, { tipo: 'expedicao', ref_id: x._id, equipamento: null, texto: l.t || '', dados: sem(l, []) });
  }

  ids(S.bo || []);
  for (const b of S.bo || []) {
    L.bos.set(b._id, { id: b._id, codigo: b.id, equipamento: b.eq, unidade_id: nul(b.unit), patrimonio: nul(b.pat), rm: nul(b.rm),
      expedicao_id: exDe.get(b.exid) ?? null, qtd: b.qty || 1, descricao: nul(b.desc), status: b.st, lembrete: !!b.rem, pecas_devolvidas: !!b.dev,
      parecer: nul(b.parecer), motivo_fechamento: nul(b.motivo), liberado_em: b.lib ? new Date(b.lib).toISOString() : null,
      extra: sem(b, CAMPOS_BO) });
    for (const h of [...(b.hist || [])].reverse()) novo(h, { tipo: 'bo', ref_id: b._id, equipamento: b.eq, texto: 'BO: ' + (h.st || ''), dados: sem(h, []) });
    ids(b.fr || []);
    for (const f of b.fr || []) {
      L.bo_frentes.set(f._id, { id: f._id, bo_id: b._id, tipo: f.tipo, titulo: nul(f.titulo), setor: f.setor, pessoa: nul(f.pessoa), status: f.st || 'Aberta',
        valor: f.valor == null || f.valor === '' ? null : Number(f.valor), manutencao_id: nul(f.mt), pedido_id: nul(f.po), extra: sem(f, CAMPOS_FR) });
      for (const h of [...(f.hist || [])].reverse()) novo(h, { tipo: 'bo_frente', ref_id: f._id, equipamento: b.eq, texto: 'Frente: ' + (h.t || h.st || ''), dados: sem(h, []) });
    }
  }
  // manutenção ligada a BO: bo_id pelo código do BO (o banco usa para o estoque e para conferir a frente)
  const boDe = new Map((S.bo || []).map(b => [b.id, b._id]));
  if (L.manutencoes) for (const r of L.manutencoes.values()) r.bo_id = r.bo_ref ? boDe.get(r.bo_ref) ?? null : null;

  ids(S.fk || []);
  for (const f of S.fk || []) L.faltas_conhecidas.set(f._id, { id: f._id, codigo: f.id, equipamento: f.eq, idx: String(f.idx), peca: f.name, qtd: f.q || 1,
    rm: nul(f.rm), retorno_id: retDe.get(f.rid) ?? null, aberta: !!f.open, extra: sem(f, CAMPOS_FK) });

  for (const c of [...(S.exc || [])].reverse()) novo(c, { tipo: 'exp_cancelada', ref_id: null, equipamento: null, texto: 'Expedição cancelada: RM ' + (c.rm || ''), dados: sem(c, []) });

  ids(S.arch || []);
  for (const a of S.arch || []) L.arquivamentos.set(a._id, { id: a._id, arquivo: a.file, rms: a.rms || [], autorizado_nome: nul(a.by), extra: sem(a, CAMPOS_ARQ) });

  for (const chave in S.chk || {}) for (const i in S.chk[chave] || {}) {
    const id = chave + '|' + i;
    L.checklist_marcas.set(id, { id, chave, idx: +i, feito: !!S.chk[chave][i] });
  }
}
