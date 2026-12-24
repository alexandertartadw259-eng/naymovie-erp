// @ts-nocheck
// Naymovie ERP — Edge Function "acesso": registra entradas, saídas, senhas erradas, barrados e o sinal de vida da sessão.
// Quem sabe o IP é o servidor (cabeçalhos da conexão), nunca o navegador. A chave secreta (service role) só existe aqui dentro.
// Eventos (POST JSON { evento, ... }):
//   entrou · pulso · saiu  (precisam do token)  → { liberado, modo, regra, ip, aparelho }
//   falhou { login }       (sem token)          → grava a tentativa; 5 seguidas no mesmo login avisam o chat da Gestão
//   pedir                  (token, mesmo barrado) → avisa o chat da Gestão que a pessoa precisa de acesso remoto
//   rede { confirmar, descricao } (só admin)    → mostra o IP lido pelo servidor e, com confirmar, cadastra como rede da empresa
// "Verify JWT" fica DESLIGADO no painel: a tentativa de senha errada chega sem login. Os outros eventos conferem o token aqui dentro.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
export const LIMITE_FALHAS_IP = 20;      // por IP por hora; acima disso, ignora (não enche o histórico)
export const FALHAS_AVISO = 5;           // D8: 5 senhas erradas seguidas no mesmo login → aviso no chat da Gestão
export const PEDIDO_MIN = 10;            // um "pedir acesso" a cada 10 minutos por pessoa

const resp = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// ---------- IP: cabeçalhos que o Supabase/Cloudflare preenchem (conferir no teste de cabeçalhos antes de ligar o bloqueio) ----------
const IPV4 = /^(\d{1,3}\.){3}\d{1,3}$/, IPV6 = /^[0-9a-f:.]+$/i;
export function ipValido(v) {
  const s = String(v || '').trim().replace(/^\[|\]$/g, '');
  if (IPV4.test(s)) return s.split('.').every(n => +n <= 255) ? s : null;
  if (s.includes(':') && IPV6.test(s) && s.length <= 45) return s.toLowerCase();
  return null;
}
export function ipDe(headers) {
  const h = k => headers.get(k);
  return ipValido(h('cf-connecting-ip')) || ipValido(h('x-real-ip')) || ipValido((h('x-forwarded-for') || '').split(',')[0]) || null;
}

