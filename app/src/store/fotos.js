// Fotos no Supabase: arquivo JPEG (ou PDF, anexo de frente de BO) no bucket privado `fotos` + uma linha na tabela `fotos`.
// As telas continuam usando a lista P do protótipo ({ex, item, kind, d, by, ts}, mais nova primeiro), com `d` = URL assinada.
// A interface imita a coleção de fotos do protótipo (PDB): add(o), where('ex','==',id).get(), doc(id).delete().
// Quem enviou (por, por_nome) e quando (em) vêm do servidor.
const LIMITE = 300;
const FALHA = 'Falha ao enviar foto';
const BUCKET = 'fotos';

export function linhaDe(o, caminho) {
  return { contexto: ['bo', 'po', 'mt', 'bf'].includes(o.kind) ? o.kind : 'exp', ref_id: String(o.ex), item_ref: o.item == null ? null : String(o.item),
    tipo: o.kind, caminho };
}

export function fotoDe(l, url) {
  const item = l.item_ref == null ? null : /^\d+$/.test(l.item_ref) ? Number(l.item_ref) : l.item_ref;
  return { _id: l.id, ex: l.ref_id, item, kind: l.tipo, d: url, by: l.por_nome || '', ts: Date.parse(l.em) };
}

export function criarFotos({ client, aviso = () => {}, seg = 604800 }) {
  let L = [], cb = null, canal = null, conectou = false, sessao = 0;
  const pedidas = new Set();                         // RMs abertas cujas fotos foram buscadas além das LIMITE mais novas
  const caminhos = new Map();                        // id da linha → caminho no Storage
  let perdida = null;                                // última foto que falhou: { k, id, caminho, subiu }

  const avisar = () => { L.sort((a, b) => b.ts - a.ts); if (cb) cb(L.slice()); };
  const juntar = f => { if (!L.some(x => x._id === f._id)) L.push(f); };
  const bucket = () => client.storage.from(BUCKET);

  async function assinar(rows) {
    if (!rows.length) return [];
    const { data } = await bucket().createSignedUrls(rows.map(r => r.caminho), seg);
    const url = new Map((data || []).filter(d => d.signedUrl).map(d => [d.path, d.signedUrl]));
    return rows.map(r => { caminhos.set(r.id, r.caminho); return fotoDe(r, url.get(r.caminho) || ''); });
  }

  async function ler() {
    const s = sessao;
    const { data, error } = await client.from('fotos').select('*').order('em', { ascending: false }).limit(LIMITE);
    if (error) throw error;
    const F = await assinar(await comPedidas(data));
    if (s !== sessao) return false;
    L = F;
    return true;
  }

  const buscar = async refs => {
    const { data, error } = await client.from('fotos').select('*').in('ref_id', refs);
    if (error) throw error;
    return data;
  };
  async function comPedidas(rows) {
    if (!pedidas.size) return rows;
    const tem = new Set(rows.map(r => r.id));
    return rows.concat((await buscar([...pedidas])).filter(r => !tem.has(r.id)));
  }

  // Todas as fotos de uma RM, mesmo antigas (a carga inicial traz só as LIMITE mais novas). Busca uma vez por sessão.
  async function garantir(ref) {
    const r = String(ref), s = sessao;
    if (pedidas.has(r)) return;
    pedidas.add(r);
    try {
      const novas = await assinar((await buscar([r])).filter(x => !L.some(f => f._id === x.id)));
      if (s !== sessao || !novas.length) return;
      novas.forEach(juntar);
      avisar();
    } catch (e) { if (s === sessao) pedidas.delete(r); }   // sem rede: tenta de novo na próxima abertura
  }

  async function carregar() {
    await ler();
    ligar();
    return L.slice();
  }

  function ligar() {
    if (canal || !client.channel) return;
    canal = client.channel('fotos-etapa6')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'fotos' }, async p => {
        if (p.eventType === 'INSERT' && p.new) {
          if (L.some(x => x._id === p.new.id)) return;
          const s = sessao, [f] = await assinar([p.new]);
          if (s === sessao) { juntar(f); avisar(); }
        } else if (p.eventType === 'DELETE' && p.old) { L = L.filter(f => f._id !== p.old.id); avisar(); }
      })
      .subscribe(s => {
        if (s !== 'SUBSCRIBED') return;
        if (conectou) ler().then(ok => { if (ok) avisar(); }, () => {});   // voltou a conexão: busca o que chegou enquanto estava fora
        conectou = true;
      });
  }

  async function add(o) {
    try {
      const blob = await (await fetch(o.d)).blob();
      const pdf = /^data:application\/pdf/.test(o.d) || blob.type === 'application/pdf';   // anexo de frente (nota, laudo, orçamento)
      const tipo = pdf ? 'application/pdf' : 'image/jpeg';
      const arq = blob.type === tipo ? blob : new Blob([blob], { type: tipo });
      const base = linhaDe(o, '');
      // a mesma foto enviada de novo depois de uma falha usa o mesmo arquivo e o mesmo id: não duplica
      const k = [base.contexto, base.ref_id, base.item_ref, base.tipo, o.d.length, o.d.slice(-96)].join('|');
      const p = perdida && perdida.k === k ? perdida
        : { k, id: globalThis.crypto.randomUUID(), caminho: base.contexto + '/' + base.ref_id + '/' + globalThis.crypto.randomUUID() + (pdf ? '.pdf' : '.jpg'), subiu: false };
      perdida = p;
      if (!p.subiu) {
        const up = await bucket().upload(p.caminho, arq, { contentType: tipo });
        if (up.error && !/exist|duplicate/i.test(up.error.message || '')) throw up.error;
        p.subiu = true;
      }
      let { data, error } = await client.from('fotos').insert({ ...linhaDe(o, p.caminho), id: p.id }).select('*');
      if (error && String(error.code) === '23505') ({ data, error } = await client.from('fotos').select('*').eq('id', p.id));
      if (error) throw error;
      perdida = null;
      for (const f of await assinar(data || [])) juntar(f);
      avisar();
    } catch (e) {
      aviso(FALHA);
      throw e;
    }
  }

  async function dataUrl(caminho) {
    const { data, error } = await bucket().download(caminho);
    if (error) throw error;
    const b = new Uint8Array(await data.arrayBuffer());
    let bin = '';
    for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
    return 'data:' + (/\.pdf$/.test(caminho) ? 'application/pdf' : 'image/jpeg') + ';base64,' + btoa(bin);
  }

  // Usado pelo backup trimestral, que grava as fotos num arquivo e depois as apaga: devolve a imagem dentro de `d`
  // (não o link, que expira). Se alguma não baixar, falha inteira.
  function where(campo, _op, valor) {
    return {
      async get() {
        const { data, error } = await client.from('fotos').select('*').eq('ref_id', String(valor));
        if (error) throw error;
        const docs = [];
        for (const r of data) {
          caminhos.set(r.id, r.caminho);
          const f = fotoDe(r, await dataUrl(r.caminho));
          docs.push({ id: f._id, data: () => f });
        }
        return { docs };
      },
    };
  }

  function doc(id) {
    return {
      async delete() {
        const caminho = caminhos.get(id);
        const { error } = await client.from('fotos').delete().eq('id', id);
        if (error) throw error;
        if (caminho) await bucket().remove([caminho]);
        L = L.filter(f => f._id !== id);
        avisar();
      },
    };
  }

  function parar() {
    sessao++;
    if (canal && client.removeChannel) client.removeChannel(canal);
    canal = null; conectou = false; L = []; caminhos.clear(); pedidas.clear();
  }

  return { carregar, garantir, add, where, doc, aoMudar: fn => { cb = fn; }, parar };
}
