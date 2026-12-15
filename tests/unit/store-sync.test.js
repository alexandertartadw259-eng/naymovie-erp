// Etapa 4: motor de sincronização (carregar, enviar só o que mudou, conflito, falha de rede, tempo real).
import { test, expect, beforeEach, afterEach, vi } from 'vitest';
import { criarStore, CHAVES_LOCAIS, CONFLITO } from '../../app/src/store/index.js';
import { criarFake } from '../fixtures/fake-supabase.js';

const E1 = '00000000-0000-4000-8000-000000000001', R1 = '00000000-0000-4000-8000-0000000000a1';
const M2 = '00000000-0000-4000-8000-0000000000c2', M1 = '00000000-0000-4000-8000-0000000000c1', O1 = '00000000-0000-4000-8000-0000000000d1';
const V = '2026-12-01T10:00:00.000Z';

function base() {
  return {
    equipamentos: [{ id: E1, nome: 'Refletor X', patrimonio: '1', tipo: 'Luz', qtd: 3, modo: 'q', spec: {}, imagem: 'eq/' + E1 + '.jpg', extra: {}, atualizado_em: V }],
    reservas: [{ id: R1, rm: '1', job: 'Filme', vendedor: 'Ana', carregamento: '2026-12-10', devolucao: '2026-12-12', status: 'RESERVADO', motivo_cancel: null, atualizado_em: V }],
    reserva_itens: [{ id: 'i1', reserva_id: R1, equipamento: 'Refletor X', qtd: 1, origem: 'PRÓPRIO', fornecedor: null, extra: {} }],
    manutencoes: [{ id: M1, equipamento: 'Refletor X', qtd: 1, status: 'Entrada', entrada: '2026-12-01', rm: '', ocorrido: 'x', extra: { id: 5 }, atualizado_em: V }],
    orcamentos: [{ id: O1, numero: 7, revisao: 'A', itens: [], listar_acessorios: false, dados: { id: 'RM-a', ts: 1 }, atualizado_em: V }],
    empresa: [{ id: 1, nome: 'NMI', endereco: 'Rua', cnpj: '', ie: '', cidade: 'Rio', rodape: '', atualizado_em: V }],
    eventos: [{ id: 1, tipo: 'geral', equipamento: 'Refletor X', texto: 'antigo', autor_nome: 'Ana', em: V }],
  };
}

let fake, store, avisos, status;
async function abrir(t = base(), preparo = () => {}) {
  fake = criarFake(t); preparo(fake);
  avisos = []; status = [];
  store = criarStore({ client: fake, aviso: m => avisos.push(m), status: s => status.push(s) });
  const C = await store.carregar();
  fake.log.length = 0;
  return C;
}
const escritas = () => fake.log.filter(l => l.rpc || (l.op && l.op !== 'select'));

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { store?.parar(); vi.useRealTimers(); });

test('carregar lê todas as páginas', async () => {
  const t = base();
  t.reserva_itens = Array.from({ length: 2350 }, (_, i) => ({ id: 'i' + String(i).padStart(5, '0'), reserva_id: R1, equipamento: 'Refletor X', qtd: 1, origem: 'PRÓPRIO', extra: {} }));
  const C = await abrir(t);
  expect(C.S.res.length).toBe(2350);
});

test('carregar devolve URLs assinadas das imagens e liga o tempo real', async () => {
  const C = await abrir();
  expect(C.EI).toEqual({ 'Refletor X': 'https://x/eq/' + E1 + '.jpg?t' });
  expect(fake.canais.some(c => c.ativo)).toBe(true);
  expect(status.at(-1)).toBe('Sincronizado');
});

test('salvar sem mudanças não chama o servidor', async () => {
  const C = await abrir();
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(escritas()).toEqual([]);
  expect(store.pendente()).toBe(false);
});

test('mudar a quantidade de uma manutenção envia 1 update só daquela linha com eq(atualizado_em, base)', async () => {
  const C = await abrir();
  C.S.mt[0].qty = 2;
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  const w = escritas();
  expect(w).toHaveLength(1);
  expect(w[0]).toMatchObject({ tabela: 'manutencoes', op: 'update', dados: expect.objectContaining({ qtd: 2 }) });
  expect(w[0].filtros).toEqual([['eq', 'id', M1], ['eq', 'atualizado_em', V]]);
  // segunda edição usa a versão nova
  C.S.mt[0].qty = 3;
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(escritas()[1].filtros[1][2]).not.toBe(V);
  expect(avisos).toEqual([]);
});

