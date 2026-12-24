// Campanha final: concorrência, rede e retentativas com o store de verdade contra o banco de verdade
// (PGlite + migrations + RLS + gatilhos). Cada pessoa tem o seu store, como cada navegador.
// Os testes afirmam o comportamento CORRETO: teste falhando = defeito.
import { describe, test, expect, beforeAll, afterEach } from 'vitest';
import { newDb, mkUser } from '../sql/harness.js';
import { criarPgCliente } from '../fixtures/pg-supabase.js';
import { criarStore, CONFLITO } from '../../app/src/store/index.js';
import { criarChat } from '../../app/src/store/chat.js';
import { criarFotos } from '../../app/src/store/fotos.js';

const TODAS = ['equipamentos', 'kit_itens', 'kits_sem_vinculo', 'unidades', 'reservas', 'reserva_itens', 'manutencoes', 'indisponiveis',
  'orcamentos', 'empresa', 'eventos', 'demanda_perdida', 'pedidos_compra',
  'expedicoes', 'exp_itens', 'exp_linhas', 'retornos', 'bos', 'bo_frentes', 'faltas_conhecidas', 'arquivamentos', 'checklist_marcas'];
const ERRO_REDE = { code: '', message: 'TypeError: Failed to fetch' };

// Envolve o cliente: regras decidem, por chamada, se a rede cai ANTES (nada chega ao servidor)
// ou DEPOIS (o servidor gravou, mas a resposta se perdeu).
function comFalhas(client) {
  const regras = [];
  const decidir = info => { for (const r of regras) { const d = r(info); if (d) return d; } return null; };
  function from(tabela) {
    const real = client.from(tabela), ops = [];
    const w = new Proxy({}, {
      get(_, k) {
        if (k === 'then') {
          return (ok, ko) => {
            const op = (ops.find(o => ['insert', 'update', 'delete'].includes(o[0])) || ['select'])[0];
            const d = decidir({ tabela, op, ops });
            if (d === 'antes') return Promise.resolve({ data: null, error: ERRO_REDE }).then(ok, ko);
            return real.then(r => (d === 'depois' ? { data: null, error: ERRO_REDE } : r)).then(ok, ko);
          };
        }
        return (...a) => { ops.push([k, a]); real[k](...a); return w; };
      },
    });
    return w;
  }
  async function rpc(nome, args) {
    const d = decidir({ rpc: nome, args });
    if (d === 'antes') return { data: null, error: ERRO_REDE };
    const r = await client.rpc(nome, args);
    return d === 'depois' ? { data: null, error: ERRO_REDE } : r;
  }
  return { ...client, from, rpc, regras };
}
// regra que vale uma vez só
const umaVez = (pred, modo) => { let usada = false; return info => { if (!usada && pred(info)) { usada = true; return modo; } return null; }; };

let db, ges, dir, exp1, exp2, mnt, cmp, loc1, loc2;
const abertos = [];
afterEach(() => { while (abertos.length) abertos.pop().parar(); });

async function entrar(uid, o = {}) {
  const client = comFalhas(criarPgCliente(db, uid)), avisos = [];
  const store = criarStore({ client, aviso: m => avisos.push(m), esperaMs: o.esperaMs ?? 5, retryMs: 600000 });
  abertos.push(store);
  const C = await store.carregar();
  const p = { client, store, S: C.S, EQ: C.DATA.eq, avisos };
  p.enviar = async () => { store.salvar(p.S, p.EQ); return store.descarregar(); };
  // como aplicarCache: troca no lugar (o store guarda a referência de S/EQ)
  p.usar = C2 => { Object.assign(p.S, C2.S); p.EQ.splice(0, p.EQ.length, ...C2.DATA.eq); };
  p.recarregar = async () => p.usar(await store.atualizar(TODAS));
  return p;
}
const linha = async (sql, par) => (await db.query(sql, par)).rows[0];
const qtd = async (sql, par) => (await linha(sql, par)).n;
let seq = 0;
const cod = p => p + '-' + Date.now().toString(36) + (++seq);

