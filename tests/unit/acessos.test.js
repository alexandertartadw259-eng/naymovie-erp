// Regras de acessos (prazos, quem libera, filtros, user-agent) e o modo de teste que simula a função "acesso".
import { test, expect } from 'vitest';
import { ateDe, conferirLiberacao, podeLiberar, alvosLiberacao, prazoTxt, filtrar, desdeDe, eventoInfo, ondeTxt, ipNaFaixa, resumirUA, uaTxt, PRAZO_PADRAO, PRAZOS }
  from '../../app/src/domain/acessos.js';
import { resumirUA as resumirUAServidor } from '../../supabase/functions/acesso/index.ts';
import { criarAcessosDev, IP_EMPRESA_TESTE } from '../../app/src/store/acessos.js';

const AGORA = new Date(2026, 11, 24, 14, 30);   // 24/12/2026 14:30 (hora local)
const ADM = { id: 'a', u: 'admin', n: 'Admin', f: 'Gestão', admin: true };
const GES = { id: 'g', u: 'gestao', n: 'Gestora', f: 'Gestão', admin: false };
const DIR = { id: 'd', u: 'diretoria', n: 'Diretora', f: 'Diretoria', admin: false };
const LOC = { id: 'l', u: 'locacao', n: 'Locador', f: 'Locação', admin: false };

test('D5: prazos (padrão até o fim do dia; Permanente = sem data)', () => {
  expect(PRAZO_PADRAO).toBe('dia');
  expect(PRAZOS.map(p => p.t)).toEqual(['2 horas', 'Até o fim do dia', '7 dias', 'Até a data', 'Permanente']);
  expect(ateDe('2h', { agora: AGORA }).getTime() - AGORA.getTime()).toBe(2 * 3600e3);
  const fim = ateDe('dia', { agora: AGORA });
  expect([fim.getDate(), fim.getHours(), fim.getMinutes()]).toEqual([24, 23, 59]);
  expect(ateDe('7d', { agora: AGORA }).getDate()).toBe(31);
  expect(ateDe('perm', { agora: AGORA })).toBeNull();
  const d = ateDe('data', { agora: AGORA, data: '2026-12-28', hora: '18:00' });
  expect([d.getDate(), d.getHours()]).toEqual([28, 18]);
  expect(ateDe('data', { agora: AGORA, data: '2026-12-28' }).getHours()).toBe(23);
  expect(() => ateDe('data', { agora: AGORA })).toThrow('Escolha a data');
  expect(() => ateDe('data', { agora: AGORA, data: '2026-12-24', hora: '10:00' })).toThrow('futuro');
  expect(() => ateDe('data', { agora: AGORA, data: '2028-01-10' })).toThrow('Permanente');
  // 23:59 em ponto: "fim do dia" não pode ficar no passado
  const tarde = new Date(2026, 11, 24, 23, 59, 30);
  expect(ateDe('dia', { agora: tarde }).getTime()).toBeGreaterThan(tarde.getTime());
});

test('D4: Gestão, Diretoria e admin liberam; ninguém libera a si mesmo (só o admin)', () => {
  expect([ADM, GES, DIR, LOC].map(podeLiberar)).toEqual([true, true, true, false]);
  const P = [ADM, GES, DIR, LOC];
  expect(alvosLiberacao(P, GES).map(p => p.id)).toEqual(['a', 'd', 'l']);
  expect(alvosLiberacao(P, DIR).map(p => p.id)).toEqual(['a', 'g', 'l']);
  expect(alvosLiberacao(P, ADM).map(p => p.id)).toEqual(['a', 'g', 'd', 'l']);
  expect(conferirLiberacao({ alvo: 'l', prazo: 'dia', motivo: 'Reunião fora' }, LOC, AGORA).erro).toMatch(/Só a Gestão/);
  expect(conferirLiberacao({ alvo: 'g', prazo: 'dia', motivo: 'Reunião fora' }, GES, AGORA).erro).toMatch(/outra pessoa/);
  expect(conferirLiberacao({ alvo: '', prazo: 'dia', motivo: 'x' }, GES, AGORA).erro).toMatch(/Escolha quem/);
  expect(conferirLiberacao({ alvo: 'l', prazo: 'dia', motivo: '  ' }, GES, AGORA).erro).toMatch(/motivo/);
  const ok = conferirLiberacao({ alvo: 'l', prazo: 'perm', motivo: ' Equipe de set ' }, DIR, AGORA);
  expect(ok).toEqual({ ate: null, motivo: 'Equipe de set', permanente: true });
  expect(conferirLiberacao({ alvo: 'a', prazo: '2h', motivo: 'teste' }, ADM, AGORA).erro).toBeUndefined();
});

