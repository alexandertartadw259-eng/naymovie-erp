// Etapa 6: fotos no Storage do Supabase (carga com URL assinada, envio, tempo real, apagar no arquivamento).
import { test, expect, beforeEach, afterEach, vi } from 'vitest';
import { criarFotos, fotoDe, linhaDe } from '../../app/src/store/fotos.js';
import { criarFake } from '../fixtures/fake-supabase.js';

const em = i => new Date(Date.UTC(2026, 11, 7, 9, 0, i)).toISOString();
const linha = (i, over = {}) => ({ id: 'f' + i, contexto: 'exp', ref_id: 'EXP-1', item_ref: '101', tipo: 'saida', caminho: 'exp/EXP-1/' + i + '.jpg',
  por_nome: 'Rui', em: em(i), ...over });
const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';

let fake, fotos, avisos, mudou;
async function abrir(rows = []) {
  fake = criarFake({ fotos: rows });
  avisos = []; mudou = [];
  fotos = criarFotos({ client: fake, aviso: m => avisos.push(m) });
  fotos.aoMudar(L => mudou.push(L));
  const L = await fotos.carregar();
  fake.log.length = 0;
  return L;
}
beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); });
afterEach(() => { fotos?.parar(); vi.useRealTimers(); });

test('linhaDe e fotoDe: contexto pelo tipo, item numérico volta número, sem autor nem hora', () => {
  expect(linhaDe({ ex: 'EXP-1', item: 101, kind: 'saida', d: JPEG, by: 'Rui', ts: 1 }, 'c.jpg')).toEqual({ contexto: 'exp', ref_id: 'EXP-1', item_ref: '101', tipo: 'saida', caminho: 'c.jpg' });
  expect(linhaDe({ ex: 'BO-1', item: null, kind: 'bo' }, 'c').contexto).toBe('bo');
  expect(linhaDe({ ex: 'PO-1', kind: 'po' }, 'c')).toMatchObject({ contexto: 'po', item_ref: null });
  expect(linhaDe({ ex: 5, item: 'x', kind: 'mt' }, 'c')).toMatchObject({ contexto: 'mt', ref_id: '5', item_ref: 'x' });
  expect(fotoDe(linha(1), 'https://u')).toEqual({ _id: 'f1', ex: 'EXP-1', item: 101, kind: 'saida', d: 'https://u', by: 'Rui', ts: Date.parse(em(1)) });
  expect(fotoDe(linha(2, { item_ref: 'a1' }), 'u').item).toBe('a1');
});

test('carrega as 300 mais novas, mais nova primeiro, com URL assinada', async () => {
  const L = await abrir(Array.from({ length: 320 }, (_, i) => linha(i)));
  expect(L.length).toBe(300);
  expect(L[0]).toMatchObject({ _id: 'f319', d: 'https://x/exp/EXP-1/319.jpg?t' });
  expect(L.at(-1)._id).toBe('f20');
});

