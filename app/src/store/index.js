// Store do Supabase: carrega as tabelas para a memória (as telas leem S/EQ/DATA como no protótipo) e, a cada save(),
// compara o estado com a última cópia confirmada pelo servidor (snapshot) e envia só as linhas que mudaram.
// Envios e releituras passam por uma fila única: nunca se relê no meio de um envio, nem se troca o snapshot
// sem entregar às telas o estado correspondente.
import { montarCache, extrairLinhas } from './adaptadores.js';
import { planoReservas, idsUnicos } from './reservas.js';
export { CHAVES_LOCAIS } from './chaves.js';

export const CONFLITO = 'Alguém alterou isto ao mesmo tempo. Os dados foram atualizados — confira.';
// a troca de nome foi feita no banco, mas a releitura falhou (rede caiu no meio)
export const RENOMEADO_SEM_RELEITURA = 'Nome alterado; a tela atualiza quando a conexão voltar.';
const SEM_PERMISSAO = 'Você não tem permissão para alterar isto.';
const COMPLEMENTO_REPETIDO = 'Outra pessoa acabou de criar essa letra de complemento da RM. Tente de novo: a próxima letra livre será usada.';
const INVALIDO = 'Não foi possível salvar: dado inválido. As informações foram recarregadas.';
const TXT = { ok: 'Sincronizado', salvando: 'Salvando…', falha: 'Falha ao salvar — tentando de novo', carregando: 'Carregando dados…' };

const TABELAS = ['equipamentos', 'kit_itens', 'kits_sem_vinculo', 'unidades', 'reservas', 'reserva_itens', 'manutencoes', 'indisponiveis',
  'orcamentos', 'empresa', 'eventos', 'demanda_perdida', 'pedido_apelidos', 'tipos_equipamento', 'pedidos_compra',
  'expedicoes', 'exp_itens', 'exp_linhas', 'retornos', 'bos', 'bo_frentes', 'faltas_conhecidas', 'arquivamentos', 'checklist_marcas'];
const ANTES_DA_SAIDA = ['SEPARACAO', 'CONFERINDO_SAIDA'];
const EXP = ['expedicoes', 'exp_itens', 'exp_linhas', 'retornos', 'bos'];          // pais antes dos filhos (chaves estrangeiras)
const EXP_FIM = ['bo_frentes', 'faltas_conhecidas', 'arquivamentos', 'checklist_marcas'];   // frentes depois de manutenções e pedidos (chaves estrangeiras)
const VERSIONADAS = ['equipamentos', 'unidades', 'manutencoes', 'orcamentos', 'empresa', 'reservas', 'pedidos_compra', 'expedicoes', 'bos', 'bo_frentes'];
const PLANAS = ['equipamentos', 'unidades', 'manutencoes', 'indisponiveis', 'orcamentos', 'demanda_perdida', 'pedido_apelidos', 'tipos_equipamento', 'pedidos_compra', ...EXP, ...EXP_FIM];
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
  if (code === '23505' && /reservas_rm_complemento_uq/.test(msg)) return new Recusa('complemento', chaves);
  if (/conflito/.test(msg)) return new Recusa('conflito', chaves);
  if (code === '42501' || error.status === 401 || error.status === 403 || /permission|row-level security/i.test(msg)) return new Recusa('permissao', chaves);
  if (/^(22|23)/.test(code)) return new Recusa('invalido', chaves);
  return error;                                   // rede ou servidor fora do ar: tenta de novo depois
}