async function novaManut(eq = 'CAM A', ocorrido = 'teste') {
  return (await linha(`insert into manutencoes(equipamento, qtd, status, ocorrido) values ($1, 1, 'Entrada', $2) returning id`, [eq, ocorrido])).id;
}
async function novoPedido(eq = 'CAM A') {
  return (await linha(`insert into pedidos_compra(codigo, equipamento, peca, qtd) values ($1, $2, 'lâmpada', 1) returning id`, [cod('PO'), eq])).id;
}
async function novoBO(eq = 'CAM A', rm = null) {
  return linha(`insert into bos(codigo, equipamento, qtd, descricao, rm) values ($1, $2, 1, 'quebrou', $3) returning id, codigo`, [cod('BO'), eq, rm]);
}
async function novaFrente(bo, campos = {}) {
  const f = { tipo: 'Garantia', setor: 'Manutenção', titulo: null, status: 'Aberta', ...campos };
  return (await linha(`insert into bo_frentes(bo_id, tipo, setor, titulo, status) values ($1,$2,$3,$4,$5) returning id`, [bo, f.tipo, f.setor, f.titulo, f.status])).id;
}
async function novaExp(fase = 'SEPARACAO', itens = 2) {
  const codigo = cod('EX');
  const x = await linha(`insert into expedicoes(codigo, rm, job, fase) values ($1, $2, 'Job campanha', $3) returning id`, [codigo, String(7000 + seq), fase]);
  const ids = [];
  for (let i = 0; i < itens; i++) ids.push((await linha(`insert into exp_itens(expedicao_id, codigo, equipamento, qtd, ordem) values ($1, $2, 'CAM A', 2, $3) returning id`, [x.id, String(i + 1), i])).id);
  return { id: x.id, codigo, itens: ids };
}
const mtDe = (p, id) => p.S.mt.find(m => m._id === id);
const poDe = (p, id) => p.S.po.find(m => m._id === id);
const boDe = (p, id) => p.S.bo.find(b => b._id === id);
const exDe = (p, id) => p.S.ex.find(x => x._id === id);

beforeAll(async () => {
  db = await newDb();
  await db.query(`insert into equipamentos(nome, patrimonio, tipo, qtd, modo) values
    ('CAM A', '1', 'Câmera', 50, 'q'), ('ULTIMA', '2', 'Luz', 1, 'q'), ('DUPLA', '3', 'Luz', 2, 'q'), ('PAR', '4', 'Luz', 2, 'q')`);
  ges = await mkUser(db, { setor: 'Gestão', admin: true, login: 'ges' });
  dir = await mkUser(db, { setor: 'Diretoria', login: 'dir' });   // baixar/cancelar antes da saída é só Gestão/Diretoria (0017)
  exp1 = await mkUser(db, { setor: 'Expedição', login: 'exp1' });
  exp2 = await mkUser(db, { setor: 'Expedição', login: 'exp2' });
  mnt = await mkUser(db, { setor: 'Manutenção', login: 'mnt' });
  cmp = await mkUser(db, { setor: 'Compras', login: 'cmp' });
  loc1 = await mkUser(db, { setor: 'Locação', login: 'loc1' });
  loc2 = await mkUser(db, { setor: 'Locação', login: 'loc2' });
}, 240000);

