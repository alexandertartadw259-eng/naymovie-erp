// Vendas simultâneas: quem está online e quem está olhando o mesmo equipamento.
import { test, expect, vi, afterEach } from 'vitest';
import { cruzar, criarPresenca, transporteLocal, transporteSupabase } from '../../app/src/store/presenca.js';

afterEach(() => vi.useRealTimers());

const f = (eq, q, c = '2027-01-10', d = '2027-01-12', onde = 'reserva') => ({ eq, q, c, d, onde });

test('cruzar: alerta quando outra pessoa olha o mesmo equipamento, com risco se juntas passam do livre', () => {
  const livre = () => 3;
  const A = cruzar([f('SKY', 2), f('ARRI', 1)], [{ uid: 'b', nome: 'Bia', foco: [f('SKY', 2, '2027-01-11', '2027-01-15')] }], livre);
  expect(A).toEqual([{ eq: 'SKY', uid: 'b', nome: 'Bia', q: 2, c: '2027-01-11', d: '2027-01-15', onde: 'reserva', junto: 4, livre: 3, risco: true }]);
  const B = cruzar([f('SKY', 1)], [{ uid: 'b', nome: 'Bia', foco: [f('SKY', 2)] }], livre);
  expect(B[0].risco).toBe(false);
});

test('cruzar: períodos que não se cruzam não têm risco; equipamento diferente não alerta', () => {
  const A = cruzar([f('SKY', 3, '2027-01-01', '2027-01-02')], [{ uid: 'b', nome: 'Bia', foco: [f('SKY', 3, '2027-01-05', '2027-01-06'), f('X', 1)] }], () => 3);
  expect(A).toHaveLength(1);
  expect(A[0].risco).toBe(false);
});

function hub() {
  const canais = new Set();
  class BC {
    constructor(n) { this.n = n; this.onmessage = null; canais.add(this); }
    postMessage(data) { for (const c of canais) if (c !== this && c.n === this.n && c.onmessage) c.onmessage({ data: structuredClone(data) }); }
    close() { canais.delete(this); }
  }
  return BC;
}

test('presença local: duas abas se enxergam, a mesma pessoa em outra aba não alerta, e quem sai some', () => {
  vi.useFakeTimers();
  const BC = hub();
  const mk = (uid, nome) => criarPresenca({ transporte: transporteLocal('t', { BC }), eu: { uid, nome, setor: 'Locação' } });
  const ana = mk('a', 'Ana'), bia = mk('b', 'Bia'), ana2 = mk('a', 'Ana');
  const viu = {};
  ana.aoMudar(e => { viu.ana = e; });
  bia.aoMudar(e => { viu.bia = e; });
  ana.entrar(); bia.entrar(); ana2.entrar();
  expect(viu.ana.online.map(p => p.nome).sort()).toEqual(['Ana', 'Bia']);
  expect(viu.ana.online.find(p => p.uid === 'a').eu).toBe(true);
  bia.foco([f('SKY', 2)]);
  ana2.foco([f('SKY', 1)]);
  expect(viu.ana.outros.map(o => o.nome)).toEqual(['Bia']);
  expect(viu.ana.outros[0].foco).toEqual([f('SKY', 2)]);
  expect(viu.bia.outros.map(o => o.nome)).toEqual(['Ana']);
  bia.sair();
  expect(viu.ana.online.map(p => p.nome)).toEqual(['Ana']);
});

test('presença local: aba que fechou sem avisar some depois da validade', () => {
  vi.useFakeTimers();
  const BC = hub();
  const ana = criarPresenca({ transporte: transporteLocal('t', { BC, pulsoMs: 1000, validadeMs: 3000 }), eu: { uid: 'a', nome: 'Ana' } });
  const t2 = transporteLocal('t', { BC, pulsoMs: 1000, validadeMs: 3000 });
  const bia = criarPresenca({ transporte: t2, eu: { uid: 'b', nome: 'Bia' } });
  let viu;
  ana.aoMudar(e => { viu = e; });
  ana.entrar(); bia.entrar();
  expect(viu.online).toHaveLength(2);
  t2.desligar(true);                        // fecha sem dizer tchau
  vi.advanceTimersByTime(5000);
  expect(viu.online.map(p => p.nome)).toEqual(['Ana']);
});

