// Campanha final — segurança do banco (RLS, grants, gatilhos, funções SECURITY DEFINER, Storage).
// Cada teste afirma o comportamento SEGURO: teste que falha = defeito encontrado.
// [Fn] = achado (esperado falhar hoje); [ok] = sonda que resistiu.
import { test, expect, beforeAll } from 'vitest';
import { newDb, asUser, mkUser, fails } from '../sql/harness.js';

let db; const U = {};
const q = (tx, sql, p) => tx.query(sql, p);
const E1 = '00000000-0000-0000-0000-0000000000e1';
const R1 = '00000000-0000-0000-0000-0000000000a1';
const R2 = '00000000-0000-0000-0000-0000000000a2';
const R3 = '00000000-0000-0000-0000-0000000000a3';
const EX1 = '00000000-0000-0000-0000-0000000000b1';
const EI1 = '00000000-0000-0000-0000-0000000000b2';
const L1 = '00000000-0000-0000-0000-0000000000b3';
const RT1 = '00000000-0000-0000-0000-0000000000b4';
const BO1 = '00000000-0000-0000-0000-0000000000c1';
const BO2 = '00000000-0000-0000-0000-0000000000c2';
const M1 = '00000000-0000-0000-0000-0000000000d1';
const F1 = '00000000-0000-0000-0000-0000000000d2';
const FT1 = '00000000-0000-0000-0000-0000000000f1';
const O1 = '00000000-0000-0000-0000-0000000000f2';

beforeAll(async () => {
  db = await newDb();
  for (const [k, setor, admin] of [['admin', 'Gestão', true], ['gestao', 'Gestão'], ['locacao', 'Locação'], ['expedicao', 'Expedição'],
    ['manutencao', 'Manutenção'], ['compras', 'Compras'], ['diretoria', 'Diretoria'], ['outro', 'Outro']]) {
    U[k] = await mkUser(db, { setor, admin: !!admin, login: k });
  }
  U.inativo = await mkUser(db, { setor: 'Expedição', ativo: false, login: 'inativo' });
  await db.query(`update perfis set must_change = true where id = $1`, [U.gestao]);
  // dados preparados como servidor (auth.uid() nulo: gatilhos não interferem)
  await db.query(`insert into equipamentos(id, nome, qtd) values ($1, 'Câmera', 2)`, [E1]);
  await db.query(`insert into unidades(id, equipamento_id) values ('NM1', $1)`, [E1]);
  await db.query(`insert into reservas(id, rm, job, carregamento, devolucao, status, criado_por) values ($1, '100', 'J1', '2026-12-10', '2026-12-12', 'RESERVADO', $2)`, [R1, U.locacao]);
  await db.query(`insert into reserva_itens(reserva_id, equipamento, equipamento_id, qtd) values ($1, 'Câmera', $2, 2)`, [R1, E1]);
  await db.query(`insert into expedicoes(id, reserva_id, rm, job, fase) values ($1, $2, '100', 'J1', 'EM_CAMPO')`, [EX1, R1]);
  await db.query(`insert into exp_itens(id, expedicao_id, equipamento, qtd, unidade_id) values ($1, $2, 'Câmera', 1, 'NM1')`, [EI1, EX1]);
  await db.query(`insert into exp_linhas(id, exp_item_id, idx, fase, status) values ($1, $2, 'm', 's', 'conf')`, [L1, EI1]);
  await db.query(`insert into retornos(id, expedicao_id, trouxe) values ($1, $2, 'cliente')`, [RT1, EX1]);
  await db.query(`insert into bos(id, codigo, equipamento, qtd, descricao) values ($1, 'BO-1', 'Câmera', 1, 'lente quebrada')`, [BO1]);
  await db.query(`insert into bos(id, codigo, equipamento, qtd, descricao, status, motivo_fechamento) values ($1, 'BO-2', 'Câmera', 1, 'original', 'Fechado', 'resolvido')`, [BO2]);
  await db.query(`insert into manutencoes(id, equipamento, qtd, bo_id, status) values ($1, 'Câmera', 1, $2, 'Em reparo')`, [M1, BO1]);
  await db.query(`insert into bo_frentes(id, bo_id, tipo, setor, manutencao_id, status) values ($1, $2, 'Manutenção', 'Manutenção', $3, 'Em andamento')`, [F1, BO1, M1]);
  await db.query(`insert into fotos(id, contexto, ref_id, tipo, caminho, por) values ($1, 'bo', 'BO-1', 'bo', 'bo/BO-1/prova.jpg', $2)`, [FT1, U.expedicao]);
  await db.query(`insert into orcamentos(id, numero, criado_por) values ($1, 9001, $2)`, [O1, U.locacao]);
  await db.query(`insert into storage.objects(bucket_id, name, owner_id) values ('fotos', 'bo/BO-1/prova.jpg', $1)`, [U.expedicao]);
  await db.query(`insert into mensagens(sistema, setor_destino, texto, chave_unica, ref_linha) values (true, 'Compras', 'alerta compras', 'po-1-2026-12-08|Compras', 'L-1')`);
  await db.query(`insert into mensagens(setor_origem, setor_destino, texto) values ('Diretoria', 'Financeiro', 'diretoria->financeiro')`);
  await db.query(`insert into empresa(nome) values ('Empresa')`);
  await db.query(`insert into eventos(texto) values ('evento')`);
  await db.query(`insert into arquivamentos(arquivo, rms) values ('a.json', '[]')`);
});

