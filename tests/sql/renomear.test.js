// renomear_equipamento: troca o nome em todas as tabelas, numa transação só.
import { test, expect, beforeAll } from 'vitest';
import { newDb, asUser, commitAs, mkUser, fails } from './harness.js';

const q = (tx, sql, p) => tx.query(sql, p);
const OLD = 'SKYPANEL X 21';
const ACC = 'ADAPTADOR X';
// tabela, coluna, linhas semeadas com o nome
const ONDE = [
  ['reserva_itens', 'equipamento'], ['exp_itens', 'equipamento'], ['bos', 'equipamento'],
  ['faltas_conhecidas', 'equipamento'], ['faltas_conhecidas', 'peca'],
  ['manutencoes', 'equipamento'], ['indisponiveis', 'equipamento'],
  ['pedidos_compra', 'equipamento'], ['pedidos_compra', 'peca'],
  ['demanda_perdida', 'equipamento'], ['eventos', 'equipamento'],
];

let db, U, eid, acc;

async function conta(tx, nome) {
  const r = {};
  for (const [t, c] of ONDE) r[`${t}.${c}`] = (await q(tx, `select count(*)::int n from ${t} where ${c} = $1`, [nome])).rows[0].n;
  return r;
}

beforeAll(async () => {
  db = await newDb();
  U = {
    estoque: await mkUser(db, { setor: 'Estoque', login: 'estoque' }),
    locacao: await mkUser(db, { setor: 'Locação', login: 'locacao' }),
    gestao: await mkUser(db, { setor: 'Gestão', login: 'gestao' }),
  };
  const ids = async (n, nome) => (await db.query(`insert into equipamentos(nome, tipo, qtd) values ($1,$2,5) returning id`, [nome, n])).rows[0].id;
  eid = await ids('Painel', OLD);
  acc = await ids('Acessório', ACC);
  await db.query(`insert into kit_itens(equipamento_id, peca, qtd, ordem) values ($1, $2, 1, 1)`, [eid, ACC]);
  const rid = (await db.query(`insert into reservas(job, status) values ('J', 'RESERVADO') returning id`)).rows[0].id;
  const xid = (await db.query(`insert into expedicoes(codigo, job) values ('EXP-1', 'J') returning id`)).rows[0].id;
  await db.query(`insert into reserva_itens(reserva_id, equipamento, qtd) values ($1, $2, 1)`, [rid, OLD]);
  await db.query(`insert into exp_itens(expedicao_id, equipamento, qtd) values ($1, $2, 1)`, [xid, OLD]);
  await db.query(`insert into bos(codigo, equipamento) values ('BO-1', $1)`, [OLD]);
  await db.query(`insert into bos(codigo, equipamento, status) values ('BO-2', $1, 'Fechado')`, [OLD]);
  await db.query(`insert into faltas_conhecidas(equipamento, idx, peca) values ($1, '1', $1)`, [OLD]);
  await db.query(`insert into manutencoes(equipamento) values ($1)`, [OLD]);
  await db.query(`insert into indisponiveis(equipamento) values ($1)`, [OLD]);
  await db.query(`insert into pedidos_compra(codigo, equipamento, peca) values ('PO-1', $1, $1)`, [OLD]);
  await db.query(`insert into demanda_perdida(equipamento) values ($1)`, [OLD]);
  await db.query(`insert into eventos(texto, equipamento) values ('x', $1)`, [OLD]);
});

test('estoque renomeia e todas as referências acompanham', async () => {
  const antes = await asUser(db, U.estoque, tx => conta(tx, OLD));
  const r = await asUser(db, U.estoque, async tx => {
    const nome = (await q(tx, `select renomear_equipamento($1, 'SKYPANEL NOVO') n`, [eid])).rows[0].n;
    return { nome, velho: await conta(tx, OLD), novo: await conta(tx, 'SKYPANEL NOVO') };
  });
  expect(r.nome).toBe('SKYPANEL NOVO');
  for (const k of Object.keys(antes)) {
    expect(antes[k], k).toBeGreaterThan(0);
    expect(r.velho[k], k).toBe(0);
    // eventos ganha também o evento da própria troca
    expect(r.novo[k], k).toBe(k === 'eventos.equipamento' ? antes[k] + 1 : antes[k]);
  }
});

