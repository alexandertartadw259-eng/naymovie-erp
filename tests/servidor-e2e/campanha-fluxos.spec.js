import { test, expect } from '@playwright/test';
import { excluir, confirmaExclusao } from '../e2e/helpers.js';

// Campanha final de testes: fluxos de negócio por setor, pela tela e conferindo o banco (PGlite + RLS + gatilhos).
// Cada teste começa numa carga nova (banco novo com o catálogo real). Teste que falha = defeito encontrado.
const sql = (page, q, p = []) => page.evaluate(([q, p]) => globalThis.__pg.query(q, p).then(r => r.rows), [q, p]);
const d = page => page.locator('#dlg');
test.use({ actionTimeout: 15000 });
const SETORES = ['admin', 'gestao', 'locacao', 'expedicao', 'estoque', 'manutencao', 'compras', 'diretoria'];

async function abrir(page) {
  const erros = [];
  page.on('pageerror', e => erros.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') erros.push('console: ' + m.text()); });
  page.on('dialog', x => x.accept());
  await page.goto('/');
  await expect(page.locator('#lg button[data-u="admin"]')).toBeVisible({ timeout: 90000 });
  await page.evaluate(() => { const s = globalThis.say; globalThis.say = m => { (globalThis.__avisos ||= []).push(m); return s(m); }; });
  return erros;
}
async function entrar(page, login) {
  if (await page.locator('#lg').isHidden()) await page.evaluate(() => logout());
  await page.locator(`#lg button[data-u="${login}"]`).click();
  await expect(page.locator('#lg')).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.body.innerText.includes('Carregando dados') === false && !!globalThis.U)).toBe(true);
}
const avisos = page => page.evaluate(() => globalThis.__avisos || []);
const limparAvisos = page => page.evaluate(() => { globalThis.__avisos = []; });
const recusas = page => page.evaluate(() => (globalThis.__avisos || []).filter(m => /permiss|alterou|Não foi possível|Falha|inválido/i.test(m)));
async function sincronizado(page) {
  await page.waitForTimeout(900);
  await expect.poll(() => page.evaluate(() => !st.store.pendente()), { timeout: 15000 }).toBe(true);
}

test('7. todas as telas do menu abrem para todos os setores sem erro', async ({ page }) => {
  const erros = await abrir(page);
  const vistos = {};
  for (const u of SETORES) {
    await entrar(page, u);
    const views = await page.evaluate(() => NAV.filter(n => allow(n[0])).map(n => n[0]));
    vistos[u] = views;
    for (const v of views) {
      const antes = erros.length;
      await page.evaluate(v => go(v), v);
      await page.waitForTimeout(150);
      const txt = await page.locator('#v').innerText();
      expect(txt.length, `${u} → ${v} vazio`).toBeGreaterThan(0);
      if (erros.length > antes) erros.push(`(acima: ${u} → ${v})`);
    }
  }
  console.log(JSON.stringify(vistos));
  expect(erros).toEqual([]);
});

