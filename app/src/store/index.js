// Store do Supabase: carrega as tabelas para a memória (as telas leem S/EQ/DATA como no protótipo) e, a cada save(),
// compara o estado com a última cópia confirmada pelo servidor (snapshot) e envia só as linhas que mudaram.
// Envios e releituras passam por uma fila única: nunca se relê no meio de um envio, nem se troca o snapshot
// sem entregar às telas o estado correspondente.
import { montarCache, extrairLinhas } from './adaptadores.js';
import { planoReservas } from './reservas.js';
export { CHAVES_LOCAIS } from './chaves.js';

export const CONFLITO = 'Alguém alterou isto ao mesmo tempo. Os dados foram atualizados — confira.';
const SEM_PERMISSAO = 'Você não tem permissão para alterar isto.';
const INVALIDO = 'Não foi possível salvar: dado inválido. As informações foram recarregadas.';
const TXT = { ok: 'Sincronizado', salvando: 'Salvando…', falha: 'Falha ao salvar — tentando de novo', carregando: 'Carregando dados…' };

const TABELAS = ['equipamentos', 'kit_itens', 'kits_sem_vinculo', 'unidades', 'reservas', 'reserva_itens', 'manutencoes', 'indisponiveis',
  'orcamentos', 'empresa', 'eventos', 'demanda_perdida', 'pedidos_compra',
  'expedicoes', 'exp_itens', 'exp_linhas', 'retornos', 'bos', 'bo_frentes', 'faltas_conhecidas', 'arquivamentos', 'checklist_marcas'];
const EXP = ['expedicoes', 'exp_itens', 'exp_linhas', 'retornos', 'bos'];          // pais antes dos filhos (chaves estrangeiras)
const EXP_FIM = ['bo_frentes', 'faltas_conhecidas', 'arquivamentos', 'checklist_marcas'];   // frentes depois de manutenções e pedidos (chaves estrangeiras)
const VERSIONADAS = ['equipamentos', 'unidades', 'manutencoes', 'orcamentos', 'empresa', 'reservas', 'pedidos_compra', 'expedicoes', 'bos', 'bo_frentes'];
const PLANAS = ['equipamentos', 'unidades', 'manutencoes', 'indisponiveis', 'orcamentos', 'demanda_perdida', 'pedidos_compra', ...EXP, ...EXP_FIM];
const PAGINA = 1000;
const IMG_SEG = 86400;

// Recusa do servidor (não adianta tentar de novo): conflito de versão, sem permissão, dado inválido
// ou estoque (outra pessoa reservou antes: texto, equipamento e quanto havia livre vêm do banco).
class Recusa extends Error { constructor(tipo, chaves = []) { super(tipo); this.tipo = tipo; this.chaves = chaves; } }
// O motivo de cada falha vai para o Console do navegador (F12): é o que se pede quando algo não salva.
const diag = (o, e) => { try { console.warn('[sincronização] ' + o + ':', e && e.message ? (e.code ? e.code + ' ' : '') + e.message + (e.details ? ' · ' + e.details : '') : e); } catch (x) { /* sem console */ } };
function classificar(error, chaves) {
  const r = classificar0(error, chaves);
  if (r instanceof Recusa) r.detalhe = (error.code ? error.code + ' ' : '') + (error.message || '');
  return r;
}
function classificar0(error, chaves) {
  const code = String(error.code || ''), msg = String(error.message || '');
  if (/^estoque: /.test(msg)) {
    const r = new Recusa('estoque', chaves);
    r.texto = msg.slice(9); r.eq = error.details || ''; r.livre = Math.max(0, parseInt(error.hint, 10) || 0);
    return r;
  }
  if (/conflito/.test(msg)) return new Recusa('conflito', chaves);
  if (code === '42501' || error.status === 401 || error.status === 403 || /permission|row-level security/i.test(msg)) return new Recusa('permissao', chaves);
  if (/^(22|23)/.test(code)) return new Recusa('invalido', chaves);
  return error;                                   // rede ou servidor fora do ar: tenta de novo depois
}