test('add: envia o JPEG ao bucket fotos, grava a linha e a foto aparece; o eco do tempo real não duplica', async () => {
  await abrir();
  await fotos.add({ ex: 'EXP-1', item: 101, kind: 'saida', d: JPEG, by: 'Rui', ts: 1 });
  const up = fake.log.find(l => l.upload);
  expect(up.upload).toMatch(/^fotos\/exp\/EXP-1\/[0-9a-f-]{36}\.jpg$/);
  const blob = fake.arquivos[up.upload];
  expect(blob.type).toBe('image/jpeg');
  expect(fake.db.fotos).toHaveLength(1);
  expect(fake.db.fotos[0]).toMatchObject({ contexto: 'exp', ref_id: 'EXP-1', item_ref: '101', tipo: 'saida', caminho: up.upload.slice(6), por_nome: 'Ana' });
  const L = mudou.at(-1);
  expect(L).toHaveLength(1);
  expect(L[0]).toMatchObject({ ex: 'EXP-1', item: 101, kind: 'saida', by: 'Ana', d: expect.stringMatching(/^https:\/\/x\/exp\/EXP-1\//) });
  fake.emitir('fotos', { eventType: 'INSERT', new: { ...fake.db.fotos[0] } });
  await vi.advanceTimersByTimeAsync(0);
  expect(mudou.at(-1)).toHaveLength(1);
});

test('sem rede no upload: avisa "Falha ao enviar foto", rejeita e não grava linha', async () => {
  await abrir();
  fake.falhar = ({ upload }) => (upload ? { message: 'Failed to fetch' } : null);
  await expect(fotos.add({ ex: 'EXP-1', item: 101, kind: 'saida', d: JPEG })).rejects.toBeTruthy();
  expect(avisos).toEqual(['Falha ao enviar foto']);
  expect(fake.db.fotos).toHaveLength(0);
  expect(mudou).toEqual([]);
});

test('linha recusada depois do upload: avisa e rejeita', async () => {
  await abrir();
  fake.falhar = ({ tabela, op }) => (tabela === 'fotos' && op === 'insert' ? { message: 'row-level security', code: '42501' } : null);
  await expect(fotos.add({ ex: 'EXP-1', item: 101, kind: 'saida', d: JPEG })).rejects.toBeTruthy();
  expect(avisos).toEqual(['Falha ao enviar foto']);
});

test('where("ex","==",id).get() devolve as fotos daquela RM, buscando no servidor', async () => {
  await abrir([linha(1), linha(2, { ref_id: 'EXP-2' }), linha(3)]);
  const s = await fotos.where('ex', '==', 'EXP-1').get();
  expect(s.docs.map(d => d.id).sort()).toEqual(['f1', 'f3']);
  // o backup trimestral grava estas fotos num arquivo e depois as apaga: a imagem vai junto, não só o link (que expira)
  expect(s.docs[0].data()).toMatchObject({ ex: 'EXP-1', d: expect.stringMatching(/^data:image\/jpeg;base64,/) });
  expect(fake.log.filter(l => l.download).length).toBe(2);
});

test('foto que não baixa no backup: avisa e a busca falha (o arquivamento não segue sem a imagem)', async () => {
  await abrir([linha(1)]);
  fake.falhar = ({ download }) => (download ? { message: 'Failed to fetch' } : null);
  await expect(fotos.where('ex', '==', 'EXP-1').get()).rejects.toBeTruthy();
});

test('doc(id).delete() apaga a linha e o arquivo do Storage', async () => {
  await abrir([linha(1), linha(2)]);
  await fotos.doc('f1').delete();
  expect(fake.db.fotos.map(f => f.id)).toEqual(['f2']);
  expect(fake.log.find(l => l.remove)).toEqual({ remove: 'fotos', paths: ['exp/EXP-1/1.jpg'] });
  expect(mudou.at(-1).map(f => f._id)).toEqual(['f2']);
});

test('INSERT de outro aparelho entra com URL assinada; DELETE sai', async () => {
  await abrir([linha(1)]);
  fake.emitir('fotos', { eventType: 'INSERT', new: linha(2) });
  await vi.advanceTimersByTimeAsync(0);
  expect(mudou.at(-1).map(f => [f._id, f.d])).toEqual([['f2', 'https://x/exp/EXP-1/2.jpg?t'], ['f1', 'https://x/exp/EXP-1/1.jpg?t']]);
  fake.emitir('fotos', { eventType: 'DELETE', old: { id: 'f1' } });
  await vi.advanceTimersByTimeAsync(0);
  expect(mudou.at(-1).map(f => f._id)).toEqual(['f2']);
});

test('ao reconectar, recarrega (foto perdida aparece)', async () => {
  await abrir([linha(1)]);
  fake.db.fotos.push(linha(2));
  fake.reconectar();
  await vi.advanceTimersByTimeAsync(0);
  expect(mudou.at(-1).map(f => f._id)).toEqual(['f2', 'f1']);
});

// ---------- triagem de BO: anexos de frente (foto ou PDF) ----------
const PDF = 'data:application/pdf;base64,JVBERi0xLjQK';

test('anexo PDF de frente: sobe como .pdf, tipo application/pdf, contexto bf', async () => {
  await abrir();
  await fotos.add({ ex: 'F1', item: null, kind: 'bf', d: PDF, by: 'Ana', ts: 1, nome: 'nota.pdf' });
  const up = fake.log.find(l => l.upload);
  expect(up.upload).toMatch(/^fotos\/bf\/F1\/[0-9a-f-]{36}\.pdf$/);
  expect(fake.arquivos[up.upload].type).toBe('application/pdf');
  expect(fake.db.fotos[0]).toMatchObject({ contexto: 'bf', ref_id: 'F1', tipo: 'bf' });
});

test('backup de um PDF devolve data:application/pdf', async () => {
  await abrir();
  await fotos.add({ ex: 'F2', item: null, kind: 'bf', d: PDF, by: 'Ana', ts: 1 });
  const { docs } = await fotos.where('ex', '==', 'F2').get();
  expect(docs[0].data().d).toMatch(/^data:application\/pdf;base64,/);
});

test('foto de frente (JPEG) continua .jpg', async () => {
  await abrir();
  await fotos.add({ ex: 'F3', item: null, kind: 'bf', d: JPEG, by: 'Ana', ts: 1 });
  expect(fake.log.find(l => l.upload).upload).toMatch(/^fotos\/bf\/F3\/[0-9a-f-]{36}\.jpg$/);
});

// Pedido de 2026-12-16: as fotos da RM continuam à vista até depois do fechamento, mesmo que 300 fotos mais novas tenham entrado.
const antigas = () => [linha(0, { id: 'velha', ref_id: 'EXP-0' }), ...Array.from({ length: 310 }, (_, i) => linha(i + 1))];
test('garantir(ref): traz as fotos de uma RM antiga que ficou fora das 300, uma vez só', async () => {
  expect((await abrir(antigas())).some(f => f.ex === 'EXP-0')).toBe(false);
  await fotos.garantir('EXP-0');
  expect(mudou.at(-1).filter(f => f.ex === 'EXP-0')).toMatchObject([{ _id: 'velha', d: 'https://x/exp/EXP-1/0.jpg?t' }]);
  expect(mudou.at(-1)).toHaveLength(301);
  const n = fake.log.length, m = mudou.length;
  await fotos.garantir('EXP-0');
  expect(fake.log.length).toBe(n);
  expect(mudou.length).toBe(m);
});
test('garantir(ref): depois de reconectar, a foto antiga continua na lista', async () => {
  await abrir(antigas());
  await fotos.garantir('EXP-0');
  const L = await fotos.carregar();
  expect(L.some(f => f._id === 'velha')).toBe(true);
});
test('garantir(ref): sem rede não quebra e tenta de novo depois', async () => {
  await abrir(antigas());
  fake.falhar = () => ({ message: 'Failed to fetch' });
  await fotos.garantir('EXP-0');
  fake.falhar = null;
  await fotos.garantir('EXP-0');
  expect(mudou.at(-1).some(f => f._id === 'velha')).toBe(true);
});