// equipamento "por quantidade" (sem kit) com N livres num período sem reservas da planilha
const C1 = '2027-03-10', D1 = '2027-03-12';
async function escolherEq(page, minLivre = 2, maxLivre = 4, kit = false) {
  return page.evaluate(([a, b, mn, mx, kit]) => {
    const e = EQ.find(e => { const f = use(e.n, a, b).free; return f >= mn && f <= mx && !!kitOf(e.n) === kit && !/'/.test(e.n); });
    return { n: e.n, livre: use(e.n, a, b).free };
  }, [C1, D1, minLivre, maxLivre, kit]);
}
// escolhe o equipamento no autocompletar do formulário da reserva (linha j)
// abre a reserva pela lista (prévia) e vai para o formulário
async function editarReserva(page, job) {
  await page.locator('#rl .row', { hasText: job }).first().click();
  await d(page).locator('button', { hasText: 'Editar reserva' }).click();
  await expect(d(page).locator('#rfSave')).toBeVisible();
}
async function pegarEq(page, j, nome) {
  const inp = d(page).locator(`.epl[data-j="${j}"]`);
  await inp.click();
  await inp.fill(nome);
  await d(page).locator('.el:not([hidden]) button').filter({ hasText: nome }).first().click();
}
const reservaDb = (page, job) => sql(page, `select r.rm, r.job, r.status, r.carregamento::text c, r.devolucao::text d, r.motivo_cancel, i.equipamento, i.qtd
  from reservas r join reserva_itens i on i.reserva_id = r.id where r.job = $1 order by i.equipamento`, [job]);

test('1. Locação: pré-reserva → RESERVADO → editar → limite → cancelar, com disponibilidade e banco', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'locacao');
  const E = await escolherEq(page);
  await page.evaluate(() => go('res'));
  await page.locator('#v button', { hasText: 'Nova reserva' }).click();
  const g = d(page).locator('.g3 input');
  await g.nth(0).fill('9801');
  await g.nth(1).fill('TESTE CAMPANHA LOC');
  await g.nth(2).fill(C1); await g.nth(2).dispatchEvent('change');
  await d(page).locator('.g3 input').nth(3).fill(D1); await d(page).locator('.g3 input').nth(3).dispatchEvent('change');
  await d(page).locator('.g3 select').selectOption('PRÉ-RESERVA');
  await pegarEq(page, 0, E.n);
  await d(page).locator('input.rq').first().fill('2');
  await d(page).locator('#rfSave').click();
  await expect(d(page)).not.toBeVisible();
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect(await reservaDb(page, 'TESTE CAMPANHA LOC')).toEqual([{ rm: '9801', job: 'TESTE CAMPANHA LOC', status: 'PRÉ-RESERVA', c: C1, d: D1, motivo_cancel: null, equipamento: E.n, qtd: 2 }]);
  // pré-reserva não desconta
  expect(await page.evaluate(([n, a, b]) => use(n, a, b).free, [E.n, C1, D1])).toBe(E.livre);

  // abrir pela lista (aba Pré-reservas) e passar para RESERVADO
  await page.evaluate(() => { RF = 'p'; render(); });
  await editarReserva(page, 'TESTE CAMPANHA LOC');
  await d(page).locator('.g3 select').selectOption('RESERVADO');
  await d(page).locator('#rfSave').click();
  await expect(d(page)).not.toBeVisible();
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect((await reservaDb(page, 'TESTE CAMPANHA LOC')).map(r => [r.status, r.qtd])).toEqual([['RESERVADO', 2]]);
  expect(await sql(page, `select count(*)::int n from reservas where job = 'TESTE CAMPANHA LOC'`)).toEqual([{ n: 1 }]);
  expect(await page.evaluate(([n, a, b]) => use(n, a, b).free, [E.n, C1, D1])).toBe(E.livre - 2);
  // a tela de Disponibilidade mostra o mesmo número
  await page.evaluate(([a, b]) => { go('av'); AV.a = a; AV.b = b; AV.s = ''; render(); }, [C1, D1]);
  await page.evaluate(n => { AV.s = n; render(); }, E.n);
  await expect(page.locator('#v .row', { hasText: E.n }).first()).toContainText(`${E.livre - 2}/`);

  // pedir mais do que existe: trava, nada salvo
  await page.evaluate(() => { go('res'); RF = 'r'; render(); });
  await editarReserva(page, 'TESTE CAMPANHA LOC');
  await d(page).locator('input.rq').first().fill(String(E.livre + 1));
  await d(page).locator('#rfSave').click();
  await expect.poll(async () => (await avisos(page)).some(m => /travado|Só há/i.test(m)), { timeout: 8000 }).toBe(true);
  await expect(d(page)).toBeVisible();
  await expect(d(page)).toContainText('Travado');
  await page.locator('body').press('Escape');
  await sincronizado(page);
  expect((await reservaDb(page, 'TESTE CAMPANHA LOC')).map(r => [r.status, r.qtd])).toEqual([['RESERVADO', 2]]);

  // editar: mudar job e quantidade 1
  await editarReserva(page, 'TESTE CAMPANHA LOC');
  await d(page).locator('.g3 input').nth(1).fill('TESTE CAMPANHA LOC2');
  await d(page).locator('input.rq').first().fill('1');
  await d(page).locator('#rfSave').click();
  await expect(d(page)).not.toBeVisible();
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect(await sql(page, `select job, status from reservas where job like 'TESTE CAMPANHA LOC%'`)).toEqual([{ job: 'TESTE CAMPANHA LOC2', status: 'RESERVADO' }]);
  expect((await reservaDb(page, 'TESTE CAMPANHA LOC2')).map(r => r.qtd)).toEqual([1]);

  // recarregar (novo login lê do banco): a reserva continua igual
  await entrar(page, 'locacao');
  expect(await page.evaluate(() => RESA().filter(r => r.job == 'TESTE CAMPANHA LOC2').map(r => [r.s, r.q, r.rm]))).toEqual([['RESERVADO', 1, '9801']]);

  // cancelar
  await page.evaluate(() => { go('res'); RF = 'r'; render(); });
  await editarReserva(page, 'TESTE CAMPANHA LOC2');
  await d(page).locator('.g3 select').selectOption('CANCELADO');
  await d(page).locator('#rfSave').click();
  // o cancelamento pede o motivo
  await d(page).locator('#cm4').selectOption('Cliente desistiu');
  await d(page).locator('button.p').last().click();
  await expect(d(page)).not.toBeVisible();
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect((await sql(page, `select status from reservas where job like 'TESTE CAMPANHA LOC%'`))).toEqual([{ status: 'CANCELADO' }]);
  expect(await page.evaluate(([n, a, b]) => use(n, a, b).free, [E.n, C1, D1])).toBe(E.livre);
  expect(erros).toEqual([]);
});

// cria uma reserva RESERVADO direto pelo formulário (como a Locação faria), sem passar pela tela
async function criarReserva(page, { rm, job, l, s = 'RESERVADO', c = C1, dd = D1 }) {
  await page.evaluate(([rm, job, l, s, c, dd]) => { resDlg(); Object.assign(RN, { rm, job, c, d: dd, s, l: l.map(x => ({ eq: x.eq, q: x.q, o: 'PRÓPRIO', fn: '' })) }); resR(); }, [rm, job, l, s, c, dd]);
  await d(page).locator('#rfSave').click();
  await expect(d(page)).not.toBeVisible();
  await sincronizado(page);
}
const itensEx = page => page.evaluate(() => EX(cx).items.map(t => ({ id: t.id, eq: t.eq, qty: t.qty, kit: (kitOf(t.eq) || []).length })));
const linhaMain = (page, eq) => page.locator('#v .lg', { hasText: eq }).first().locator('.li').first();

