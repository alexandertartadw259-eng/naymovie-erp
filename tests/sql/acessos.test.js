// 0018: registro de acessos e liberação de acesso remoto (trava de rede).
import { test, expect, beforeAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import { newDb, asUser, mkUser, fails } from './harness.js';

let db, U;
const SES = randomUUID();

// como asUser, com o IP do cabeçalho e a sessão do token
const como = (uid, fn, { ip = null, sessao = SES } = {}) => db.transaction(async tx => {
  await tx.exec('set local role authenticated');
  await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: 'authenticated', session_id: sessao })]);
  await tx.query(`select set_config('request.headers', $1, true)`, [ip ? JSON.stringify({ 'x-forwarded-for': ip + ', 10.0.0.1' }) : '']);
  const r = await fn(tx);
  await tx.rollback();
  return r;
});
const servidor = (fn) => db.transaction(async tx => {
  await tx.exec('set local role service_role');
  await tx.query(`select set_config('request.jwt.claims', '{"role":"service_role"}', true)`);
  const r = await fn(tx);
  return r;
});
const linhas = async p => (await p).rows;
const um = async p => (await p).rows[0];
const modo = m => db.query(`update config_acesso set modo = $1 where id = 1`, [m]);

beforeAll(async () => {
  db = await newDb();
  U = {
    admin: await mkUser(db, { setor: 'Gestão', admin: true, login: 'admin' }),
    gestao: await mkUser(db, { setor: 'Gestão', login: 'gestao' }),
    diretoria: await mkUser(db, { setor: 'Diretoria', login: 'diretoria' }),
    locacao: await mkUser(db, { setor: 'Locação', login: 'locacao' }),
    estoque: await mkUser(db, { setor: 'Estoque', login: 'estoque' }),
  };
  await db.query(`insert into redes_empresa(faixa, descricao) values ('203.0.113.10/32', 'Escritório')`);
  await db.query(`insert into equipamentos(nome, qtd) values ('Eq acessos', 3)`);
});

test('pode rodar de novo sem erro', async () => {
  const { readFileSync } = await import('node:fs');
  await db.exec(readFileSync('supabase/migrations/0018_acessos.sql', 'utf8'));
  expect((await um(db.query('select modo, pulso_min from config_acesso'))).modo).toBe('registrar');
});

test('só registrando (padrão): quem está fora da rede continua lendo e gravando', async () => {
  const r = await como(U.locacao, tx => tx.query(`select count(*)::int n from equipamentos`), { ip: '198.51.100.7' });
  expect(r.rows[0].n).toBeGreaterThan(0);
  const s = await como(U.locacao, tx => um(tx.query('select * from minha_situacao_acesso()')), { ip: '198.51.100.7' });
  expect(s).toMatchObject({ liberado: true, modo: 'registrar', regra: 'fora', ip: '198.51.100.7' });
});

test('bloqueio ligado: fora da rede não vê nada; na rede, com liberação ou admin, vê', async () => {
  await modo('bloquear');
  try {
    const n = async (uid, ip) => (await como(uid, tx => um(tx.query('select count(*)::int n from equipamentos')), { ip })).n;
    expect(await n(U.locacao, '198.51.100.7')).toBe(0);
    expect(await n(U.locacao, '203.0.113.10')).toBeGreaterThan(0);
    expect(await n(U.admin, '198.51.100.7')).toBeGreaterThan(0);                 // D3
    expect(await fails(como(U.locacao, tx => tx.query(`insert into equipamentos(nome, qtd) values ('X fora', 1)`), { ip: '198.51.100.7' }))).toMatch(/row-level security/);
    // a pessoa barrada ainda sabe a própria situação
    const s = await como(U.locacao, tx => um(tx.query('select * from minha_situacao_acesso()')), { ip: '198.51.100.7' });
    expect(s).toMatchObject({ liberado: false, regra: 'fora' });
    // liberação permanente para a equipe de campo
    await db.query(`insert into liberacoes_remotas(user_id, ate, motivo, criado_por) values ($1, null, 'equipe de set', $2)`, [U.estoque, U.gestao]);
    expect(await n(U.estoque, '198.51.100.7')).toBeGreaterThan(0);
    // sem IP na requisição (tempo real): vale o sinal de vida da sessão dentro da rede
    await db.query(`insert into sessoes_rede(sessao_id, user_id, ip, dentro_rede) values ($1, $2, '203.0.113.10', true)`, [SES, U.locacao]);
    expect(await n(U.locacao, null)).toBeGreaterThan(0);
    expect(await n(U.locacao, '198.51.100.7')).toBeGreaterThan(0);
    await db.query('delete from sessoes_rede');
    // Gestão fora da rede não libera ninguém
    expect(await fails(como(U.gestao, tx => tx.query(`select liberar_remoto($1, null, 'teste fora')`, [U.locacao]), { ip: '198.51.100.7' }))).toMatch(/Só a Gestão/);
  } finally {
    await modo('registrar');
    await db.query('delete from liberacoes_remotas');
  }
});