export function criarStore({ client, aviso = () => {}, status = () => {}, esperaMs = 600, retryMs = 15000, rtMs = 800 }) {
  let T = null, snap = null, ultimo = null, EI = {};
  let fila = Promise.resolve(), ocupado = 0, timer = null, retry = null, falhou = false, contador = 0;
  let canal = null, conectouAntes = false, mudouCb = null, rtTimer = null;
  const sujas = new Set(), meus = new Map();
  const recusados = new Set();                    // linhas recusadas: não são reenviadas até as telas receberem o dado do servidor

  function enfileirar(fn) {
    ocupado++;
    const p = fila.then(fn).finally(() => { ocupado--; });
    fila = p.catch(() => {});
    return p;
  }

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
    const novo = {};
    if (caminhos.length) {
      const { data } = await client.storage.from('equipamentos').createSignedUrls(caminhos.map(c => c[1]), IMG_SEG);
      const url = new Map((data || []).filter(d => d.signedUrl).map(d => [d.path, d.signedUrl]));
      for (const [n, p] of caminhos) if (url.has(p)) novo[n] = url.get(p);
    }
    return novo;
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

  // Envia o pendente e relê as tabelas pedidas + as que mudaram. Se houver save() durante a leitura, envia e relê de novo,
  // para o estado devolvido conter tudo. Sem conexão para enviar, recusa (as telas mantêm o que têm).
  async function sincronizar(pedidas) {
    pedidas.forEach(t => sujas.add(t));
    if (sujas.has('reservas') || sujas.has('reserva_itens')) { sujas.add('reservas'); sujas.add('reserva_itens'); }
    for (;;) {
      const marca = contador;
      if (timer) { clearTimeout(timer); timer = null; }
      if (snap && ultimo) await ciclo();
      if (falhou) throw new Error('Sem conexão com o servidor');
      const lidas = [...sujas], novo = {};
      for (const t of lidas) novo[t] = await ler(t);
      const Tn = { ...T, ...novo };
      const C = montarCache(Tn);
      const ei = lidas.includes('equipamentos') || !Object.keys(EI).length ? await assinarImagens(C) : EI;
      if (marca !== contador) continue;            // alguém salvou enquanto líamos: envia e relê
      T = Tn; EI = ei;
      lidas.forEach(t => sujas.delete(t));
      recusados.clear();
      fotografar(C);
      return { ...C, EI: { ...EI } };
    }
  }

  function carregar() {
    return enfileirar(async () => {
      status(TXT.carregando);
      T = Object.fromEntries(TABELAS.map(t => [t, []]));
      snap = null; ultimo = null; EI = {}; falhou = false; recusados.clear();
      const C = await sincronizar(TABELAS);
      ligarTempoReal();
      status(TXT.ok);
      return C;
    });
  }

  const atualizar = (tabelas = []) => enfileirar(() => sincronizar(tabelas));
  const aplicar = () => atualizar([]);

  // ---------- escrita ----------
  // o que este aparelho gravou: o eco do tempo real é ignorado e a tabela é relida na próxima atualização (T fica em dia)
  function marcar(tabela, id) { meus.set(tabela + ':' + id, Date.now()); sujas.add(tabela); }

  async function atualizarVersionada(tabela, id, linha) {
    const base = snap.versoes[tabela].get(id), chave = [tabela + ':' + id];
    const { data, error } = await client.from(tabela).update(linha).eq('id', id).eq('atualizado_em', base).select('id, atualizado_em');
    if (error) throw classificar(error, chave);
    if (!data.length) {
      // nenhuma linha: ou alguém gravou antes (versão mudou) ou a RLS não deixou
      const { data: atual, error: e2 } = await client.from(tabela).select('id, atualizado_em').eq('id', id);
      if (e2) throw e2;
      const r = new Recusa(atual.length && atual[0].atualizado_em === base ? 'permissao' : 'conflito', chave);
      r.detalhe = 'versão daqui ' + base + ' · no banco ' + (atual.length ? atual[0].atualizado_em : '(linha não existe ou não visível)');
      throw r;
    }
    snap.versoes[tabela].set(id, data[0].atualizado_em);
    marcar(tabela, id);
  }

  // Executa um passo; recusas são devolvidas (o resto continua), erros de rede sobem.
  async function tentar(lista, fn) {
    try { await fn(); } catch (e) { if (e instanceof Recusa) lista.push(e); else throw e; }
  }

  async function enviarPlana(tabela, atual, R) {
    const antes = snap[tabela], k = id => tabela + ':' + id;
    const novos = [], mudados = [];
    for (const [id, r] of atual) {
      if (recusados.has(k(id))) continue;
      const j = JSON.stringify(r);
      if (!antes.has(id)) novos.push([id, r, j]); else if (antes.get(id) !== j) mudados.push([id, r, j]);
    }
    const fora = [...antes.keys()].filter(id => !atual.has(id) && !recusados.has(k(id)));
    if (novos.length) await tentar(R, async () => {
      const { data, error } = await client.from(tabela).insert(novos.map(n => n[1])).select(snap.versoes[tabela] ? 'id, atualizado_em' : 'id');
      if (error) throw classificar(error, novos.map(n => k(n[0])));
      for (const [id, , j] of novos) { antes.set(id, j); marcar(tabela, id); }
      if (snap.versoes[tabela]) for (const r of data || []) snap.versoes[tabela].set(r.id, r.atualizado_em);
    });
    for (const [id, r, j] of mudados) await tentar(R, async () => {
      if (snap.versoes[tabela]) await atualizarVersionada(tabela, id, r);
      else { const { error } = await client.from(tabela).update(r).eq('id', id); if (error) throw classificar(error, [k(id)]); marcar(tabela, id); }
      antes.set(id, j);
    });
    if (fora.length) await tentar(R, async () => {
      const { error } = await client.from(tabela).delete().in('id', fora);
      if (error) throw classificar(error, fora.map(k));
      for (const id of fora) { antes.delete(id); marcar(tabela, id); snap.versoes[tabela]?.delete(id); }
    });
  }

  async function enviarKits(L, R) {
    const ids = new Set([...L.kits.keys(), ...snap.kits.keys()]);
    for (const eid of ids) {
      const j = JSON.stringify(L.kits.get(eid) || []), chave = 'kit_itens:' + eid;
      if ((snap.kits.get(eid) || '[]') === j || recusados.has(chave)) continue;
      await tentar(R, async () => {
        const { error } = await client.rpc('salvar_kit', { eq: eid, pecas: L.kits.get(eid) || [] });
        if (error) throw classificar(error, [chave]);
        snap.kits.set(eid, j);
        sujas.add('kit_itens');
      });
    }
    for (const [nome, eid] of L.vinculos) {
      const chave = 'kits_sem_vinculo:' + nome;
      if (snap.vinculos.get(nome) === eid || recusados.has(chave)) continue;
      await tentar(R, async () => {
        const { data, error } = await client.from('kits_sem_vinculo').update({ vinculado_a: eid }).eq('nome', nome).select('nome');
        if (error) throw classificar(error, [chave]);
        if (!data.length) throw new Recusa('permissao', [chave]);
        snap.vinculos.set(nome, eid);
        sujas.add('kits_sem_vinculo');
      });
    }
  }

  async function enviarReservas(S, R) {
    if (recusados.has('reservas:*')) return;
    const { plano, vazio, atribuir } = planoReservas(snap.reservaItens, S.res, snap.versoes.reservas);
    if (vazio) return;
    const copia = S.res.map(x => ({ ...x }));
    await tentar(R, async () => {
      const { data, error } = await client.rpc('aplicar_reservas', { plano });
      if (error) throw classificar(error, ['reservas:*']);
      for (const it of S.res) if (atribuir.has(it._id)) it._rid = atribuir.get(it._id);
      for (const it of copia) if (atribuir.has(it._id)) it._rid = atribuir.get(it._id);
      snap.reservaItens = copia;
      for (const r of plano.apagar_reservas) snap.versoes.reservas.delete(r.id);
      for (const r of data || []) { snap.versoes.reservas.set(r.id, r.atualizado_em); marcar('reservas', r.id); }
      for (const i of plano.itens) marcar('reserva_itens', i.id);
      for (const id of plano.apagar_itens) marcar('reserva_itens', id);
    });
  }

  async function enviarEmpresa(L, R) {
    if (!snap.empresa || !L.empresa || recusados.has('empresa:1')) return;
    const j = JSON.stringify(L.empresa);
    if (j === snap.empresa) return;
    const { id, ...campos } = L.empresa;
    await tentar(R, async () => { await atualizarVersionada('empresa', id, campos); snap.empresa = j; });
  }

  async function enviarEventos(L, R) {
    if (!L.eventos.length) return;
    await tentar(R, async () => {
      const { data, error } = await client.from('eventos').insert(L.eventos.map(e => e.linha)).select('id');
      if (error) { const r = classificar(error, []); if (r instanceof Recusa) L.eventos.forEach(e => { e.obj._id = -1; }); throw r; }
      L.eventos.forEach((e, i) => { e.obj._id = data?.[i]?.id ?? -1; marcar('eventos', e.obj._id); });
    });
  }

  // Na primeira passada, o BO que vai ser fechado segue como está no servidor; o fechamento vai depois das frentes.
  function semFechar(bos) {
    const antes = snap.bos, m = new Map(bos);
    for (const [id, r] of m) {
      if (r.status !== 'Fechado' || !antes.has(id)) continue;
      const a = JSON.parse(antes.get(id));
      if (a.status !== 'Fechado') m.set(id, a);
    }
    return m;
  }

  async function enviarTudo() {
    const { S, EQ } = ultimo;
    const L = extrairLinhas(S, EQ), R = [];
    await enviarPlana('equipamentos', L.equipamentos, R);
    await enviarPlana('unidades', L.unidades, R);
    await enviarKits(L, R);
    await enviarReservas(S, R);
    for (const t of EXP) await enviarPlana(t, t === 'bos' ? semFechar(L.bos) : L[t], R);
    for (const t of ['manutencoes', 'indisponiveis', 'orcamentos']) await enviarPlana(t, L[t], R);
    await enviarEmpresa(L, R);
    await enviarPlana('demanda_perdida', L.demanda_perdida, R);
    await enviarPlana('pedidos_compra', L.pedidos_compra, R);
    for (const t of EXP_FIM) await enviarPlana(t, L[t], R);
    await enviarPlana('bos', L.bos, R);             // BO que está sendo fechado: depois das frentes (o banco confere se todas terminaram)
    await enviarEventos(L, R);
    return R;
  }

  async function ciclo() {
    if (!ultimo || !snap) return [];
    status(TXT.salvando);
    let recusas;
    try { recusas = await enviarTudo(); }
    catch (e) {
      falhou = true;
      diag('falha ao salvar (tenta de novo)', e);
      status(TXT.falha);
      clearTimeout(retry);
      retry = setTimeout(() => { retry = null; enfileirar(ciclo); }, retryMs);
      return [];
    }
    falhou = false;
    clearTimeout(retry); retry = null;
    if (recusas.length) {
      for (const x of recusas) diag('recusado pelo banco: ' + x.tipo, x.chaves.join(' ') + (x.detalhe ? ' · ' + x.detalhe : ''));
      const r = recusas[0];
      aviso(r.tipo === 'estoque' ? r.texto : r.tipo === 'conflito' ? CONFLITO : r.tipo === 'permissao' ? SEM_PERMISSAO : INVALIDO);
      for (const x of recusas) x.chaves.forEach(c => recusados.add(c));
      // as telas recebem o dado do servidor pelo aplicar() (quando não houver janela aberta)
      TABELAS.forEach(t => sujas.add(t));
      if (mudouCb) mudouCb(aplicar);
    }
    status(TXT.ok);
    return recusas;
  }

  function agendar(ms) {
    clearTimeout(timer);
    timer = setTimeout(() => { timer = null; enfileirar(ciclo); }, ms);
  }

  function salvar(S, EQ) {
    ultimo = { S, EQ };
    contador++;
    agendar(esperaMs);
  }

  // Envia o pendente agora e espera. Devolve as recusas do envio (vazio se não havia nada ou se faltou rede).
  async function descarregar() {
    let p = null;
    if (timer || retry) { clearTimeout(timer); clearTimeout(retry); timer = retry = null; p = enfileirar(ciclo); }
    await fila;
    return p ? (await p.catch(() => [])) || [] : [];
  }

  const pendente = () => !!(timer || retry || falhou || ocupado > 0);

  // ---------- tempo real ----------
  function avisarMudanca() {
    clearTimeout(rtTimer);
    rtTimer = setTimeout(() => { if (mudouCb) mudouCb(aplicar); }, rtMs);
  }
  // Depois de uma queda de conexão ou de a aba ficar escondida, eventos podem ter se perdido: relê tudo.
  function ressincronizar() { TABELAS.forEach(t => sujas.add(t)); avisarMudanca(); }

  function ligarTempoReal() {
    if (canal || !client.channel) return;
    canal = client.channel('dados-etapa4');
    for (const t of TABELAS) canal.on('postgres_changes', { event: '*', schema: 'public', table: t }, p => aoEvento(t, p));
    canal.subscribe(st => {
      if (st !== 'SUBSCRIBED') return;
      if (conectouAntes) ressincronizar();
      conectouAntes = true;
    });
  }
  function aoEvento(t, p) {
    const id = (p.new && p.new.id) ?? (p.old && p.old.id);
    const visto = meus.get(t + ':' + id);
    if (visto && Date.now() - visto < 10000) {
      const v = snap?.versoes[t];
      // eco da própria gravação (formatos de data diferem entre REST e Realtime)
      if (!v || !p.new || !p.new.atualizado_em || Date.parse(v.get(id)) === Date.parse(p.new.atualizado_em)) return;
    }
    sujas.add(t);
    avisarMudanca();
  }

  async function enviarImagem(nome, blob) {
    const eq = T.equipamentos.find(e => e.nome === nome);
    if (!eq) throw new Error('Equipamento não encontrado');
    const caminho = 'eq/' + eq.id + '.jpg';
    const up = await client.storage.from('equipamentos').upload(caminho, blob, { upsert: true, contentType: 'image/jpeg' });
    if (up.error) throw up.error;
    return enfileirar(async () => {
      const { data, error } = await client.from('equipamentos').update({ imagem: caminho }).eq('id', eq.id).select('id, atualizado_em');
      if (error) throw error;
      if (data?.[0]) { snap.versoes.equipamentos.set(eq.id, data[0].atualizado_em); marcar('equipamentos', eq.id); }
      eq.imagem = caminho;
      const s = await client.storage.from('equipamentos').createSignedUrl(caminho, IMG_SEG);
      EI[nome] = s.data?.signedUrl || '';
      return EI[nome];
    });
  }

  function parar() {
    clearTimeout(timer); clearTimeout(retry); clearTimeout(rtTimer);
    timer = retry = rtTimer = null;
    if (canal && client.removeChannel) client.removeChannel(canal);
    canal = null; conectouAntes = false;
  }

  return { carregar, salvar, pendente, descarregar, atualizar, ressincronizar,
    recarregar: async t => { t.forEach(x => sujas.add(x)); if (mudouCb) mudouCb(aplicar); },
    aoMudar: fn => { mudouCb = fn; }, enviarImagem, parar };
}