test('2. Expedição: da reserva ao encerramento, conferência por linha, retorno parcial com BO', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'locacao');
  const [A, B, K] = await page.evaluate(([a, b]) => {
    const ok = (e, kit) => !isMode(e.n) && !!kitOf(e.n) === kit && !/'/.test(e.n) && use(e.n, a, b).free >= 2;
    const L = EQ.filter(e => ok(e, false)), k = EQ.find(e => ok(e, true) && kitOf(e.n).length >= 2);
    return [L[0].n, L[1].n, k.n];
  }, [C1, D1]);
  await criarReserva(page, { rm: '9802', job: 'TESTE CAMPANHA EXP', l: [{ eq: A, q: 2 }, { eq: B, q: 1 }, { eq: K, q: 1 }] });
  expect(await recusas(page)).toEqual([]);

  // Locação vê a reserva mas não inicia a expedição
  await page.evaluate(() => { go('res'); RF = 'r'; render(); });
  await page.locator('#rl .row', { hasText: 'TESTE CAMPANHA EXP' }).first().click();
  await expect(d(page).locator('button', { hasText: 'Iniciar expedição' })).toHaveCount(0);
  await page.locator('body').press('Escape');

  // Expedição inicia pela reserva
  await entrar(page, 'expedicao');
  await page.evaluate(() => { go('res'); RF = 'r'; render(); });
  await page.locator('#rl .row', { hasText: 'TESTE CAMPANHA EXP' }).first().click();
  await d(page).locator('button', { hasText: 'Iniciar expedição' }).click();
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  const exDb = () => sql(page, `select e.fase, e.rm, e.job, r.status res, e.retirou_nome, e.devolveu_nome from expedicoes e left join reservas r on r.rm = e.rm and r.job = e.job where e.job = 'TESTE CAMPANHA EXP'`);
  expect(await exDb()).toEqual([{ fase: 'SEPARACAO', rm: '9802', job: 'TESTE CAMPANHA EXP', res: 'RESERVADO', retirou_nome: null, devolveu_nome: null }]);
  expect(await sql(page, `select equipamento, qtd from exp_itens order by equipamento`)).toEqual([{ eq: A, q: 2 }, { eq: B, q: 1 }, { eq: K, q: 1 }].map(x => ({ equipamento: x.eq, qtd: x.q })).sort((a, b) => a.equipamento.localeCompare(b.equipamento)));
  const it = await itensEx(page);
  const id = n => it.find(t => t.eq == n).id;
  await page.evaluate(id => { EXI[EX(cx).id] = true; render(); }, 0);

  // tirar e diminuir item agora é só da Gestão/Diretoria (2026-12-23): a Gestão segue a conferência daqui
  await sincronizado(page);
  await entrar(page, 'gestao');
  await expect.poll(() => page.evaluate(() => S.ex.some(x => x.job == 'TESTE CAMPANHA EXP'))).toBe(true);
  await page.evaluate(() => { const x = S.ex.find(x => x.job == 'TESTE CAMPANHA EXP'); openEx(x.id); EXI[x.id] = true; render(); });
  // separação: B vai para a manutenção (cancelado com motivo), o resto confirmado
  await excluir(page, linhaMain(page, B), { motivo: 'Manutenção' });   // tirar é exclusão (2026-12-23)
  await sincronizado(page);
  await page.locator('#v button', { hasText: 'Confirmar todos os pendentes' }).click();
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect(await sql(page, `select status, rm, qtd from manutencoes where equipamento = $1`, [B])).toEqual([{ status: 'Entrada', rm: '9802', qtd: 1 }]);
  expect(await sql(page, `select l.fase, l.status, l.motivo from exp_linhas l join exp_itens i on i.id = l.exp_item_id where i.equipamento = $1 and l.idx = 'm' order by l.fase`, [B])).toEqual([{ fase: 'p', status: 'canc', motivo: 'Manutenção' }, { fase: 's', status: 'canc', motivo: 'Manutenção' }]);   // a Separação esvaziou: o cancelado já segue para a saída
  expect(await sql(page, `select count(*)::int n from mensagens where setor_destino = 'Manutenção' and texto like 'Enviado à manutenção%'`)).toEqual([{ n: 1 }]);
  // a Separação ficou vazia: a fase passou sozinha para a Conferência de saída (abas)
  await sincronizado(page);
  expect((await exDb())[0].fase).toBe('CONFERINDO_SAIDA');

  // saída: A sai com 1 (quantidade alterada), demais confirmados
  await page.evaluate(() => { EXI[EX(cx).id] = true; render(); });
  await linhaMain(page, A).locator('.b-qtd').click();
  await d(page).locator('#lq').fill('1');
  await d(page).locator('button', { hasText: 'Salvar' }).click();
  await confirmaExclusao(page, {});   // diminuir é exclusão (2026-12-23)
  await sincronizado(page);
  await page.locator('#v button', { hasText: 'Confirmar todos os pendentes' }).click();
  await page.locator('#v button[onclick="advance()"]').click();
  await d(page).locator('#pn').fill('JOÃO RETIRA');
  await d(page).locator('#pd').fill('123');
  await d(page).locator('button', { hasText: 'Confirmar' }).click();
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect(await exDb()).toEqual([{ fase: 'EM_CAMPO', rm: '9802', job: 'TESTE CAMPANHA EXP', res: 'ALUGADO', retirou_nome: 'JOÃO RETIRA', devolveu_nome: null }]);
  expect((await sql(page, `select qtd from exp_itens where equipamento = $1`, [A]))[0].qtd).toBe(1);

  // retorno: começa, confirma A, acessório 0 do kit faltando, registra retorno parcial
  await page.locator('#v button[onclick="advance()"]').click();
  await d(page).locator('#pn').fill('MARIA DEVOLVE');
  await d(page).locator('#pd').fill('456');
  await d(page).locator('button', { hasText: 'Confirmar' }).click();
  await sincronizado(page);
  expect((await exDb())[0].fase).toBe('CONFERINDO_RETORNO');
  await page.evaluate(() => { EXI[EX(cx).id] = true; render(); });
  await linhaMain(page, A).locator('.b-conf').click();
  // 2026-12-22: no retorno não há Cancelado; o acessório 0 "não vai voltar" (devolução parcial), o resto do kit e K confirmados
  await page.evaluate(tid => accDlg(tid), id(K));
  await d(page).locator('.accl .li').first().locator('.b-parc').click();
  await d(page).locator('#pv').fill('0');
  await d(page).locator('button', { hasText: 'Não vai voltar (faltou)' }).click();
  await d(page).locator('button', { hasText: 'Salvar' }).click();
  await page.evaluate(tid => { close_(); lnConfAll(tid); }, id(K));
  await sincronizado(page);
  await page.evaluate(() => exRetDlg());
  await d(page).locator('#rt').fill('MARIA DEVOLVE');
  await d(page).locator('button', { hasText: 'Registrar' }).click();
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect(await sql(page, `select final, trouxe from retornos`)).toEqual([{ final: false, trouxe: 'MARIA DEVOLVE' }]);
  expect(await sql(page, `select equipamento, lembrete, status from bos where rm = '9802'`)).toEqual([{ equipamento: K, lembrete: true, status: 'Aberto' }]);
  expect((await sql(page, `select equipamento, aberta from faltas_conhecidas where rm = '9802'`))).toEqual([{ equipamento: K, aberta: true }]);

  // encerra a RM
  await page.evaluate(() => exClose());
  await d(page).locator('button', { hasText: /Encerrar/ }).last().click();
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect(await exDb()).toEqual([{ fase: 'ENCERRADA', rm: '9802', job: 'TESTE CAMPANHA EXP', res: 'DEVOLVIDO', retirou_nome: 'JOÃO RETIRA', devolveu_nome: 'MARIA DEVOLVE' }]);
  expect(await sql(page, `select final from retornos order by em`)).toEqual([{ final: false }, { final: true }]);
  expect(await sql(page, `select count(*)::int n from expedicoes`)).toEqual([{ n: 1 }]);

  // recarregar: tudo igual vindo do banco
  await entrar(page, 'expedicao');
  expect(await page.evaluate(() => S.ex.filter(x => x.job == 'TESTE CAMPANHA EXP').map(x => [x.phase, x.rets.length, x.items.length]))).toEqual([['ENCERRADA', 2, 3]]);
  expect(erros).toEqual([]);
});

