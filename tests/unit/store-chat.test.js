// Etapa 5: chat no Supabase (carga, envio, tempo real, avisos sem duplicar, desfazer avisos).
import { test, expect, beforeEach, afterEach, vi } from 'vitest';
import { criarChat, msgDe, linhaDe } from '../../app/src/store/chat.js';
import { criarFake } from '../fixtures/fake-supabase.js';

const em = i => new Date(Date.UTC(2026, 11, 3, 9, 0, i)).toISOString();
const linha = (i, over = {}) => ({ id: 'm' + i, setor_origem: 'Locação', setor_destino: 'Compras', rm: null, par: null, texto: 't' + i, autor_nome: 'Ana',
  sistema: false, chave_unica: null, ref_linha: null, em: em(i), ...over });

let fake, chat, avisos, mudou;
async function abrir(msgs = []) {
  fake = criarFake({ mensagens: msgs });
  avisos = []; mudou = [];
  chat = criarChat({ client: fake, aviso: m => avisos.push(m) });
  chat.aoMudar(L => mudou.push(L));
  const L = await chat.carregar();
  fake.log.length = 0;
  return L;
}
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { chat?.parar(); vi.useRealTimers(); });

test('carrega as últimas 400, da mais antiga para a mais nova', async () => {
  const L = await abrir(Array.from({ length: 450 }, (_, i) => linha(i)));
  expect(L.length).toBe(400);
  expect(L[0].t).toBe('t50');
  expect(L.at(-1).t).toBe('t449');
});

test('ida e volta: mensagem comum, de RM, intervenção e aviso com chave e linha', () => {
  const casos = [
    { ch: 'Compras', t: 'oi', by: 'Ana', f: 'Locação' },
    { ch: 'RM 6604', t: 'saiu', by: 'Rui', f: 'Expedição' },
    { ch: 'Compras', t: 'atenção', by: 'Chefe', f: 'Gestão', pair: 'Compras|Manutenção' },
    { ch: 'Estoque', t: 'Faltante: x', by: 'Sistema', f: '', key: 'po-1-2026-12-03|Estoque', lnk: 'e|1|m|s' },
  ];
  for (const m of casos) {
    const l = linhaDe(m);
    expect(l).not.toHaveProperty('autor');
    expect(l).not.toHaveProperty('em');
    expect(msgDe({ ...l, id: 'x', autor_nome: m.by == 'Sistema' ? 'Sistema' : m.by, em: em(1) })).toEqual({ ...m, _id: 'x', ts: Date.parse(em(1)) });
  }
  expect(linhaDe(casos[1])).toMatchObject({ rm: '6604', setor_destino: null, setor_origem: 'Expedição' });
  expect(linhaDe(casos[3])).toMatchObject({ sistema: true, setor_origem: null, setor_destino: 'Estoque', chave_unica: 'po-1-2026-12-03|Estoque', ref_linha: 'e|1|m|s' });
});

test('enviar grava a linha e a mensagem aparece na hora; o eco do tempo real não duplica', async () => {
  await abrir([linha(1)]);
  expect(await chat.enviar({ ch: 'Compras', t: 'nova', by: 'Ana', f: 'Locação', ts: 1 })).toBe(true);
  expect(fake.log.find(l => l.op === 'insert').dados).toMatchObject({ texto: 'nova', setor_origem: 'Locação', setor_destino: 'Compras' });
  const ultima = mudou.at(-1);
  expect(ultima.map(m => m.t)).toEqual(['t1', 'nova']);
  fake.emitir('mensagens', { eventType: 'INSERT', new: { ...fake.db.mensagens.at(-1) } });
  expect(mudou.at(-1).map(m => m.t)).toEqual(['t1', 'nova']);
});

test('chave repetida (outro aparelho já avisou) conta como enviada, sem aviso de erro', async () => {
  await abrir([linha(1, { sistema: true, setor_origem: null, setor_destino: 'Compras', chave_unica: 'po-1-d|Compras' })]);
  expect(await chat.enviar({ ch: 'Compras', t: 'ATRASO', by: 'Sistema', f: '', key: 'po-1-d|Compras' })).toBe(true);
  expect(avisos).toEqual([]);
  expect(fake.db.mensagens.length).toBe(1);
});