// ======================================================================================
describe('edição simultânea da mesma linha versionada (as duas ordens)', () => {
  test('manutenção: quem grava depois recebe conflito e o trabalho do primeiro fica', async () => {
    for (const ordem of [[ges, mnt], [mnt, ges]]) {
      const id = await novaManut();
      const a = await entrar(ordem[0]), b = await entrar(ordem[1]);
      mtDe(a, id).obs = 'obs de A';
      expect(await a.enviar()).toEqual([]);
      mtDe(b, id).qty = 3;
      await b.enviar();
      expect(b.avisos).toContain(CONFLITO);
      const r = await linha('select ocorrido, qtd from manutencoes where id = $1', [id]);
      expect(r).toEqual({ ocorrido: 'obs de A', qtd: 1 });
      a.store.parar(); b.store.parar();
    }
  });

  test('pedido de compra: Compras muda a etapa e a Gestão a urgência ao mesmo tempo', async () => {
    for (const ordem of ['compras-primeiro', 'gestao-primeiro']) {
      const id = await novoPedido();
      const c = await entrar(cmp), g = await entrar(ges);
      const passoC = async () => { poDe(c, id).st = 'Em análise'; return c.enviar(); };
      const passoG = async () => { poDe(g, id).urg = 'Urgente'; return g.enviar(); };
      if (ordem === 'compras-primeiro') { await passoC(); await passoG(); } else { await passoG(); await passoC(); }
      const segundo = ordem === 'compras-primeiro' ? g : c;
      expect(segundo.avisos).toContain(CONFLITO);
      const r = await linha('select etapa, urgencia from pedidos_compra where id = $1', [id]);
      expect(r).toEqual(ordem === 'compras-primeiro' ? { etapa: 'Em análise', urgencia: 'Normal' } : { etapa: 'Solicitado', urgencia: 'Urgente' });
    }
  });

  test('BO: Gestão escreve parecer enquanto a Expedição corrige a descrição', async () => {
    for (const ordem of [[ges, exp1], [exp1, ges]]) {
      const bo = await novoBO();
      const a = await entrar(ordem[0]), b = await entrar(ordem[1]);
      const muda = (p, uid) => { if (uid === ges) boDe(p, bo.id).parecer = 'parecer G'; else boDe(p, bo.id).desc = 'descrição E'; };
      muda(a, ordem[0]); expect(await a.enviar()).toEqual([]);
      muda(b, ordem[1]); await b.enviar();
      expect(b.avisos).toContain(CONFLITO);
      const r = await linha('select parecer, descricao from bos where id = $1', [bo.id]);
      expect(r).toEqual(ordem[0] === ges ? { parecer: 'parecer G', descricao: 'quebrou' } : { parecer: null, descricao: 'descrição E' });
    }
  });

  test('frente: Gestão muda o valor enquanto a Manutenção põe em andamento', async () => {
    for (const ordem of [[ges, mnt], [mnt, ges]]) {
      const bo = await novoBO();
      const fid = await novaFrente(bo.id);
      const a = await entrar(ordem[0]), b = await entrar(ordem[1]);
      const fr = p => boDe(p, bo.id).fr.find(f => f._id === fid);
      const muda = (p, uid) => { if (uid === ges) fr(p).valor = 150; else fr(p).st = 'Em andamento'; };
      muda(a, ordem[0]); expect(await a.enviar()).toEqual([]);
      muda(b, ordem[1]); await b.enviar();
      expect(b.avisos).toContain(CONFLITO);
      const r = await linha('select status, valor::float8 v from bo_frentes where id = $1', [fid]);
      expect(r).toEqual(ordem[0] === ges ? { status: 'Aberta', v: 150 } : { status: 'Em andamento', v: null });
    }
  });

  test('expedição: duas pessoas avançam a fase / mudam o cliente ao mesmo tempo', async () => {
    for (const ordem of [[exp1, exp2], [exp2, exp1]]) {
      const x = await novaExp();
      const a = await entrar(ordem[0]), b = await entrar(ordem[1]);
      exDe(a, x.id).phase = 'CONFERINDO_SAIDA'; expect(await a.enviar()).toEqual([]);
      exDe(b, x.id).cli = 'Cliente B'; await b.enviar();
      expect(b.avisos).toContain(CONFLITO);
      expect(await linha('select fase, cliente from expedicoes where id = $1', [x.id])).toEqual({ fase: 'CONFERINDO_SAIDA', cliente: null });
    }
  });

  test('reserva: dois vendedores mudam a mesma reserva (job x datas)', async () => {
    const s = await entrar(loc1);
    s.S.res.push({ s: 'PRÉ-RESERVA', rm: '', job: 'Job R', v: 'Ana', eq: 'CAM A', q: 1, c: '2027-03-01', d: '2027-03-03', o: 'PRÓPRIO' });
    expect(await s.enviar()).toEqual([]);
    const rid = s.S.res.at(-1)._rid;
    const a = await entrar(loc1), b = await entrar(loc2);
    a.S.res.find(r => r._rid === rid).job = 'Job R2'; expect(await a.enviar()).toEqual([]);
    b.S.res.find(r => r._rid === rid).d = '2027-03-05'; await b.enviar();
    expect(b.avisos).toContain(CONFLITO);
    expect(await linha('select job, devolucao::text d from reservas where id = $1', [rid])).toEqual({ job: 'Job R2', d: '2027-03-03' });
  });
});