// escolhe o equipamento no campo com autocompletar (upSel) de um diálogo
async function escolherAuto(page, id, nome) {
  const v = d(page).locator('#ep_' + id);
  await v.click();
  await v.fill(nome);
  await d(page).locator('.el:not([hidden]) button').filter({ hasText: nome }).first().click();
  await expect(d(page).locator('#' + id)).not.toHaveValue('');
}
const comoQuem = (page, login, q) => page.evaluate(async ([login, q]) => { const r = await __cliente(login).from(q).select('*'); if (r.error) throw new Error(r.error.message); return r.data; }, [login, q]);

test('1b. Locação: Gerar RM a partir da reserva e baixar o PDF sem erro', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'locacao');
  const K = await page.evaluate(([a, b]) => EQ.find(e => !isMode(e.n) && kitOf(e.n) && use(e.n, a, b).free >= 1).n, [C1, D1]);
  await criarReserva(page, { rm: '9804', job: 'TESTE CAMPANHA PDF', l: [{ eq: K, q: 1 }] });
  await page.evaluate(() => { go('res'); RF = 'r'; render(); });
  await page.locator('#rl .row', { hasText: 'TESTE CAMPANHA PDF' }).first().click();
  await d(page).locator('button', { hasText: 'Gerar RM' }).click();
  await expect(page.locator('#v h1')).toContainText('RM');
  const cli = page.locator('#v .g3 div', { hasText: 'Cliente (razão social)' }).locator('input');
  await cli.fill('CLIENTE CAMPANHA LTDA');
  await cli.dispatchEvent('change');
  await page.locator('#v label', { hasText: 'Listar os acessórios' }).locator('input').check();
  const down = page.waitForEvent('download', { timeout: 30000 });
  await page.locator('#v button', { hasText: 'Baixar PDF' }).click();
  const f = await down;
  expect(f.suggestedFilename()).toMatch(/^RM-0*9804.*\.pdf$/);
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect(await sql(page, `select numero, dados->>'cli' cli, jsonb_array_length(itens) n from orcamentos`)).toEqual([{ numero: 9804, cli: 'CLIENTE CAMPANHA LTDA', n: 1 }]);
  expect(erros).toEqual([]);
});

test('1c. Locação: cancelar a reserva pelo formulário pede e grava o motivo', async ({ page }) => {
  await abrir(page);
  await entrar(page, 'locacao');
  const A = await page.evaluate(([a, b]) => EQ.find(e => !isMode(e.n) && use(e.n, a, b).free >= 1).n, [C1, D1]);
  await criarReserva(page, { rm: '9805', job: 'TESTE CAMPANHA CANC', l: [{ eq: A, q: 1 }] });
  await page.evaluate(() => { go('res'); RF = 'r'; render(); });
  await editarReserva(page, 'TESTE CAMPANHA CANC');
  await d(page).locator('.g3 select').selectOption('CANCELADO');
  await d(page).locator('#rfSave').click();
  // o app de antes perguntava o motivo (Sem disponibilidade / Cliente desistiu / Preço / Outro)
  const motivo = d(page).locator('select').filter({ has: page.locator('option', { hasText: 'Cliente desistiu' }) });
  if (await motivo.count()) { await motivo.selectOption('Cliente desistiu'); await d(page).locator('button.p').last().click(); }
  await sincronizado(page);
  expect(await sql(page, `select status, motivo_cancel from reservas where job = 'TESTE CAMPANHA CANC'`)).toEqual([{ status: 'CANCELADO', motivo_cancel: 'Cliente desistiu' }]);
});