// ============================ ACHADOS ============================

// F1 — trava de estoque só existe dentro de aplicar_reservas; a tabela aceita escrita direta.
test('[F1] estoque: reserva + item inseridos direto na tabela (sem a RPC) não passam do estoque', async () => {
  await fails(asUser(db, U.locacao, async tx => {
    await q(tx, `insert into reservas(id, job, carregamento, devolucao, status) values ($1, 'J2', '2026-12-10', '2026-12-12', 'RESERVADO')`, [R2]);
    await q(tx, `insert into reserva_itens(reserva_id, equipamento, qtd) values ($1, 'Câmera', 5)`, [R2]);
  }));
});

test('[F1] estoque: aumentar a quantidade de um item direto na tabela não passa do estoque', async () => {
  await fails(asUser(db, U.locacao, tx => q(tx, `update reserva_itens set qtd = 50 where reserva_id = $1`, [R1])));
});

// F2 — registros de fotos (provas de BO/expedição) apagáveis/adulteráveis por qualquer ativo.
test('[F2] fotos: outro setor não apaga o registro da foto de prova enviada por outra pessoa', async () => {
  const r = await asUser(db, U.locacao, tx => q(tx, `delete from fotos where id = $1`, [FT1]));
  expect(r.affectedRows).toBe(0);
});

test('[F2] fotos: outro setor não troca o caminho da foto de outra pessoa', async () => {
  const r = await asUser(db, U.locacao, tx => q(tx, `update fotos set caminho = 'bo/BO-1/falsa.jpg' where id = $1`, [FT1]));
  expect(r.affectedRows).toBe(0);
});

// F3 — tabelas operacionais: qualquer ativo de qualquer setor apaga trabalho alheio em massa.
test('[F3] setor sem relação (Outro) não apaga reservas da Locação', async () => {
  const r = await asUser(db, U.outro, tx => q(tx, `delete from reservas`));
  expect(r.affectedRows).toBe(0);
});

test('[F3] setor sem relação (Outro) não apaga o catálogo (equipamento leva unidades e kit em cascata)', async () => {
  const r = await asUser(db, U.outro, tx => q(tx, `delete from equipamentos where id = $1`, [E1]));
  expect(r.affectedRows).toBe(0);
});

test('[F3] setor sem relação (Outro) não apaga orçamentos de outra pessoa', async () => {
  const r = await asUser(db, U.outro, tx => q(tx, `delete from orcamentos where id = $1`, [O1]));
  expect(r.affectedRows).toBe(0);
});