test('acessório renomeado muda kit_itens.peca de outros kits', async () => {
  const r = await asUser(db, U.estoque, async tx => {
    await q(tx, `select renomear_equipamento($1, 'ADAPTADOR NOVO')`, [acc]);
    return q(tx, `select peca from kit_itens where equipamento_id = $1`, [eid]);
  });
  expect(r.rows.map(x => x.peca)).toEqual(['ADAPTADOR NOVO']);
});

test('renomear com BO fechado funciona para Estoque', async () => {
  const r = await asUser(db, U.estoque, async tx => {
    await q(tx, `select renomear_equipamento($1, 'SKYPANEL NOVO')`, [eid]);
    return q(tx, `select codigo, status from bos where equipamento = 'SKYPANEL NOVO' order by codigo`);
  });
  expect(r.rows).toEqual([{ codigo: 'BO-1', status: 'Aberto' }, { codigo: 'BO-2', status: 'Fechado' }]);
});

test('o BO fechado continua protegido fora da troca de nome', async () => {
  await fails(asUser(db, U.estoque, tx => q(tx, `update bos set descricao = 'x' where codigo = 'BO-2'`)));
});

test('normaliza espaços', async () => {
  const r = await asUser(db, U.gestao, tx => q(tx, `select renomear_equipamento($1, '  SKYPANEL   NOVO ') n`, [eid]));
  expect(r.rows[0].n).toBe('SKYPANEL NOVO');
});

test('nome de outro equipamento (maiúsculas diferentes) é recusado e nada muda', async () => {
  const antes = await asUser(db, U.estoque, tx => conta(tx, OLD));
  const r = await asUser(db, U.estoque, async tx => {
    let erro;
    try { await q(tx, `select renomear_equipamento($1, ' adaptador  x ')`, [eid]); } catch (e) { erro = e; }
    return erro;
  });
  expect(r.code).toBe('23505');
  // a transação do pedido falhou inteira: nova leitura vê tudo como estava
  const depois = await asUser(db, U.estoque, async tx => ({
    c: await conta(tx, OLD),
    nome: (await q(tx, `select nome from equipamentos where id = $1`, [eid])).rows[0].nome,
  }));
  expect(depois.c).toEqual(antes);
  expect(depois.nome).toBe(OLD);
});

test('Locação não renomeia', async () => {
  const e = await asUser(db, U.locacao, async tx => {
    try { await q(tx, `select renomear_equipamento($1, 'OUTRO')`, [eid]); } catch (x) { return x; }
  });
  expect(e.code).toBe('42501');
});

test('nome vazio', async () => {
  const e = await asUser(db, U.estoque, async tx => {
    try { await q(tx, `select renomear_equipamento($1, '   ')`, [eid]); } catch (x) { return x; }
  });
  expect(e.code).toBe('23514');
});

test('equipamento que não existe', async () => {
  const e = await asUser(db, U.estoque, async tx => {
    try { await q(tx, `select renomear_equipamento(gen_random_uuid(), 'X')`); } catch (x) { return x; }
  });
  expect(e.code).toBe('P0002');
});

test("deixa um evento 'Nome alterado de X para Y' no histórico geral do equipamento", async () => {
  const r = await asUser(db, U.estoque, async tx => {
    await q(tx, `select renomear_equipamento($1, 'SKYPANEL NOVO')`, [eid]);
    return q(tx, `select tipo, texto from eventos where equipamento = 'SKYPANEL NOVO' and texto like 'Nome alterado%'`);
  });
  // 'geral' é o tipo que o app lê como histórico do equipamento (montarCache)
  expect(r.rows).toEqual([{ tipo: 'geral', texto: `Nome alterado de ${OLD} para SKYPANEL NOVO` }]);
});