// Comparação de valores entre o que o aparelho manda e o que o banco devolve:
// chaves de objeto em qualquer ordem (jsonb reordena), datas-hora pelo instante, números e textos como estão.
const HORA = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;
const canon = v => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map(c => [c, canon(v[c])])) : v === undefined ? null : v);
export const mesmaHora = (a, b) => a === b || (a != null && b != null && Date.parse(a) === Date.parse(b));
export function igual(a, b) {
  if (typeof a === 'string' && typeof b === 'string' && HORA.test(a) && HORA.test(b)) return mesmaHora(a, b);
  if (a != null && b != null && typeof a !== 'object' && typeof b !== 'object' && String(a) === String(b)) return true;
  return JSON.stringify(canon(a)) === JSON.stringify(canon(b));
}
// a linha do banco tem tudo o que foi enviado?
export const bate = (banco, linha) => Object.keys(linha).every(c => igual(banco[c], linha[c]));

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
  // Tabela nova que o banco ainda não tem (o site foi publicado antes da migração): o sistema abre sem ela, em vez de parar.
  const OPCIONAIS = ['pedido_apelidos', 'tipos_equipamento'], ausentes = new Set();
  async function ler(tabela) {
    if (OPCIONAIS.includes(tabela)) {
      try { const r = await paginar(tabela); ausentes.delete(tabela); return r; }
      catch (e) { if (!['42P01', 'PGRST205'].includes(String(e && e.code))) throw e; ausentes.add(tabela); return []; }
    }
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

  // Gravações cuja resposta se perdeu (a rede caiu depois de o servidor receber): tabela:id → linha enviada.
  // Na retentativa, se o banco já tem exatamente isso, foi este aparelho: não é conflito nem linha repetida.
  const perdidas = new Map();
  const naRede = (e, k, linha) => { if (!(e instanceof Recusa)) perdidas.set(k, linha); return e; };

  async function lerLinha(tabela, id) {
    const { data, error } = await client.from(tabela).select('*').eq('id', id);
    if (error) throw error;
    return data[0] || null;
  }

  async function atualizarVersionada(tabela, id, linha) {
    const base = snap.versoes[tabela].get(id), k = tabela + ':' + id, chave = [k];
    const { data, error } = await client.from(tabela).update(linha).eq('id', id).eq('atualizado_em', base).select('id, atualizado_em');
    if (error) throw naRede(classificar(error, chave), k, linha);
    if (!data.length) {
      // nenhuma linha: ou alguém gravou antes (versão mudou), ou foi a nossa gravação sem resposta, ou a RLS não deixou
      const atual = await lerLinha(tabela, id);
      if (atual && perdidas.has(k) && bate(atual, perdidas.get(k))) {
        perdidas.delete(k);
        snap.versoes[tabela].set(id, atual.atualizado_em);
        return atualizarVersionada(tabela, id, linha);
      }
      const r = new Recusa(atual && mesmaHora(atual.atualizado_em, base) ? 'permissao' : 'conflito', chave);
      r.detalhe = 'versão daqui ' + base + ' · no banco ' + (atual ? atual.atualizado_em : '(linha não existe ou não visível)');
      throw r;
    }
    perdidas.delete(k);
    snap.versoes[tabela].set(id, data[0].atualizado_em);
    marcar(tabela, id);
  }

  // Tabela sem versão: manda só as colunas que mudaram e só grava se elas ainda estão como este aparelho as viu.
  async function atualizarSemVersao(tabela, id, r, antigo) {
    const k = tabela + ':' + id;
    const mud = Object.keys(r).filter(c => !igual(r[c], antigo[c]));
    if (!mud.length) return;
    let q = client.from(tabela).update(Object.fromEntries(mud.map(c => [c, r[c]]))).eq('id', id);
    for (const c of mud) {
      const v = antigo[c];
      if (v === null || v === undefined) q = q.is(c, null); else if (typeof v !== 'object') q = q.eq(c, v);
    }
    const { data, error } = await q.select('id');
    if (error) throw naRede(classificar(error, [k]), k, r);
    if (!data.length) {
      const atual = await lerLinha(tabela, id);
      if (atual && perdidas.has(k) && bate(atual, perdidas.get(k))) {
        const p = perdidas.get(k); perdidas.delete(k);
        return atualizarSemVersao(tabela, id, r, p);
      }
      const vistos = Object.fromEntries(mud.map(c => [c, antigo[c] ?? null]));
      const x = new Recusa(atual && bate(atual, vistos) ? 'permissao' : 'conflito', [k]);
      x.detalhe = atual ? 'colunas ' + mud.join(', ') : '(linha não existe ou não visível)';
      throw x;
    }
    perdidas.delete(k);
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
    const versoes = snap.versoes[tabela], sel = versoes ? 'id, atualizado_em' : 'id';
    const aceita = (id, j, v) => { antes.set(id, j); marcar(tabela, id); perdidas.delete(k(id)); if (versoes && v) versoes.set(id, v); };
    const mudar = async (id, r, j) => {
      if (versoes) await atualizarVersionada(tabela, id, r);
      else await atualizarSemVersao(tabela, id, r, JSON.parse(antes.get(id)));
      antes.set(id, j);
    };
    // uma linha nova que já existe no banco: a mesma (outra pessoa conferiu igual, ou a nossa sem resposta) é aceita
    const inserirUma = async ([id, r, j]) => {
      const { data, error } = await client.from(tabela).insert(r).select(sel);
      if (!error) { aceita(id, j, data?.[0]?.atualizado_em); return; }
      const e = naRede(classificar(error, [k(id)]), k(id), r);
      if (!(e instanceof Recusa) || String(error.code) !== '23505') throw e;
      const s = await lerLinha(tabela, id);
      if (s && bate(s, r)) { aceita(id, j, s.atualizado_em); return; }
      const p = perdidas.get(k(id));
      if (s && p && bate(s, p)) { aceita(id, JSON.stringify(p), s.atualizado_em); await mudar(id, r, j); return; }
      throw new Recusa('conflito', [k(id)]);
    };
    if (novos.length) await tentar(R, async () => {
      const { data, error } = await client.from(tabela).insert(novos.map(n => n[1])).select(sel);
      if (error) {
        const e = classificar(error, novos.map(n => k(n[0])));
        if (!(e instanceof Recusa)) { for (const [id, r] of novos) perdidas.set(k(id), r); throw e; }
        if (String(error.code) !== '23505') throw e;
        for (const n of novos) await tentar(R, () => inserirUma(n));
        return;
      }
      const v = new Map((data || []).map(r => [r.id, r.atualizado_em]));
      for (const [id, , j] of novos) aceita(id, j, v.get(id));
    });
    for (const [id, r, j] of mudados) await tentar(R, () => mudar(id, r, j));
    // apagar: com versão, só se ninguém mexeu depois; o que a RLS não deixou apagar é avisado (não some só na tela)
    const apagou = id => { antes.delete(id); marcar(tabela, id); versoes?.delete(id); };
    if (fora.length && versoes) for (const id of fora) await tentar(R, async () => {
      const base = versoes.get(id);
      const { data, error } = await client.from(tabela).delete().eq('id', id).eq('atualizado_em', base).select('id');
      if (error) throw classificar(error, [k(id)]);
      if (data.length) { apagou(id); return; }
      const s = await lerLinha(tabela, id);
      if (!s) { apagou(id); return; }                        // já não existia
      throw new Recusa(mesmaHora(s.atualizado_em, base) ? 'permissao' : 'conflito', [k(id)]);
    });
    else if (fora.length) await tentar(R, async () => {
      const { data, error } = await client.from(tabela).delete().in('id', fora).select('id');
      if (error) throw classificar(error, fora.map(k));
      const foi = new Set((data || []).map(r => r.id));
      const resta = fora.filter(id => !foi.has(id));
      let ficou = [];
      if (resta.length) {
        const r2 = await client.from(tabela).select('id').in('id', resta);
        if (r2.error) throw r2.error;
        ficou = (r2.data || []).map(r => r.id);
      }
      for (const id of fora) if (!ficou.includes(id)) apagou(id);
      if (ficou.length) throw new Recusa('permissao', ficou.map(k));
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

  let resPerdida = null;                           // plano de reservas enviado cuja resposta se perdeu
  function adotarReservas(S, { plano, copia, atribuir }, versoes) {
    for (const it of S.res) if (atribuir.has(it._id)) it._rid = atribuir.get(it._id);
    for (const it of copia) if (atribuir.has(it._id)) it._rid = atribuir.get(it._id);
    snap.reservaItens = copia;
    for (const r of plano.apagar_reservas) snap.versoes.reservas.delete(r.id);
    for (const r of versoes) { snap.versoes.reservas.set(r.id, r.atualizado_em); marcar('reservas', r.id); }
    for (const i of plano.itens) marcar('reserva_itens', i.id);
    for (const id of plano.apagar_itens) marcar('reserva_itens', id);
  }
  // Antes de reenviar: se o banco já está como o plano perdido deixaria, foi gravado — adota em vez de dar conflito.
  async function conferirReservaPerdida(S) {
    const { plano } = resPerdida;
    const rids = [...new Set([...plano.reservas.map(r => r.id), ...plano.apagar_reservas.map(r => r.id), ...Object.keys(plano.bases)])];
    const iids = [...plano.itens.map(i => i.id), ...plano.apagar_itens];
    const rs = await client.from('reservas').select('*').in('id', rids);
    if (rs.error) throw rs.error;
    const is = iids.length ? await client.from('reserva_itens').select('*').in('id', iids) : { data: [] };
    if (is.error) throw is.error;
    const R = new Map(rs.data.map(r => [r.id, r])), I = new Map(is.data.map(i => [i.id, i]));
    const foi = plano.reservas.every(r => { const x = R.get(r.id); if (!x) return false; const { base: b, ...campos } = r; return bate(x, campos); })
      && plano.itens.every(i => { const x = I.get(i.id); return x && bate(x, { reserva_id: i.reserva_id, equipamento: i.equipamento, qtd: i.qtd, origem: i.origem }); })
      && plano.apagar_itens.every(id => !I.has(id)) && plano.apagar_reservas.every(r => !R.has(r.id));
    const perdida = resPerdida;
    resPerdida = null;
    if (foi) adotarReservas(S, perdida, rs.data.filter(r => !plano.apagar_reservas.some(a => a.id === r.id)));
  }

  // lista: as linhas de reserva a enviar (S.res, ou uma cópia com as passagens de saída adiadas)
  async function enviarReservas(S, R, lista = S.res) {
    if (recusados.has('reservas:*')) return;
    if (resPerdida) await conferirReservaPerdida(S);
    const { plano, vazio, atribuir } = planoReservas(snap.reservaItens, lista, snap.versoes.reservas);
    if (vazio) return;
    const copia = lista.map(x => ({ ...x }));
    await tentar(R, async () => {
      const { data, error } = await client.rpc('aplicar_reservas', { plano });
      if (error) {
        const e = classificar(error, ['reservas:*']);
        if (!(e instanceof Recusa)) resPerdida = { plano, copia, atribuir };
        throw e;
      }
      adotarReservas(S, { plano, copia, atribuir }, data || []);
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
    // cada registro leva uma chave feita aqui: se a resposta se perder, o reenvio não duplica o histórico
    const linhas = L.eventos.map(e => ({ ...e.linha, chave: e.obj._k || (e.obj._k = globalThis.crypto.randomUUID()) }));
    await tentar(R, async () => {
      const { data, error } = await client.from('eventos').upsert(linhas, { onConflict: 'chave', ignoreDuplicates: true }).select('id, chave');
      if (error) { const r = classificar(error, []); if (r instanceof Recusa) L.eventos.forEach(e => { e.obj._id = -1; }); throw r; }
      const id = new Map((data || []).map(r => [r.chave, r.id]));
      L.eventos.forEach(e => { e.obj._id = id.get(e.obj._k) ?? -1; marcar('eventos', e.obj._id); });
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

  // Passagens de saída por último: o banco (0015) trava a RM que saiu, e cada tabela vai numa transação, reservas antes da expedição.
  // Num envio que junta mudanças de antes da saída (QR lido, quantidade, item apagado, cabeçalho) e a própria saída,
  // a primeira passada leva a reserva com o status de antes e a expedição com a fase de antes; os itens e as linhas vão em seguida;
  // só então a segunda passada leva o ALUGADO/DEVOLVIDO e a fase nova. Indo de EM_CAMPO para ENCERRADA, a primeira passada
  // grava CONFERINDO_RETORNO, onde a conferência de retorno (quantidade baixada) foi feita.
  function adiarSaida(S, L) {
    let adiou = false;
    const ex = new Map(L.expedicoes);
    for (const [id, r] of L.expedicoes) {
      const a = snap.expedicoes.get(id);
      if (!a) continue;                                       // expedição nova: entra como está, antes dos itens
      const velha = JSON.parse(a).fase;
      if (velha === r.fase) continue;
      const f = ANTES_DA_SAIDA.includes(velha) ? velha : r.fase === 'ENCERRADA' ? 'CONFERINDO_RETORNO' : r.fase;
      if (f !== r.fase) { ex.set(id, { ...r, fase: f }); adiou = true; }
    }
    idsUnicos(S.res);                                         // a cópia e S.res com os mesmos ids
    const A = new Map(snap.reservaItens.map(i => [i._id, i]));
    const grupo = i => [i.rm, i.job, i.c, i.d, i.s].join('|');
    const volta = new Map();                                  // grupo com o status novo → status de antes
    for (const i of S.res) {
      const a = A.get(i._id);
      if (a && a.s !== i.s && (i.s === 'ALUGADO' || i.s === 'DEVOLVIDO') && !volta.has(grupo(i))) volta.set(grupo(i), a.s);
    }
    if (volta.size) adiou = true;
    const res = S.res.map(i => (volta.has(grupo(i)) ? { ...i, s: volta.get(grupo(i)) } : { ...i }));
    return { adiou, res, ex };
  }

  // Reserva recusada (sem estoque, por exemplo): o item acrescentado (extra.add) que ainda não está no banco, de expedição ligada
  // a uma reserva, não vai sem a linha da reserva que o acompanha. Fica como recusado, e a releitura o tira da tela.
  function segurarAcrescimos(L) {
    const ids = new Set();
    for (const [id, r] of L.exp_itens) {
      if (snap.exp_itens.has(id) || !r.extra || !r.extra.add) continue;
      const x = L.expedicoes.get(r.expedicao_id);
      if (!x || !x.reserva_id) continue;
      ids.add(id); recusados.add('exp_itens:' + id);
    }
    if (ids.size) for (const [id, l] of L.exp_linhas) if (ids.has(l.exp_item_id)) recusados.add('exp_linhas:' + id);
  }

  async function enviarTudo() {
    const { S, EQ } = ultimo;
    const L = extrairLinhas(S, EQ), R = [];
    await enviarPlana('equipamentos', L.equipamentos, R);
    await enviarPlana('unidades', L.unidades, R);
    await enviarKits(L, R);
    const saida = adiarSaida(S, L), r0 = R.length;
    await enviarReservas(S, R, saida.res);
    if (recusados.has('reservas:*') || R.slice(r0).some(x => x.chaves.includes('reservas:*'))) segurarAcrescimos(L);
    await enviarPlana('expedicoes', saida.ex, R);
    for (const t of EXP.slice(1)) await enviarPlana(t, t === 'bos' ? semFechar(L.bos) : L[t], R);
    if (saida.adiou) {
      for (const x of R) x.chaves.forEach(c => recusados.add(c));   // o que a primeira passada viu recusado não vai de novo
      await enviarReservas(S, R);
      await enviarPlana('expedicoes', L.expedicoes, R);
    }
    for (const t of ['manutencoes', 'indisponiveis', 'orcamentos']) await enviarPlana(t, L[t], R);
    await enviarEmpresa(L, R);
    await enviarPlana('demanda_perdida', L.demanda_perdida, R);
    if (!ausentes.has('pedido_apelidos')) await enviarPlana('pedido_apelidos', L.pedido_apelidos, R);
    await enviarPlana('pedidos_compra', L.pedidos_compra, R);
    for (const t of EXP_FIM) await enviarPlana(t, L[t], R);
    if (!ausentes.has('tipos_equipamento')) await enviarPlana('tipos_equipamento', L.tipos_equipamento, R);   // depois dos equipamentos: tipo trocado antes de excluir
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
      aviso(r.tipo === 'estoque' ? r.texto : r.tipo === 'complemento' ? COMPLEMENTO_REPETIDO : r.tipo === 'conflito' ? CONFLITO : r.tipo === 'permissao' ? SEM_PERMISSAO : INVALIDO);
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

  // Troca o nome do equipamento em todas as tabelas (rpc) e relê tudo. Em erro, lança com a mensagem do banco e não toca no cache.
  // Se a troca foi feita mas a releitura falhou, lança com `renomeado: true` e deixa tudo marcado para reler na próxima atualização.
  async function renomear(eid, novo) {
    await descarregar();
    return enfileirar(async () => {
      const { error } = await client.rpc('renomear_equipamento', { eid, novo });
      if (error) {
        const e = classificar(error, []);
        if (e instanceof Recusa) e.message = error.message || e.message;
        throw e;
      }
      try {
        return await sincronizar(TABELAS);
      } catch (x) {
        diag('releitura após renomear', x);
        ressincronizar();
        throw Object.assign(new Error(RENOMEADO_SEM_RELEITURA), { renomeado: true });
      }
    });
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
    for (const t of TABELAS) if (!ausentes.has(t)) canal.on('postgres_changes', { event: '*', schema: 'public', table: t }, p => aoEvento(t, p));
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

  return { carregar, renomear, salvar, pendente, descarregar, atualizar, ressincronizar,
    recarregar: async t => { t.forEach(x => sujas.add(x)); if (mudouCb) mudouCb(aplicar); },
    aoMudar: fn => { mudouCb = fn; }, enviarImagem, parar };
}
