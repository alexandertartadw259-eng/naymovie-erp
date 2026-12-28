// Edge Function "acesso": IP lido no servidor, eventos, senha errada, pedido de acesso e rede da empresa (com stubs, sem Supabase).
import { test, expect, beforeEach } from 'vitest';
import { handle, ipDe, ipValido, sessaoDoToken, limpaLogin, LIMITE_FALHAS_IP } from '../../supabase/functions/acesso/index.ts';

const UA = 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
let P, G, sessoes, avisos, redes, sit, falhasIp, limpou;

beforeEach(() => {
  P = {
    adm: { id: 'adm', login: 'admin', nome: 'Admin', setor: 'Gestão', admin: true, ativo: true },
    loc: { id: 'loc', login: 'maria', nome: 'Maria', setor: 'Locação', admin: false, ativo: true },
    blq: { id: 'blq', login: 'velho', nome: 'Velho', setor: 'Estoque', admin: false, ativo: false },
  };
  G = []; sessoes = new Map(); avisos = []; redes = []; falhasIp = 0; limpou = 0;
  sit = { modo: 'registrar', regra: 'rede', liberado: true, dentro_rede: true, ate: null };
});
const deps = () => ({
  quem: async t => ({ 'tok-adm': { id: 'adm', session_id: 's-adm' }, 'tok-loc': { id: 'loc', session_id: 's-loc' }, 'tok-blq': { id: 'blq' } })[t] || null,
  perfil: async id => P[id] || null,
  perfilPorLogin: async l => Object.values(P).find(p => p.login === l) || null,
  situacao: async () => ({ ...sit }),
  gravar: async l => { G.push({ ...l }); },
  sessao: async sid => sessoes.get(sid) || null,
  salvarSessao: async s => { sessoes.set(s.sessao_id, s); },
  apagarSessao: async sid => { sessoes.delete(sid); },
  aparelhoConhecido: async (uid, ap) => G.some(x => x.user_id === uid && x.aparelho_id === ap && x.evento === 'entrou') && ap !== 'novo',
  falhasDoIp: async () => falhasIp,
  ultimosDoLogin: async (login, n) => G.filter(x => x.login === login && ['entrou', 'falhou'].includes(x.evento)).reverse().slice(0, n).map(x => x.evento),
  pedidoRecente: async uid => G.some(x => x.user_id === uid && x.evento === 'pediu'),
  avisarGestao: async (t, k) => { avisos.push({ t, k }); },
  cadastrarRede: async (ip, d) => { redes.push({ ip, d }); return ip + '/32'; },
  limpar: async () => { limpou++; },
});
const call = async (tok, body, h = {}) => {
  const r = await handle(new Request('https://x/functions/v1/acesso', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'user-agent': UA, 'x-forwarded-for': '198.51.100.7, 10.0.0.1', ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...h },
    body: JSON.stringify(body),
  }), deps());
  return { status: r.status, body: await r.json() };
};

test('IP vem dos cabeçalhos do servidor (cf-connecting-ip > x-real-ip > 1º do x-forwarded-for)', () => {
  const H = o => new Headers(o);
  expect(ipDe(H({ 'x-forwarded-for': '198.51.100.7, 10.0.0.1' }))).toBe('198.51.100.7');
  expect(ipDe(H({ 'cf-connecting-ip': '203.0.113.10', 'x-forwarded-for': '198.51.100.7' }))).toBe('203.0.113.10');
  expect(ipDe(H({ 'x-real-ip': '203.0.113.5', 'x-forwarded-for': '198.51.100.7' }))).toBe('203.0.113.5');
  expect(ipDe(H({ 'x-forwarded-for': 'lixo<script>' }))).toBeNull();
  expect(ipValido('2001:DB8::1')).toBe('2001:db8::1');
  expect(ipValido('999.1.1.1')).toBeNull();
  expect(limpaLogin(' Maria.Silva; drop ')).toBe('maria.silvadrop');
});

test('session_id sai do token', () => {
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  expect(sessaoDoToken('h.' + b64({ session_id: '11111111-2222-4333-8444-555555555555' }) + '.s')).toBe('11111111-2222-4333-8444-555555555555');
  expect(sessaoDoToken('lixo')).toBeNull();
});

test('OPTIONS (CORS), método errado, corpo inválido, evento desconhecido', async () => {
  const o = await handle(new Request('https://x', { method: 'OPTIONS' }), deps());
  expect(o.headers.get('Access-Control-Allow-Origin')).toBe('*');
  expect((await handle(new Request('https://x', { method: 'GET' }), deps())).status).toBe(405);
  expect((await call('tok-loc', { evento: 'apagar_tudo' })).status).toBe(400);
});

test('sem token: 401; perfil bloqueado: 403', async () => {
  expect((await call(null, { evento: 'entrou' })).status).toBe(401);
  expect((await call('tok-x', { evento: 'pulso' })).status).toBe(401);
  expect((await call('tok-blq', { evento: 'entrou' })).status).toBe(403);
  expect(G).toEqual([]);
});

test('entrou: grava IP, aparelho resumido e a sessão; só registrando = liberado', async () => {
  sit = { modo: 'registrar', regra: 'fora', liberado: true, dentro_rede: false };
  const r = await call('tok-loc', { evento: 'entrou', aparelho_id: 'ap-1' });
  expect(r.status).toBe(200);
  expect(r.body).toMatchObject({ liberado: true, modo: 'registrar', regra: 'fora', ip: '198.51.100.7', aparelho: 'Celular · Chrome 131 · Android 14' });
  expect(G).toHaveLength(1);
  expect(G[0]).toMatchObject({ evento: 'entrou', user_id: 'loc', login: 'maria', ip: '198.51.100.7', dentro_rede: false, regra: 'fora',
    aparelho: 'Celular', navegador: 'Chrome 131', sistema: 'Android 14', sessao_id: 's-loc', aparelho_id: 'ap-1', detalhe: 'aparelho novo' });
  expect(sessoes.get('s-loc')).toMatchObject({ user_id: 'loc', ip: '198.51.100.7', liberado: true });
  expect(limpou).toBe(1);
  await call('tok-loc', { evento: 'entrou', aparelho_id: 'ap-1' });
  expect(G[1].detalhe).toBeNull();                            // aparelho já conhecido
});