test('[F3] setor sem relação (Outro) não solta estoque concluindo/apagando manutenção nem aumentando a quantidade do equipamento', async () => {
  const r = await asUser(db, U.outro, async tx => [
    (await q(tx, `update equipamentos set qtd = 999 where id = $1`, [E1])).affectedRows,
    (await q(tx, `update manutencoes set status = 'Concluído' where id = $1`, [M1])).affectedRows,
  ]);
  expect(r).toEqual([0, 0]);
});

// F4 — escrita indireta (FK ON DELETE SET NULL) nas tabelas de expedição por quem não pode expedir.
test('[F4] Locação apagando a reserva não desliga a expedição em campo (expedicoes.reserva_id)', async () => {
  const r = await asUser(db, U.locacao, async tx => {
    try { await q(tx, `savepoint s`); await q(tx, `delete from reservas where id = $1`, [R1]); } catch { await q(tx, `rollback to savepoint s`); }
    return q(tx, `select reserva_id from expedicoes where id = $1`, [EX1]);
  });
  expect(r.rows[0].reserva_id).toBe(R1);
});

test('[F4] Locação apagando a unidade não apaga a identificação do item da expedição (exp_itens.unidade_id)', async () => {
  const r = await asUser(db, U.locacao, async tx => {
    try { await q(tx, `savepoint s`); await q(tx, `delete from unidades where id = 'NM1'`); } catch { await q(tx, `rollback to savepoint s`); }
    return q(tx, `select unidade_id from exp_itens where id = $1`, [EI1]);
  });
  expect(r.rows[0].unidade_id).toBe('NM1');
});

// F5 — apagar a manutenção desliga a frente do BO (gatilho da frente pulado por pg_trigger_depth() > 1).
test('[F5] Locação apagando a manutenção não desliga a frente de Manutenção do BO', async () => {
  const r = await asUser(db, U.locacao, async tx => {
    try { await q(tx, `savepoint s`); await q(tx, `delete from manutencoes where id = $1`, [M1]); } catch { await q(tx, `rollback to savepoint s`); }
    return q(tx, `select manutencao_id from bo_frentes where id = $1`, [F1]);
  });
  expect(r.rows[0].manutencao_id).toBe(M1);
});

// F6 — curinga do LIKE em setor_destino: aviso "do sistema" com chave de outro setor, invisível ao dono da chave.
test('[F6] chat: setor_destino com curinga (%) não reserva a chave de alerta de outro setor', async () => {
  await fails(asUser(db, U.locacao, tx => q(tx,
    `insert into mensagens(sistema, setor_destino, texto, chave_unica) values (true, '%', 'x', 'po-1-2026-12-09|Compras')`)));
});

test('[F6] chat: aviso do sistema só para setor existente', async () => {
  await fails(asUser(db, U.locacao, tx => q(tx,
    `insert into mensagens(sistema, setor_destino, texto) values (true, 'Ninguém', 'x')`)));
});

// F7 — qualquer setor forja "aviso do Sistema" para qualquer setor (aparece como autor 'Sistema').
test('[F7] chat: Locação não publica aviso como "Sistema" para a Diretoria', async () => {
  await fails(asUser(db, U.locacao, tx => q(tx,
    `insert into mensagens(sistema, setor_destino, texto) values (true, 'Diretoria', 'Pedido PO-1 aprovado: liberar cartão')`)));
});

// F8 — datas invertidas: a própria reserva não "cruza" o período e a trava aceita qualquer quantidade.
test('[F8] aplicar_reservas: reserva RESERVADO com datas invertidas não passa do estoque', async () => {
  const plano = { reservas: [{ id: R3, job: 'INV', carregamento: '2026-12-21', devolucao: '2026-12-20', status: 'RESERVADO' }],
    itens: [{ id: '00000000-0000-0000-0000-0000000000a4', reserva_id: R3, equipamento: 'Câmera', qtd: 9 }] };
  await fails(asUser(db, U.locacao, tx => q(tx, `select * from public.aplicar_reservas($1::jsonb)`, [JSON.stringify(plano)])));
});

