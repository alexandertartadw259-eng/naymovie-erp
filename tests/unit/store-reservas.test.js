// Etapa 4: plano de gravação das reservas (agrupa itens em reservas, detecta o que mudou).
import { test, expect } from 'vitest';
import { planoReservas } from '../../app/src/store/reservas.js';

const R1 = '00000000-0000-4000-8000-0000000000a1', I1 = '00000000-0000-4000-8000-0000000000b1', I2 = '00000000-0000-4000-8000-0000000000b2';
const V1 = '2026-12-01T10:00:00.123456+00:00';
const base = (o = {}) => ({ s: 'RESERVADO', rm: '6604', job: 'Filme', v: 'Ana', eq: 'Refletor X', q: 1, c: '2026-12-10', d: '2026-12-12', o: 'PRÓPRIO', fn: '', ...o });
const gravados = () => [base({ _id: I1, _rid: R1 }), base({ _id: I2, _rid: R1, eq: 'Cabo', q: 2 })];
const copia = l => l.map(x => ({ ...x }));
const versoes = new Map([[R1, V1]]);

test('reserva nova com 2 itens → 1 reserva (base null) e 2 itens', () => {
  const depois = [base(), base({ eq: 'Cabo' })];
  const { plano, vazio, atribuir } = planoReservas([], depois, new Map());
  expect(vazio).toBe(false);
  expect(plano.reservas).toHaveLength(1);
  expect(plano.reservas[0]).toMatchObject({ base: null, rm: '6604', job: 'Filme', vendedor: 'Ana', carregamento: '2026-12-10', devolucao: '2026-12-12', status: 'RESERVADO', motivo_cancel: null });
  expect(plano.itens).toHaveLength(2);
  expect(plano.itens.every(i => i.reserva_id === plano.reservas[0].id)).toBe(true);
  expect(depois.every(i => /^[0-9a-f-]{36}$/.test(i._id))).toBe(true);
  expect(atribuir.get(depois[0]._id)).toBe(plano.reservas[0].id);
});

test('mudar só a quantidade → só 1 item, nenhuma reserva', () => {
  const depois = copia(gravados()); depois[1].q = 5;
  const { plano } = planoReservas(gravados(), depois, versoes);
  expect(plano.reservas).toEqual([]);
  expect(plano.itens).toEqual([{ id: I2, reserva_id: R1, equipamento: 'Cabo', qtd: 5, origem: 'PRÓPRIO', fornecedor: null, extra: {} }]);
  expect(plano.bases).toEqual({ [R1]: V1 });
  expect(plano.apagar_itens).toEqual([]);
});

test('cancelar 1 de 2 itens do grupo → reserva nova CANCELADO com o item; a original fica com o outro', () => {
  const depois = copia(gravados()); Object.assign(depois[1], { s: 'CANCELADO', mot: 'Cliente desistiu' });
  const { plano, atribuir } = planoReservas(gravados(), depois, versoes);
  expect(plano.reservas).toHaveLength(1);
  const nova = plano.reservas[0];
  expect(nova).toMatchObject({ base: null, status: 'CANCELADO', motivo_cancel: 'Cliente desistiu' });
  expect(nova.id).not.toBe(R1);
  expect(plano.itens).toEqual([expect.objectContaining({ id: I2, reserva_id: nova.id })]);
  expect(atribuir.get(I1)).toBe(R1);
  expect(plano.bases).toEqual({ [R1]: V1 });
  expect(plano.apagar_reservas).toEqual([]);
});

test('cancelar o grupo todo → mesma reserva atualizada (mesmo id, base = versão)', () => {
  const depois = copia(gravados()).map(x => Object.assign(x, { s: 'CANCELADO', mot: 'x' }));
  const { plano } = planoReservas(gravados(), depois, versoes);
  expect(plano.reservas).toEqual([expect.objectContaining({ id: R1, base: V1, status: 'CANCELADO', motivo_cancel: 'x' })]);
  expect(plano.itens).toEqual([]);
  expect(plano.apagar_reservas).toEqual([]);
});

test('editar grupo removendo tudo → apaga itens e reserva com base', () => {
  const { plano } = planoReservas(gravados(), [], versoes);
  expect(plano.apagar_itens.sort()).toEqual([I1, I2]);
  expect(plano.apagar_reservas).toEqual([{ id: R1, base: V1 }]);
  expect(plano.reservas).toEqual([]);
});

test('editar trocando o grupo por itens novos (resSave) reaproveita nada e apaga o antigo', () => {
  const depois = [base({ q: 3 }), base({ eq: 'Cabo', q: 2 })];   // resSave remove os antigos e cria novos objetos
  const { plano } = planoReservas(gravados(), depois, versoes);
  expect(plano.reservas).toHaveLength(1);
  expect(plano.reservas[0].id).not.toBe(R1);
  expect(plano.apagar_itens.sort()).toEqual([I1, I2]);
  expect(plano.apagar_reservas).toEqual([{ id: R1, base: V1 }]);
});

test('nada mudou → vazio: true', () => {
  const { vazio, plano } = planoReservas(gravados(), copia(gravados()), versoes);
  expect(vazio).toBe(true);
  expect(plano.bases).toEqual({});
});

test('item copiado com _id repetido não apaga nem move o original', () => {
  const depois = copia(gravados());
  depois.push({ ...depois[0], s: 'PRÉ-RESERVA' });                // cópia com o mesmo _id/_rid
  const { plano } = planoReservas(gravados(), depois, versoes);
  expect(depois[2]._id).not.toBe(I1);
  expect(plano.apagar_itens).toEqual([]);
  expect(plano.itens).toEqual([expect.objectContaining({ id: depois[2]._id })]);
  expect(plano.itens.find(i => i.id === I1)).toBeUndefined();
});

test('datas vazias viram null e origem vazia vira PRÓPRIO', () => {
  const { plano } = planoReservas([], [base({ c: '', d: '', o: '', rm: '' })], new Map());
  expect(plano.reservas[0]).toMatchObject({ carregamento: null, devolucao: null, rm: null });
  expect(plano.itens[0].origem).toBe('PRÓPRIO');
});