test('vários salvar seguidos dentro de 600 ms viram um envio só', async () => {
  const C = await abrir();
  C.S.mt[0].qty = 2; store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(200);
  C.S.mt[0].obs = 'y'; store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(200);
  C.S.orc[0].cli = 'Z'; store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(escritas().map(w => w.tabela)).toEqual(['manutencoes', 'orcamentos']);
});

test('orçamento duplicado vira insert, original intacto', async () => {
  const C = await abrir();
  C.S.orc.unshift(JSON.parse(JSON.stringify(C.S.orc[0])));
  C.S.orc[0].rev = 'B';
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  const w = escritas();
  expect(w).toHaveLength(1);
  expect(w[0]).toMatchObject({ tabela: 'orcamentos', op: 'insert' });
  expect([].concat(w[0].dados)[0]).toMatchObject({ revisao: 'B' });
  expect([].concat(w[0].dados)[0].id).not.toBe(O1);
  expect(fake.db.orcamentos.find(o => o.id === O1).revisao).toBe('A');
});

test('update sem linha devolvida → recarrega e avisa com o texto de conflito', async () => {
  const C = await abrir();
  fake.db.manutencoes[0].atualizado_em = '2026-12-02T00:00:00.000Z';   // outro aparelho gravou antes
  fake.db.manutencoes[0].ocorrido = 'do outro';
  const mudou = vi.fn();
  store.aoMudar(mudou);
  C.S.mt[0].qty = 9;
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(avisos).toEqual([CONFLITO]);
  expect(CONFLITO).toBe('Alguém alterou isto ao mesmo tempo. Os dados foram atualizados — confira.');
  expect(mudou).toHaveBeenCalledTimes(1);
  const novo = await mudou.mock.calls[0][0]();
  expect(novo.S.mt[0]).toMatchObject({ qty: 1, obs: 'do outro' });
  // depois de aplicar, não reenvia a mudança perdida
  fake.log.length = 0;
  store.salvar(novo.S, novo.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(escritas()).toEqual([]);
});

test('conflito na RPC de reservas também recarrega e avisa', async () => {
  const C = await abrir();
  fake.falhar = ({ rpc }) => (rpc === 'aplicar_reservas' ? { message: 'conflito', code: 'P0001' } : null);
  C.S.res[0].q = 2;
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(avisos).toEqual([CONFLITO]);
});

test('falha de rede mantém pendente, status de falha, e a próxima tentativa envia a mesma mudança', async () => {
  const C = await abrir();
  fake.falhar = () => ({ message: 'TypeError: Failed to fetch', code: '' });
  C.S.mt[0].qty = 4;
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(status.at(-1)).toBe('Falha ao salvar — tentando de novo');
  expect(store.pendente()).toBe(true);
  expect(fake.db.manutencoes[0].qtd).toBe(1);
  fake.falhar = null;
  await vi.advanceTimersByTimeAsync(15000);
  expect(fake.db.manutencoes[0].qtd).toBe(4);
  expect(store.pendente()).toBe(false);
  expect(status.at(-1)).toBe('Sincronizado');
});

test('erro de permissão avisa e recarrega, sem tentar de novo para sempre', async () => {
  const C = await abrir();
  fake.falhar = ({ tabela }) => (tabela === 'empresa' ? { message: 'permission denied', code: '42501' } : null);
  C.S.co.nome = 'Outro';
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(avisos).toEqual(['Você não tem permissão para alterar isto.']);
  expect(store.pendente()).toBe(false);
});

test('empresa sem linha devolvida no update (RLS: não admin) conta como sem permissão', async () => {
  const C = await abrir();
  fake.semLinhas = ({ tabela }) => tabela === 'empresa';
  C.S.co.nome = 'Outro';
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(avisos).toEqual(['Você não tem permissão para alterar isto.']);
  expect(store.pendente()).toBe(false);
});

test('dado inválido recusado pelo banco avisa e descarta a mudança', async () => {
  const C = await abrir();
  fake.falhar = ({ tabela }) => (tabela === 'manutencoes' ? { message: 'new row violates check constraint', code: '23514' } : null);
  C.S.mt[0].qty = 0;
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(avisos[0]).toMatch(/^Não foi possível salvar/);
  expect(store.pendente()).toBe(false);
});

test('evento geral novo vira insert em eventos; carregados não são reenviados', async () => {
  const C = await abrir();
  C.S.ev.unshift({ ts: Date.now(), eq: 'Refletor X', txt: 'Ficha técnica atualizada', by: 'Ana' });
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  const w = escritas();
  expect(w).toHaveLength(1);
  expect(w[0]).toMatchObject({ tabela: 'eventos', op: 'insert' });
  expect([].concat(w[0].dados).map(d => d.texto)).toEqual(['Ficha técnica atualizada']);
  expect(C.S.ev[0]._id).toBeTruthy();
  fake.log.length = 0;
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(escritas()).toEqual([]);
});

test('reserva nova vai pela RPC e o item recebe a reserva', async () => {
  const C = await abrir();
  C.S.res.push({ s: 'RESERVADO', rm: '2', job: 'Novela', v: 'Ana', eq: 'Refletor X', q: 1, c: '2026-12-20', d: '2026-12-21' });
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  const w = escritas();
  expect(w).toHaveLength(1);
  expect(w[0].rpc).toBe('aplicar_reservas');
  expect(C.S.res[1]._rid).toBe(w[0].args.plano.reservas[0].id);
  expect(fake.db.reservas).toHaveLength(2);
});

test('apelido de pedido novo é gravado pelo id do equipamento e volta com o nome', async () => {
  const C = await abrir();
  C.S.ape.push({ chave: 'refletor xis', eq: 'Refletor X' });
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(avisos).toEqual([]);
  expect(store.pendente()).toBe(false);
  expect(fake.db.pedido_apelidos).toHaveLength(1);
  expect(fake.db.pedido_apelidos[0]).toMatchObject({ chave: 'refletor xis', equipamento_id: C.DATA.eq.find(e => e.n == 'Refletor X')._id });
});

test('banco ainda sem a tabela de apelidos: o sistema abre, salva o resto e não tenta gravar apelido', async () => {
  const C = await abrir(undefined, f => { f.falhar = ({ tabela }) => tabela === 'pedido_apelidos' ? { message: "Could not find the table 'public.pedido_apelidos'", code: 'PGRST205' } : null; });
  expect(C.S.ape).toEqual([]);
  C.S.ape.push({ chave: 'x', eq: 'Refletor X' });
  C.S.mt[0].qty = 2;
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(store.pendente()).toBe(false);
  expect(escritas().map(e => e.tabela)).toEqual(['manutencoes']);
});

test('indisponível e demanda novos são inseridos (tabelas sem atualizado_em)', async () => {
  const C = await abrir();
  C.S.ind.unshift({ eq: 'Refletor X', q: 1, motivo: 'Guardado', local: 'Almox', ent: '2026-12-03' });
  C.S.dem.push({ ts: Date.now(), eq: 'Refletor X', q: 2, mot: 'Sem disponibilidade', job: 'Filme' });
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(avisos).toEqual([]);
  expect(store.pendente()).toBe(false);
  expect(fake.db.indisponiveis).toHaveLength(1);
  expect(fake.db.demanda_perdida).toHaveLength(1);
  C.S.ind[0].local = 'Depósito';
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(fake.db.indisponiveis[0].local).toBe('Depósito');
});

test('kit alterado vai por salvar_kit', async () => {
  const C = await abrir();
  C.S.kitx['Refletor X'] = [['Cabo', 1]];
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(escritas()).toEqual([expect.objectContaining({ rpc: 'salvar_kit', args: { eq: E1, pecas: [['Cabo', 1]] } })]);
});

test('evento Realtime chama aoMudar uma vez (debounce) e aplicar devolve o cache novo', async () => {
  await abrir();
  const mudou = vi.fn();
  store.aoMudar(mudou);
  fake.db.orcamentos[0].revisao = 'C';
  fake.emitir('orcamentos', { eventType: 'UPDATE', new: { id: O1, atualizado_em: 'outro' } });
  fake.emitir('orcamentos', { eventType: 'UPDATE', new: { id: O1, atualizado_em: 'outro2' } });
  await vi.advanceTimersByTimeAsync(900);
  expect(mudou).toHaveBeenCalledTimes(1);
  const C = await mudou.mock.calls[0][0]();
  expect(C.S.orc[0].rev).toBe('C');
});

test('eco do tempo real da própria gravação não dispara aoMudar', async () => {
  const C = await abrir();
  const mudou = vi.fn();
  store.aoMudar(mudou);
  C.S.mt[0].qty = 2;
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  const row = fake.db.manutencoes[0];
  fake.emitir('manutencoes', { eventType: 'UPDATE', new: { id: M1, atualizado_em: row.atualizado_em } });
  await vi.advanceTimersByTimeAsync(900);
  expect(mudou).not.toHaveBeenCalled();
});

test('enviarImagem grava no Storage e na coluna imagem, sem conflito na próxima edição', async () => {
  const C = await abrir();
  const url = await store.enviarImagem('Refletor X', new Blob(['x']));
  expect(url).toBe('https://x/eq/' + E1 + '.jpg?t');
  expect(fake.log.some(l => l.upload === 'equipamentos/eq/' + E1 + '.jpg')).toBe(true);
  C.DATA.eq[0].q = 5;
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(fake.db.equipamentos[0].qtd).toBe(5);
  expect(avisos).toEqual([]);
});

test('atualizar envia o pendente antes de reler', async () => {
  const C = await abrir();
  C.S.mt[0].qty = 7;
  store.salvar(C.S, C.DATA.eq);
  const novo = await store.atualizar(['reservas', 'reserva_itens']);
  expect(fake.db.manutencoes[0].qtd).toBe(7);
  expect(novo.S.mt[0].qty).toBe(7);
});

test('CHAVES_LOCAIS lista o que ainda fica no aparelho', () => {
  expect(CHAVES_LOCAIS).toEqual(['pend']);   // etapa 6: só o backup gerado e ainda não confirmado
});

// ---------- correções da revisão final ----------
test('mudança que falhou por rede não se perde quando os dados são recarregados', async () => {
  const C = await abrir();
  fake.falhar = () => ({ message: 'TypeError: Failed to fetch', code: '' });
  C.S.mt[0].qty = 4;
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  fake.falhar = null;
  const novo = await store.atualizar([]);
  expect(fake.db.manutencoes[0].qtd).toBe(4);
  expect(novo.S.mt[0].qty).toBe(4);
  expect(store.pendente()).toBe(false);
});

test('sem conexão, atualizar recusa em vez de trocar os dados, e a mudança segue pendente', async () => {
  const C = await abrir();
  fake.falhar = ({ op }) => (op === 'select' ? null : { message: 'TypeError: Failed to fetch', code: '' });
  C.S.mt[0].qty = 4;
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  await expect(store.atualizar([])).rejects.toThrow();
  expect(store.pendente()).toBe(true);
  fake.falhar = null;
  await vi.advanceTimersByTimeAsync(15000);
  expect(fake.db.manutencoes[0].qtd).toBe(4);
});

test('salvar durante a releitura não se perde nem gera conflito falso', async () => {
  const C = await abrir();
  fake.atrasoLeitura = 50;
  let novo = null;
  store.atualizar(['reservas', 'reserva_itens']).then(c => { novo = c; });
  await vi.advanceTimersByTimeAsync(20);
  C.S.mt[0].qty = 8;
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(5000);
  expect(novo).not.toBe(null);
  expect(fake.db.manutencoes[0].qtd).toBe(8);
  expect(novo.S.mt[0].qty).toBe(8);
  novo.S.mt[0].qty = 9;
  store.salvar(novo.S, novo.DATA.eq);
  await vi.advanceTimersByTimeAsync(5000);
  expect(avisos).toEqual([]);
  expect(fake.db.manutencoes[0].qtd).toBe(9);
});

test('conflito numa linha não perde as outras e a linha recusada não é reenviada', async () => {
  const t = base();
  t.manutencoes.push({ id: M2, equipamento: 'Refletor X', qtd: 1, status: 'Entrada', entrada: '2026-12-01', rm: '', ocorrido: 'b', extra: { id: 6 }, atualizado_em: V });
  const C = await abrir(t);
  const mudou = vi.fn();
  store.aoMudar(mudou);
  fake.db.manutencoes.find(m => m.id === M1).atualizado_em = '2026-12-02T00:00:00.000Z';   // outro aparelho gravou M1
  const a = C.S.mt.find(m => m._id === M1), b = C.S.mt.find(m => m._id === M2);
  a.qty = 5; b.qty = 6;
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(avisos).toEqual([CONFLITO]);
  expect(fake.db.manutencoes.find(m => m.id === M2).qtd).toBe(6);
  fake.log.length = 0;
  b.obs = 'z';
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  const w = escritas();
  expect(w.some(x => x.tabela === 'manutencoes' && x.filtros[0][2] === M1)).toBe(false);
  expect(fake.db.manutencoes.find(m => m.id === M2).ocorrido).toBe('z');
  expect(fake.db.manutencoes.find(m => m.id === M1).qtd).toBe(1);
  const novo = await mudou.mock.calls[0][0]();
  expect(novo.S.mt.find(m => m._id === M1).qty).toBe(1);
  expect(novo.S.mt.find(m => m._id === M2)).toMatchObject({ qty: 6, obs: 'z' });
  // depois de aplicar, M1 volta a poder ser editada normalmente
  novo.S.mt.find(m => m._id === M1).qty = 3;
  store.salvar(novo.S, novo.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(fake.db.manutencoes.find(m => m.id === M1).qtd).toBe(3);
});

test('ao reconectar o tempo real, pede para reler tudo', async () => {
  await abrir();
  const mudou = vi.fn();
  store.aoMudar(mudou);
  fake.reconectar();
  await vi.advanceTimersByTimeAsync(900);
  expect(mudou).toHaveBeenCalledTimes(1);
});

test('ressincronizar (aba voltou a ficar visível) pede para reler tudo', async () => {
  await abrir();
  const mudou = vi.fn();
  store.aoMudar(mudou);
  store.ressincronizar();
  await vi.advanceTimersByTimeAsync(900);
  expect(mudou).toHaveBeenCalledTimes(1);
  const C = await mudou.mock.calls[0][0]();
  expect(C.S.mt).toHaveLength(1);
});

// ---------- etapa 5: compras ----------
const P1 = '00000000-0000-4000-8000-0000000000e1';
const pedido = () => ({ id: P1, codigo: 'PO-1', equipamento: 'Refletor X', peca: 'Fonte', qtd: 1, urgencia: 'Normal', descricao: null, etapa: 'Aguardando aprovação',
  etapa_desde: V, motivo_espera: null, valor: null, visto: null, parecer: null, alerta_dia: null, extra: { by: 'Ana' }, atualizado_em: V, criado_em: V });

test('novo pedido grava em pedidos_compra e o histórico em eventos', async () => {
  const C = await abrir();
  C.S.po.unshift({ id: 'PO-n', eq: 'Refletor X', piece: 'Lâmpada', qty: 2, urg: 'Alta', desc: '', st: 'Solicitado', mot: '', val: '', by: 'Ana', hist: [{ ts: 5, st: 'Solicitado', by: 'Ana' }] });
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  const ins = escritas().filter(l => l.op === 'insert');
  expect(ins.find(l => l.tabela === 'pedidos_compra').dados[0]).toMatchObject({ codigo: 'PO-n', peca: 'Lâmpada', qtd: 2, urgencia: 'Alta', etapa: 'Solicitado' });
  expect(ins.find(l => l.tabela === 'eventos').dados[0]).toMatchObject({ tipo: 'compra', texto: 'Compra: Solicitado' });
  expect(avisos).toEqual([]);
});

test('avançar etapa sem permissão avisa e a tela volta para a etapa do servidor', async () => {
  const C = await abrir({ ...base(), pedidos_compra: [pedido()] });
  expect(C.S.po[0].st).toBe('Aguardando aprovação');
  fake.falhar = ({ tabela, op }) => (tabela === 'pedidos_compra' && op === 'update' ? { message: 'Mudança de etapa não permitida', code: '42501' } : null);
  C.S.po[0].st = 'Aprovado';
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(avisos).toEqual(['Você não tem permissão para alterar isto.']);
  fake.falhar = null;
  const C2 = await store.atualizar();
  expect(C2.S.po[0].st).toBe('Aguardando aprovação');
});

test('estoque recusado pelo banco: avisa o texto do banco e descarregar() devolve a recusa', async () => {
  const C = await abrir();
  fake.falhar = ({ rpc }) => (rpc === 'aplicar_reservas'
    ? { message: 'estoque: Só há 2 de Refletor X no período', code: 'P0001', details: 'Refletor X', hint: '2' } : null);
  C.S.res[0].q = 9;
  store.salvar(C.S, C.DATA.eq);
  const rec = await store.descarregar();
  expect(avisos).toEqual(['Só há 2 de Refletor X no período']);
  expect(rec).toEqual([expect.objectContaining({ tipo: 'estoque', eq: 'Refletor X', livre: 2, texto: 'Só há 2 de Refletor X no período' })]);
});

test('depois da recusa de estoque, a releitura libera um novo envio', async () => {
  const C = await abrir();
  fake.falhar = ({ rpc }) => (rpc === 'aplicar_reservas' ? { message: 'estoque: Só há 2 de Refletor X no período', code: 'P0001', details: 'Refletor X', hint: '2' } : null);
  C.S.res[0].q = 9;
  store.salvar(C.S, C.DATA.eq);
  await store.descarregar();
  fake.falhar = null;
  const D = await store.atualizar(['reservas', 'reserva_itens']);
  expect(D.S.res[0].q).toBe(1);
  D.S.res[0].q = 2;
  store.salvar(D.S, D.DATA.eq);
  expect(await store.descarregar()).toEqual([]);
  expect(fake.db.reserva_itens[0].qtd).toBe(2);
});

test('descarregar() sem nada pendente devolve lista vazia', async () => {
  await abrir();
  expect(await store.descarregar()).toEqual([]);
});

// ---------- etapa 6: expedição ----------
const X1 = '00000000-0000-4000-8000-0000000000e1', IT1 = '00000000-0000-4000-8000-0000000000f1', IT2 = '00000000-0000-4000-8000-0000000000f2';
function comExpedicao() {
  return { ...base(),
    expedicoes: [{ id: X1, codigo: 'EXP-1', rm: '1', job: 'Filme', cliente: 'Ana', saida_prevista: '2026-12-10', retorno_previsto: '2026-12-12', fase: 'SEPARACAO',
      itinerario: {}, extra: {}, criado_em: V, atualizado_em: V }],
    exp_itens: [
      { id: IT1, expedicao_id: X1, codigo: '101', equipamento: 'Refletor X', qtd: 1, unidade_id: null, estado_saida: null, estado_retorno: null, obs_saida: null, obs_retorno: null, retorno_feito: false, bo_feito: false, ordem: 0, extra: {} },
      { id: IT2, expedicao_id: X1, codigo: '102', equipamento: 'Cabo', qtd: 2, unidade_id: null, estado_saida: null, estado_retorno: null, obs_saida: null, obs_retorno: null, retorno_feito: false, bo_feito: false, ordem: 1, extra: {} },
    ],
    exp_linhas: [],
  };
}

test('nova expedição grava expedição, itens e linhas, nessa ordem', async () => {
  const C = await abrir();
  C.S.ex.unshift({ id: 'EXP-2', rm: '2', job: 'B', cli: '', sp: '2026-12-10', rp: '2026-12-11', phase: 'SEPARACAO', log: [{ ts: 1, by: 'Rui', t: 'Expedição iniciada' }], rets: [],
    items: [{ id: 201, eq: 'Refletor X', qty: 1, es: '', er: '', os_o: '', or_o: '', cf: { p: { st: 'conf', by: 'Rui', ts: 2 } } }] });
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  const ins = escritas().filter(l => l.op === 'insert').map(l => l.tabela);
  expect(ins).toEqual(['expedicoes', 'exp_itens', 'exp_linhas', 'eventos']);
  expect(fake.db.exp_linhas[0]).toMatchObject({ idx: 'm', fase: 'p', status: 'conf' });
  expect(avisos).toEqual([]);
});

test('duas pessoas conferem linhas diferentes da mesma RM: nenhuma recusa', async () => {
  const C1 = await abrir(comExpedicao());
  const s1 = store, a1 = avisos;
  const s2 = criarStore({ client: fake, aviso: m => a1.push(m) });
  const C2 = await s2.carregar();
  C1.S.ex[0].items[0].cf = { p: { st: 'conf', by: 'Rui', ts: 1 } };
  C2.S.ex[0].items[1].cf = { p: { st: 'qtd', q0: 2, q: 1, by: 'Lia', ts: 2 } };
  s1.salvar(C1.S, C1.DATA.eq); s2.salvar(C2.S, C2.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  await s1.descarregar(); await s2.descarregar();
  s2.parar();
  expect(a1).toEqual([]);
  expect(fake.db.exp_linhas.map(l => [l.exp_item_id, l.status]).sort()).toEqual([[IT1, 'conf'], [IT2, 'qtd']]);
});

test('trocar a decisão de uma linha faz update, não insert; desmarcar apaga', async () => {
  const C = await abrir(comExpedicao());
  const t = C.S.ex[0].items[0];
  t.cf = { p: { st: 'conf', by: 'Rui', ts: 1 } };
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  fake.log.length = 0;
  t.cf = { p: { st: 'qtd', q0: 1, q: 0, by: 'Rui', ts: 3 } };
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(escritas().map(l => [l.tabela, l.op])).toEqual([['exp_linhas', 'update']]);
  expect(fake.db.exp_linhas).toHaveLength(1);
  expect(fake.db.exp_linhas[0].status).toBe('qtd');
  fake.log.length = 0;
  delete t.cf.p;
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(escritas().map(l => [l.tabela, l.op])).toEqual([['exp_linhas', 'delete']]);
  expect(fake.db.exp_linhas).toHaveLength(0);
});

test('avançar a fase com versão velha avisa CONFLITO e a tela recebe a fase do servidor', async () => {
  const C = await abrir(comExpedicao());
  const mudou = vi.fn();
  store.aoMudar(mudou);
  Object.assign(fake.db.expedicoes[0], { fase: 'CONFERINDO_SAIDA', atualizado_em: '2026-12-02T00:00:00.000Z' });   // outro aparelho avançou
  C.S.ex[0].phase = 'CONFERINDO_SAIDA';
  C.S.ex[0].log.push({ ts: 9, by: 'Rui', t: 'Fase avançada' });
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(avisos).toEqual([CONFLITO]);
  const novo = await mudou.mock.calls[0][0]();
  expect(novo.S.ex[0].phase).toBe('CONFERINDO_SAIDA');
});

test('arquivar (tirar a expedição de S.ex) apaga a expedição', async () => {
  const C = await abrir(comExpedicao());
  C.S.ex = [];
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  // tabela com versão: apaga só se ninguém mexeu depois (id + atualizado_em)
  expect(escritas().find(l => l.tabela === 'expedicoes')).toMatchObject({ op: 'delete', filtros: [['eq', 'id', X1], ['eq', 'atualizado_em', expect.any(String)]] });
  expect(fake.db.expedicoes).toEqual([]);
});

test('BO e checklist novos são gravados; BO tem versão', async () => {
  const C = await abrir(comExpedicao());
  C.S.bo.unshift({ id: 'BO-1', eq: 'Cabo', unit: '', rm: '1', qty: 1, desc: 'quebrou', st: 'Aberto', ts: 5, by: 'Rui', dev: false, exid: 'EXP-1', hist: [{ ts: 5, st: 'Aberto', by: 'Rui' }] });
  C.S.chk['Diário2026-12-07'] = { 0: true };
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(fake.db.bos[0]).toMatchObject({ codigo: 'BO-1', expedicao_id: X1, atualizado_em: expect.any(String) });
  expect(fake.db.checklist_marcas).toEqual([{ id: 'Diário2026-12-07|0', chave: 'Diário2026-12-07', idx: 0, feito: true }]);
  expect(avisos).toEqual([]);
});

// ---------- triagem de BO ----------
const B1 = '00000000-0000-4000-8000-0000000000b1', F1 = '00000000-0000-4000-8000-0000000000f1';
function comBO() {
  const t = base();
  t.bos = [{ id: B1, codigo: 'BO-1', equipamento: 'Refletor X', qtd: 1, status: 'Aberto', lembrete: false, pecas_devolvidas: false, extra: { ts: 1 }, atualizado_em: V, criado_em: V }];
  return t;
}

test('frente de Manutenção nova: manutenção é enviada antes da frente', async () => {
  const C = await abrir(comBO());
  const b = C.S.bo[0], mid = '00000000-0000-4000-8000-0000000000c9';
  C.S.mt.unshift({ id: 9, _id: mid, eq: 'Refletor X', qty: 1, st: 'Entrada', ent: '2026-12-08', rm: '', obs: 'x', bo: 'BO-1' });
  b.fr = [{ _id: F1, tipo: 'Manutenção', setor: 'Manutenção', st: 'Aberta', mt: mid, hist: [{ ts: 2, by: 'Gestor', t: 'Frente criada' }] }];
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  const ins = escritas().filter(l => l.op === 'insert').map(l => l.tabela);
  expect(ins.indexOf('manutencoes')).toBeGreaterThanOrEqual(0);
  expect(ins.indexOf('manutencoes')).toBeLessThan(ins.indexOf('bo_frentes'));
  const fr = escritas().find(l => l.tabela === 'bo_frentes').dados[0];
  expect(fr).toMatchObject({ id: F1, bo_id: B1, manutencao_id: mid, status: 'Aberta' });
  expect(escritas().find(l => l.tabela === 'manutencoes').dados[0]).toMatchObject({ bo_id: B1, bo_ref: 'BO-1' });
  expect(escritas().filter(l => l.tabela === 'bos')).toEqual([]);
  expect(avisos).toEqual([]);
});

test('mudar só a situação da frente envia um update versionado da frente e nenhum do BO', async () => {
  const t = comBO();
  t.bo_frentes = [{ id: F1, bo_id: B1, tipo: 'Garantia', setor: 'Compras', status: 'Aberta', titulo: null, pessoa: null, valor: null, manutencao_id: null, pedido_id: null,
    extra: {}, atualizado_em: V, criado_em: V }];
  const C = await abrir(t);
  C.S.bo[0].fr[0].st = 'Em andamento';
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  const w = escritas().filter(l => l.tabela !== 'eventos');
  expect(w).toHaveLength(1);
  expect(w[0]).toMatchObject({ tabela: 'bo_frentes', op: 'update', dados: expect.objectContaining({ status: 'Em andamento' }) });
  expect(w[0].filtros).toEqual([['eq', 'id', F1], ['eq', 'atualizado_em', V]]);
  expect(status.at(-1)).toBe('Sincronizado');
});

test('concluir a última frente e fechar o BO no mesmo envio: a frente vai antes do fechamento', async () => {
  const t = comBO();
  t.bo_frentes = [{ id: F1, bo_id: B1, tipo: 'Garantia', setor: 'Compras', status: 'Aberta', titulo: null, pessoa: null, valor: null, manutencao_id: null, pedido_id: null,
    extra: {}, atualizado_em: V, criado_em: V }];
  const C = await abrir(t);
  const b = C.S.bo[0];
  b.fr[0].st = 'Concluída';
  b.st = 'Fechado';
  b.parecer = 'resolvido';
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  const w = escritas().filter(l => l.tabela !== 'eventos').map(l => l.tabela + ':' + l.op);
  expect(w).toEqual(['bo_frentes:update', 'bos:update']);
  expect(escritas().find(l => l.tabela === 'bos').dados).toMatchObject({ status: 'Fechado', parecer: 'resolvido' });
  expect(avisos).toEqual([]);
});

test('mudança no BO sem fechar continua indo na ordem de antes', async () => {
  const C = await abrir(comBO());
  C.S.bo[0].parecer = 'analisar';
  store.salvar(C.S, C.DATA.eq);
  await vi.advanceTimersByTimeAsync(700);
  expect(escritas().filter(l => l.tabela === 'bos')).toHaveLength(1);
});
