import { test, expect, beforeAll } from 'vitest';
import { newDb, asUser, mkUser, fails } from './harness.js';

let db, U = {}, semPerfil;
const q = (tx, sql, p) => tx.query(sql, p);

beforeAll(async () => {
  db = await newDb();
  for (const [k, setor, admin] of [['admin', 'Gestão', true], ['gestao', 'Gestão', false], ['locacao', 'Locação'], ['expedicao', 'Expedição'],
    ['manutencao', 'Manutenção'], ['compras', 'Compras'], ['diretoria', 'Diretoria']]) {
    U[k] = await mkUser(db, { setor, admin: !!admin, login: k });
  }
  U.inativo = await mkUser(db, { setor: 'Locação', ativo: false, login: 'inativo' });
  semPerfil = '22222222-2222-2222-2222-222222222222';
  await db.query(`insert into auth.users(id, email) values ($1, 'x@naymovie.app')`, [semPerfil]);
  await db.exec(`insert into equipamentos(nome, qtd) values ('X', 5);
    insert into empresa(nome) values ('Estúdios NMI Ltda');
    insert into eventos(texto) values ('evento');`);
  await db.query(`insert into mensagens(setor_origem, setor_destino, texto) values ('Manutenção', 'Compras', 'manut->compras')`);
  await db.query(`insert into pedidos_compra(codigo, equipamento, peca, etapa) values ('PO-1', 'X', 'Fonte', 'Aguardando aprovação')`);
});

const contaEquip = uid => asUser(db, uid, tx => q(tx, 'select count(*)::int n from equipamentos')).then(r => r.rows[0].n);
const msgs = uid => asUser(db, uid, tx => q(tx, 'select texto from mensagens')).then(r => r.rows.map(x => x.texto));

test('anônimo não lê nada', async () => { expect(await contaEquip(null)).toBe(0); });
test('autenticado sem perfil não lê nada', async () => { expect(await contaEquip(semPerfil)).toBe(0); });
test('perfil inativo não lê nada', async () => { expect(await contaEquip(U.inativo)).toBe(0); });
test('perfil ativo lê o catálogo', async () => { expect(await contaEquip(U.locacao)).toBe(1); });

test('anônimo não grava', async () => {
  await fails(asUser(db, null, tx => q(tx, `insert into equipamentos(nome) values ('Y')`)));
});

test('só Expedição ou gestão criam expedição', async () => {
  await fails(asUser(db, U.locacao, tx => q(tx, `insert into expedicoes(job) values ('J')`)));
  await asUser(db, U.expedicao, tx => q(tx, `insert into expedicoes(job) values ('J')`));
  await asUser(db, U.gestao, tx => q(tx, `insert into expedicoes(job) values ('J')`));
  await asUser(db, U.admin, tx => q(tx, `insert into expedicoes(job) values ('J')`));
});

test('Locação lê expedições mas não altera', async () => {
  await db.exec(`insert into expedicoes(id, job) values ('00000000-0000-0000-0000-00000000e001', 'J')`);
  const r = await asUser(db, U.locacao, tx => q(tx, `select count(*)::int n from expedicoes`));
  expect(r.rows[0].n).toBeGreaterThan(0);
  // 0015: Locação só mexe em extra (pedido de parceiro); a fase segue com a Expedição
  await fails(asUser(db, U.locacao, tx => q(tx, `update expedicoes set fase = 'EM_CAMPO' where id = '00000000-0000-0000-0000-00000000e001'`)));
  const up = await asUser(db, U.compras, tx => q(tx, `update expedicoes set fase = 'EM_CAMPO' where id = '00000000-0000-0000-0000-00000000e001'`));
  expect(up.affectedRows).toBe(0);
});

test('chat: só os setores da conversa (e a gestão) leem', async () => {
  expect(await msgs(U.compras)).toContain('manut->compras');
  expect(await msgs(U.manutencao)).toContain('manut->compras');
  expect(await msgs(U.locacao)).not.toContain('manut->compras');
  expect(await msgs(U.gestao)).toContain('manut->compras');
  expect(await msgs(U.admin)).toContain('manut->compras');
});

test('chat: não dá para falar em nome de outro setor', async () => {
  await fails(asUser(db, U.locacao, tx => q(tx, `insert into mensagens(setor_origem, setor_destino, texto) values ('Compras', 'Manutenção', 'falso')`)));
  await asUser(db, U.locacao, tx => q(tx, `insert into mensagens(setor_origem, setor_destino, texto) values ('Locação', 'Compras', 'ok')`));
});

