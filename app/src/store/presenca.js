// Quem está online e o que cada um está olhando (equipamento, quantidade e período), para avisar
// quando duas pessoas orçam o mesmo item. Só avisa: quem garante o estoque é o banco, ao salvar.
// Transporte: canal de presença do Supabase (privado) ou, no modo local/teste, BroadcastChannel entre abas.

const cruza = (a, b) => !!(a.c && b.c) && a.c <= (b.d || b.c) && b.c <= (a.d || a.c);

// meus/outros[].foco: [{eq, q, c, d, onde}]; livre(eq, de, ate) → quantas há livres no período comum.
export function cruzar(meus, outros, livre) {
  const out = [];
  for (const o of outros) for (const x of o.foco || []) {
    const m = meus.find(y => y.eq === x.eq);
    if (!m) continue;
    const junto = m.q + x.q, comum = cruza(m, x);
    const lv = comum ? livre(x.eq, m.c > x.c ? m.c : x.c, (m.d || m.c) < (x.d || x.c) ? (m.d || m.c) : (x.d || x.c)) : null;
    out.push({ eq: x.eq, uid: o.uid, nome: o.nome, q: x.q, c: x.c, d: x.d, onde: x.onde, junto, livre: lv, risco: comum && junto > lv });
  }
  return out;
}

export function criarPresenca({ transporte, eu }) {
  let cb = null, foco = [], todos = [], dentro = false, rm = null, dig = null;
  const meu = () => ({ uid: eu.uid, nome: eu.nome, setor: eu.setor || '', foco, rm, dig });
  function avisar() {
    if (!cb) return;
    const online = new Map();
    online.set(eu.uid, { uid: eu.uid, nome: eu.nome, setor: eu.setor || '', eu: true });
    for (const p of todos) if (p && p.uid && !online.has(p.uid)) online.set(p.uid, { uid: p.uid, nome: p.nome, setor: p.setor || '', eu: false });
    const outros = todos.filter(p => p && p.uid && p.uid !== eu.uid && (p.foco || []).length);
    const dele = todos.filter(p => p && p.uid && p.uid !== eu.uid);
    const naRm = dele.filter(p => p.rm).map(p => ({ uid: p.uid, nome: p.nome, setor: p.setor || '', id: p.rm.id, rm: p.rm.rm, aba: p.rm.aba, acao: p.rm.acao }));
    const digitando = dele.filter(p => p.dig).map(p => ({ uid: p.uid, nome: p.nome, canal: p.dig }));
    cb({ online: [...online.values()], outros, naRm, digitando });
  }
  // sem presença (sem rede, sem permissão), o app segue normal: só não mostra ninguém
  function entrar() {
    dentro = true;
    const seguir = () => { try { transporte.enviar(meu()); } catch (e) { /* idem */ } avisar(); };
    let r;
    try { r = transporte.ligar(L => { todos = L; avisar(); }); } catch (e) { avisar(); return Promise.resolve(); }
    if (r && r.then) return r.then(seguir, () => avisar());
    seguir();
    return Promise.resolve();
  }
  function definir(f) {
    const novo = f || [];
    if (JSON.stringify(novo) === JSON.stringify(foco)) return;
    foco = novo;
    if (dentro) try { transporte.enviar(meu()); } catch (e) { /* idem */ }
  }
  // rm({id, rm, aba, acao}|null): em que RM estou; digitando(canal|null): em que chat estou escrevendo
  function mudar(set, igual) {
    if (igual) return;
    set();
    if (dentro) { try { transporte.enviar(meu()); } catch (e) { /* idem */ } avisar(); }
  }
  const definirRm = info => { const n = info || null; mudar(() => { rm = n; }, JSON.stringify(n) === JSON.stringify(rm)); };
  const definirDig = canal => { const n = canal || null; mudar(() => { dig = n; }, n === dig); };
  function sair() {
    dentro = false; todos = []; foco = []; rm = null; dig = null;
    try { transporte.desligar(); } catch (e) { /* idem */ }
  }
  return { entrar, foco: definir, rm: definirRm, digitando: definirDig, aoMudar: fn => { cb = fn; }, sair };
}

export function transporteLocal(nome = 'nm-presenca', { BC = globalThis.BroadcastChannel, agora = () => Date.now(), pulsoMs = 4000, validadeMs = 12000 } = {}) {
  const id = Math.random().toString(36).slice(2);
  const pares = new Map();
  let ch = null, meu = null, on = null, tick = null;
  const lista = () => [meu, ...[...pares.values()].map(x => x.p)].filter(Boolean);
  const emitir = () => { if (on) on(lista()); };
  const dizer = () => { if (ch && meu) ch.postMessage({ t: 'oi', id, p: meu }); };
  return {
    ligar(fn) {
      on = fn;
      if (!BC) return;
      ch = new BC(nome);
      ch.onmessage = ({ data: m }) => {
        if (!m || m.id === id) return;
        if (m.t === 'tchau') { pares.delete(m.id); emitir(); return; }
        if (m.t !== 'oi') return;
        const novo = !pares.has(m.id);
        pares.set(m.id, { p: m.p, ts: agora() });
        if (novo) dizer();                        // quem acabou de chegar fica sabendo de mim
        emitir();
      };
      tick = setInterval(() => {
        dizer();
        let mudou = false;
        for (const [k, v] of pares) if (agora() - v.ts > validadeMs) { pares.delete(k); mudou = true; }
        if (mudou) emitir();
      }, pulsoMs);
    },
    enviar(p) { meu = p; dizer(); emitir(); },
    desligar(semTchau = false) {
      clearInterval(tick); tick = null;
      if (ch) { if (!semTchau) ch.postMessage({ t: 'tchau', id }); ch.close(); }
      ch = null; pares.clear(); meu = null;
    },
  };
}

export function transporteSupabase(client, topico = 'presenca-vendas') {
  const chave = Math.random().toString(36).slice(2);
  let ch = null, pronto = false, ultimo = null;
  return {
    async ligar(fn) {
      try { await client.realtime?.setAuth?.(); } catch (e) { /* segue: o canal recusa se não houver sessão */ }
      ch = client.channel(topico, { config: { private: true, presence: { key: chave } } });
      ch.on('presence', { event: 'sync' }, () => {
        const st = ch.presenceState() || {};
        fn(Object.values(st).map(a => a[a.length - 1]).filter(Boolean));
      });
      ch.subscribe(s => {
        pronto = s === 'SUBSCRIBED';
        if (pronto && ultimo) ch.track(ultimo);
      });
    },
    enviar(p) { ultimo = p; if (ch && pronto) ch.track(p); },
    desligar() {
      if (!ch) return;
      try { ch.untrack?.(); } catch (e) { /* já fora */ }
      client.removeChannel?.(ch);
      ch = null; pronto = false; ultimo = null;
    },
  };
}