// ======================================================================================
describe('reservas: o último equipamento', () => {
  test('dois vendedores reservam a última unidade ao mesmo tempo: só um ganha, o outro recebe o aviso de estoque e nada fica pela metade', async () => {
    const a = await entrar(loc1), b = await entrar(loc2);
    a.S.res.push({ s: 'RESERVADO', rm: '9101', job: 'Job A', v: 'Ana', eq: 'ULTIMA', q: 1, c: '2027-04-10', d: '2027-04-12', o: 'PRÓPRIO' });
    a.S.res.push({ s: 'RESERVADO', rm: '9101', job: 'Job A', v: 'Ana', eq: 'CAM A', q: 1, c: '2027-04-10', d: '2027-04-12', o: 'PRÓPRIO' });
    b.S.res.push({ s: 'RESERVADO', rm: '9102', job: 'Job B', v: 'Bia', eq: 'ULTIMA', q: 1, c: '2027-04-11', d: '2027-04-13', o: 'PRÓPRIO' });
    b.S.res.push({ s: 'RESERVADO', rm: '9102', job: 'Job B', v: 'Bia', eq: 'CAM A', q: 2, c: '2027-04-11', d: '2027-04-13', o: 'PRÓPRIO' });
    const [ra, rb] = await Promise.all([a.enviar(), b.enviar()]);
    const tipos = [...ra, ...rb].map(r => r.tipo);
    expect(tipos).toEqual(['estoque']);
    const perdedor = ra.length ? a : b;
    expect(perdedor.avisos).toEqual(['Só há 0 de ULTIMA no período']);
    expect(await qtd(`select count(*)::int n from reserva_itens i join reservas r on r.id = i.reserva_id where i.equipamento = 'ULTIMA' and r.status = 'RESERVADO' and r.carregamento between '2027-04-01' and '2027-04-30'`)).toBe(1);
    const rmPerdeu = ra.length ? '9101' : '9102';
    expect(await qtd(`select count(*)::int n from reservas where rm = $1`, [rmPerdeu])).toBe(0);
  });

  test('estoque não conta duas vezes a mesma RM: unidade que voltou com BO (RM ainda ALUGADO) não bloqueia a outra unidade livre', async () => {
    // DUPLA tem 2. A RM 8001 levou 1 (ALUGADO até 10/02); na conferência de retorno essa mesma unidade virou BO aberto.
    // Fisicamente: 1 unidade parada no BO, 1 livre. Uma reserva nova de 1 a partir de 10/02 deve passar.
    const r = await linha(`insert into reservas(rm, job, status, carregamento, devolucao) values ('8001', 'Job 8001', 'ALUGADO', '2027-02-01', '2027-02-10') returning id`);
    await db.query(`insert into reserva_itens(reserva_id, equipamento, qtd) values ($1, 'DUPLA', 1)`, [r.id]);
    await novoBO('DUPLA', '8001');
    const s = await entrar(loc1);
    s.S.res.push({ s: 'RESERVADO', rm: '8002', job: 'Job 8002', v: 'Ana', eq: 'DUPLA', q: 1, c: '2027-02-10', d: '2027-02-12', o: 'PRÓPRIO' });
    const rec = await s.enviar();
    expect({ recusas: rec.map(x => x.tipo), avisos: s.avisos }).toEqual({ recusas: [], avisos: [] });
  });
});