test('2b. Expedição: dois aparelhos iniciando a expedição da mesma reserva não criam duas expedições ativas', async ({ page }) => {
  await abrir(page);
  await entrar(page, 'locacao');
  const A = await page.evaluate(([a, b]) => EQ.find(e => !isMode(e.n) && !kitOf(e.n) && use(e.n, a, b).free >= 2).n, [C1, D1]);
  await criarReserva(page, { rm: '9803', job: 'TESTE CAMPANHA DUPLA', l: [{ eq: A, q: 1 }] });
  // "outro aparelho" da Gestão já com o app aberto (carregou antes da expedição existir)
  await entrar(page, 'expedicao');
  await page.evaluate(async () => {
    const { criarStore } = await import('/src/store/index.js');
    globalThis.__g = criarStore({ client: __cliente('gestao'), esperaMs: 5 });
    globalThis.__gC = await __g.carregar();
  });
  await page.evaluate(() => { go('res'); RF = 'r'; render(); });
  await page.locator('#rl .row', { hasText: 'TESTE CAMPANHA DUPLA' }).first().click();
  await d(page).locator('button', { hasText: 'Iniciar expedição' }).click();
  await sincronizado(page);
  // a Gestão, no mesmo instante, inicia a mesma reserva no aparelho dela
  const rec = await page.evaluate(async () => {
    const C = __gC, ex = S.ex.find(x => x.job == 'TESTE CAMPANHA DUPLA');
    const ts = Date.now();
    C.S.ex.unshift({ id: 'EXP-' + ts, rk: ex.rk, rm: ex.rm, job: ex.job, cli: ex.cli, sp: ex.sp, rp: ex.rp, phase: 'SEPARACAO', items: ex.items.map((t, i) => ({ id: ts + i, eq: t.eq, qty: t.qty, es: '', er: '', os_o: '', or_o: '' })), log: [], rets: [] });
    __g.salvar(C.S, C.DATA.eq);
    const r = await __g.descarregar(); __g.parar();
    return r.map(x => x.tipo);
  });
  const ativas = await sql(page, `select count(*)::int n from expedicoes where job = 'TESTE CAMPANHA DUPLA' and fase <> 'ENCERRADA'`);
  expect(ativas, 'recusas do 2º aparelho: ' + JSON.stringify(rec)).toEqual([{ n: 1 }]);
  // e a expedição fica ligada à reserva no banco
  expect(await sql(page, `select count(*)::int n from expedicoes e join reservas r on r.id = e.reserva_id where r.job = 'TESTE CAMPANHA DUPLA'`)).toEqual([{ n: 1 }]);
});

test('2c. Expedição: Locação abre a RM só para ver — sem botões de conferência que o banco recusa', async ({ page }) => {
  await abrir(page);
  await entrar(page, 'locacao');
  const A = await page.evaluate(([a, b]) => EQ.find(e => !isMode(e.n) && !kitOf(e.n) && use(e.n, a, b).free >= 1).n, [C1, D1]);
  await criarReserva(page, { rm: '9806', job: 'TESTE CAMPANHA VER', l: [{ eq: A, q: 1 }] });
  await entrar(page, 'expedicao');
  await page.evaluate(() => { go('res'); RF = 'r'; render(); });
  await page.locator('#rl .row', { hasText: 'TESTE CAMPANHA VER' }).first().click();
  await d(page).locator('button', { hasText: 'Iniciar expedição' }).click();
  await sincronizado(page);
  await entrar(page, 'locacao');
  await limparAvisos(page);
  await page.evaluate(() => { const x = S.ex.find(x => x.job == 'TESTE CAMPANHA VER'); openEx(x.id); EXI[x.id] = true; render(); });
  await expect(page.locator('#v .lg').first()).toBeVisible();
  const conf = linhaMain(page, A).locator('.b-conf');
  // se o botão aparece para a Locação, ao menos não pode virar "salvo na tela e recusado no banco"
  if (await conf.count()) {
    await conf.click();
    await page.waitForTimeout(1500);
    const local = await page.evaluate(() => { const x = S.ex.find(x => x.job == 'TESTE CAMPANHA VER'); return !!(x.items[0].cf && x.items[0].cf.p); });
    expect({ botao: true, marcouNaTela: local, avisos: await recusas(page) }).toEqual({ botao: false, marcouNaTela: false, avisos: [] });
  }
  expect(await sql(page, `select count(*)::int n from exp_linhas`)).toEqual([{ n: 0 }]);
  // avançar fase também não
  await page.locator('#v button[onclick="advance()"]').click().catch(() => {});
  await page.waitForTimeout(800);
  expect((await sql(page, `select fase from expedicoes where job = 'TESTE CAMPANHA VER'`))[0].fase).toBe('SEPARACAO');
});

test('2d. Expedição: cancelar a expedição apaga do banco e a reserva pode ser expedida de novo', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'locacao');
  const A = await page.evaluate(([a, b]) => EQ.find(e => !isMode(e.n) && !kitOf(e.n) && use(e.n, a, b).free >= 1).n, [C1, D1]);
  await criarReserva(page, { rm: '9807', job: 'TESTE CAMPANHA EXCANC', l: [{ eq: A, q: 1 }] });
  await entrar(page, 'expedicao');
  await page.evaluate(() => { go('res'); RF = 'r'; render(); });
  await page.locator('#rl .row', { hasText: 'TESTE CAMPANHA EXCANC' }).first().click();
  await d(page).locator('button', { hasText: 'Iniciar expedição' }).click();
  await sincronizado(page);
  await page.evaluate(() => { EXI[EX(cx).id] = true; render(); });
  await page.locator('#v button', { hasText: 'Confirmar todos os pendentes' }).click();
  await sincronizado(page);
  expect(await sql(page, `select count(*)::int n from exp_linhas`)).toEqual([{ n: 1 }]);
  await page.locator('#v button', { hasText: 'Cancelar expedição' }).click();
  await d(page).locator('button', { hasText: 'Cancelar expedição' }).click();
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect(await sql(page, `select (select count(*)::int from expedicoes) ex, (select count(*)::int from exp_itens) it, (select count(*)::int from exp_linhas) li`)).toEqual([{ ex: 0, it: 0, li: 0 }]);
  expect(await sql(page, `select status from reservas where job = 'TESTE CAMPANHA EXCANC'`)).toEqual([{ status: 'RESERVADO' }]);
  await entrar(page, 'expedicao');
  await page.evaluate(() => { go('res'); RF = 'r'; render(); });
  await page.locator('#rl .row', { hasText: 'TESTE CAMPANHA EXCANC' }).first().click();
  await expect(d(page).locator('button', { hasText: 'Iniciar expedição' })).toBeVisible();
  expect(erros).toEqual([]);
});

