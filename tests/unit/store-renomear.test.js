// Cadastro de equipamento: store.renomear chama a rpc e relê tudo.
import { test, expect, beforeEach, afterEach, vi } from 'vitest';
import { criarStore } from '../../app/src/store/index.js';
import { criarFake } from '../fixtures/fake-supabase.js';

const E1 = '00000000-0000-4000-8000-000000000001', R1 = '00000000-0000-4000-8000-0000000000a1';
const V = '2026-12-01T10:00:00.000Z';

function base() {
  return {
    equipamentos: [{ id: E1, nome: 'Refletor X', patrimonio: '1', tipo: 'Luz', qtd: 3, modo: 'q', spec: {}, imagem: 'eq/' + E1 + '.jpg', extra: {}, atualizado_em: V }],
    reservas: [{ id: R1, rm: '1', job: 'Filme', vendedor: 'Ana', carregamento: '2026-12-10', devolucao: '2026-12-12', status: 'RESERVADO', motivo_cancel: null, atualizado_em: V }],
    reserva_itens: [{ id: 'i1', reserva_id: R1, equipamento: 'Refletor X', qtd: 1, origem: 'PRÓPRIO', fornecedor: null, extra: {} }],
    empresa: [{ id: 1, nome: 'NMI', endereco: 'Rua', cnpj: '', ie: '', cidade: 'Rio', rodape: '', atualizado_em: V }],
  };
}

let fake, store;
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { store?.parar(); vi.useRealTimers(); });

async function abrir() {
  fake = criarFake(base());
  store = criarStore({ client: fake });
  const C = await store.carregar();
  fake.log.length = 0;
  return C;
}

test('renomear chama a rpc e devolve cache relido com o nome novo', async () => {
  await abrir();
  fake.renomear = ({ eid, novo }) => {
    fake.db.equipamentos.find(e => e.id === eid).nome = novo;
    fake.db.reserva_itens.forEach(i => { if (i.equipamento === 'Refletor X') i.equipamento = novo; });
    return { data: novo, error: null };
  };
  const C = await store.renomear(E1, 'Refletor Y');
  expect(fake.log.find(l => l.rpc)).toEqual({ rpc: 'renomear_equipamento', args: { eid: E1, novo: 'Refletor Y' } });
  expect(C.DATA.eq.map(e => e.n)).toEqual(['Refletor Y']);
  expect(C.S.res[0].eq).toBe('Refletor Y');
  // releu todas as tabelas
  expect(fake.log.filter(l => l.tabela === 'reservas' && l.op === 'select').length).toBeGreaterThan(0);
});

test('erro da rpc rejeita com a mensagem e não muda o último cache', async () => {
  const C0 = await abrir();
  fake.renomear = () => ({ data: null, error: { code: '23505', message: 'Já existe um equipamento chamado Refletor Y' } });
  const leituras = () => fake.log.filter(l => l.op === 'select').length;
  await expect(store.renomear(E1, 'Refletor Y')).rejects.toMatchObject({ message: 'Já existe um equipamento chamado Refletor Y' });
  expect(leituras()).toBe(0);                      // não releu nada
  expect(C0.DATA.eq[0].n).toBe('Refletor X');
});
