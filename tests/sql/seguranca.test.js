// Correções da revisão de segurança da Etapa 2 (tentativas reais de furar as regras).
import { test, expect, beforeAll } from 'vitest';
import { newDb, asUser, mkUser, fails } from './harness.js';

let db, U = {};
const q = (tx, sql, p) => tx.query(sql, p);
const PO = `codigo = 'PO-9'`;

beforeAll(async () => {
  db = await newDb();
  for (const [k, setor, admin] of [['admin', 'Gestão', true], ['gestao', 'Gestão'], ['locacao', 'Locação'], ['expedicao', 'Expedição'],
    ['compras', 'Compras'], ['diretoria', 'Diretoria']]) {
    U[k] = await mkUser(db, { setor, admin: !!admin, login: k });
  }
  await db.query(`insert into pedidos_compra(codigo, equipamento, peca, etapa) values ('PO-9', 'X', 'Fonte', 'Aguardando aprovação')`);
  await db.query(`insert into storage.objects(bucket_id, name, owner_id) values ('fotos', 'bo/1/prova.jpg', $1)`, [U.expedicao]);
});

// ---------- C1: aprovação de compra não pode ser pulada nem forjada ----------
test('compra: pedido novo sempre nasce em Solicitado, sem visto', async () => {
  const r = await asUser(db, U.locacao, tx => q(tx, `insert into pedidos_compra(codigo, equipamento, peca, etapa, visto, visto_por, parecer, etapa_desde, alerta_dia)
    values ('PO-X', 'X', 'Fonte', 'Cartão liberado', 'Aprovado', $1, 'ok diretoria', '2020-01-01', '2099-01-01')
    returning etapa, visto, visto_por, parecer, etapa_desde > now() - interval '1 minute' recente, alerta_dia`, [U.diretoria]));
  expect(r.rows[0]).toEqual({ etapa: 'Solicitado', visto: null, visto_por: null, parecer: null, recente: true, alerta_dia: null });
});

test('compra: só a gestão apaga pedido', async () => {
  expect((await asUser(db, U.compras, tx => q(tx, `delete from pedidos_compra where ${PO}`))).affectedRows).toBe(0);
  expect((await asUser(db, U.gestao, tx => q(tx, `delete from pedidos_compra where ${PO}`))).affectedRows).toBe(1);
});

test('compra: visto fica com quem marcou, parecer e prazo não mudam sozinhos', async () => {
  const r = await asUser(db, U.compras, async tx => {
    await q(tx, `update pedidos_compra set visto = 'Aguardando aprovação:bad', visto_por = $1, visto_em = '2020-01-01' where ${PO}`, [U.diretoria]);
    await q(tx, `update pedidos_compra set parecer = 'forjado', etapa_desde = '2020-01-01' where ${PO}`);
    return q(tx, `select visto_por, visto_em > now() - interval '1 minute' recente, parecer, etapa_desde > '2021-01-01' desde_ok from pedidos_compra where ${PO}`);
  });
  expect(r.rows[0]).toEqual({ visto_por: U.compras, recente: true, parecer: null, desde_ok: true });
});

test('compra: parecer só junto com o visto', async () => {
  const r = await asUser(db, U.expedicao, async tx => {
    await q(tx, `update pedidos_compra set visto = 'x:bad', parecer = 'sem peça no mercado' where ${PO}`);
    return q(tx, `select parecer, visto_por from pedidos_compra where ${PO}`);
  });
  expect(r.rows[0]).toEqual({ parecer: 'sem peça no mercado', visto_por: U.expedicao });
});

test('compra: alerta não pode ser silenciado para o futuro', async () => {
  await fails(asUser(db, U.locacao, tx => q(tx, `update pedidos_compra set alerta_dia = '2099-01-01' where ${PO}`)));
  await asUser(db, U.locacao, tx => q(tx, `update pedidos_compra set alerta_dia = current_date where ${PO}`));
});

test('compra: código do pedido não muda', async () => {
  await fails(asUser(db, U.compras, tx => q(tx, `update pedidos_compra set codigo = 'PO-10' where ${PO}`)));
});