test('3. Manutenção: entrada pela fila, editar, Em reparo, concluir (com exigência de serviço/liberação), cancelar', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'manutencao');
  await page.evaluate(() => go('mt'));
  const EQN = await page.evaluate(() => EQ.find(e => !isMode(e.n)).n);
  await page.locator('#v button', { hasText: 'Registrar entrada' }).click();
  await escolherAuto(page, 'me', EQN);
  await d(page).locator('#mq').fill('2');
  await d(page).locator('#mpe').fill('CARLOS');
  await d(page).locator('#mo').fill('TESTE CAMPANHA MT: não liga');
  await d(page).locator('button', { hasText: 'Registrar' }).click();
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect(await sql(page, `select equipamento, qtd, status, entregou, recebeu, ocorrido from manutencoes where ocorrido like 'TESTE CAMPANHA%'`)).toEqual([{ equipamento: EQN, qtd: 2, status: 'Entrada', entregou: 'CARLOS', recebeu: 'Manutenção Teste', ocorrido: 'TESTE CAMPANHA MT: não liga' }]);
  // disponibilidade desconta a manutenção
  expect(await page.evaluate(n => use(n, td(), td()).man, EQN)).toBeGreaterThanOrEqual(2);
  const mid = await page.evaluate(() => S.mt.find(m => m.obs == 'TESTE CAMPANHA MT: não liga').id);

  // Em reparo pela fila
  await page.evaluate(id => mtVer(id), mid);
  await d(page).locator('#mtv_st').selectOption('Em reparo');
  await sincronizado(page);
  expect((await sql(page, `select status, inicio_reparo is not null ini from manutencoes where ocorrido like 'TESTE CAMPANHA%'`))).toEqual([{ status: 'Em reparo', ini: true }]);

  // concluir pela fila sem serviço → abre editar exigindo os campos
  await page.evaluate(id => mtVer(id), mid);
  await d(page).locator('#mtv_st').selectOption('Concluído');
  await expect(d(page)).toContainText('Para concluir');
  await d(page).locator('#mq2').fill('1');
  await d(page).locator('#mst').selectOption('Concluído');
  await d(page).locator('button', { hasText: 'Salvar alterações' }).click();
  await expect.poll(async () => (await avisos(page)).some(m => /informe a manutenção realizada/.test(m))).toBe(true);
  await d(page).locator('#ms2').fill('Troca da fonte');
  await d(page).locator('#mpl').fill('PATRICK');
  await d(page).locator('button', { hasText: 'Salvar alterações' }).click();
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect(await sql(page, `select qtd, status, servico, liberou, conclusao is not null fim from manutencoes where ocorrido like 'TESTE CAMPANHA%'`)).toEqual([{ qtd: 1, status: 'Concluído', servico: 'Troca da fonte', liberou: 'PATRICK', fim: true }]);

  // segunda entrada, cancelada (lançada por engano): some do banco
  await page.locator('#v button', { hasText: 'Registrar entrada' }).click();
  await escolherAuto(page, 'me', EQN);
  await d(page).locator('#mo').fill('TESTE CAMPANHA MT2');
  await d(page).locator('button', { hasText: 'Registrar' }).click();
  await sincronizado(page);
  const mid2 = await page.evaluate(() => S.mt.find(m => m.obs == 'TESTE CAMPANHA MT2').id);
  await page.evaluate(id => mtCanc(id), mid2);
  await d(page).locator('button', { hasText: 'Cancelar manutenção' }).click();
  await sincronizado(page);
  expect(await sql(page, `select count(*)::int n from manutencoes where ocorrido = 'TESTE CAMPANHA MT2'`)).toEqual([{ n: 0 }]);

  // recarregar
  await entrar(page, 'manutencao');
  expect(await page.evaluate(() => S.mt.filter(m => /^TESTE CAMPANHA/.test(m.obs)).map(m => [m.st, m.qty, m.serv, m.lib]))).toEqual([['Concluído', 1, 'Troca da fonte', 'PATRICK']]);
  expect(erros).toEqual([]);
});

test('3b. Estoque: equipamento indisponível registrado e removido; unidade em quarentena liberada', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'estoque');
  const EQN = await page.evaluate(() => EQ.find(e => !isMode(e.n) && use(e.n, td(), td()).free >= 1).n);
  const livre0 = await page.evaluate(n => use(n, td(), td()).free, EQN);
  await page.evaluate(() => go('ind'));
  await page.locator('#v button', { hasText: 'Registrar' }).click();
  await escolherAuto(page, 'ne', EQN);
  await d(page).locator('#nq').fill('1');
  await d(page).locator('#nl').fill('DEPÓSITO');
  await d(page).locator('#nm').fill('TESTE CAMPANHA IND');
  await d(page).locator('.act button.p').click();
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect(await sql(page, `select equipamento, qtd from indisponiveis where motivo = 'TESTE CAMPANHA IND'`)).toEqual([{ equipamento: EQN, qtd: 1 }]);
  expect(await page.evaluate(n => use(n, td(), td()).free, EQN)).toBe(livre0 - 1);
  await entrar(page, 'estoque');
  expect(await page.evaluate(() => S.ind.filter(m => m.motivo == 'TESTE CAMPANHA IND').length)).toBe(1);

  // unidade rastreada: quarentena → liberar
  const uid = await page.evaluate(() => { const e = EQ.find(e => units(e.n).some(u => u.st == 'ok')); return e ? units(e.n).find(u => u.st == 'ok').id : null; });
  console.log('unidade para quarentena:', uid);
  if (uid) {
    await page.evaluate(id => { rawUnit(id).st = 'quar'; save(); }, uid);
    await sincronizado(page);
    expect(await sql(page, `select estado from unidades where id = $1`, [uid])).toEqual([{ estado: 'quar' }]);
    await page.evaluate(id => unitDlg(id), uid);
    await d(page).locator('button', { hasText: 'Confirmar conferência' }).click();
    await sincronizado(page);
    expect(await recusas(page)).toEqual([]);
    expect(await sql(page, `select estado from unidades where id = $1`, [uid])).toEqual([{ estado: 'ok' }]);
  }
  expect(erros).toEqual([]);
});