// ---------- user-agent resumido: aparelho, navegador e sistema ----------
// (a mesma regra está em app/src/domain/acessos.js para o modo de teste; um teste confere que as duas concordam)
export function resumirUA(ua) {
  const s = String(ua || '');
  const v = re => { const m = s.match(re); return m ? m[1] : ''; };
  let sistema = 'Outro';
  if (/iPhone/.test(s)) sistema = 'iPhone';
  else if (/iPad/.test(s)) sistema = 'iPad';
  else if (/Android/.test(s)) sistema = ('Android ' + v(/Android (\d+)/)).trim();
  else if (/Windows NT 10/.test(s)) sistema = 'Windows 10/11';
  else if (/Windows NT 6\.3/.test(s)) sistema = 'Windows 8.1';
  else if (/Windows NT 6\.1/.test(s)) sistema = 'Windows 7';
  else if (/Windows/.test(s)) sistema = 'Windows';
  else if (/CrOS/.test(s)) sistema = 'ChromeOS';
  else if (/Mac OS X|Macintosh/.test(s)) sistema = 'macOS';
  else if (/Linux/.test(s)) sistema = 'Linux';
  let navegador = 'Outro';
  if (/Edg(e|A|iOS)?\//.test(s)) navegador = ('Edge ' + v(/Edg(?:e|A|iOS)?\/(\d+)/)).trim();
  else if (/OPR\/|Opera/.test(s)) navegador = ('Opera ' + v(/OPR\/(\d+)/)).trim();
  else if (/SamsungBrowser\//.test(s)) navegador = ('Samsung Internet ' + v(/SamsungBrowser\/(\d+)/)).trim();
  else if (/Firefox\/|FxiOS\//.test(s)) navegador = ('Firefox ' + v(/(?:Firefox|FxiOS)\/(\d+)/)).trim();
  else if (/CriOS\//.test(s)) navegador = ('Chrome ' + v(/CriOS\/(\d+)/)).trim();
  else if (/Chrome\//.test(s)) navegador = ('Chrome ' + v(/Chrome\/(\d+)/)).trim();
  else if (/Safari\//.test(s)) navegador = ('Safari ' + v(/Version\/(\d+)/)).trim();
  const aparelho = /iPad|Tablet/.test(s) || (/Android/.test(s) && !/Mobile/.test(s)) ? 'Tablet'
    : /Mobile|iPhone|Android/.test(s) ? 'Celular' : (s ? 'Computador' : 'Outro');
  return { aparelho, navegador, sistema };
}
export const uaTxt = r => [r.aparelho, r.navegador, r.sistema].filter(x => x && x !== 'Outro').join(' · ') || 'aparelho desconhecido';

// login digitado na tela (nunca a senha)
export const limpaLogin = l => String(l ?? '').trim().toLowerCase().replace(/[^a-z0-9._@-]/g, '').slice(0, 40);
// aparelho_id: número aleatório do app; só letras, números e hífen
const limpaAparelho = a => String(a ?? '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 40) || null;

// sessão do token (o Supabase põe session_id no token de acesso; o token já foi conferido por quem())
export function sessaoDoToken(t) {
  try {
    const p = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const j = JSON.parse(atob(p + '='.repeat((4 - (p.length % 4)) % 4)));
    return /^[0-9a-f-]{36}$/i.test(j.session_id || '') ? j.session_id : null;
  } catch { return null; }
}

const situacaoTxt = d => (d ? 'Na empresa' : 'Fora da rede');

async function registrarSessao(evento, ctx, deps) {
  const { eu, ip, ua, sid, aparelhoId } = ctx;
  const sit = await deps.situacao(eu.id, ip);                       // { modo, regra, liberado, dentro_rede, ate }
  const base = {
    user_id: eu.id, login: eu.login, nome: eu.nome, setor: eu.setor, ip, dentro_rede: !!sit.dentro_rede, regra: sit.regra,
    aparelho_id: aparelhoId, aparelho: ua.aparelho, navegador: ua.navegador, sistema: ua.sistema, user_agent: ctx.uaBruto, sessao_id: sid,
  };
  const anterior = evento === 'pulso' ? await deps.sessao(sid) : null;
  const linhas = [];
  if (evento === 'entrou' || (evento === 'pulso' && !anterior)) {
    const novo = aparelhoId && !(await deps.aparelhoConhecido(eu.id, aparelhoId));
    const det = [evento === 'pulso' ? 'sessão retomada' : '', novo ? 'aparelho novo' : ''].filter(Boolean).join(' · ') || null;
    linhas.push({ ...base, evento: sit.liberado ? 'entrou' : 'barrado', detalhe: det });
  } else if (anterior) {
    if (anterior.ip !== ip || !!anterior.dentro_rede !== !!sit.dentro_rede)
      linhas.push({ ...base, evento: 'mudou_rede', detalhe: `${situacaoTxt(anterior.dentro_rede)} (${anterior.ip || '?'}) → ${situacaoTxt(sit.dentro_rede)} (${ip || '?'})` });
    if (!sit.liberado && anterior.liberado !== false) linhas.push({ ...base, evento: 'barrado', detalhe: 'fora da rede, sem liberação' });
  }
  for (const l of linhas) await deps.gravar(l);
  await deps.salvarSessao({ sessao_id: sid, user_id: eu.id, ip, dentro_rede: !!sit.dentro_rede, liberado: !!sit.liberado,
    aparelho: ua.aparelho, navegador: ua.navegador, sistema: ua.sistema, visto_em: new Date().toISOString() });
  if (evento === 'entrou') await deps.limpar().catch(() => {});      // D7: 12 meses (barato: usa o índice por data)
  return resp(200, { ok: true, liberado: !!sit.liberado, modo: sit.modo, regra: sit.regra, dentro_rede: !!sit.dentro_rede, ate: sit.ate ?? null, ip, aparelho: uaTxt(ua) });
}

async function falhou(b, ctx, deps) {
  const login = limpaLogin(b.login);
  if (!login) return resp(400, { erro: 'Pedido inválido.' });
  if (ctx.ip && (await deps.falhasDoIp(ctx.ip, new Date(Date.now() - 3600e3).toISOString())) >= LIMITE_FALHAS_IP)
    return resp(200, { ok: true, ignorado: true });
  const p = await deps.perfilPorLogin(login);
  await deps.gravar({ user_id: p ? p.id : null, login, nome: p ? p.nome : null, setor: p ? p.setor : null, evento: 'falhou', ip: ctx.ip,
    dentro_rede: null, aparelho_id: ctx.aparelhoId, aparelho: ctx.ua.aparelho, navegador: ctx.ua.navegador, sistema: ctx.ua.sistema, user_agent: ctx.uaBruto });
  // seguidas = desde a última entrada certa deste login (a lista vem da mais nova para a mais velha)
  const ult = await deps.ultimosDoLogin(login, FALHAS_AVISO + 1);
  let seguidas = 0;
  for (const e of ult) { if (e !== 'falhou') break; seguidas++; }
  if (seguidas === FALHAS_AVISO)
    await deps.avisarGestao(`SENHA ERRADA ${FALHAS_AVISO} VEZES SEGUIDAS no login "${login}"${p ? ` (${p.nome} · ${p.setor})` : ' (login que não existe)'} · IP ${ctx.ip || 'desconhecido'} · ${uaTxt(ctx.ua)}. Se não foi a própria pessoa, troque a senha em Administração.`,
      `falhas-${login}-${Date.now()}`);
  return resp(200, { ok: true });
}

async function pedir(ctx, deps) {
  const { eu } = ctx;
  if (await deps.pedidoRecente(eu.id, new Date(Date.now() - PEDIDO_MIN * 60e3).toISOString()))
    return resp(429, { erro: 'Você já avisou a Gestão há pouco. Aguarde alguns minutos.' });
  const sit = await deps.situacao(eu.id, ctx.ip);
  await deps.gravar({ user_id: eu.id, login: eu.login, nome: eu.nome, setor: eu.setor, evento: 'pediu', ip: ctx.ip, dentro_rede: !!sit.dentro_rede, regra: sit.regra,
    aparelho_id: ctx.aparelhoId, aparelho: ctx.ua.aparelho, navegador: ctx.ua.navegador, sistema: ctx.ua.sistema, user_agent: ctx.uaBruto, sessao_id: ctx.sid,
    detalhe: 'pediu acesso remoto' });
  await deps.avisarGestao(`PEDIDO DE ACESSO REMOTO: ${eu.nome} (${eu.setor}) está fora da rede da empresa e pediu acesso · IP ${ctx.ip || 'desconhecido'} · ${uaTxt(ctx.ua)}. Para liberar: Acessos › Liberar acesso remoto.`,
    `pedido-${eu.id}-${Date.now()}`);
  return resp(200, { ok: true });
}

async function rede(b, ctx, deps) {
  if (!ctx.eu.admin) return resp(403, { erro: 'Só o administrador cadastra a rede da empresa.' });
  if (!ctx.ip) return resp(422, { erro: 'Não consegui ler o endereço desta rede.' });
  if (!b.confirmar) return resp(200, { ok: true, ip: ctx.ip });
  const faixa = await deps.cadastrarRede(ctx.ip, String(b.descricao || '').trim().slice(0, 80) || 'Rede da empresa', ctx.eu.id);
  return resp(200, { ok: true, ip: ctx.ip, faixa });
}

export async function handle(req, deps) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return resp(405, { erro: 'Método não permitido.' });
  let b;
  try { b = await req.json(); } catch { b = null; }
  if (!b || typeof b !== 'object') return resp(400, { erro: 'Pedido inválido.' });
  const uaBruto = String(req.headers.get('user-agent') || '').slice(0, 300) || null;
  const ctx = { ip: ipDe(req.headers), ua: resumirUA(uaBruto), uaBruto, aparelhoId: limpaAparelho(b.aparelho_id) };
  try {
    if (b.evento === 'falhou') return await falhou(b, ctx, deps);
    if (!['entrou', 'pulso', 'saiu', 'pedir', 'rede'].includes(b.evento)) return resp(400, { erro: 'Evento desconhecido.' });
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
    const quem = token ? await deps.quem(token).catch(() => null) : null;
    if (!quem) return resp(401, { erro: 'Sua sessão expirou. Entre novamente.' });
    const eu = await deps.perfil(quem.id);
    if (!eu || !eu.ativo) return resp(403, { erro: 'Acesso bloqueado. Fale com o administrador.' });
    ctx.eu = eu;
    ctx.sid = quem.session_id || sessaoDoToken(token) || quem.id;
    switch (b.evento) {
      case 'entrou': case 'pulso': return await registrarSessao(b.evento, ctx, deps);
      case 'saiu':
        await deps.gravar({ user_id: eu.id, login: eu.login, nome: eu.nome, setor: eu.setor, evento: 'saiu', ip: ctx.ip, aparelho_id: ctx.aparelhoId,
          aparelho: ctx.ua.aparelho, navegador: ctx.ua.navegador, sistema: ctx.ua.sistema, user_agent: uaBruto, sessao_id: ctx.sid });
        await deps.apagarSessao(ctx.sid);
        return resp(200, { ok: true });
      case 'pedir': return await pedir(ctx, deps);
      case 'rede': return await rede(b, ctx, deps);
    }
  } catch (e) {
    console.error('acesso:', e && (e.message || e));                // detalhe só no log da função, nunca na tela
    return resp(500, { erro: 'Falha no servidor. Tente de novo.' });
  }
}

// ---------- conexão real (só no servidor do Supabase) ----------
function chaveServidor() {
  const legada = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legada) return legada;
  try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); return k.default || Object.values(k)[0]; } catch { return undefined; }
}

function realDeps() {
  const sb = createClient(Deno.env.get('SUPABASE_URL'), chaveServidor(), { auth: { persistSession: false, autoRefreshToken: false } });
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  const COLS = 'id,login,nome,setor,admin,ativo';
  return {
    quem: async t => { const { data, error } = await sb.auth.getUser(t); return error ? null : { id: data.user.id, session_id: sessaoDoToken(t) }; },
    perfil: async id => ok(await sb.from('perfis').select(COLS).eq('id', id).maybeSingle()),
    perfilPorLogin: async login => ok(await sb.from('perfis').select(COLS).eq('login', login).maybeSingle()),
    situacao: async (uid, ip) => {
      const r = ok(await sb.rpc('acesso_situacao', { uid, ip_txt: ip }));
      return (Array.isArray(r) ? r[0] : r) || { modo: 'registrar', regra: 'fora', liberado: true, dentro_rede: false };
    },
    gravar: async linha => { ok(await sb.from('acessos').insert(linha)); },
    sessao: async sid => ok(await sb.from('sessoes_rede').select('ip,dentro_rede,liberado').eq('sessao_id', sid).maybeSingle()),
    salvarSessao: async s => { ok(await sb.from('sessoes_rede').upsert(s, { onConflict: 'sessao_id' })); },
    apagarSessao: async sid => { ok(await sb.from('sessoes_rede').delete().eq('sessao_id', sid)); },
    aparelhoConhecido: async (uid, ap) => (ok(await sb.from('acessos').select('id').eq('user_id', uid).eq('aparelho_id', ap).limit(1)) || []).length > 0,
    falhasDoIp: async (ip, desde) => {
      const { count, error } = await sb.from('acessos').select('id', { count: 'exact', head: true }).eq('evento', 'falhou').eq('ip', ip).gte('em', desde);
      if (error) throw error;
      return count || 0;
    },
    ultimosDoLogin: async (login, n) => (ok(await sb.from('acessos').select('evento').eq('login', login).in('evento', ['entrou', 'falhou'])
      .order('em', { ascending: false }).order('id', { ascending: false }).limit(n)) || []).map(r => r.evento),
    pedidoRecente: async (uid, desde) => (ok(await sb.from('acessos').select('id').eq('user_id', uid).eq('evento', 'pediu').gte('em', desde).limit(1)) || []).length > 0,
    avisarGestao: async (texto, chave) => {
      ok(await sb.from('mensagens').insert({ setor_destino: 'Gestão', texto: texto.slice(0, 3900), sistema: true, autor_nome: 'Sistema', chave_unica: chave + '|Gestão' }));
    },
    cadastrarRede: async (ip, descricao, por) => ok(await sb.rpc('cadastrar_rede_ip', { ip_txt: ip, descricao, por })),
    limpar: async () => { ok(await sb.rpc('limpar_acessos')); },
  };
}

if (typeof Deno !== 'undefined') {
  let deps;
  Deno.serve(req => handle(req, deps ||= realDeps()));
}