test('renomear renova a versão das reservas com o item: plano feito antes da troca vira conflito', async () => {
  const e2 = (await db.query(`insert into equipamentos(nome, tipo, qtd) values ('LUZ CONFLITO', 'Focal', 5) returning id`)).rows[0].id;
  const r = (await db.query(`insert into reservas(job, status, carregamento, devolucao) values ('JC', 'RESERVADO', '2027-01-10', '2027-01-12') returning id, atualizado_em`)).rows[0];
  await db.query(`insert into reserva_itens(reserva_id, equipamento, qtd) values ($1, 'LUZ CONFLITO', 1)`, [r.id]);
  await db.query(`select pg_sleep(0.01)`);
  await commitAs(db, U.estoque, tx => q(tx, `select renomear_equipamento($1, 'LUZ CONFLITO NOVA')`, [e2]));
  const depois = (await db.query(`select atualizado_em from reservas where id = $1`, [r.id])).rows[0].atualizado_em;
  expect(depois.getTime()).not.toBe(r.atualizado_em.getTime());
  // outro aparelho, com a reserva aberta desde antes da troca, salva com a versão velha e o nome velho
  const plano = { reservas: [{ id: r.id, base: r.atualizado_em.toISOString(), job: 'JC', status: 'RESERVADO', carregamento: '2027-01-10', devolucao: '2027-01-12' }],
    itens: [], apagar_itens: [], apagar_reservas: [], bases: {} };
  const e = await asUser(db, U.locacao, async tx => {
    try { await q(tx, `select * from aplicar_reservas($1::jsonb)`, [JSON.stringify(plano)]); } catch (x) { return x; }
  });
  expect(e && e.message).toBe('conflito');
});

test('a marca de troca de nome sozinha não abre o BO fechado', async () => {
  await fails(asUser(db, U.estoque, async tx => {
    await q(tx, `select set_config('naymovie.renomeando', '1', true)`);
    await q(tx, `update bos set descricao = 'x' where codigo = 'BO-2'`);
  }));
  // nem deixa mudar outra coisa junto com o nome
  await fails(asUser(db, U.estoque, async tx => {
    await q(tx, `select set_config('naymovie.renomeando', '1', true)`);
    await q(tx, `update bos set equipamento = 'OUTRO', qtd = 3 where codigo = 'BO-1'`);
  }));
});

test('a marca de troca de nome não vale para quem não cadastra', async () => {
  await fails(asUser(db, U.locacao, async tx => {
    await q(tx, `select set_config('naymovie.renomeando', '1', true)`);
    await q(tx, `update bos set equipamento = 'OUTRO' where codigo = 'BO-1'`);
  }));
});

test('ficha técnica liga/desliga: só quem cadastra muda extra.ft', async () => {
  const ft = (uid, v) => asUser(db, uid, tx => q(tx, `update equipamentos set extra = extra || jsonb_build_object('ft', $2::boolean) where id = $1 returning extra->>'ft' ft`, [eid, v]));
  const m = await fails(ft(U.locacao, false));
  expect(m).toMatch(/Gestão ou o Estoque/);
  expect((await ft(U.estoque, false)).rows).toEqual([{ ft: 'false' }]);
  // outras chaves de extra seguem livres para a operação
  const r = await asUser(db, U.locacao, tx => q(tx, `update equipamentos set extra = extra || '{"obs":"x"}' where id = $1 returning extra->>'obs' o`, [eid]));
  expect(r.rows).toEqual([{ o: 'x' }]);
});

test('a migration roda duas vezes sem erro', async () => {
  const { readFileSync } = await import('node:fs');
  await db.exec(readFileSync('supabase/migrations/0013_renomear.sql', 'utf8'));
});