// F9 — funções SECURITY DEFINER sem checar perfil ativo.
test('[F9] fora_de_uso e frente_status não respondem a perfil inativo', async () => {
  const r = await asUser(db, U.inativo, async tx => [
    (await q(tx, `select public.fora_de_uso('Câmera') n`)).rows[0].n,
    (await q(tx, `select public.frente_status(row($1::uuid, $2::uuid, 'Manutenção', null, 'Manutenção', null, 'Aberta', null, $3::uuid, null, '{}', now(), null, now())::bo_frentes) s`, [F1, BO1, M1])).rows[0].s,
  ]);
  expect(r).toEqual([0, null]);
});

// F10 — BO fechado: frentes ficam congeladas, mas o BO em si é reescrito por qualquer setor.
test('[F10] BO fechado: outro setor não reescreve descrição, código nem resolução', async () => {
  const r = await asUser(db, U.locacao, tx => q(tx,
    `update bos set descricao = 'nada aconteceu', codigo = 'BO-2x', resolucao = '{"x":1}' where id = $1`, [BO2]).then(x => x.affectedRows, () => 0));
  expect(r).toBe(0);
});

// F11 — "revoke ... from anon" não tira o EXECUTE herdado de PUBLIC nas funções auxiliares.
test('[F11] anônimo não executa as funções SECURITY DEFINER auxiliares (ativo, meu_setor, sou_admin, sou_gestao, pode_expedir, meu_nome)', async () => {
  const r = await db.query(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and p.prorettype <> 'trigger'::regtype and has_function_privilege('anon', p.oid, 'execute') order by 1`);
  expect(r.rows.map(x => x.proname)).toEqual([]);
});

// ============================ SONDAS QUE RESISTIRAM ============================

test('[ok] RLS ligado em todas as tabelas de public', async () => {
  const r = await db.query(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
  expect(r.rows).toEqual([]);
});

test('[ok] anônimo não lê nenhuma tabela de public', async () => {
  const tabs = (await db.query(`select tablename from pg_tables where schemaname = 'public'`)).rows.map(x => x.tablename);
  const lidos = await asUser(db, null, async tx => {
    const o = {};
    for (const t of tabs) { try { await q(tx, 'savepoint s'); o[t] = (await q(tx, `select count(*)::int n from public.${t}`)).rows[0].n; } catch { await q(tx, 'rollback to savepoint s'); o[t] = 0; } }
    return o;
  });
  expect(Object.values(lidos).every(n => n === 0)).toBe(true);
});

test('[ok] anônimo não executa as RPCs (meu_perfil, pessoas_ativas, apagar_avisos, aplicar_reservas, salvar_kit, fora_de_uso, senha_trocada)', async () => {
  for (const sql of [`select * from public.meu_perfil()`, `select * from public.pessoas_ativas()`, `select public.apagar_avisos('L-1')`,
    `select * from public.aplicar_reservas('{}'::jsonb)`, `select public.salvar_kit('${E1}', '[]'::jsonb)`, `select public.fora_de_uso('Câmera')`, `select public.senha_trocada()`]) {
    await fails(asUser(db, null, tx => q(tx, sql)));
  }
});

test('[ok] anônimo não envia arquivo ao Storage', async () => {
  await fails(asUser(db, null, tx => q(tx, `insert into storage.objects(bucket_id, name) values ('fotos', 'x.jpg')`)));
});

test('[ok] perfis: ninguém se promove nem muda de setor, cria ou apaga perfil, nem filtra por admin', async () => {
  const r = await asUser(db, U.locacao, async tx => [
    (await q(tx, `update perfis set setor = 'Gestão', admin = true, ativo = true where id = auth.uid()`)).affectedRows,
    (await q(tx, `delete from perfis where id <> auth.uid()`)).affectedRows,
  ]);
  expect(r).toEqual([0, 0]);
  await fails(asUser(db, U.locacao, tx => q(tx, `insert into perfis(id, login, nome, setor, admin) values ($1, 'novo', 'x', 'Gestão', true)`, [U.outro])));
  await fails(asUser(db, U.locacao, tx => q(tx, `select id from perfis where admin`)));
  const g = await asUser(db, U.gestao, tx => q(tx, `update perfis set admin = true where id = auth.uid()`));
  expect(g.affectedRows).toBe(0);
});

test('[ok] meu_perfil devolve só o próprio; senha_trocada não mexe nos outros', async () => {
  const r = await asUser(db, U.locacao, async tx => {
    const eu = await q(tx, `select id from public.meu_perfil()`);
    await q(tx, `select public.senha_trocada()`);
    await tx.exec('reset role');
    const outro = await q(tx, `select must_change from perfis where id = $1`, [U.gestao]);
    return [eu.rows.map(x => x.id), outro.rows[0].must_change];
  });
  expect(r).toEqual([[U.locacao], true]);
});

test('[ok] pessoas_ativas vazio para perfil inativo', async () => {
  const r = await asUser(db, U.inativo, tx => q(tx, `select * from public.pessoas_ativas()`));
  expect(r.rows).toEqual([]);
});

test('[ok] chat: setor alheio não lê conversa nem aviso de outro setor; inativo não lê nada', async () => {
  const ler = uid => asUser(db, uid, tx => q(tx, `select texto from mensagens`)).then(r => r.rows.map(x => x.texto));
  expect(await ler(U.locacao)).not.toContain('alerta compras');
  expect(await ler(U.locacao)).not.toContain('diretoria->financeiro');
  expect(await ler(U.compras)).toContain('alerta compras');
  expect(await ler(U.inativo)).toEqual([]);
});

test('[ok] chat: só admin apaga mensagem; apagar_avisos recusa Locação e Expedição inativa', async () => {
  const r = await asUser(db, U.gestao, tx => q(tx, `delete from mensagens`));
  expect(r.affectedRows).toBe(0);
  await fails(asUser(db, U.locacao, tx => q(tx, `select public.apagar_avisos('L-1')`)));
  await fails(asUser(db, U.inativo, tx => q(tx, `select public.apagar_avisos('L-1')`)));
});

test('[ok] expedição: Locação/Compras não alteram nem apagam expedição, itens, linhas e retornos', async () => {
  // 0015: Locação só mexe em extra, item novo e marca de retirada; o resto o gatilho recusa
  await fails(asUser(db, U.locacao, tx => q(tx, `update expedicoes set job = 'x' where id = $1`, [EX1])));
  await fails(asUser(db, U.locacao, tx => q(tx, `update exp_itens set qtd = 9 where id = $1`, [EI1])));
  await fails(asUser(db, U.locacao, tx => q(tx, `delete from exp_itens`)));   // item já conferido: só a marca de retirada
  for (const uid of [U.locacao, U.compras]) {
    const r = await asUser(db, uid, async tx => [
      uid == U.locacao ? 0 : (await q(tx, `update expedicoes set job = 'x' where id = $1`, [EX1])).affectedRows,
      uid == U.locacao ? 0 : (await q(tx, `update exp_itens set qtd = 9 where id = $1`, [EI1])).affectedRows,
      (await q(tx, `update exp_linhas set status = 'canc' where id = $1`, [L1])).affectedRows,
      (await q(tx, `update retornos set trouxe = 'x' where id = $1`, [RT1])).affectedRows,
      (await q(tx, `delete from exp_linhas`)).affectedRows, (await q(tx, `delete from retornos`)).affectedRows,
      uid == U.locacao ? 0 : (await q(tx, `delete from exp_itens`)).affectedRows, (await q(tx, `delete from expedicoes`)).affectedRows,
    ]);
    expect(r).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  }
});

test('[ok] frentes: setor alheio não altera; setor responsável não apaga nem cancela', async () => {
  expect((await asUser(db, U.locacao, tx => q(tx, `update bo_frentes set status = 'Concluída' where id = $1`, [F1]))).affectedRows).toBe(0);
  expect((await asUser(db, U.manutencao, tx => q(tx, `delete from bo_frentes where id = $1`, [F1]))).affectedRows).toBe(0);
  await fails(asUser(db, U.manutencao, tx => q(tx, `update bo_frentes set status = 'Cancelada' where id = $1`, [F1])));
  await fails(asUser(db, U.manutencao, tx => q(tx, `update bo_frentes set setor = 'Locação' where id = $1`, [F1])));
});

test('[ok] BO: outro setor não libera, fecha, nem marca lembrete', async () => {
  await fails(asUser(db, U.manutencao, tx => q(tx, `update bos set liberado_em = now() where id = $1`, [BO1])));
  await fails(asUser(db, U.manutencao, tx => q(tx, `update bos set status = 'Fechado', motivo_fechamento = 'x' where id = $1`, [BO1])));
  await fails(asUser(db, U.manutencao, tx => q(tx, `update bos set lembrete = true where id = $1`, [BO1])));
  await fails(asUser(db, U.locacao, tx => q(tx, `insert into bos(codigo, equipamento, liberado_em) values ('BO-L', 'Câmera', now())`)));
});

test('[ok] auditoria, arquivamentos, empresa, kits: sem escrita indevida', async () => {
  expect((await asUser(db, U.admin, tx => q(tx, `delete from eventos`))).affectedRows).toBe(0);
  expect((await asUser(db, U.locacao, tx => q(tx, `select count(*)::int n from arquivamentos`))).rows[0].n).toBe(0);
  await fails(asUser(db, U.gestao, tx => q(tx, `insert into arquivamentos(arquivo, rms) values ('b', '[]')`)));
  expect((await asUser(db, U.gestao, tx => q(tx, `update empresa set nome = 'x'`))).affectedRows).toBe(0);
  await fails(asUser(db, U.admin, tx => q(tx, `insert into empresa(id, nome) values (1, 'x') on conflict (id) do update set nome = 'x'`)));
  expect((await asUser(db, U.admin, tx => q(tx, `delete from arquivamentos`))).affectedRows).toBe(0);
});

test('[ok] storage: dono não apaga (só Gestão); inativo não envia; outro bucket bloqueado', async () => {
  expect((await asUser(db, U.expedicao, tx => q(tx, `delete from storage.objects`))).affectedRows).toBe(0);
  await fails(asUser(db, U.inativo, tx => q(tx, `insert into storage.objects(bucket_id, name) values ('fotos', 'y.jpg')`)));
  await db.query(`insert into storage.buckets(id, name) values ('outro', 'outro') on conflict do nothing`);
  await fails(asUser(db, U.locacao, tx => q(tx, `insert into storage.objects(bucket_id, name) values ('outro', 'y.jpg')`)));
});

test('[ok] compras: Locação não aprova nem libera cartão; não apaga pedido', async () => {
  await db.query(`insert into pedidos_compra(codigo, equipamento, peca, etapa) values ('PO-C', 'Câmera', 'lente', 'Aguardando aprovação') on conflict do nothing`);
  await fails(asUser(db, U.locacao, tx => q(tx, `update pedidos_compra set etapa = 'Aprovado' where codigo = 'PO-C'`)));
  expect((await asUser(db, U.locacao, tx => q(tx, `delete from pedidos_compra where codigo = 'PO-C'`))).affectedRows).toBe(0);
});

test('[ok] aplicar_reservas pela RPC recusa passar do estoque', async () => {
  const plano = { reservas: [{ id: R2, job: 'J2', carregamento: '2026-12-11', devolucao: '2026-12-11', status: 'RESERVADO' }],
    itens: [{ id: '00000000-0000-0000-0000-0000000000a5', reserva_id: R2, equipamento: 'Câmera', qtd: 1 }] };
  const m = await fails(asUser(db, U.locacao, tx => q(tx, `select * from public.aplicar_reservas($1::jsonb)`, [JSON.stringify(plano)])));
  expect(m).toMatch(/estoque/);
});