test('Gestão e Diretoria liberam; ninguém libera a si mesmo (só o admin); o chat da Gestão é avisado', async () => {
  await db.query('delete from liberacoes_remotas');
  expect(await fails(como(U.locacao, tx => tx.query(`select liberar_remoto($1, null, 'motivo x')`, [U.estoque])))).toMatch(/Só a Gestão/);
  expect(await fails(como(U.gestao, tx => tx.query(`select liberar_remoto($1, null, 'motivo x')`, [U.gestao])))).toMatch(/outra pessoa/);
  expect(await fails(como(U.gestao, tx => tx.query(`select liberar_remoto($1, null, '  ')`, [U.locacao])))).toMatch(/motivo/);
  expect(await fails(como(U.gestao, tx => tx.query(`select liberar_remoto($1, now() - interval '1 hour', 'motivo x')`, [U.locacao])))).toMatch(/futuro/);
  const r = await como(U.diretoria, async tx => {
    await tx.query(`select liberar_remoto($1, now() + interval '2 hours', 'Reunião fora')`, [U.locacao]);
    await tx.query(`select liberar_remoto($1, null, 'Equipe de set')`, [U.locacao]);    // substitui a anterior
    return {
      libs: (await tx.query('select * from liberacoes_ativas()')).rows,
      msg: await tx.exec('reset role').then(async () => (await tx.query(`select texto from mensagens where setor_destino = 'Gestão' and sistema order by em`)).rows),
      log: (await tx.query(`select evento, detalhe from historico_acessos() where evento = 'liberou'`)).rows,
    };
  });
  expect(r.libs).toHaveLength(1);
  expect(r.libs[0]).toMatchObject({ ate: null, motivo: 'Equipe de set', por_nome: 'Teste Diretoria' });
  expect(r.msg.at(-1).texto).toMatch(/liberou o acesso remoto de Teste Locação .* permanente/);
  expect(r.log).toHaveLength(2);
  const adm = await como(U.admin, tx => tx.query(`select liberar_remoto($1, null, 'admin pode')`, [U.admin]));
  expect(adm.rows).toHaveLength(1);
});

test('encerrar grava "revogou"; quem não é da Gestão/Diretoria não encerra', async () => {
  const id = (await um(db.query(`insert into liberacoes_remotas(user_id, ate, motivo, criado_por) values ($1, null, 'teste', $2) returning id`, [U.locacao, U.gestao]))).id;
  await como(U.locacao, tx => tx.query('select revogar_remoto($1)', [id])).catch(() => {});
  expect((await um(db.query('select revogada_em from liberacoes_remotas where id = $1', [id]))).revogada_em).toBeNull();
  const r = await como(U.gestao, async tx => {
    await tx.query('select revogar_remoto($1)', [id]);
    return (await tx.query(`select evento from acessos where evento = 'revogou'`)).rows;
  });
  expect(r).toHaveLength(1);
  await db.query('delete from liberacoes_remotas');
});