// ======================================================================================
describe('expedição: duas pessoas conferindo a mesma RM', () => {
  test('linhas diferentes da mesma RM: as duas conferências ficam, sem aviso', async () => {
    const x = await novaExp('CONFERINDO_SAIDA');
    const a = await entrar(exp1), b = await entrar(ges);
    exDe(a, x.id).items[0].cf = { p: { st: 'conf' } };
    exDe(b, x.id).items[1].cf = { p: { st: 'qtd', q0: 2, q: 1, m: 'faltou' } };
    await Promise.all([a.enviar(), b.enviar()]);
    expect([...a.avisos, ...b.avisos]).toEqual([]);
    const rows = (await db.query(`select l.status from exp_linhas l join exp_itens i on i.id = l.exp_item_id where i.expedicao_id = $1 order by i.ordem`, [x.id])).rows;
    expect(rows.map(r => r.status)).toEqual(['conf', 'qtd']);
  });

  test('mesma linha já conferida, mudada pelas duas: quem grava por último não apaga em silêncio a decisão do outro', async () => {
    const x = await novaExp('CONFERINDO_SAIDA');
    const s = await entrar(exp1);
    exDe(s, x.id).items[0].cf = { p: { st: 'conf' } };
    expect(await s.enviar()).toEqual([]);
    const a = await entrar(ges), b = await entrar(dir);
    exDe(a, x.id).items[0].cf.p = { st: 'qtd', q0: 2, q: 1, m: 'faltou 1' };
    expect(await a.enviar()).toEqual([]);
    exDe(b, x.id).items[0].cf.p = { st: 'canc', m: 'cliente desistiu' };
    await b.enviar();
    // correto: B é avisado (conflito) e a decisão de A continua no banco
    const st = (await linha(`select l.status from exp_linhas l where l.exp_item_id = $1 and l.idx = 'm' and l.fase = 'p'`, [x.itens[0]])).status;
    expect({ avisosB: b.avisos, noBanco: st }).toEqual({ avisosB: [CONFLITO], noBanco: 'qtd' });
  });

  test('mesmo item, campos diferentes (obs de saída x estado de saída): nenhum dos dois some', async () => {
    const x = await novaExp('CONFERINDO_SAIDA');
    const a = await entrar(exp1), b = await entrar(exp2);
    exDe(a, x.id).items[0].os_o = 'arranhado na lateral';
    expect(await a.enviar()).toEqual([]);
    exDe(b, x.id).items[0].es = 'Bom';
    await b.enviar();
    const r = await linha('select obs_saida, estado_saida from exp_itens where id = $1', [x.itens[0]]);
    // correto: ou as duas mudanças ficam, ou B é avisado do conflito (sem apagar a obs de A em silêncio)
    if (!b.avisos.includes(CONFLITO)) expect({ ...r, avisosB: b.avisos }).toEqual({ obs_saida: 'arranhado na lateral', estado_saida: 'Bom', avisosB: [] });
    else expect(r.obs_saida).toBe('arranhado na lateral');
  });

  test('mesma linha nova conferida pelos dois + outra linha só de B no mesmo envio: a outra linha de B não se perde', async () => {
    const x = await novaExp('CONFERINDO_SAIDA');
    const a = await entrar(exp1), b = await entrar(exp2);
    exDe(a, x.id).items[0].cf = { p: { st: 'conf' } };
    expect(await a.enviar()).toEqual([]);
    exDe(b, x.id).items[0].cf = { p: { st: 'conf' } };
    exDe(b, x.id).items[1].cf = { p: { st: 'conf' } };
    const rec = await b.enviar();
    await b.recarregar();                                  // como o aplicar() depois da recusa
    const n = await qtd(`select count(*)::int n from exp_linhas where exp_item_id = $1`, [x.itens[1]]);
    expect({ linhaSoDeB: n, naTelaDeB: !!exDe(b, x.id).items[1].cf, recusas: rec.map(r => r.tipo + ':' + r.chaves.length), avisos: b.avisos })
      .toEqual({ linhaSoDeB: 1, naTelaDeB: true, recusas: [], avisos: [] });
  });
});

// ======================================================================================
describe('recusas e exclusões', () => {
  test('uma linha recusada (sem permissão) não impede as outras do mesmo envio', async () => {
    const bo = await novoBO();
    const fid = await novaFrente(bo.id, { setor: 'Compras' });
    const id = await novaManut();
    const m = await entrar(mnt);
    boDe(m, bo.id).fr.find(f => f._id === fid).st = 'Concluída';   // frente de outro setor: recusada
    mtDe(m, id).st = 'Em reparo';
    const rec = await m.enviar();
    expect(rec.map(r => r.tipo)).toEqual(['permissao']);
    expect((await linha('select status from manutencoes where id = $1', [id])).status).toBe('Em reparo');
  });

  test('apagar sem permissão (pedido de compra apagado pela Manutenção) avisa em vez de sumir só na tela', async () => {
    const id = await novoPedido();
    const m = await entrar(mnt);
    m.S.po = m.S.po.filter(p => p._id !== id);
    await m.enviar();
    expect(await qtd('select count(*)::int n from pedidos_compra where id = $1', [id])).toBe(1);
    expect(m.avisos.length).toBeGreaterThan(0);
  });

  test('alterar sem permissão numa tabela sem versão (Locação mexendo num item da expedição) avisa', async () => {
    const x = await novaExp('CONFERINDO_SAIDA');
    const l = await entrar(loc1);
    exDe(l, x.id).items[0].os_o = 'mexido pela Locação';
    await l.enviar();
    expect((await linha('select obs_saida from exp_itens where id = $1', [x.itens[0]])).obs_saida).toBe(null);
    expect(l.avisos.length).toBeGreaterThan(0);
  });

  test('apagar uma manutenção que outra pessoa acabou de alterar: não apaga em silêncio o trabalho dela', async () => {
    const id = await novaManut();
    const g = await entrar(ges), m = await entrar(mnt);
    mtDe(m, id).st = 'Em reparo'; mtDe(m, id).serv = 'troca do cabo';
    expect(await m.enviar()).toEqual([]);
    g.S.mt = g.S.mt.filter(x => x._id !== id);            // Gestão apaga com a cópia antiga
    await g.enviar();
    expect({ avisos: g.avisos, existe: await qtd('select count(*)::int n from manutencoes where id = $1', [id]) }).toEqual({ avisos: [CONFLITO], existe: 1 });
  });

  test('alterar uma manutenção que outra pessoa apagou: aviso de conflito, nada recriado', async () => {
    const id = await novaManut();
    const g = await entrar(ges), m = await entrar(mnt);
    g.S.mt = g.S.mt.filter(x => x._id !== id);
    expect(await g.enviar()).toEqual([]);
    mtDe(m, id).st = 'Em reparo';
    await m.enviar();
    expect(m.avisos).toContain(CONFLITO);
    expect(await qtd('select count(*)::int n from manutencoes where id = $1', [id])).toBe(0);
  });
});

