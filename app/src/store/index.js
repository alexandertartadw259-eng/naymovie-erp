// Store do Supabase: carrega as tabelas para a memória (as telas leem S/EQ/DATA como no protótipo) e, a cada save(),
// compara o estado com a última cópia confirmada pelo servidor e envia só as linhas que mudaram.
import { montarCache, extrairLinhas } from './adaptadores.js';
import { planoReservas } from './reservas.js';

export const CHAVES_LOCAIS = ['ex', 'exc', 'bo', 'fk', 'po', 'arch', 'pend', 'lastBackup', 'chk'];
export const CONFLITO = 'Alguém alterou isto ao mesmo tempo. Os dados foram atualizados — confira.';
const SEM_PERMISSAO = 'Você não tem permissão para alterar isto.';
const TXT = { ok: 'Sincronizado', salvando: 'Salvando…', falha: 'Falha ao salvar — tentando de novo', carregando: 'Carregando dados…' };

const TABELAS = ['equipamentos', 'kit_itens', 'kits_sem_vinculo', 'unidades', 'reservas', 'reserva_itens', 'manutencoes', 'indisponiveis',
  'orcamentos', 'empresa', 'eventos', 'demanda_perdida'];
const VERSIONADAS = ['equipamentos', 'unidades', 'manutencoes', 'orcamentos', 'empresa', 'reservas'];
const PLANAS = ['equipamentos', 'unidades', 'manutencoes', 'indisponiveis', 'orcamentos', 'demanda_perdida'];
const PAGINA = 1000;
const IMG_SEG = 86400;

class Recusa extends Error { constructor(tipo, tabela, msg) { super(msg || tipo); this.tipo = tipo; this.tabela = tabela; } }
function classificar(error, tabela) {
  const code = String(error.code || ''), msg = String(error.message || '');
  if (/conflito/.test(msg)) return new Recusa('conflito', tabela);
  if (code === '42501' || error.status === 401 || error.status === 403 || /permission|row-level security/i.test(msg)) return new Recusa('permissao', tabela);
  if (/^(22|23)/.test(code)) return new Recusa('invalido', tabela, msg);
  return error;                                   // rede ou indisponível: tenta de novo depois
}