test('bloqueio ligado e fora da rede: barrado (e o app mostra a tela "Fora da rede")', async () => {
  sit = { modo: 'bloquear', regra: 'fora', liberado: false, dentro_rede: false };
  const r = await call('tok-loc', { evento: 'entrou' });
  expect(r.body.liberado).toBe(false);
  expect(G[0].evento).toBe('barrado');
});

test('pulso: só grava quando muda a rede ou passa a ser barrado; sessão nova vira "sessão retomada"', async () => {
  await call('tok-loc', { evento: 'pulso' });
  expect(G.map(x => [x.evento, x.detalhe])).toEqual([['entrou', 'sessão retomada']]);
  await call('tok-loc', { evento: 'pulso' }, { 'x-forwarded-for': '198.51.100.7' });
  expect(G).toHaveLength(1);
  sit = { modo: 'bloquear', regra: 'fora', liberado: false, dentro_rede: false };
  await call('tok-loc', { evento: 'pulso' }, { 'x-forwarded-for': '198.51.100.99' });
  expect(G.slice(1).map(x => x.evento)).toEqual(['mudou_rede', 'barrado']);
  expect(G[1].detalhe).toBe('Na empresa (198.51.100.7) → Fora da rede (198.51.100.99)');
  await call('tok-loc', { evento: 'pulso' }, { 'x-forwarded-for': '198.51.100.99' });
  expect(G).toHaveLength(3);                                  // continua barrado: não repete
});

test('saiu: grava e apaga a sessão', async () => {
  await call('tok-loc', { evento: 'entrou' });
  await call('tok-loc', { evento: 'saiu' });
  expect(G.at(-1)).toMatchObject({ evento: 'saiu', user_id: 'loc' });
  expect(sessoes.size).toBe(0);
});

test('falhou (sem token): grava o login digitado; 5 seguidas avisam a Gestão uma vez; acerto zera', async () => {
  for (let i = 0; i < 4; i++) await call(null, { evento: 'falhou', login: 'Maria' });
  expect(avisos).toEqual([]);
  expect(G[0]).toMatchObject({ evento: 'falhou', login: 'maria', user_id: 'loc', ip: '198.51.100.7' });
  await call(null, { evento: 'falhou', login: 'maria' });
  expect(avisos).toHaveLength(1);
  expect(avisos[0].t).toContain('SENHA ERRADA 5 VEZES SEGUIDAS no login "maria" (Maria · Locação) · IP 198.51.100.7');
  await call(null, { evento: 'falhou', login: 'maria' });
  expect(avisos).toHaveLength(1);
  await call('tok-loc', { evento: 'entrou' });
  for (let i = 0; i < 5; i++) await call(null, { evento: 'falhou', login: 'maria' });
  expect(avisos).toHaveLength(2);
  // login que não existe também conta (sem user_id)
  await call(null, { evento: 'falhou', login: 'fulano' });
  expect(G.at(-1)).toMatchObject({ login: 'fulano', user_id: null });
  expect((await call(null, { evento: 'falhou', login: '' })).status).toBe(400);
});

test('falhou: acima do limite por IP por hora, ignora', async () => {
  falhasIp = LIMITE_FALHAS_IP;
  const r = await call(null, { evento: 'falhou', login: 'maria' });
  expect(r.body).toMatchObject({ ok: true, ignorado: true });
  expect(G).toEqual([]);
});

test('pedir: avisa o chat da Gestão com nome, IP e aparelho; um pedido a cada 10 min', async () => {
  sit = { modo: 'bloquear', regra: 'fora', liberado: false, dentro_rede: false };
  const r = await call('tok-loc', { evento: 'pedir' });
  expect(r.status).toBe(200);
  expect(avisos[0].t).toMatch(/PEDIDO DE ACESSO REMOTO: Maria \(Locação\) .* IP 198\.51\.100\.7 · Celular · Chrome 131 · Android 14/);
  expect((await call('tok-loc', { evento: 'pedir' })).status).toBe(429);
});

test('rede: só admin; sem confirmar mostra o IP; com confirmar cadastra', async () => {
  expect((await call('tok-loc', { evento: 'rede' })).status).toBe(403);
  const v = await call('tok-adm', { evento: 'rede' }, { 'cf-connecting-ip': '203.0.113.10' });
  expect(v.body).toMatchObject({ ip: '203.0.113.10' });
  expect(redes).toEqual([]);
  const c = await call('tok-adm', { evento: 'rede', confirmar: true, descricao: 'Escritório' }, { 'cf-connecting-ip': '203.0.113.10' });
  expect(c.body.faixa).toBe('203.0.113.10/32');
  expect(redes).toEqual([{ ip: '203.0.113.10', d: 'Escritório' }]);
});

test('erro interno: resposta genérica (o detalhe fica só no log)', async () => {
  const d = deps(); d.situacao = async () => { throw new Error('relation "x" does not exist'); };
  const r = await handle(new Request('https://x', { method: 'POST', headers: { Authorization: 'Bearer tok-loc' }, body: JSON.stringify({ evento: 'entrou' }) }), d);
  expect(r.status).toBe(500);
  expect((await r.json()).erro).toBe('Falha no servidor. Tente de novo.');
});