test('textos de prazo', () => {
  expect(prazoTxt(null, AGORA)).toBe('permanente');
  expect(prazoTxt(new Date(2026, 11, 24, 18, 0), AGORA)).toBe('até hoje 18:00');
  expect(prazoTxt(new Date(2026, 11, 25, 9, 5), AGORA)).toBe('até amanhã 09:05');
  expect(prazoTxt(new Date(2026, 11, 31, 23, 59), AGORA)).toBe('até 31/12 23:59');
});

test('filtros do histórico: período, mostrar, busca por pessoa ou IP, "mostrar mais"', () => {
  const h = (min, o) => ({ em: new Date(AGORA.getTime() - min * 60e3).toISOString(), ...o });
  const L = [
    h(5, { id: 1, evento: 'entrou', nome: 'Maria', login: 'maria', ip: '203.0.113.10', dentro_rede: true }),
    h(30, { id: 2, evento: 'falhou', login: 'joao', ip: '198.51.100.7', dentro_rede: false }),
    h(60, { id: 3, evento: 'barrado', nome: 'Pedro', login: 'pedro', ip: '198.51.100.7', dentro_rede: false }),
    h(60 * 24 * 3, { id: 4, evento: 'saiu', nome: 'Maria', login: 'maria', ip: '203.0.113.10', dentro_rede: true }),
    h(60 * 24 * 20, { id: 5, evento: 'entrou', nome: 'Ana', login: 'ana', ip: '198.51.100.23', dentro_rede: false }),
  ];
  expect(desdeDe('tudo', AGORA)).toBeNull();
  expect(filtrar(L, { periodo: 'hoje' }, AGORA).map(a => a.id)).toEqual([1, 2, 3]);
  expect(filtrar(L, { periodo: '7d' }, AGORA).map(a => a.id)).toEqual([1, 2, 3, 4]);
  expect(filtrar(L, { periodo: '30d' }, AGORA)).toHaveLength(5);
  expect(filtrar(L, { periodo: 'tudo', mostrar: 'falhas' }, AGORA).map(a => a.id)).toEqual([2]);
  expect(filtrar(L, { periodo: 'tudo', mostrar: 'barrados' }, AGORA).map(a => a.id)).toEqual([3]);
  expect(filtrar(L, { periodo: 'tudo', mostrar: 'fora' }, AGORA).map(a => a.id)).toEqual([2, 3, 5]);
  expect(filtrar(L, { periodo: 'tudo', busca: 'MARIA' }, AGORA).map(a => a.id)).toEqual([1, 4]);
  expect(filtrar(L, { periodo: 'tudo', busca: '198.51.100.7' }, AGORA).map(a => a.id)).toEqual([2, 3]);
  expect(filtrar(L, { periodo: 'tudo', lim: 2 }, AGORA).map(a => a.id)).toEqual([1, 2]);
});

test('cores e ícones dos eventos; onde estava', () => {
  expect(eventoInfo({ evento: 'entrou', regra: 'rede' })).toEqual({ t: 'ENTROU', ic: '✔', cor: 'ok' });
  expect(eventoInfo({ evento: 'entrou', regra: 'liberacao' }).cor).toBe('');
  expect(eventoInfo({ evento: 'falhou' }).cor).toBe('bad');
  expect(eventoInfo({ evento: 'saiu' }).cor).toBe('n');
  expect(ondeTxt({ dentro_rede: true })).toBe('Na empresa');
  expect(ondeTxt({ dentro_rede: false, regra: 'liberacao' })).toBe('Remoto liberado');
  expect(ondeTxt({ dentro_rede: false, regra: 'fora' })).toBe('Fora da rede');
});

test('IPv4 dentro da faixa (modo de teste)', () => {
  expect(ipNaFaixa('203.0.113.10', '203.0.113.10/32')).toBe(true);
  expect(ipNaFaixa('203.0.113.11', '203.0.113.10/32')).toBe(false);
  expect(ipNaFaixa('203.0.113.77', '203.0.113.0/24')).toBe(true);
  expect(ipNaFaixa('198.51.100.7', '203.0.113.0/24')).toBe(false);
  expect(ipNaFaixa('', '203.0.113.0/24')).toBe(false);
});

const UAS = {
  win: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.70',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  tablet: 'Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7; rv:133.0) Gecko/20100101 Firefox/133.0',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
};
test('user-agent resumido: aparelho, navegador, sistema', () => {
  expect(resumirUA(UAS.win)).toEqual({ aparelho: 'Computador', navegador: 'Chrome 131', sistema: 'Windows 10/11' });
  expect(resumirUA(UAS.edge).navegador).toBe('Edge 131');
  expect(resumirUA(UAS.iphone)).toEqual({ aparelho: 'Celular', navegador: 'Safari 17', sistema: 'iPhone' });
  expect(resumirUA(UAS.android)).toEqual({ aparelho: 'Celular', navegador: 'Chrome 131', sistema: 'Android 14' });
  expect(resumirUA(UAS.tablet).aparelho).toBe('Tablet');
  expect(resumirUA(UAS.mac)).toEqual({ aparelho: 'Computador', navegador: 'Firefox 133', sistema: 'macOS' });
  expect(resumirUA(UAS.samsung).navegador).toBe('Samsung Internet 26');
  expect(uaTxt(resumirUA(''))).toBe('aparelho desconhecido');
  // a Edge Function usa a mesma regra
  for (const ua of [...Object.values(UAS), '', 'curl/8.0']) expect(resumirUAServidor(ua)).toEqual(resumirUA(ua));
});