async function abrirPedido(page, piece) {
  await page.evaluate(() => { go('po'); POT = 'a'; render(); });
  const row = page.locator('#v .row', { hasText: piece }).first();
  if (!await row.isVisible()) throw new Error(`pedido ${piece} não está na lista Abertos de ${await page.evaluate(() => U.f)}: ` + JSON.stringify(await page.evaluate(p => S.po.filter(x => x.piece == p).map(x => x.st), piece)));
  await row.click();
}
const etapa = (page, piece) => sql(page, `select etapa from pedidos_compra where peca = $1`, [piece]).then(r => r.map(x => x.etapa));

test('4. Compras: pedido Solicitado → … → Recebido, cada etapa pelo setor certo; Recusado pela Diretoria', async ({ page }) => {
  const erros = await abrir(page);
  // Manutenção pede
  await entrar(page, 'manutencao');
  await page.evaluate(() => go('po'));
  await page.locator('#v button', { hasText: 'Novo pedido' }).click();
  await escolherAuto(page, 'pe', await page.evaluate(() => EQ[3].n));
  await d(page).locator('#pp').fill('CABO CAMPANHA');
  await d(page).locator('#pq').fill('2');
  await d(page).locator('button', { hasText: 'Criar pedido' }).click();
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect(await sql(page, `select peca, qtd, etapa from pedidos_compra`)).toEqual([{ peca: 'CABO CAMPANHA', qtd: 2, etapa: 'Solicitado' }]);
  await expect.poll(() => sql(page, `select count(*)::int n from mensagens where setor_destino = 'Compras' and texto like 'Novo pedido: CABO CAMPANHA%'`).then(r => r[0].n)).toBe(1);
  // Manutenção não tem botão de avançar
  await page.locator('body').press('Escape');
  await abrirPedido(page, 'CABO CAMPANHA');
  await expect(d(page).locator('button', { hasText: 'Avançar' })).toHaveCount(0);
  await page.locator('body').press('Escape');

  let peca = 'CABO CAMPANHA';
  const passo = async (login, botao, esperado) => {
    await entrar(page, login);
    await limparAvisos(page);
    await abrirPedido(page, peca);
    await d(page).locator('button', { hasText: botao }).click();
    await sincronizado(page);
    expect(await recusas(page), `${login}: ${botao}`).toEqual([]);
    expect(await etapa(page, peca), `${login}: ${botao}`).toEqual([esperado]);
  };
  await passo('compras', 'Avançar para Em análise', 'Em análise');
  await passo('compras', 'Avançar para Aguardando aprovação', 'Aguardando aprovação');
  // Gestão (não admin) não pode aprovar: não deve ver botão
  await entrar(page, 'gestao');
  await abrirPedido(page, 'CABO CAMPANHA');
  await expect(d(page).locator('button', { hasText: /Avançar|Recusar/ })).toHaveCount(0);
  await page.locator('body').press('Escape');
  await passo('diretoria', 'Avançar para Aprovado', 'Aprovado');
  await passo('diretoria', 'Avançar para Cartão liberado', 'Cartão liberado');
  await passo('compras', 'Avançar para Comprado', 'Comprado');
  await passo('estoque', 'Avançar para Recebido', 'Recebido');
  expect(await sql(page, `select count(*)::int n from pedidos_compra`)).toEqual([{ n: 1 }]);

  // segundo pedido recusado pela Diretoria
  await page.evaluate(() => { go('po'); poNew(0); });
  peca = 'LAMPADA CAMPANHA';
  await d(page).locator('#pp').fill('LAMPADA CAMPANHA');
  await d(page).locator('button', { hasText: 'Criar pedido' }).click();
  await sincronizado(page);
  await passo('compras', 'Avançar para Em análise', 'Em análise');
  // Diretoria não pode pular a etapa de Compras
  await entrar(page, 'diretoria');
  await abrirPedido(page, 'LAMPADA CAMPANHA');
  await expect(d(page).locator('button', { hasText: 'Avançar' })).toHaveCount(0);
  await page.locator('body').press('Escape');
  await passo('compras', 'Avançar para Aguardando aprovação', 'Aguardando aprovação');
  await passo('diretoria', 'Recusar', 'Recusado');
  // recarregar: histórico completo
  await entrar(page, 'compras');
  expect(await page.evaluate(() => S.po.find(p => p.piece == 'CABO CAMPANHA').hist.length)).toBe(7);
  expect(erros).toEqual([]);
});

test('4b. Compras: o banco recusa etapa pelo setor errado (fora da tela)', async ({ page }) => {
  await abrir(page);
  await entrar(page, 'manutencao');
  await page.evaluate(() => { go('po'); poNew(0); });
  await d(page).locator('#pp').fill('PECA RLS');
  await d(page).locator('button', { hasText: 'Criar pedido' }).click();
  await sincronizado(page);
  const r = await page.evaluate(async () => {
    const out = {};
    for (const [login, et] of [['manutencao', 'Em análise'], ['locacao', 'Em análise'], ['diretoria', 'Em análise'], ['gestao', 'Em análise']]) {
      const x = await __cliente(login).from('pedidos_compra').update({ etapa: et }).eq('peca', 'PECA RLS');
      out[login] = !!x.error;
    }
    return out;
  });
  expect(r).toEqual({ manutencao: true, locacao: true, diretoria: true, gestao: true });
  expect(await etapa(page, 'PECA RLS')).toEqual(['Solicitado']);
});

