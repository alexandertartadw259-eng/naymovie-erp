// Chat no Supabase: as telas continuam usando a lista M do protótipo ({ch, t, by, f, ts, pair?, key?, lnk?}).
// Carrega as últimas 400 mensagens que a RLS deixa ver, recebe INSERT/DELETE em tempo real e grava uma linha por mensagem.
// Quem enviou (autor, autor_nome) e quando (em) vêm do servidor.
const LIMITE = 400;
const FALHA = 'Falha ao enviar — verifique a internet';

export function linhaDe(m) {
  const sistema = m.by === 'Sistema', rm = String(m.ch || '').startsWith('RM ') ? m.ch.slice(3) : null;
  return { setor_origem: sistema ? null : (m.f || null), setor_destino: rm ? null : m.ch, rm, par: m.pair ?? null, texto: m.t, sistema,
    chave_unica: m.key ?? null, ref_linha: m.lnk ?? null };
}

export function msgDe(l) {
  const m = { _id: l.id, ch: l.rm ? 'RM ' + l.rm : l.setor_destino, t: l.texto, by: l.sistema ? 'Sistema' : (l.autor_nome || ''), f: l.setor_origem || '', ts: Date.parse(l.em) };
  if (l.par) m.pair = l.par;
  if (l.chave_unica) m.key = l.chave_unica;
  if (l.ref_linha) m.lnk = l.ref_linha;
  return m;
}

export function criarChat({ client, aviso = () => {}, retryMs = 15000 }) {
  let L = [], cb = null, canal = null, conectou = false, timer = null, parado = false, sessao = 0;   // sessao: leituras de antes de parar() são ignoradas
  const fila = [];                                   // avisos do sistema que falharam por rede: tenta de novo depois
  let perdida = null;                                // última mensagem que falhou por rede: { k: conversa+texto, id }

  const avisar = () => { L.sort((a, b) => a.ts - b.ts); if (cb) cb(L.slice()); };
  const juntar = m => { if (!L.some(x => x._id === m._id)) L.push(m); };

  async function ler() {
    const s = sessao;
    const { data, error } = await client.from('mensagens').select('*').order('em', { ascending: false }).limit(LIMITE);
    if (error) throw error;
    if (s !== sessao) return false;
    L = data.map(msgDe).reverse();
    return true;
  }

  async function carregar() {
    parado = false;
    await ler();
    ligar();
    return L.slice();
  }

  function ligar() {
    if (canal || !client.channel) return;
    canal = client.channel('chat-etapa5')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mensagens' }, p => {
        if (p.eventType === 'INSERT' && p.new) { juntar(msgDe(p.new)); avisar(); }
        else if (p.eventType === 'DELETE' && p.old) { L = L.filter(m => m._id !== p.old.id); avisar(); }
      })
      .subscribe(s => {
        if (s !== 'SUBSCRIBED') return;
        if (conectou) ler().then(ok => { if (ok) avisar(); }, () => {});  // voltou a conexão: busca o que chegou enquanto estava fora
        conectou = true;
      });
  }

  async function gravar(m) {
    // Aviso do sistema costuma ir para outro setor, que quem manda não pode ler: a RLS recusaria a linha de volta (RETURNING).
    // Grava sem pedir a linha e mostra na hora com o id gerado aqui.
    if (m.by === 'Sistema') {
      const linha = { ...linhaDe(m), id: m._sid || (m._sid = globalThis.crypto.randomUUID()) };
      const { error } = await client.from('mensagens').insert(linha);
      if (error) return String(error.code) === '23505' ? 'ok' : error;
      juntar(msgDe({ ...linha, autor_nome: 'Sistema', em: new Date().toISOString() }));
      avisar();
      return 'ok';
    }
    // reenvio da mesma mensagem depois de "Falha ao enviar": mesmo id (se a primeira chegou, não duplica)
    const k = [m.ch, m.pair || '', m.t].join('\u0001');
    const id = perdida && perdida.k === k ? perdida.id : globalThis.crypto.randomUUID();
    const { data, error } = await client.from('mensagens').insert({ ...linhaDe(m), id }).select('*');
    if (error) {
      if (String(error.code) === '23505') {          // já gravada (reenvio) ou chave de aviso repetida
        perdida = null;
        const r = await client.from('mensagens').select('*').eq('id', id);
        for (const l of r.data || []) juntar(msgDe(l));
        avisar();
        return 'ok';
      }
      if (!error.code) perdida = { k, id };          // sem código: rede (o servidor pode ter gravado)
      return error;
    }
    perdida = null;
    for (const l of data || []) juntar(msgDe(l));
    avisar();
    return 'ok';
  }

  function agendar() {
    if (timer || parado) return;
    timer = setTimeout(async () => {
      timer = null;
      while (fila.length && !parado) { if (await gravar(fila[0]) !== 'ok') { agendar(); return; } fila.shift(); }
    }, retryMs);
  }

  async function enviar(m) {
    const r = await gravar(m);
    if (r === 'ok') return true;
    if (m.by === 'Sistema') { fila.push(m); agendar(); return true; }
    aviso(FALHA);
    return false;
  }

  async function apagarAvisos(ref, manter = null) {
    const { error } = await client.rpc('apagar_avisos', { ref, manter_setor: manter });
    if (error) { aviso('Não foi possível desfazer os avisos: ' + (error.message || 'erro')); return; }
    L = L.filter(m => !(m.by === 'Sistema' && m.lnk === ref && (manter == null || m.ch !== manter)));
    avisar();
  }

  function parar() {
    parado = true; sessao++; clearTimeout(timer); timer = null;
    if (canal && client.removeChannel) client.removeChannel(canal);
    canal = null; conectou = false; L = []; fila.length = 0;
  }

  return { carregar, enviar, apagarAvisos, aoMudar: fn => { cb = fn; }, parar };
}
