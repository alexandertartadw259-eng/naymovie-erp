// Triagem de BO: parecer, frentes, liberação e fechamento (0010_triagem_bo.sql).
import { test, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { newDb, asUser, commitAs, mkUser, fails } from './harness.js';

let db, ges, mnt, cmp, loc, cmp2;
const q = (tx, sql, p) => tx.query(sql, p);
const um = async (p) => (await p).rows[0];
let n = 0;

beforeAll(async () => {
  db = await newDb();
  ges = await mkUser(db, { setor: 'Gestão', login: 'ges' });
  mnt = await mkUser(db, { setor: 'Manutenção', login: 'mnt' });
  cmp = await mkUser(db, { setor: 'Compras', login: 'cmp' });
  cmp2 = await mkUser(db, { setor: 'Compras', login: 'cmp2', ativo: false });
  loc = await mkUser(db, { setor: 'Locação', login: 'loc' });
});

async function novoBO(extra = {}) {
  const codigo = 'BO-T' + (++n);
  return (await um(commitAs(db, loc, tx => q(tx, `insert into bos(codigo, equipamento, qtd, descricao, lembrete) values ($1, 'Cam', 1, 'quebrou', $2) returning id, codigo`, [codigo, !!extra.lembrete]))));
}
async function novaFrente(bo, campos = {}) {
  const f = { tipo: 'Garantia', setor: 'Compras', titulo: null, pessoa: null, manutencao_id: null, pedido_id: null, ...campos };
  return (await um(commitAs(db, ges, tx => q(tx,
    `insert into bo_frentes(bo_id, tipo, setor, titulo, pessoa, manutencao_id, pedido_id) values ($1,$2,$3,$4,$5,$6,$7) returning *`,
    [bo, f.tipo, f.setor, f.titulo, f.pessoa, f.manutencao_id, f.pedido_id]))));
}
async function novaManut(bo, eq = 'Cam') {
  return (await um(commitAs(db, ges, tx => q(tx, `insert into manutencoes(equipamento, qtd, bo_id, status) values ($1, 1, $2, 'Entrada') returning id`, [eq, bo])))).id;
}
async function novoPedido(eq = 'Cam') {
  return (await um(commitAs(db, ges, tx => q(tx, `insert into pedidos_compra(codigo, equipamento, peca, qtd) values ($1, $2, 'lâmpada', 1) returning id`, ['PO-T' + (++n), eq])))).id;
}
const sit = async id => (await um(db.query(`select public.frente_status(f) s from bo_frentes f where id = $1`, [id]))).s;
const fechar = (uid, id, motivo = null) => commitAs(db, uid, tx => q(tx, `update bos set status = 'Fechado', motivo_fechamento = $2 where id = $1 returning *`, [id, motivo]));

test('bo novo nasce Aberto e aceita parecer só da Gestão', async () => {
  const b = await novoBO();
  expect((await um(db.query('select status from bos where id = $1', [b.id]))).status).toBe('Aberto');
  await fails(asUser(db, loc, tx => q(tx, `update bos set parecer = 'x' where id = $1`, [b.id])));
  const r = await asUser(db, ges, tx => q(tx, `update bos set parecer = 'analisar garantia' where id = $1 returning parecer`, [b.id]));
  expect(r.rows[0].parecer).toBe('analisar garantia');
  const d = await asUser(db, loc, tx => q(tx, `update bos set descricao = 'quebrou a alça' where id = $1 returning descricao`, [b.id]));
  expect(d.rows[0].descricao).toBe('quebrou a alça');
});

test('status antigo do BO não é mais aceito', async () => {
  const b = await novoBO();
  await fails(commitAs(db, ges, tx => q(tx, `update bos set status = 'Reparado' where id = $1`, [b.id])));
});

test('frente só a Gestão cria e cancela', async () => {
  const b = await novoBO();
  await fails(asUser(db, cmp, tx => q(tx, `insert into bo_frentes(bo_id, tipo, setor) values ($1, 'Garantia', 'Compras')`, [b.id])));
  const f = await novaFrente(b.id);
  expect(f.status).toBe('Aberta');
  expect(f.criado_por).toBe(ges);
  await fails(asUser(db, cmp, tx => q(tx, `update bo_frentes set status = 'Cancelada' where id = $1`, [f.id])));
  const r = await asUser(db, ges, tx => q(tx, `update bo_frentes set status = 'Cancelada' where id = $1 returning status`, [f.id]));
  expect(r.rows[0].status).toBe('Cancelada');
});

test('setor responsável muda só a situação', async () => {
  const b = await novoBO();
  const f = await novaFrente(b.id);
  const r = await asUser(db, cmp, tx => q(tx, `update bo_frentes set status = 'Em andamento' where id = $1 returning status`, [f.id]));
  expect(r.rows[0].status).toBe('Em andamento');
  await fails(asUser(db, cmp, tx => q(tx, `update bo_frentes set setor = 'Estoque' where id = $1`, [f.id])));
  await fails(asUser(db, cmp, tx => q(tx, `update bo_frentes set valor = 10 where id = $1`, [f.id])));
  const m = await asUser(db, mnt, tx => q(tx, `update bo_frentes set status = 'Concluída' where id = $1 returning id`, [f.id]));
  expect(m.rows.length).toBe(0);
});

test('Outra exige título', async () => {
  const b = await novoBO();
  await fails(novaFrente(b.id, { tipo: 'Outra', setor: 'Gestão' }));
  const f = await novaFrente(b.id, { tipo: 'Outra', setor: 'Gestão', titulo: 'ligar para o cliente' });
  expect(f.titulo).toBe('ligar para o cliente');
});

test('pessoa precisa ser ativa e do setor', async () => {
  const b = await novoBO();
  await fails(novaFrente(b.id, { pessoa: mnt }));
  await fails(novaFrente(b.id, { pessoa: cmp2 }));
  const f = await novaFrente(b.id, { pessoa: cmp });
  expect(f.pessoa).toBe(cmp);
});

test('frente_status segue manutenção e pedido', async () => {
  const b = await novoBO();
  const mid = await novaManut(b.id);
  const fm = await novaFrente(b.id, { tipo: 'Manutenção', setor: 'Manutenção', manutencao_id: mid });
  expect(await sit(fm.id)).toBe('Aberta');
  await db.query(`update manutencoes set status = 'Em reparo' where id = $1`, [mid]);
  expect(await sit(fm.id)).toBe('Em andamento');
  await db.query(`update manutencoes set status = 'Concluído' where id = $1`, [mid]);
  expect(await sit(fm.id)).toBe('Concluída');

  const pid = await novoPedido();
  const fp = await novaFrente(b.id, { tipo: 'Compras', setor: 'Compras', pedido_id: pid });
  expect(await sit(fp.id)).toBe('Aberta');
  await db.query(`update pedidos_compra set etapa = 'Em análise' where id = $1`, [pid]);
  expect(await sit(fp.id)).toBe('Em andamento');
  await db.query(`update pedidos_compra set etapa = 'Recusado' where id = $1`, [pid]);
  expect(await sit(fp.id)).toBe('Pedido recusado');
  await db.query(`update pedidos_compra set etapa = 'Recebido' where id = $1`, [pid]);
  expect(await sit(fp.id)).toBe('Concluída');

  await db.query(`update manutencoes set status = 'Em reparo' where id = $1`, [mid]);
  await commitAs(db, ges, tx => q(tx, `update bo_frentes set status = 'Cancelada' where id = $1`, [fm.id]));
  expect(await sit(fm.id)).toBe('Cancelada');
});

test('manutenção e pedido ligados precisam ser do mesmo BO e equipamento', async () => {
  const b = await novoBO(), outro = await novoBO();
  await fails(novaFrente(b.id, { tipo: 'Manutenção', setor: 'Manutenção', manutencao_id: await novaManut(outro.id) }));
  await fails(novaFrente(b.id, { tipo: 'Compras', setor: 'Compras', pedido_id: await novoPedido('Outro') }));
});

test('fechar BO', async () => {
  const b = await novoBO();
  const f = await novaFrente(b.id);
  await fails(fechar(ges, b.id));
  await commitAs(db, cmp, tx => q(tx, `update bo_frentes set status = 'Concluída' where id = $1`, [f.id]));
  await fails(fechar(loc, b.id));
  const r = (await fechar(ges, b.id)).rows[0];
  expect(r.status).toBe('Fechado');
  expect(r.fechado_por).toBe(ges);
  expect(r.fechado_em).toBeTruthy();
  expect(r.liberado_em).toBeTruthy();

  const b2 = await novoBO();
  const pid = await novoPedido();
  await novaFrente(b2.id, { tipo: 'Compras', setor: 'Compras', pedido_id: pid });
  await db.query(`update pedidos_compra set etapa = 'Recusado' where id = $1`, [pid]);
  expect(await fails(fechar(ges, b2.id))).toMatch(/frentes em aberto/);

  const b3 = await novoBO();
  expect(await fails(fechar(ges, b3.id))).toMatch(/motivo/);
  await fails(fechar(ges, b3.id, '   '));
  expect((await fechar(ges, b3.id, 'item apareceu no estoque')).rows[0].status).toBe('Fechado');
});

test('reabrir só a Gestão, e limpa o fechamento', async () => {
  const b = await novoBO();
  await fechar(ges, b.id, 'engano');
  await fails(commitAs(db, loc, tx => q(tx, `update bos set status = 'Aberto' where id = $1`, [b.id])));
  const r = await asUser(db, ges, tx => q(tx, `update bos set status = 'Aberto', motivo_fechamento = null where id = $1 returning *`, [b.id]));
  expect(r.rows[0].fechado_em).toBeNull();
  expect(r.rows[0].fechado_por).toBeNull();
});

test('liberar', async () => {
  const b = await novoBO();
  await fails(asUser(db, loc, tx => q(tx, `update bos set liberado_em = now() where id = $1`, [b.id])));
  const r = await asUser(db, ges, tx => q(tx, `update bos set liberado_em = now() where id = $1 returning *`, [b.id]));
  expect(r.rows[0].liberado_por).toBe(ges);
  await commitAs(db, ges, tx => q(tx, `update bos set liberado_em = now() where id = $1`, [b.id]));
  const x = await asUser(db, ges, tx => q(tx, `update bos set liberado_por = $2 where id = $1 returning liberado_por`, [b.id, loc]));
  expect(x.rows[0].liberado_por).toBe(ges);
  await fails(commitAs(db, loc, tx => q(tx, `insert into bos(codigo, equipamento, status) values ('BO-F', 'Cam', 'Fechado')`)));
});

test('frente de BO fechado não muda', async () => {
  const b = await novoBO();
  const f = await novaFrente(b.id);
  await commitAs(db, ges, tx => q(tx, `update bo_frentes set status = 'Concluída' where id = $1`, [f.id]));
  await fechar(ges, b.id);
  await fails(asUser(db, ges, tx => q(tx, `update bo_frentes set status = 'Aberta' where id = $1`, [f.id])));
  await fails(novaFrente(b.id));
});

test('atualizar manutenção não toca frente nem BO', async () => {
  const b = await novoBO();
  const mid = await novaManut(b.id);
  const f = await novaFrente(b.id, { tipo: 'Manutenção', setor: 'Manutenção', manutencao_id: mid });
  const antes = await um(db.query(`select f.atualizado_em fa, b.atualizado_em ba from bo_frentes f join bos b on b.id = f.bo_id where f.id = $1`, [f.id]));
  await commitAs(db, mnt, tx => q(tx, `update manutencoes set status = 'Concluído' where id = $1`, [mid]));
  const depois = await um(db.query(`select f.atualizado_em fa, b.atualizado_em ba from bo_frentes f join bos b on b.id = f.bo_id where f.id = $1`, [f.id]));
  expect(depois).toEqual(antes);
});

test('pessoas_ativas lista só perfis ativos', async () => {
  const r = await asUser(db, loc, tx => q(tx, `select id, nome, setor from public.pessoas_ativas()`));
  const ids = r.rows.map(x => x.id);
  expect(ids).toContain(cmp);
  expect(ids).not.toContain(cmp2);
});

test('fotos aceitam anexo de frente e bucket aceita PDF de 5 MB', async () => {
  const b = await um(db.query(`select file_size_limit, allowed_mime_types from storage.buckets where id = 'fotos'`));
  expect(Number(b.file_size_limit)).toBe(5242880);
  expect(b.allowed_mime_types).toContain('application/pdf');
  const r = await asUser(db, cmp, tx => q(tx, `insert into fotos(contexto, ref_id, tipo, caminho) values ('bf', 'x', 'bf', 'bf/x/a.pdf') returning contexto`));
  expect(r.rows[0].contexto).toBe('bf');
});

test('bo_frentes no tempo real', async () => {
  const r = await db.query(`select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'bo_frentes'`);
  expect(r.rows.length).toBe(1);
});

test('migração roda duas vezes', async () => {
  await db.exec(readFileSync('supabase/migrations/0010_triagem_bo.sql', 'utf8'));
});

test('BO liberado: outro setor edita a descrição reenviando liberado_em em milissegundos', async () => {
  const b = await novoBO();
  await commitAs(db, ges, tx => q(tx, `update bos set liberado_em = now() where id = $1`, [b.id]));
  const lib = (await um(db.query(`select liberado_em, to_char(liberado_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') ms from bos where id = $1`, [b.id])));
  await db.query(`update bos set liberado_em = date_trunc('second', liberado_em) + interval '123456 microseconds' where id = $1`, [b.id]);
  const antes = (await um(db.query(`select liberado_em, to_char(liberado_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') ms from bos where id = $1`, [b.id])));
  const r = await asUser(db, loc, tx => q(tx, `update bos set descricao = 'nova', liberado_em = $2 where id = $1 returning liberado_em, liberado_por`, [b.id, antes.ms]));
  expect(r.rows[0].liberado_em).toEqual(antes.liberado_em);
  expect(r.rows[0].liberado_por).toBe(ges);
  expect(lib).toBeTruthy();
});

// ---------- correções da revisão final ----------
test('só a Gestão apaga um BO (as frentes iriam junto)', async () => {
  const b = await novoBO();
  await novaFrente(b.id);
  const r = await asUser(db, cmp, tx => q(tx, `delete from bos where id = $1 returning id`, [b.id]));
  expect(r.rows.length).toBe(0);
  const g = await asUser(db, ges, tx => q(tx, `delete from bos where id = $1 returning id`, [b.id]));
  expect(g.rows.length).toBe(1);
});

test('outro setor não solta o equipamento mudando lembrete, quantidade ou equipamento', async () => {
  const b = await novoBO();
  await fails(asUser(db, loc, tx => q(tx, `update bos set lembrete = true where id = $1`, [b.id])));
  await fails(asUser(db, loc, tx => q(tx, `update bos set qtd = 2 where id = $1`, [b.id])));
  await fails(asUser(db, loc, tx => q(tx, `update bos set equipamento = 'Outro' where id = $1`, [b.id])));
  const r = await asUser(db, ges, tx => q(tx, `update bos set qtd = 2 where id = $1 returning qtd`, [b.id]));
  expect(r.rows[0].qtd).toBe(2);
});

test('cancelar a manutenção de uma frente cancelada (ou de BO fechado) não é barrado', async () => {
  const b = await novoBO();
  const mid = await novaManut(b.id);
  const f = await novaFrente(b.id, { tipo: 'Manutenção', setor: 'Manutenção', manutencao_id: mid });
  await commitAs(db, ges, tx => q(tx, `update bo_frentes set status = 'Cancelada' where id = $1`, [f.id]));
  const r = await asUser(db, mnt, tx => q(tx, `delete from manutencoes where id = $1 returning id`, [mid]));
  expect(r.rows.length).toBe(1);

  const b2 = await novoBO();
  const pid = await novoPedido();
  const f2 = await novaFrente(b2.id, { tipo: 'Compras', setor: 'Compras', pedido_id: pid });
  await commitAs(db, ges, tx => q(tx, `update bo_frentes set status = 'Cancelada' where id = $1`, [f2.id]));
  await fechar(ges, b2.id, 'pedido não era necessário');
  const g = await asUser(db, ges, tx => q(tx, `delete from pedidos_compra where id = $1 returning id`, [pid]));
  expect(g.rows.length).toBe(1);
});

test('pessoa desativada depois não trava a frente', async () => {
  const b = await novoBO();
  const tmp = await mkUser(db, { setor: 'Compras', login: 'tmp' });
  const f = await novaFrente(b.id, { pessoa: tmp });
  await db.query(`update perfis set ativo = false where id = $1`, [tmp]);
  const r = await asUser(db, cmp, tx => q(tx, `update bo_frentes set status = 'Concluída' where id = $1 returning status`, [f.id]));
  expect(r.rows[0].status).toBe('Concluída');
  await fails(asUser(db, ges, tx => q(tx, `update bo_frentes set pessoa = $2 where id = $1`, [f.id, cmp2])));
});

test('Gestão redistribui setor e pessoa da frente', async () => {
  const b = await novoBO();
  const f = await novaFrente(b.id);
  const r = await asUser(db, ges, tx => q(tx, `update bo_frentes set setor = 'Manutenção', pessoa = $2 where id = $1 returning setor, pessoa`, [f.id, mnt]));
  expect(r.rows[0]).toEqual({ setor: 'Manutenção', pessoa: mnt });
});

test('setor responsável não reabre frente cancelada', async () => {
  const b = await novoBO();
  const f = await novaFrente(b.id);
  await commitAs(db, ges, tx => q(tx, `update bo_frentes set status = 'Cancelada' where id = $1`, [f.id]));
  await fails(asUser(db, cmp, tx => q(tx, `update bo_frentes set status = 'Aberta' where id = $1`, [f.id])));
});

test('código do BO só com letras, números, hífen e sublinhado', async () => {
  await fails(commitAs(db, loc, tx => q(tx, `insert into bos(codigo, equipamento) values ($1, 'Cam')`, ["BO-x');alert(1);//"])));
  await commitAs(db, loc, tx => q(tx, `insert into bos(codigo, equipamento) values ('BO-mxdq32qefk', 'Cam')`));
});