test('sem rede: mensagem de pessoa devolve false e avisa', async () => {
  await abrir();
  fake.falhar = () => ({ message: 'Failed to fetch' });
  expect(await chat.enviar({ ch: 'Compras', t: 'x', by: 'Ana', f: 'Locação' })).toBe(false);
  expect(avisos).toEqual(['Falha ao enviar — verifique a internet']);
  expect(fake.db.mensagens.length).toBe(0);
});

test('aviso do sistema sem rede é reenviado depois', async () => {
  await abrir();
  fake.falhar = () => ({ message: 'Failed to fetch' });
  await chat.enviar({ ch: 'Compras', t: 'Novo pedido', by: 'Sistema', f: '' });
  expect(avisos).toEqual([]);
  fake.falhar = null;
  await vi.advanceTimersByTimeAsync(15000);
  expect(fake.db.mensagens.map(m => m.texto)).toEqual(['Novo pedido']);
  expect(mudou.at(-1).map(m => m.t)).toEqual(['Novo pedido']);
});

// RLS: gravar com RETURNING exige poder LER a linha; o aviso para outro setor (ex.: Manutenção → Gestão) não é legível por quem manda.
test('aviso do sistema para outro setor grava sem pedir a linha de volta e aparece na hora', async () => {
  await abrir();
  fake.falhar = ({ tabela, op, retorna }) => (tabela === 'mensagens' && op === 'insert' && retorna ? { message: 'new row violates row-level security policy', code: '42501' } : null);
  expect(await chat.enviar({ ch: 'Gestão', t: 'Frente concluída', by: 'Sistema', f: '' })).toBe(true);
  expect(fake.db.mensagens.map(m => m.texto)).toEqual(['Frente concluída']);
  expect(mudou.at(-1).map(m => [m.t, m.by])).toEqual([['Frente concluída', 'Sistema']]);
  await vi.advanceTimersByTimeAsync(15000);
  expect(fake.db.mensagens.length).toBe(1);
  chat.aoMudar(null);
});

test('INSERT de outro aparelho entra; DELETE sai', async () => {
  await abrir([linha(1), linha(2)]);
  fake.emitir('mensagens', { eventType: 'INSERT', new: linha(3) });
  expect(mudou.at(-1).map(m => m.t)).toEqual(['t1', 't2', 't3']);
  fake.emitir('mensagens', { eventType: 'DELETE', old: { id: 'm2' } });
  expect(mudou.at(-1).map(m => m.t)).toEqual(['t1', 't3']);
});

test('ao reconectar, recarrega e a mensagem perdida aparece', async () => {
  await abrir([linha(1)]);
  fake.db.mensagens.push(linha(2));               // chegou enquanto a conexão estava fora
  fake.reconectar();
  await vi.advanceTimersByTimeAsync(10);
  expect(mudou.at(-1).map(m => m.t)).toEqual(['t1', 't2']);
});

test('apagarAvisos chama a rpc e tira da lista os avisos da linha, menos os do setor mantido', async () => {
  const av = (i, d, ref) => linha(i, { sistema: true, setor_origem: null, setor_destino: d, autor_nome: 'Sistema', ref_linha: ref });
  await abrir([av(1, 'Estoque', 'L1'), av(2, 'Manutenção', 'L1'), av(3, 'Estoque', 'L2'), linha(4, { ref_linha: 'L1' })]);
  await chat.apagarAvisos('L1', 'Manutenção');
  expect(fake.log.find(l => l.rpc)).toMatchObject({ rpc: 'apagar_avisos', args: { ref: 'L1', manter_setor: 'Manutenção' } });
  expect(mudou.at(-1).map(m => m.t)).toEqual(['t2', 't3', 't4']);
  expect(fake.db.mensagens.map(m => m.texto)).toEqual(['t2', 't3', 't4']);
});

test('depois de parar (sair do sistema), uma leitura atrasada não devolve as mensagens antigas', async () => {
  await abrir([linha(1)]);
  const antes = mudou.length;
  fake.atrasoLeitura = 50;
  fake.reconectar();                                // começa a reler…
  chat.parar();                                     // …e a pessoa sai antes de terminar
  await vi.advanceTimersByTimeAsync(100);
  expect(mudou.length).toBe(antes);
});