// ======================================================================================
describe('BO fechando enquanto a última frente é concluída', () => {
  test('Manutenção conclui primeiro, Gestão (cópia antiga) cancela a frente e fecha: a conclusão não é apagada', async () => {
    const bo = await novoBO();
    await novaFrente(bo.id, { tipo: 'Outra', titulo: 'feito', setor: 'Gestão', status: 'Concluída' });
    const f2 = await novaFrente(bo.id, { setor: 'Manutenção', status: 'Em andamento' });
    const g = await entrar(ges), m = await entrar(mnt);
    boDe(m, bo.id).fr.find(f => f._id === f2).st = 'Concluída';
    expect(await m.enviar()).toEqual([]);
    const b = boDe(g, bo.id);
    b.fr.find(f => f._id === f2).st = 'Cancelada';
    b.st = 'Fechado'; b.motivo = 'encerrado';
    await g.enviar();
    expect(g.avisos).toContain(CONFLITO);
    expect((await linha('select status from bo_frentes where id = $1', [f2])).status).toBe('Concluída');
  });

  test('Gestão fecha primeiro (cancelando a frente), Manutenção conclui depois: recusado com aviso, BO segue fechado', async () => {
    const bo = await novoBO();
    const f2 = await novaFrente(bo.id, { setor: 'Manutenção', status: 'Em andamento' });
    const g = await entrar(ges), m = await entrar(mnt);
    const b = boDe(g, bo.id);
    b.fr[0].st = 'Cancelada'; b.st = 'Fechado'; b.motivo = 'sem conserto';
    expect(await g.enviar()).toEqual([]);
    boDe(m, bo.id).fr.find(f => f._id === f2).st = 'Concluída';
    const rec = await m.enviar();
    expect(rec.length).toBe(1);
    expect(m.avisos.length).toBe(1);
    expect((await linha('select status from bos where id = $1', [bo.id])).status).toBe('Fechado');
  });
});