async function enviarChat(page, para, texto) {
  const g = await page.evaluate(() => isG());
  if (g) {
    await page.evaluate(p => { go('chat'); CHN = p; render(); }, para);
    await page.locator('#cmg').fill(texto);
    await page.locator('#cmg').press('Enter');
  } else {
    await page.evaluate(p => cvSel(p), para);
    await page.locator('#cmp').fill(texto);
    await page.locator('#cmp').press('Enter');
  }
  await expect.poll(() => sql(page, `select count(*)::int n from mensagens where texto = $1`, [texto]).then(r => r[0].n), { timeout: 10000 }).toBe(1);
}

test('5. Chat: cada setor fala com o outro, terceiros não leem, Gestão intervém', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'compras');
  await enviarChat(page, 'Expedição', 'CAMPANHA compras→expedição');
  await enviarChat(page, 'Gestão', 'CAMPANHA compras→gestão');
  expect(await recusas(page)).toEqual([]);
  expect(await sql(page, `select setor_origem, setor_destino, par, autor_nome from mensagens where texto like 'CAMPANHA%' order by em`))
    .toEqual([{ setor_origem: 'Compras', setor_destino: 'Expedição', par: null, autor_nome: 'Compras Teste' }, { setor_origem: 'Compras', setor_destino: 'Gestão', par: null, autor_nome: 'Compras Teste' }]);

  // RLS: Expedição lê só a sua; Locação não lê nenhuma das duas
  const txt = async login => (await comoQuem(page, login, 'mensagens')).filter(m => /^CAMPANHA/.test(m.texto)).map(m => m.texto).sort();
  expect(await txt('expedicao')).toEqual(['CAMPANHA compras→expedição']);
  expect(await txt('locacao')).toEqual([]);
  expect(await txt('gestao')).toEqual(['CAMPANHA compras→expedição', 'CAMPANHA compras→gestão']);

  // Expedição recebe na tela e responde
  await entrar(page, 'expedicao');
  await page.evaluate(() => cvSel('Compras'));
  await expect(page.locator('#fp')).toContainText('CAMPANHA compras→expedição');
  expect(await page.evaluate(() => M.some(m => /compras→gestão/.test(m.t)))).toBe(false);
  await enviarChat(page, 'Compras', 'CAMPANHA expedição→compras');

  // Locação não vê nada dessas conversas na tela
  await entrar(page, 'locacao');
  expect(await page.evaluate(() => M.filter(m => /^CAMPANHA/.test(m.t)).length)).toBe(0);

  // Gestão vê a conversa entre Compras e Expedição em Conversas e intervém
  await entrar(page, 'admin');
  await page.evaluate(() => { go('chat'); CHN = 'Conversas'; render(); });
  await expect(page.locator('#v select[aria-label="Conversa"]')).toBeVisible();
  const opt = await page.locator('#v select[aria-label="Conversa"] option').allTextContents();
  expect(opt.some(o => /Compras/.test(o) && /Expedição/.test(o))).toBe(true);
  await page.locator('#v select[aria-label="Conversa"]').selectOption({ label: opt.find(o => /Compras/.test(o) && /Expedição/.test(o)) });
  await expect(page.locator('#v .ml')).toContainText('CAMPANHA expedição→compras');
  await page.locator('#cmg').fill('CAMPANHA gestão intervém');
  await page.locator('#cmg').press('Enter');
  await expect.poll(() => sql(page, `select par from mensagens where texto = 'CAMPANHA gestão intervém'`)).toEqual([{ par: 'Compras|Expedição' }]);
  expect(await txt('compras')).toContain('CAMPANHA gestão intervém');
  expect(await txt('expedicao')).toContain('CAMPANHA gestão intervém');
  expect(await txt('locacao')).toEqual([]);
  // um setor não consegue se passar por outro nem criar "intervenção"
  const forja = await page.evaluate(async () => {
    const a = await __cliente('locacao').from('mensagens').insert({ setor_origem: 'Compras', setor_destino: 'Expedição', texto: 'forjada', sistema: false, autor: '00000000-0000-4000-8000-000000000003' });
    const b = await __cliente('locacao').from('mensagens').insert({ setor_origem: 'Locação', setor_destino: 'Compras', par: 'Compras|Expedição', texto: 'forjada2', sistema: false, autor: '00000000-0000-4000-8000-000000000003' });
    return [!!a.error, !!b.error];
  });
  expect(forja).toEqual([true, true]);
  // recarregar: as mensagens continuam
  await entrar(page, 'compras');
  await page.evaluate(() => cvSel('Expedição'));
  await expect(page.locator('#fp')).toContainText('CAMPANHA gestão intervém');
  expect(erros).toEqual([]);
});

test('6. Administração: abre para o admin e fica escondida (e inacessível) para os demais', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'admin');
  await expect(page.locator('#nav button', { hasText: 'Administração' })).toBeVisible();
  await page.evaluate(() => go('adm'));
  await expect(page.locator('#v h1')).toContainText('Administração');
  await expect(page.locator('#v')).toContainText('Gestão Teste');
  for (const u of ['gestao', 'locacao', 'diretoria']) {
    await entrar(page, u);
    await expect(page.locator('#nav button', { hasText: 'Administração' })).toHaveCount(0);
    await page.evaluate(() => go('adm'));
    await expect(page.locator('#v h1')).not.toContainText('Administração');
  }
  expect(erros).toEqual([]);
});