export function criarStore({ client, aviso = () => {}, status = () => {}, esperaMs = 600, retryMs = 15000, rtMs = 800 }) {
  let T = null, snap = null, ultimo = null, EI = {};
  let timer = null, retry = null, enviando = null, falhou = false, pronto = null;
  let canal = null, mudouCb = null, rtTimer = null;
  const sujas = new Set(), meus = new Map();

  // ---------- leitura ----------
  async function ler(tabela) {
    if (tabela === 'eventos') {
      const gerais = await client.from('eventos').select('*').eq('tipo', 'geral').order('id', { ascending: false }).limit(400);
      if (gerais.error) throw gerais.error;
      return (await paginar('eventos', q => q.neq('tipo', 'geral'))).concat(gerais.data);
    }
    return paginar(tabela);
  }
  async function paginar(tabela, filtro = q => q) {
    const out = [];
    for (let de = 0; ; de += PAGINA) {
      const { data, error } = await filtro(client.from(tabela).select('*')).order('id', { ascending: true }).range(de, de + PAGINA - 1);
      if (error) throw error;
      out.push(...data);
      if (data.length < PAGINA) return out;
    }
  }
  async function assinarImagens(C) {
    const caminhos = Object.entries(C.EI_PATHS);
    EI = {};
    if (!caminhos.length) return;
    const { data } = await client.storage.from('equipamentos').createSignedUrls(caminhos.map(c => c[1]), IMG_SEG);
    const url = new Map((data || []).filter(d => d.signedUrl).map(d => [d.path, d.signedUrl]));
    for (const [n, p] of caminhos) if (url.has(p)) EI[n] = url.get(p);
  }

  // Cópia confirmada pelo servidor, no mesmo formato que extrairLinhas produz.
  function fotografar(C) {
    const L = extrairLinhas(C.S, C.DATA.eq);
    snap = { versoes: {}, empresa: L.empresa && T.empresa.length ? JSON.stringify(L.empresa) : null, kits: new Map(), vinculos: new Map(),
      reservaItens: C.S.res.map(x => ({ ...x })) };
    for (const t of PLANAS) snap[t] = new Map([...L[t]].map(([id, r]) => [id, JSON.stringify(r)]));
    for (const [k, v] of L.kits) snap.kits.set(k, JSON.stringify(v));
    for (const [k, v] of L.vinculos) snap.vinculos.set(k, v);
    for (const t of VERSIONADAS) snap.versoes[t] = new Map(T[t].map(r => [r.id, r.atualizado_em]));
  }
  async function montar() {
    const C = montarCache(T);
    if (sujas.has('equipamentos') || !Object.keys(EI).length) await assinarImagens(C);
    fotografar(C);
    return { ...C, EI: { ...EI } };
  }

  async function carregar() {
    status(TXT.carregando);
    T = {};
    for (const t of TABELAS) T[t] = await ler(t);
    sujas.add('equipamentos');
    const C = await montar();
    sujas.clear();
    ligarTempoReal();
    status(TXT.ok);
    return C;
  }

  // Envia o que está pendente e relê as tabelas pedidas + as que mudaram (aqui ou em outro aparelho).
  async function atualizar(tabelas = []) {
    await descarregar();
    tabelas.forEach(t => sujas.add(t));
    if (sujas.has('reservas') || sujas.has('reserva_itens')) { sujas.add('reservas'); sujas.add('reserva_itens'); }
    const lidas = [...sujas];
    for (const t of lidas) T[t] = await ler(t);
    const C = await montar();
    for (const t of lidas) sujas.delete(t);
    return C;
  }

  // ---------- escrita ----------
  // o que este aparelho gravou: o eco do tempo real é ignorado e a tabela é relida na próxima atualização (T fica em dia)
  function marcar(tabela, id) { meus.set(tabela + ':' + id, Date.now()); sujas.add(tabela); }

  async function atualizarVersionada(tabela, id, linha) {
    const base = snap.versoes[tabela].get(id);
    const { data, error } = await client.from(tabela).update(linha).eq('id', id).eq('atualizado_em', base).select('id, atualizado_em');
    if (error) throw classificar(error, tabela);
    if (!data.length) {
      // nenhuma linha: ou alguém gravou antes (versão mudou) ou a RLS não deixou
      const { data: atual, error: e2 } = await client.from(tabela).select('id, atualizado_em').eq('id', id);
      if (e2) throw e2;
      throw new Recusa(atual.length && atual[0].atualizado_em === base ? 'permissao' : 'conflito', tabela);
    }
    snap.versoes[tabela].set(id, data[0].atualizado_em);
    marcar(tabela, id);
  }

  async function enviarPlana(tabela, atual) {
    const antes = snap[tabela];
    const novos = [], mudados = [];
    for (const [id, r] of atual) { const j = JSON.stringify(r); if (!antes.has(id)) novos.push([id, r, j]); else if (antes.get(id) !== j) mudados.push([id, r, j]); }
    const fora = [...antes.keys()].filter(id => !atual.has(id));
    if (novos.length) {
      const { data, error } = await client.from(tabela).insert(novos.map(n => n[1])).select('id, atualizado_em');
      if (error) throw classificar(error, tabela);
      for (const [id, , j] of novos) { antes.set(id, j); marcar(tabela, id); }
      if (snap.versoes[tabela]) for (const r of data || []) snap.versoes[tabela].set(r.id, r.atualizado_em);
    }
    for (const [id, r, j] of mudados) {
      if (snap.versoes[tabela]) await atualizarVersionada(tabela, id, r);
      else { const { error } = await client.from(tabela).update(r).eq('id', id); if (error) throw classificar(error, tabela); marcar(tabela, id); }
      antes.set(id, j);
    }
    if (fora.length) {
      const { error } = await client.from(tabela).delete().in('id', fora);
      if (error) throw classificar(error, tabela);
      for (const id of fora) { antes.delete(id); marcar(tabela, id); snap.versoes[tabela]?.delete(id); }
    }
  }

  async function enviarKits(L) {
    const ids = new Set([...L.kits.keys(), ...snap.kits.keys()]);
    for (const eid of ids) {
      const j = JSON.stringify(L.kits.get(eid) || []);
      if ((snap.kits.get(eid) || '[]') === j) continue;
      const { error } = await client.rpc('salvar_kit', { eq: eid, pecas: L.kits.get(eid) || [] });
      if (error) throw classificar(error, 'kit_itens');
      snap.kits.set(eid, j);
      sujas.add('kit_itens');
    }
    for (const [nome, eid] of L.vinculos) {
      if (snap.vinculos.get(nome) === eid) continue;
      const { data, error } = await client.from('kits_sem_vinculo').update({ vinculado_a: eid }).eq('nome', nome).select('nome');
      if (error) throw classificar(error, 'kits_sem_vinculo');
      if (!data.length) throw new Recusa('permissao', 'kits_sem_vinculo');
      snap.vinculos.set(nome, eid);
      sujas.add('kits_sem_vinculo');
    }
  }

  async function enviarReservas(S) {
    const { plano, vazio, atribuir } = planoReservas(snap.reservaItens, S.res, snap.versoes.reservas);
    const copia = S.res.map(x => ({ ...x }));
    if (vazio) return;
    const { data, error } = await client.rpc('aplicar_reservas', { plano });
    if (error) throw classificar(error, 'reservas');
    for (const it of S.res) if (atribuir.has(it._id)) it._rid = atribuir.get(it._id);
    for (const it of copia) if (atribuir.has(it._id)) it._rid = atribuir.get(it._id);
    snap.reservaItens = copia;
    for (const r of plano.apagar_reservas) snap.versoes.reservas.delete(r.id);
    for (const r of data || []) { snap.versoes.reservas.set(r.id, r.atualizado_em); marcar('reservas', r.id); }
    for (const i of plano.itens) marcar('reserva_itens', i.id);
    for (const id of plano.apagar_itens) marcar('reserva_itens', id);
  }

  async function enviarEmpresa(L) {
    if (!snap.empresa || !L.empresa) return;
    const j = JSON.stringify(L.empresa);
    if (j === snap.empresa) return;
    const { id, ...campos } = L.empresa;
    await atualizarVersionada('empresa', id, campos);
    snap.empresa = j;
  }

  async function enviarEventos(L) {
    if (!L.eventos.length) return;
    const { data, error } = await client.from('eventos').insert(L.eventos.map(e => e.linha)).select('id');
    if (error) throw classificar(error, 'eventos');
    L.eventos.forEach((e, i) => { e.obj._id = data?.[i]?.id ?? true; marcar('eventos', e.obj._id); });
  }

  async function enviarTudo() {
    const { S, EQ } = ultimo;
    const L = extrairLinhas(S, EQ);
    const passos = [
      ['equipamentos', () => enviarPlana('equipamentos', L.equipamentos)],
      ['unidades', () => enviarPlana('unidades', L.unidades)],
      ['kit_itens', () => enviarKits(L)],
      ['reservas', () => enviarReservas(S)],
      ['manutencoes', () => enviarPlana('manutencoes', L.manutencoes)],
      ['indisponiveis', () => enviarPlana('indisponiveis', L.indisponiveis)],
      ['orcamentos', () => enviarPlana('orcamentos', L.orcamentos)],
      ['empresa', () => enviarEmpresa(L)],
      ['demanda_perdida', () => enviarPlana('demanda_perdida', L.demanda_perdida)],
      ['eventos', () => enviarEventos(L)],
    ];
    const recusas = [];
    for (const [, passo] of passos) {
      try { await passo(); }
      catch (e) { if (e instanceof Recusa) recusas.push(e); else throw e; }
    }
    return recusas;
  }

  async function ciclo() {
    if (!ultimo || !snap) return;
    status(TXT.salvando);
    let recusas;
    try { recusas = await enviarTudo(); }
    catch (e) {
      falhou = true;
      status(TXT.falha);
      clearTimeout(retry);
      retry = setTimeout(() => { retry = null; agendar(0); }, retryMs);
      return;
    }
    falhou = false;
    if (recusas.length) {
      const r = recusas[0];
      aviso(r.tipo === 'conflito' ? CONFLITO : r.tipo === 'permissao' ? SEM_PERMISSAO : 'Não foi possível salvar: dado inválido. As informações foram recarregadas.');
      // descarta as mudanças recusadas: relê tudo e entrega às telas
      for (const t of TABELAS) sujas.add(t);
      await recarregarDoServidor();
      if (mudouCb) mudouCb(aplicar);
    }
    status(TXT.ok);
  }

  // Relê sem enviar nada (as mudanças recusadas não podem voltar a ser enviadas).
  async function recarregarDoServidor() {
    try {
      for (const t of TABELAS) T[t] = await ler(t);
      pronto = await montar();
      sujas.clear();
    } catch (e) { pronto = null; }
  }
  const aplicar = async () => {
    if (pronto) { const C = pronto; pronto = null; return C; }
    return atualizar();
  };

  // um envio por vez: o próximo espera o atual terminar
  function rodar() {
    timer = null;
    const p = (enviando || Promise.resolve()).then(ciclo);
    enviando = p.finally(() => { if (enviando === q) enviando = null; });
    const q = enviando;
    return q;
  }
  function agendar(ms) {
    clearTimeout(timer);
    timer = setTimeout(rodar, ms);
  }

  function salvar(S, EQ) {
    ultimo = { S, EQ };
    agendar(esperaMs);
  }

  async function descarregar() {
    if (timer) { clearTimeout(timer); rodar(); }
    while (enviando) await enviando;
  }

  function pendente() {
    if (timer || enviando || retry || falhou) return true;
    return false;
  }

  // ---------- tempo real ----------
  function ligarTempoReal() {
    if (canal || !client.channel) return;
    canal = client.channel('dados-etapa4');
    for (const t of TABELAS) canal.on('postgres_changes', { event: '*', schema: 'public', table: t }, p => aoEvento(t, p));
    canal.subscribe();
  }
  function aoEvento(t, p) {
    const id = (p.new && p.new.id) ?? (p.old && p.old.id);
    const visto = meus.get(t + ':' + id);
    if (visto && Date.now() - visto < 10000) {
      const v = snap?.versoes[t];
      if (!v || !p.new || !p.new.atualizado_em || v.get(id) === p.new.atualizado_em) return;   // eco da própria gravação
    }
    sujas.add(t);
    if (t === 'reserva_itens') sujas.add('reservas');
    if (t === 'reservas') sujas.add('reserva_itens');
    clearTimeout(rtTimer);
    rtTimer = setTimeout(() => { if (mudouCb) mudouCb(aplicar); }, rtMs);
  }

  async function enviarImagem(nome, blob) {
    const eq = T.equipamentos.find(e => e.nome === nome);
    if (!eq) throw new Error('Equipamento não encontrado');
    const caminho = 'eq/' + eq.id + '.jpg';
    const up = await client.storage.from('equipamentos').upload(caminho, blob, { upsert: true, contentType: 'image/jpeg' });
    if (up.error) throw up.error;
    const { data, error } = await client.from('equipamentos').update({ imagem: caminho }).eq('id', eq.id).select('id, atualizado_em');
    if (error) throw error;
    if (data?.[0]) { snap.versoes.equipamentos.set(eq.id, data[0].atualizado_em); marcar('equipamentos', eq.id); }
    eq.imagem = caminho;
    const s = await client.storage.from('equipamentos').createSignedUrl(caminho, IMG_SEG);
    EI[nome] = s.data?.signedUrl || '';
    return EI[nome];
  }

  function parar() {
    clearTimeout(timer); clearTimeout(retry); clearTimeout(rtTimer);
    timer = retry = rtTimer = null;
    if (canal && client.removeChannel) client.removeChannel(canal);
    canal = null;
  }

  return { carregar, salvar, pendente, descarregar, atualizar, recarregar: async t => { t.forEach(x => sujas.add(x)); if (mudouCb) mudouCb(aplicar); },
    aoMudar: fn => { mudouCb = fn; }, enviarImagem, parar };
}