// ======================================================================================
describe('rede: queda, volta e resposta perdida', () => {
  test('releitura (tempo real) com edição pendente envia antes de ler e não perde a edição', async () => {
    const id = await novaManut(), outra = await novaManut();
    const a = await entrar(ges, { esperaMs: 600000 }), b = await entrar(mnt);
    mtDe(b, outra).rec = 'PATRICK'; expect(await b.enviar()).toEqual([]);   // outra pessoa, outra linha
    mtDe(a, id).lib = 'pendente de A';
    a.store.salvar(a.S, a.EQ);                             // ainda no debounce
    a.usar(await a.store.atualizar(['manutencoes']));
    expect({ minha: mtDe(a, id).lib, dela: mtDe(a, outra).rec, avisos: a.avisos }).toEqual({ minha: 'pendente de A', dela: 'PATRICK', avisos: [] });
    expect((await linha('select liberou from manutencoes where id = $1', [id])).liberou).toBe('pendente de A');
  });

  test('sem rede: edição fica, releitura não apaga, e ao voltar tudo vai sem duplicar histórico', async () => {
    const id = await novaManut(), po = await novoPedido();
    const a = await entrar(ges);
    const off = () => 'antes';
    a.client.regras.push(off);
    const m = mtDe(a, id);
    m.st = 'Em reparo'; m.hist = [{ ts: Date.now(), st: 'Em reparo', by: 'G' }, ...(m.hist || [])];
    poDe(a, po).urg = 'Alta';
    await a.enviar();
    expect(a.store.pendente()).toBe(true);
    await expect(a.store.atualizar(TODAS)).rejects.toThrow();
    expect(mtDe(a, id).st).toBe('Em reparo');
    a.client.regras.splice(a.client.regras.indexOf(off), 1);
    expect(await a.store.descarregar()).toEqual([]);
    expect(await linha('select status from manutencoes where id = $1', [id])).toEqual({ status: 'Em reparo' });
    expect((await linha('select urgencia from pedidos_compra where id = $1', [po])).urgencia).toBe('Alta');
    expect(await qtd(`select count(*)::int n from eventos where tipo = 'manutencao' and ref_id = $1`, [id])).toBe(1);
    expect(a.avisos).toEqual([]);
  });

  test('queda no meio do ciclo (manutenção já foi, pedido não): na volta nada é reenviado nem dá conflito', async () => {
    const id = await novaManut(), po = await novoPedido();
    const a = await entrar(ges);
    a.client.regras.push(umaVez(i => i.tabela === 'pedidos_compra' && i.op === 'update', 'antes'));
    mtDe(a, id).obs = 'mudou'; poDe(a, po).urg = 'Alta';
    await a.enviar();
    expect(a.store.pendente()).toBe(true);
    expect(await a.store.descarregar()).toEqual([]);
    expect(a.avisos).toEqual([]);
    expect((await linha('select urgencia from pedidos_compra where id = $1', [po])).urgencia).toBe('Alta');
  });

  test('resposta perdida depois de gravar o histórico (eventos): a retentativa não duplica', async () => {
    const id = await novaManut();
    const a = await entrar(ges);
    a.client.regras.push(umaVez(i => i.tabela === 'eventos' && i.op === 'insert', 'depois'));
    const m = mtDe(a, id);
    m.st = 'Em reparo'; m.hist = [{ ts: Date.now(), st: 'Em reparo', by: 'G' }];
    await a.enviar();
    await a.store.descarregar();
    expect(await qtd(`select count(*)::int n from eventos where tipo = 'manutencao' and ref_id = $1`, [id])).toBe(1);
  });

  test('resposta perdida ao criar uma manutenção + edição feita enquanto estava sem resposta: a edição chega, sem "dado inválido"', async () => {
    const a = await entrar(ges);
    a.client.regras.push(umaVez(i => i.tabela === 'manutencoes' && i.op === 'insert', 'depois'));
    const mid = crypto.randomUUID();
    a.S.mt.unshift({ id: Date.now(), _id: mid, eq: 'CAM A', qty: 1, obs: 'nova', st: 'Entrada', ent: '2026-12-08', rm: '' });
    await a.enviar();
    mtDe(a, mid).obs = 'nova + detalhe digitado depois';
    await a.store.descarregar();
    expect({ avisos: a.avisos, n: await qtd('select count(*)::int n from manutencoes where id = $1', [mid]),
      ocorrido: (await linha('select ocorrido from manutencoes where id = $1', [mid])).ocorrido })
      .toEqual({ avisos: [], n: 1, ocorrido: 'nova + detalhe digitado depois' });
  });

  test('resposta perdida ao alterar (linha versionada) + nova edição: a segunda edição chega, sem conflito falso', async () => {
    const id = await novaManut();
    const a = await entrar(ges);
    a.client.regras.push(umaVez(i => i.tabela === 'manutencoes' && i.op === 'update', 'depois'));
    mtDe(a, id).st = 'Em reparo';
    await a.enviar();
    mtDe(a, id).serv = 'troca do cabo';
    await a.store.descarregar();
    expect({ avisos: a.avisos, ...(await linha('select servico from manutencoes where id = $1', [id])) }).toEqual({ avisos: [], servico: 'troca do cabo' });
    expect(await linha('select status, servico from manutencoes where id = $1', [id])).toEqual({ status: 'Em reparo', servico: 'troca do cabo' });
  });

  test('resposta perdida ao criar frente de BO: retentativa sem duplicar e sem aviso falso', async () => {
    const bo = await novoBO();
    const g = await entrar(ges);
    g.client.regras.push(umaVez(i => i.tabela === 'bo_frentes' && i.op === 'insert', 'depois'));
    boDe(g, bo.id).fr = [{ _id: crypto.randomUUID(), tipo: 'Garantia', setor: 'Compras', st: 'Aberta', ts: Date.now(), hist: [] }];
    await g.enviar();
    await g.store.descarregar();
    expect({ n: await qtd('select count(*)::int n from bo_frentes where bo_id = $1', [bo.id]), avisos: g.avisos }).toEqual({ n: 1, avisos: [] });
  });

  test('resposta perdida em aplicar_reservas (reserva nova): retentativa sem duplicar itens e sem aviso', async () => {
    const a = await entrar(loc1);
    a.client.regras.push(umaVez(i => i.rpc === 'aplicar_reservas', 'depois'));
    a.S.res.push({ s: 'RESERVADO', rm: '9301', job: 'Job 9301', v: 'Ana', eq: 'PAR', q: 2, c: '2027-05-01', d: '2027-05-03', o: 'PRÓPRIO' });
    await a.enviar();
    await a.store.descarregar();
    expect(a.avisos).toEqual([]);
    expect(await qtd(`select count(*)::int n from reserva_itens i join reservas r on r.id = i.reserva_id where r.rm = '9301'`)).toBe(1);
  });

  test('resposta perdida em aplicar_reservas (reserva existente alterada): retentativa sem conflito falso', async () => {
    const a = await entrar(loc1);
    a.S.res.push({ s: 'PRÉ-RESERVA', rm: '9302', job: 'Job 9302', v: 'Ana', eq: 'CAM A', q: 1, c: '2027-05-01', d: '2027-05-03', o: 'PRÓPRIO' });
    expect(await a.enviar()).toEqual([]);
    a.client.regras.push(umaVez(i => i.rpc === 'aplicar_reservas', 'depois'));
    a.S.res.find(r => r.rm === '9302').q = 2;
    await a.enviar();
    await a.store.descarregar();
    expect({ avisos: a.avisos, q: await qtd(`select sum(i.qtd)::int n from reserva_itens i join reservas r on r.id = i.reserva_id where r.rm = '9302'`) }).toEqual({ avisos: [], q: 2 });
    expect(await qtd(`select sum(i.qtd)::int n from reserva_itens i join reservas r on r.id = i.reserva_id where r.rm = '9302'`)).toBe(2);
  });

  test('chat: resposta perdida ao enviar mensagem e a pessoa manda de novo: uma mensagem só', async () => {
    const client = comFalhas(criarPgCliente(db, mnt));
    client.regras.push(umaVez(i => i.tabela === 'mensagens' && i.op === 'insert', 'depois'));
    const chat = criarChat({ client, retryMs: 600000 });
    await chat.carregar();
    const texto = 'msg campanha ' + cod('c');
    const primeira = await chat.enviar({ ch: 'Gestão', t: texto, by: 'PATRICK', f: 'Manutenção' });
    if (!primeira) await chat.enviar({ ch: 'Gestão', t: texto, by: 'PATRICK', f: 'Manutenção' });   // "Falha ao enviar": a pessoa tenta de novo
    chat.parar();
    expect(await qtd('select count(*)::int n from mensagens where texto = $1', [texto])).toBe(1);
  });

  test('chat: aviso do sistema com resposta perdida volta na fila e não duplica', async () => {
    const client = comFalhas(criarPgCliente(db, mnt));
    client.regras.push(umaVez(i => i.tabela === 'mensagens' && i.op === 'insert', 'depois'));
    const chat = criarChat({ client, retryMs: 5 });
    await chat.carregar();
    const texto = 'aviso campanha ' + cod('s');
    expect(await chat.enviar({ ch: 'Gestão', t: texto, by: 'Sistema', f: '' })).toBe(true);
    await new Promise(r => setTimeout(r, 200));
    chat.parar();
    expect(await qtd('select count(*)::int n from mensagens where texto = $1', [texto])).toBe(1);
  });

  test('fotos: resposta perdida ao gravar a foto e a pessoa envia de novo: uma foto só', async () => {
    const client = comFalhas(criarPgCliente(db, exp1));
    client.regras.push(umaVez(i => i.tabela === 'fotos' && i.op === 'insert', 'depois'));
    const fotos = criarFotos({ client });
    await fotos.carregar();
    const ref = cod('FX');
    const o = { ex: ref, item: 1, kind: 'saida', d: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==', by: 'E1' };
    try { await fotos.add({ ...o }); } catch (e) { await fotos.add({ ...o }); }
    fotos.parar();
    expect(await qtd('select count(*)::int n from fotos where ref_id = $1', [ref])).toBe(1);
  });
});