// ---------- modo de teste (sem servidor) ----------
function memoria() { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; }
function dev(u0 = GES) {
  const store = memoria(), avisos = [];
  let u = u0;
  const P = [ADM, GES, DIR, LOC, { id: 'e', u: 'estoque', n: 'Estoquista', f: 'Estoque', admin: false }, { id: 'x', u: 'expedicao', n: 'Expedidor', f: 'Expedição', admin: false }];
  const a = criarAcessosDev({ store, eu: () => u, perfis: () => P, ua: () => UAS.win });
  a.aoAvisar(t => avisos.push(t));
  return { a, store, avisos, como: x => { u = x; } };
}

test('modo de teste: entrar registra; Gestão vê todos, cada um vê os seus', async () => {
  const { a, como } = dev();
  const r = await a.registrar('entrou');
  expect(r).toMatchObject({ liberado: true, modo: 'registrar', regra: 'rede', ip: IP_EMPRESA_TESTE, aparelho: 'Computador · Chrome 131 · Windows 10/11' });
  const todos = await a.historico({ periodo: 'tudo' });
  expect(todos.length).toBeGreaterThan(3);
  como(LOC);
  const meus = await a.historico({ periodo: 'tudo' });
  expect(meus.every(x => x.user_id === 'l')).toBe(true);
  expect((await a.painel()).agora).toEqual([]);
});

test('modo de teste: liberar, não liberar a si mesmo, encerrar, aviso no chat da Gestão', async () => {
  const { a, avisos, como } = dev();
  await expect(a.liberar('g', null, 'eu mesma')).rejects.toThrow('outra pessoa');
  await a.liberar('l', new Date(Date.now() + 3600e3), 'Reunião fora');
  await a.liberar('l', null, 'Equipe de set');                   // substitui
  const libs = await a.liberacoes();
  expect(libs).toHaveLength(1);
  expect(libs[0]).toMatchObject({ nome: 'Locador', ate: null, por_nome: 'Gestora' });
  expect(avisos.at(-1)).toMatch(/Gestora liberou o acesso remoto de Locador .* permanente/);
  como(LOC);
  expect(await a.situacao()).toMatchObject({ permanente: true, por_nome: 'Gestora', motivo: 'Equipe de set' });
  await expect(a.liberar('e', null, 'tentativa')).rejects.toThrow('Só a Gestão');
  como(GES);
  await a.revogar(libs[0].id);
  expect(await a.liberacoes()).toEqual([]);
  expect((await a.historico({ periodo: 'tudo' })).map(x => x.evento)).toContain('revogou');
});

test('modo de teste: bloqueio ligado barra quem está fora; admin nunca; pedir avisa a Gestão', async () => {
  const { a, store, avisos, como } = dev(ADM);
  await expect(dev(GES).a.definirTrava(true)).rejects.toThrow('administrador');
  expect(await a.definirTrava(true)).toBe('bloquear');
  store.setItem('nm-acs-ip', '198.51.100.7');
  expect((await a.registrar('entrou')).liberado).toBe(true);     // D3
  como(LOC);
  const r = await a.registrar('entrou');
  expect(r).toMatchObject({ liberado: false, regra: 'fora' });
  await a.pedir();
  expect(avisos.at(-1)).toMatch(/PEDIDO DE ACESSO REMOTO: Locador/);
  await expect(a.pedir()).rejects.toThrow('há pouco');
  // Gestão fora da rede não libera
  como(GES);
  await expect(a.liberar('l', null, 'tentativa fora')).rejects.toThrow('Só a Gestão');
  store.setItem('nm-acs-ip', IP_EMPRESA_TESTE);
  await a.liberar('l', null, 'campo');
  como(LOC);
  store.setItem('nm-acs-ip', '198.51.100.7');
  expect((await a.registrar('pulso')).liberado).toBe(true);
});

test('modo de teste: 5 senhas erradas seguidas no mesmo login avisam a Gestão uma vez', async () => {
  const { a, avisos } = dev();
  for (let i = 0; i < 6; i++) await a.falhou('locacao');
  expect(avisos.filter(t => /SENHA ERRADA 5 VEZES/.test(t))).toHaveLength(1);
  expect(avisos[0]).toContain('"locacao"');
});