test('presença no Supabase: canal privado, publica o foco e lê o estado de todos', async () => {
  let syncCb = null, subCb = null;
  const tracks = [];
  const ch = {
    on: (tipo, filtro, cb) => { if (tipo === 'presence' && filtro.event === 'sync') syncCb = cb; return ch; },
    subscribe: cb => { subCb = cb; return ch; },
    track: p => { tracks.push(p); return Promise.resolve('ok'); },
    presenceState: () => ({ x: [{ uid: 'a', nome: 'Ana', foco: [] }], y: [{ uid: 'b', nome: 'Bia', foco: [f('SKY', 1)] }] }),
    untrack: vi.fn(),
  };
  const client = { channel: vi.fn(() => ch), removeChannel: vi.fn(), realtime: { setAuth: vi.fn(async () => {}) } };
  const P = criarPresenca({ transporte: transporteSupabase(client), eu: { uid: 'a', nome: 'Ana' } });
  let viu;
  P.aoMudar(e => { viu = e; });
  await P.entrar();
  expect(client.channel).toHaveBeenCalledWith('presenca-vendas', expect.objectContaining({ config: expect.objectContaining({ private: true }) }));
  expect(client.realtime.setAuth).toHaveBeenCalled();
  subCb('SUBSCRIBED');
  expect(tracks.at(-1)).toMatchObject({ uid: 'a', nome: 'Ana', foco: [] });
  P.foco([f('SKY', 2)]);
  expect(tracks.at(-1).foco).toEqual([f('SKY', 2)]);
  syncCb();
  expect(viu.outros.map(o => o.nome)).toEqual(['Bia']);
  P.sair();
  expect(client.removeChannel).toHaveBeenCalledWith(ch);
});

test('presença sem permissão ou sem rede não quebra: só não mostra ninguém', async () => {
  const client = { channel: () => { throw new Error('sem realtime'); } };
  const P = criarPresenca({ transporte: transporteSupabase(client), eu: { uid: 'a', nome: 'Ana' } });
  await P.entrar();
  P.foco([f('SKY', 1)]);
  P.sair();
});

test('foco igual ao anterior não é publicado de novo', () => {
  const env = [];
  const P = criarPresenca({ transporte: { ligar() {}, enviar: p => env.push(p), desligar() {} }, eu: { uid: 'a', nome: 'Ana' } });
  P.entrar();
  P.foco([f('SKY', 1)]);
  P.foco([f('SKY', 1)]);
  expect(env).toHaveLength(2);                // entrada + primeiro foco
});

test('rm e digitando chegam ao outro e somem com null', () => {
  vi.useFakeTimers();
  const BC = hub();
  const mk = (uid, nome, setor) => criarPresenca({ transporte: transporteLocal('t', { BC }), eu: { uid, nome, setor } });
  const ana = mk('a', 'Ana', 'Expedição'), bia = mk('b', 'Bia', 'Gestão');
  let viu;
  bia.aoMudar(e => { viu = e; });
  ana.entrar(); bia.entrar();
  expect(viu.naRm).toEqual([]);
  expect(viu.digitando).toEqual([]);
  ana.rm({ id: 'x1', rm: '100', aba: 'sai', acao: 'conferindo a aba Conferência de saída' });
  ana.digitando('RM 100');
  expect(viu.naRm).toEqual([{ uid: 'a', nome: 'Ana', setor: 'Expedição', id: 'x1', rm: '100', aba: 'sai', acao: 'conferindo a aba Conferência de saída' }]);
  expect(viu.digitando).toEqual([{ uid: 'a', nome: 'Ana', canal: 'RM 100' }]);
  bia.rm({ id: 'x1', rm: '100', aba: 'sep', acao: 'olhando' });
  bia.digitando('RM 100');                       // eu não apareço para mim
  expect(viu.naRm.map(p => p.nome)).toEqual(['Ana']);
  expect(viu.digitando.map(p => p.nome)).toEqual(['Ana']);
  ana.digitando(null);
  ana.rm(null);
  expect(viu.naRm).toEqual([]);
  expect(viu.digitando).toEqual([]);
});
