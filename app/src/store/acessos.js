// Registro de acessos e liberação de acesso remoto: a mesma interface para o Supabase e para o modo de teste.
//   registrar(evento) → {liberado, modo, regra, ip, aparelho} | null   (nunca dá erro: falha do registro não trava o app)
//   falhou(login) · pedir() · redeAtual(confirmar, descricao) · situacao() · painel() · historico(filtros) · liberacoes()
//   liberar(alvo, ate, motivo) · revogar(id) · definirTrava(ligar) · cadastrarRede(faixa, descricao) · removerRede(id) · aoAvisar(cb)
// No Supabase: os eventos vão para a Edge Function "acesso" (é ela que lê o IP); o resto são funções do banco (0018_acessos.sql).
// No modo de teste (sem servidor): tudo fica no navegador, com um IP de documentação simulado (203.0.113.10 = rede da empresa).
import { desdeDe, filtrar, ipNaFaixa, podeLiberar, resumirUA, uaTxt, PAGINA } from '../domain/acessos.js';

const CHAVE_APARELHO = 'nm-aparelho';
const SEM_REDE = 'Sem conexão com o servidor. Tente de novo.';

function aparelhoId(store) {
  try {
    let a = store.getItem(CHAVE_APARELHO);
    if (!a) { a = (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'ap-' + Date.now().toString(36) + Math.random().toString(36).slice(2); store.setItem(CHAVE_APARELHO, a); }
    return a;
  } catch (e) { return null; }
}
const primeira = d => (Array.isArray(d) ? d[0] : d) || null;

export function criarAcessosSupabase({ client, url, key, fetch = globalThis.fetch.bind(globalThis), store = globalThis.localStorage, timeoutMs = 6000 }) {
  async function chamar(body, { token = true } = {}) {
    let auth = 'Bearer ' + key;
    if (token) {
      const { data } = await client.auth.getSession();
      const s = data && data.session;
      if (!s) throw new Error('Sua sessão expirou. Entre novamente.');
      auth = 'Bearer ' + s.access_token;
    }
    const ctl = typeof AbortController != 'undefined' ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : null;
    let r;
    try {
      r = await fetch(`${url}/functions/v1/acesso`, {
        method: 'POST', signal: ctl ? ctl.signal : undefined,
        headers: { 'Content-Type': 'application/json', Authorization: auth, apikey: key },
        body: JSON.stringify({ ...body, aparelho_id: aparelhoId(store) }),
      });
    } catch (e) { throw new Error(SEM_REDE); } finally { if (t) clearTimeout(t); }
    let j = {};
    try { j = await r.json(); } catch (e) { /* sem corpo */ }
    if (!r.ok) throw new Error(j.erro || `Falha no servidor (${r.status}).`);
    return j;
  }
  async function rpc(fn, args) {
    const { data, error } = await client.rpc(fn, args);
    if (error) throw new Error(/fetch|network/i.test(error.message || '') ? SEM_REDE : (error.message || 'Falha no servidor.'));
    return data;
  }
  let avisar = () => {};
  return {
    aoAvisar(cb) { avisar = cb || (() => {}); },                  // no Supabase os avisos saem do servidor
    registrar: evento => chamar({ evento }).catch(() => null),
    falhou: login => chamar({ evento: 'falhou', login }, { token: false }).catch(() => null),
    pedir: () => chamar({ evento: 'pedir' }),
    redeAtual: (confirmar, descricao) => chamar({ evento: 'rede', confirmar: !!confirmar, descricao }),
    situacao: () => rpc('minha_situacao_acesso').then(primeira, () => null),
    async painel() {
      const [c, redes, agora] = await Promise.all([
        client.from('config_acesso').select('modo,pulso_min').eq('id', 1).maybeSingle(),
        client.from('redes_empresa').select('id,faixa,descricao,ativa').order('criado_em'),
        rpc('acessos_agora'),
      ]);
      if (c.error) throw new Error(SEM_REDE);
      return { modo: (c.data && c.data.modo) || 'registrar', pulso_min: (c.data && c.data.pulso_min) || 5, redes: (redes.data || []).filter(r => r.ativa !== false), agora: agora || [] };
    },
    historico: ({ busca = '', periodo = 'hoje', mostrar = 'tudo', lim = PAGINA, meus = false } = {}) => {
      const d = desdeDe(periodo);
      return rpc('historico_acessos', { busca: busca || null, desde: d ? d.toISOString() : null, mostrar, lim, so_meus: !!meus }).then(x => x || []);
    },
    liberacoes: () => rpc('liberacoes_ativas').then(x => x || []),
    liberar: (alvo, ate, motivo) => rpc('liberar_remoto', { alvo, ate: ate ? new Date(ate).toISOString() : null, motivo }),
    revogar: id => rpc('revogar_remoto', { lib: id }),
    definirTrava: ligar => rpc('definir_trava', { ligar: !!ligar }),
    cadastrarRede: (faixa, descricao) => rpc('cadastrar_rede', { faixa, descricao }),
    removerRede: id => rpc('remover_rede', { rede: id }),
    _avisar: t => avisar(t),
  };
}

// ---------- modo de teste: simula a Edge Function e o banco no navegador ----------
const CHAVE = 'nm-acs', CHAVE_IP = 'nm-acs-ip';
export const IP_EMPRESA_TESTE = '203.0.113.10';

export function criarAcessosDev({ store = globalThis.localStorage, eu = () => null, perfis = () => [], agora = () => new Date(), ua = () => (globalThis.navigator ? navigator.userAgent : '') } = {}) {
  let avisar = () => {};
  const porLogin = l => perfis().find(p => p.u === l) || null;
  const porId = id => perfis().find(p => p.id === id) || null;
  const iso = (min = 0) => new Date(agora().getTime() - min * 60e3).toISOString();
  function semente() {
    const S = { modo: 'registrar', pulso_min: 5, seq: 0, redes: [{ id: 'rede-1', faixa: IP_EMPRESA_TESTE + '/32', descricao: 'Escritório (teste)' }], acessos: [], libs: [], sessoes: {} };
    const add = (login, o) => { const p = porLogin(login); S.acessos.push({ id: ++S.seq, user_id: p ? p.id : null, login, nome: p ? p.n : null, setor: p ? p.f : null, aparelho: 'Computador', navegador: 'Chrome 131', sistema: 'Windows 10/11', ...o }); };
    add('locacao', { em: iso(40), evento: 'entrou', ip: IP_EMPRESA_TESTE, dentro_rede: true, regra: 'rede' });
    add('estoque', { em: iso(70), evento: 'entrou', ip: '198.51.100.23', dentro_rede: false, regra: 'fora', aparelho: 'Celular', navegador: 'Chrome 131', sistema: 'Android 14' });
    add('expedicao', { em: iso(120), evento: 'falhou', ip: '198.51.100.7', dentro_rede: false, aparelho: 'Celular', navegador: 'Safari 17', sistema: 'iPhone' });
    add('locacao', { em: iso(60 * 26), evento: 'saiu', ip: IP_EMPRESA_TESTE, dentro_rede: true });
    const l = porLogin('locacao');
    if (l) S.sessoes['ses-' + l.id] = { sessao_id: 'ses-' + l.id, user_id: l.id, ip: IP_EMPRESA_TESTE, dentro_rede: true, liberado: true, aparelho: 'Computador', navegador: 'Chrome 131', sistema: 'Windows 10/11', inicio: iso(40), visto_em: iso(2) };
    return S;
  }
  const ler = () => { try { const s = JSON.parse(store.getItem(CHAVE)); if (s && s.acessos) return s; } catch (e) { /* */ } const s = semente(); gravar(s); return s; };
  function gravar(s) { try { store.setItem(CHAVE, JSON.stringify(s)); } catch (e) { /* sem armazenamento */ } }
  const ipAtual = () => { try { return store.getItem(CHAVE_IP) || IP_EMPRESA_TESTE; } catch (e) { return IP_EMPRESA_TESTE; } };
  const libValida = (S, uid) => S.libs.filter(l => l.user_id === uid && !l.revogada_em && (!l.ate || new Date(l.ate) > agora()))
    .sort((a, b) => (a.ate == null ? -1 : b.ate == null ? 1 : new Date(b.ate) - new Date(a.ate)))[0] || null;
  function situacaoDe(S, u, ip) {
    const dentro = S.redes.some(r => ipNaFaixa(ip, r.faixa)), lib = libValida(S, u.id);
    const regra = dentro ? 'rede' : u.admin ? 'isento' : lib ? 'liberacao' : 'fora';
    return { modo: S.modo, regra, dentro_rede: dentro, liberado: S.modo !== 'bloquear' || regra !== 'fora', ate: lib ? lib.ate : null, lib };
  }
  const gere = (S, u) => podeLiberar(u) && situacaoDe(S, u, ipAtual()).liberado;
  const linha = (S, u, o) => { S.acessos.push({ id: ++S.seq, em: agora().toISOString(), user_id: u ? u.id : null, login: u ? u.u : null, nome: u ? u.n : null, setor: u ? u.f : null, ...o }); };
  const precisa = cond => { if (!cond) throw new Error('Sua sessão expirou. Entre novamente.'); };
  const negado = m => { throw new Error(m); };
  const sessaoId = u => 'ses-' + u.id;

  return {
    aoAvisar(cb) { avisar = cb || (() => {}); },
    async registrar(evento) {
      const u = eu(); if (!u) return null;
      const S = ler(), ip = ipAtual(), r = resumirUA(ua()), sit = situacaoDe(S, u, ip), sid = sessaoId(u), ant = S.sessoes[sid];
      const base = { ip, dentro_rede: sit.dentro_rede, regra: sit.regra, aparelho: r.aparelho, navegador: r.navegador, sistema: r.sistema, sessao_id: sid };
      if (evento === 'saiu') { linha(S, u, { ...base, evento: 'saiu', regra: undefined }); delete S.sessoes[sid]; gravar(S); return { ok: true }; }
      if (evento === 'entrou' || !ant) linha(S, u, { ...base, evento: sit.liberado ? 'entrou' : 'barrado', detalhe: evento === 'pulso' ? 'sessão retomada' : null });
      else {
        if (ant.ip !== ip || ant.dentro_rede !== sit.dentro_rede) linha(S, u, { ...base, evento: 'mudou_rede', detalhe: (ant.dentro_rede ? 'Na empresa' : 'Fora da rede') + ' → ' + (sit.dentro_rede ? 'Na empresa' : 'Fora da rede') });
        if (!sit.liberado && ant.liberado !== false) linha(S, u, { ...base, evento: 'barrado', detalhe: 'fora da rede, sem liberação' });
      }
      S.sessoes[sid] = { sessao_id: sid, user_id: u.id, ip, dentro_rede: sit.dentro_rede, liberado: sit.liberado, aparelho: r.aparelho, navegador: r.navegador, sistema: r.sistema, inicio: ant ? ant.inicio : agora().toISOString(), visto_em: agora().toISOString() };
      gravar(S);
      return { ok: true, liberado: sit.liberado, modo: sit.modo, regra: sit.regra, dentro_rede: sit.dentro_rede, ate: sit.ate, ip, aparelho: uaTxt(r) };
    },
    async falhou(login) {
      const l = String(login || '').trim().toLowerCase().slice(0, 40); if (!l) return null;
      const S = ler(), p = porLogin(l), r = resumirUA(ua()), ip = ipAtual();
      S.acessos.push({ id: ++S.seq, em: agora().toISOString(), user_id: p ? p.id : null, login: l, nome: p ? p.n : null, setor: p ? p.f : null, evento: 'falhou', ip, dentro_rede: S.redes.some(x => ipNaFaixa(ip, x.faixa)), aparelho: r.aparelho, navegador: r.navegador, sistema: r.sistema });
      gravar(S);
      const ult = S.acessos.filter(a => a.login === l && (a.evento === 'falhou' || a.evento === 'entrou')).sort((a, b) => b.id - a.id);
      let n = 0; for (const a of ult) { if (a.evento !== 'falhou') break; n++; }
      if (n === 5) avisar(`SENHA ERRADA 5 VEZES SEGUIDAS no login "${l}"${p ? ` (${p.n} · ${p.f})` : ' (login que não existe)'} · IP ${ip} · ${uaTxt(r)}. Se não foi a própria pessoa, troque a senha em Administração.`);
      return { ok: true };
    },
    async pedir() {
      const u = eu(); precisa(u);
      const S = ler(), ip = ipAtual(), r = resumirUA(ua());
      if (S.acessos.some(a => a.user_id === u.id && a.evento === 'pediu' && agora() - new Date(a.em) < 10 * 60e3)) negado('Você já avisou a Gestão há pouco. Aguarde alguns minutos.');
      const sit = situacaoDe(S, u, ip);
      linha(S, u, { evento: 'pediu', ip, dentro_rede: sit.dentro_rede, regra: sit.regra, aparelho: r.aparelho, navegador: r.navegador, sistema: r.sistema, detalhe: 'pediu acesso remoto' });
      gravar(S);
      avisar(`PEDIDO DE ACESSO REMOTO: ${u.n} (${u.f}) está fora da rede da empresa e pediu acesso · IP ${ip} · ${uaTxt(r)}. Para liberar: Acessos › Liberar acesso remoto.`);
      return { ok: true };
    },
    async redeAtual(confirmar, descricao) {
      const u = eu(); precisa(u); if (!u.admin) negado('Só o administrador cadastra a rede da empresa.');
      const ip = ipAtual(); if (!confirmar) return { ok: true, ip };
      return { ok: true, ip, faixa: await this.cadastrarRede(ip, descricao || 'Rede da empresa') };
    },
    async situacao() {
      const u = eu(); if (!u) return null;
      const S = ler(), sit = situacaoDe(S, u, ipAtual()), l = sit.lib;
      return { liberado: sit.liberado, modo: S.modo, regra: sit.regra, ip: ipAtual(), ate: l ? l.ate : null, permanente: !!l && l.ate == null, por_nome: l ? (porId(l.criado_por) || {}).n || null : null, motivo: l ? l.motivo : null };
    },
    async painel() {
      const u = eu(); precisa(u); const S = ler(), ok = gere(S, u);
      const agoraL = !ok ? [] : Object.values(S.sessoes).filter(s => agora() - new Date(s.visto_em) < S.pulso_min * 4 * 60e3).map(s => {
        const p = porId(s.user_id) || {}, l = libValida(S, s.user_id);
        return { ...s, nome: p.n, setor: p.f, lib_ate: l ? l.ate : null, lib_permanente: !!l && l.ate == null, lib_por: l ? (porId(l.criado_por) || {}).n : null };
      }).sort((a, b) => new Date(b.visto_em) - new Date(a.visto_em));
      return { modo: S.modo, pulso_min: S.pulso_min, redes: podeLiberar(u) ? S.redes.slice() : [], agora: agoraL };
    },
    async historico({ busca = '', periodo = 'hoje', mostrar = 'tudo', lim = PAGINA, meus = false } = {}) {
      const u = eu(); precisa(u); const S = ler(), todos = !meus && gere(S, u);
      return filtrar(S.acessos.filter(a => todos || a.user_id === u.id || a.alvo_id === u.id), { busca, periodo, mostrar, lim }, agora())
        .map(a => ({ ...a, alvo_nome: a.alvo_id ? (porId(a.alvo_id) || {}).n || null : null }));
    },
    async liberacoes() {
      const u = eu(); precisa(u); const S = ler(), todos = gere(S, u);
      return S.libs.filter(l => !l.revogada_em && (!l.ate || new Date(l.ate) > agora()) && (todos || l.user_id === u.id))
        .map(l => { const p = porId(l.user_id) || {}; return { ...l, nome: p.n, setor: p.f, por_nome: (porId(l.criado_por) || {}).n || null }; })
        .sort((a, b) => (a.ate == null ? -1 : b.ate == null ? 1 : new Date(a.ate) - new Date(b.ate)));
    },
    async liberar(alvo, ate, motivo) {
      const u = eu(); precisa(u); const S = ler();
      if (!gere(S, u)) negado('Só a Gestão ou a Diretoria liberam acesso remoto');
      if (alvo === u.id && !u.admin) negado('Peça a outra pessoa da Gestão ou da Diretoria para liberar o seu acesso');
      const q = porId(alvo); if (!q || q.on === false) negado('Usuário não encontrado ou bloqueado');
      const m = String(motivo || '').trim(); if (m.length < 3) negado('Escreva o motivo da liberação');
      if (ate && new Date(ate) <= agora()) negado('Escolha um horário no futuro');
      S.libs.forEach(l => { if (l.user_id === alvo && !l.revogada_em) { l.revogada_em = agora().toISOString(); l.revogada_por = u.id; } });
      const id = 'lib-' + (++S.seq), ateIso = ate ? new Date(ate).toISOString() : null;
      S.libs.push({ id, user_id: alvo, de: agora().toISOString(), ate: ateIso, motivo: m, criado_por: u.id, criado_em: agora().toISOString(), revogada_em: null });
      const pz = ateIso ? 'até ' + new Date(ateIso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '') : 'permanente';
      linha(S, u, { evento: 'liberou', alvo_id: alvo, detalhe: q.n + ' · ' + pz + ' · ' + m });
      gravar(S);
      avisar(`ACESSO REMOTO LIBERADO: ${u.n} liberou o acesso remoto de ${q.n} (${q.f}) · ${pz} · motivo: ${m}`);
      return id;
    },
    async revogar(id) {
      const u = eu(); precisa(u); const S = ler();
      if (!gere(S, u)) negado('Só a Gestão ou a Diretoria encerram acesso remoto');
      const l = S.libs.find(x => x.id === id && !x.revogada_em); if (!l) return;
      l.revogada_em = agora().toISOString(); l.revogada_por = u.id;
      const q = porId(l.user_id) || {};
      linha(S, u, { evento: 'revogou', alvo_id: l.user_id, detalhe: (q.n || '') + ' · acesso remoto encerrado antes do prazo' });
      gravar(S);
      avisar(`ACESSO REMOTO ENCERRADO: ${u.n} encerrou o acesso remoto de ${q.n || 'um colaborador'}`);
    },
    async definirTrava(ligar) {
      const u = eu(); precisa(u); if (!u.admin) negado('Só o administrador liga ou desliga o bloqueio');
      const S = ler(); if (ligar && !S.redes.length) negado('Cadastre a rede da empresa antes de ligar o bloqueio');
      S.modo = ligar ? 'bloquear' : 'registrar';
      linha(S, u, { evento: 'trava', detalhe: ligar ? 'bloqueio ligado' : 'bloqueio desligado: só registrando' });
      gravar(S);
      avisar(ligar ? `TRAVA DE REDE LIGADA por ${u.n}: fora da rede da empresa, só entra quem tiver acesso remoto liberado.` : `TRAVA DE REDE DESLIGADA por ${u.n}: o sistema volta a só registrar os acessos (ninguém é barrado).`);
      return S.modo;
    },
    async cadastrarRede(faixa, descricao) {
      const u = eu(); precisa(u); if (!u.admin) negado('Só o administrador cadastra a rede da empresa');
      const f = String(faixa || '').trim(); if (!/^(\d{1,3}\.){3}\d{1,3}(\/\d{1,2})?$/.test(f) && !f.includes(':')) negado('Endereço inválido. Exemplo: 203.0.113.10');
      const fx = f.includes('/') ? f : f + (f.includes(':') ? '/128' : '/32');
      const S = ler();
      if (!S.redes.some(r => r.faixa === fx)) S.redes.push({ id: 'rede-' + (++S.seq), faixa: fx, descricao: String(descricao || '').trim() || 'Rede da empresa' });
      linha(S, u, { evento: 'rede_cadastrada', detalhe: fx });
      gravar(S);
      return fx;
    },
    async removerRede(id) {
      const u = eu(); precisa(u); if (!u.admin) negado('Só o administrador remove a rede da empresa');
      const S = ler(), r = S.redes.find(x => x.id === id); if (!r) return;
      S.redes = S.redes.filter(x => x.id !== id);
      linha(S, u, { evento: 'rede_removida', detalhe: r.faixa });
      gravar(S);
    },
  };
}