test('chat: só a gestão intervém numa conversa entre outros setores', async () => {
  await fails(asUser(db, U.locacao, tx => q(tx, `insert into mensagens(setor_origem, setor_destino, par, texto) values ('Locação', 'Compras', 'Compras|Manutenção', 'x')`)));
  await db.transaction(async tx => {
    await tx.exec('set local role authenticated');
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: U.gestao })]);
    await tx.query(`insert into mensagens(setor_origem, setor_destino, par, texto) values ('Gestão', 'Compras', 'Compras|Manutenção', 'intervencao')`);
  });
  expect(await msgs(U.manutencao)).toContain('intervencao');
  expect(await msgs(U.compras)).toContain('intervencao');
  expect(await msgs(U.locacao)).not.toContain('intervencao');
});

test('chat: alerta com a mesma chave não duplica', async () => {
  const ins = uid => asUser(db, uid, tx => q(tx, `insert into mensagens(sistema, setor_destino, texto, chave_unica) values (true, 'Compras', 'alerta', 'po-1-2026-12-01|Compras')`));
  await db.query(`insert into mensagens(sistema, setor_destino, texto, chave_unica) values (true, 'Compras', 'alerta', 'po-1-2026-12-01|Compras')`);
  await fails(ins(U.compras));
});

test('chat: ninguém edita mensagem', async () => {
  const r = await asUser(db, U.admin, tx => q(tx, `update mensagens set texto = 'editado'`));
  expect(r.affectedRows).toBe(0);
});

test('compras: Compras não aprova, Diretoria aprova', async () => {
  await fails(asUser(db, U.compras, tx => q(tx, `update pedidos_compra set etapa = 'Aprovado' where codigo = 'PO-1'`)));
  await asUser(db, U.diretoria, tx => q(tx, `update pedidos_compra set etapa = 'Aprovado' where codigo = 'PO-1'`));
});

test('compras: não pula etapa', async () => {
  await fails(asUser(db, U.diretoria, tx => q(tx, `update pedidos_compra set etapa = 'Recebido' where codigo = 'PO-1'`)));
});

test('empresa: só admin altera', async () => {
  const r = await asUser(db, U.locacao, tx => q(tx, `update empresa set nome = 'x'`));
  expect(r.affectedRows).toBe(0);
  const a = await asUser(db, U.admin, tx => q(tx, `update empresa set nome = 'y'`));
  expect(a.affectedRows).toBe(1);
});

test('eventos: ninguém altera a auditoria', async () => {
  const r = await asUser(db, U.admin, tx => q(tx, `update eventos set texto = 'x'`));
  expect(r.affectedRows).toBe(0);
});

test('perfis: usuário não se promove a admin', async () => {
  const r = await asUser(db, U.locacao, tx => q(tx, `update perfis set admin = true where id = auth.uid()`));
  expect(r.affectedRows).toBe(0);
});

test('storage: buckets privados de fotos e equipamentos', async () => {
  const r = await db.query(`select id, public from storage.buckets order by id`);
  expect(r.rows).toEqual([{ id: 'equipamentos', public: false }, { id: 'fotos', public: false }]);
});

test('storage: anônimo não lê arquivos, perfil ativo lê', async () => {
  await db.query(`insert into storage.objects(bucket_id, name) values ('fotos', 'exp/1/a.jpg')`);
  const anon = await asUser(db, null, tx => q(tx, `select count(*)::int n from storage.objects`));
  expect(anon.rows[0].n).toBe(0);
  const loc = await asUser(db, U.locacao, tx => q(tx, `select count(*)::int n from storage.objects`));
  expect(loc.rows[0].n).toBe(1);
});

test('realtime: tabelas publicadas', async () => {
  const r = await db.query(`select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by tablename`);
  expect(r.rows.map(x => x.tablename)).toEqual(['arquivamentos', 'bo_frentes', 'bos', 'checklist_marcas', 'demanda_perdida', 'empresa', 'equipamentos', 'eventos', 'exp_itens', 'exp_linhas', 'expedicoes',
    'faltas_conhecidas', 'fotos', 'indisponiveis', 'kit_itens', 'kits_sem_vinculo', 'manutencoes', 'mensagens', 'orcamentos', 'pedido_apelidos', 'pedidos_compra', 'reserva_itens', 'reservas', 'retornos', 'tipos_equipamento', 'unidades']);
});