// ---------- I1/I2: avisos do sistema ----------
test('chat: mensagem comum não reserva chave de alerta', async () => {
  await fails(asUser(db, U.locacao, tx => q(tx, `insert into mensagens(setor_origem, setor_destino, texto, chave_unica) values ('Locação', 'Locação', 'x', 'po-1-2026-12-02|Compras')`)));
});

test('chat: aviso do sistema vai para o setor da chave e tem o autor real', async () => {
  await fails(asUser(db, U.locacao, tx => q(tx, `insert into mensagens(sistema, setor_destino, texto, chave_unica) values (true, 'Locação', 'x', 'po-1-2026-12-02|Compras')`)));
  const autor = await asUser(db, U.locacao, async tx => {
    await q(tx, `insert into mensagens(sistema, setor_destino, texto, autor) values (true, 'Diretoria', 'FORJADO', $1)`, [U.compras]);
    await tx.exec('reset role');
    return q(tx, `select autor from mensagens where texto = 'FORJADO'`);
  });
  expect(autor.rows[0].autor).toBe(U.locacao);
  await asUser(db, U.locacao, tx => q(tx, `insert into mensagens(sistema, setor_destino, texto, chave_unica) values (true, 'Compras', 'alerta', 'po-1-2026-12-02|Compras')`));
});

// ---------- I3: autoria e datas vêm do servidor ----------
test('auditoria: setor, nome e hora do evento vêm do perfil e do relógio do servidor', async () => {
  const r = await asUser(db, U.locacao, tx => q(tx, `insert into eventos(texto, setor, autor_nome, em) values ('Diretoria aprovou', 'Diretoria', 'Diretor', '2020-01-01')
    returning setor, autor_nome, em > now() - interval '1 minute' recente`));
  expect(r.rows[0]).toEqual({ setor: 'Locação', autor_nome: 'Teste Locação', recente: true });
});

test('autoria: criado_por e hora da mensagem não são forjáveis', async () => {
  const r = await asUser(db, U.locacao, async tx => {
    const b = await q(tx, `insert into bos(codigo, equipamento, criado_por, criado_em) values ('BO-9', 'X', $1, '2020-01-01') returning criado_por, criado_em > '2021-01-01' ok`, [U.diretoria]);
    const m = await q(tx, `insert into mensagens(setor_origem, setor_destino, texto, em, autor_nome) values ('Locação', 'Compras', 'topo', '2099-01-01', 'Diretor') returning em < '2099-01-01' ok, autor_nome`);
    return [b.rows[0], m.rows[0]];
  });
  expect(r).toEqual([{ criado_por: U.locacao, ok: true }, { ok: true, autor_nome: 'Teste Locação' }]);
});

test('autoria: criado_por não muda depois', async () => {
  await db.query(`insert into reservas(id, rm, job, status) values ('00000000-0000-0000-0000-0000000000a1', '1', 'J', 'RESERVADO')`);
  const r = await asUser(db, U.locacao, async tx => {
    await q(tx, `update reservas set criado_por = $1 where rm = '1'`, [U.diretoria]);
    return q(tx, `select criado_por from reservas where rm = '1'`);
  });
  expect(r.rows[0].criado_por).toBeNull();
});

// ---------- I4: fotos de prova não são sobrescritas por qualquer um ----------
test('storage: só o dono ou a gestão substituem uma foto', async () => {
  const up = uid => asUser(db, uid, tx => q(tx, `update storage.objects set name = name where name = 'bo/1/prova.jpg'`)).then(r => r.affectedRows);
  expect(await up(U.locacao)).toBe(0);
  expect(await up(U.expedicao)).toBe(1);
  expect(await up(U.gestao)).toBe(1);
});

// ---------- I6: perfis só mostram nome e setor ----------
test('perfis: colegas veem só nome e setor; cada um vê o próprio perfil completo', async () => {
  await fails(asUser(db, U.locacao, tx => q(tx, `select admin, must_change from perfis`)));
  const r = await asUser(db, U.locacao, tx => q(tx, `select count(*)::int n from (select id, login, nome, setor from perfis) p`));
  expect(r.rows[0].n).toBeGreaterThan(5);
  const eu = await asUser(db, U.locacao, tx => q(tx, `select setor, admin, must_change from public.meu_perfil()`));
  expect(eu.rows).toEqual([{ setor: 'Locação', admin: false, must_change: false }]);
});