test('D6: Gestão/Diretoria veem todos os acessos; cada um vê só os seus; ninguém grava pelo app', async () => {
  await db.query(`insert into acessos(user_id, login, nome, setor, evento, ip, dentro_rede, regra) values
    ($1, 'locacao', 'Teste Locação', 'Locação', 'entrou', '203.0.113.10', true, 'rede'),
    ($2, 'estoque', 'Teste Estoque', 'Estoque', 'entrou', '198.51.100.23', false, 'fora'),
    (null, 'fulano', null, null, 'falhou', '198.51.100.7', false, 'fora')`, [U.locacao, U.estoque]);
  const todos = await como(U.diretoria, tx => linhas(tx.query(`select * from historico_acessos()`)));
  expect(todos.length).toBeGreaterThanOrEqual(3);
  const meus = await como(U.locacao, tx => linhas(tx.query(`select * from historico_acessos()`)));
  expect(meus.every(a => a.user_id === U.locacao)).toBe(true);
  const direto = await como(U.locacao, tx => linhas(tx.query(`select * from acessos`)));
  expect(direto.every(a => a.user_id === U.locacao)).toBe(true);
  expect(await fails(como(U.gestao, tx => tx.query(`insert into acessos(evento) values ('entrou')`)))).toMatch(/permission denied/);
  expect(await fails(como(U.gestao, tx => tx.query(`delete from acessos`)))).toMatch(/permission denied/);
  // filtros
  const falhas = await como(U.gestao, tx => linhas(tx.query(`select * from historico_acessos(null, null, 'falhas')`)));
  expect(falhas.map(a => a.evento)).toEqual(['falhou']);
  const fora = await como(U.gestao, tx => linhas(tx.query(`select * from historico_acessos(null, null, 'fora')`)));
  expect(fora.map(a => a.login).sort()).toEqual(['estoque', 'fulano']);
  const ip = await como(U.gestao, tx => linhas(tx.query(`select * from historico_acessos('198.51.100.23')`)));
  expect(ip.map(a => a.login)).toEqual(['estoque']);
  const so = await como(U.gestao, tx => linhas(tx.query(`select * from historico_acessos(null, null, 'tudo', 50, true)`)));
  expect(so).toEqual([]);
});

test('trava e rede: só o admin; ligar pede a rede cadastrada', async () => {
  expect(await fails(como(U.gestao, tx => tx.query('select definir_trava(true)')))).toMatch(/administrador/);
  expect(await fails(como(U.gestao, tx => tx.query(`select cadastrar_rede('198.51.100.1')`)))).toMatch(/administrador/);
  const r = await como(U.admin, async tx => {
    const f = (await tx.query(`select cadastrar_rede('198.51.100.1', 'Filial')::text f`)).rows[0].f;
    const m = (await tx.query('select definir_trava(true) m')).rows[0].m;
    const c = (await tx.query('select modo from config_acesso')).rows[0].modo;
    return { f, m, c };
  });
  expect(r).toEqual({ f: '198.51.100.1/32', m: 'bloquear', c: 'bloquear' });
  expect(await fails(como(U.admin, tx => tx.query(`select cadastrar_rede('10.0.0.0/8')`)))).toMatch(/grande demais/);
});

test('funções do servidor: o app não chama; a Edge Function sim', async () => {
  expect(await fails(como(U.admin, tx => tx.query(`select * from acesso_situacao($1, '198.51.100.7')`, [U.locacao])))).toMatch(/permission denied|Só o servidor/);
  expect(await fails(asUser(db, null, tx => tx.query('select limpar_acessos()')))).toMatch(/permission denied|Só o servidor/);
  const s = await servidor(tx => um(tx.query(`select * from acesso_situacao($1, '198.51.100.7')`, [U.locacao])));
  expect(s).toMatchObject({ modo: 'registrar', regra: 'fora', liberado: true, dentro_rede: false });
  const v6 = await servidor(tx => um(tx.query(`select cadastrar_rede_ip('2001:db8:1234:56ab::1', 'Escritório v6', $1)::text f`, [U.admin])));
  expect(v6.f).toBe('2001:db8:1234:5600::/56');
  const s6 = await servidor(tx => um(tx.query(`select * from acesso_situacao($1, '2001:db8:1234:5600::99')`, [U.locacao])));
  expect(s6).toMatchObject({ regra: 'rede', dentro_rede: true });
});

test('limpeza: apaga o que passou de 12 meses e fecha sessões paradas', async () => {
  await db.query(`insert into acessos(login, evento, em) values ('velho', 'entrou', now() - interval '13 months')`);
  await db.query(`insert into sessoes_rede(sessao_id, user_id, dentro_rede, visto_em) values ($1, $2, true, now() - interval '3 hours')`, [randomUUID(), U.locacao]);
  await servidor(tx => tx.query('select limpar_acessos()'));
  expect((await um(db.query(`select count(*)::int n from acessos where login = 'velho'`))).n).toBe(0);
  expect((await um(db.query(`select count(*)::int n from sessoes_rede`))).n).toBe(0);
  expect((await um(db.query(`select count(*)::int n from acessos where evento = 'sessao_parou'`))).n).toBe(1);
});
