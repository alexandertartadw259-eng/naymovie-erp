import { test, expect } from '@playwright/test';

// Acessório não encontrado gravando no banco, com cada setor fazendo a sua parte.
const sql = (page, q, p = []) => page.evaluate(([q, p]) => globalThis.__pg.query(q, p).then(r => r.rows), [q, p]);
const d = page => page.locator('#dlg');
test.use({ actionTimeout: 15000 });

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
async function sincronizado(page) {
  await page.waitForTimeout(900);
  await expect.poll(() => page.evaluate(() => !st.store.pendente()), { timeout: 15000 }).toBe(true);
}
const avisos = page => page.evaluate(() => globalThis.__avisos || []);
const recusas = page => page.evaluate(() => (globalThis.__avisos || []).filter(m => /permiss|alterou|Não foi possível|Falha|inválido/i.test(m)));
const fk = page => sql(page, "select equipamento, peca, qtd, aberta, extra->>'po' po from faltas_conhecidas where rm = '9911' order by criado_em");
const card = page => page.locator('#v .pro').first();

test('Expedição não encontra, Estoque pede compra, Compras recebe; Manutenção encontra o outro', async ({ page }) => {
  const erros = await abrir(page); await entrar(page, 'expedicao');
  const a = await page.evaluate(() => { const a = acTodosL().find(a => a.tem != null && a.usos.length && !isMode(a.n) && EQ.find(e => e.n == a.usos[0].eq).q > 0), eq = a.usos[0].eq;
    S.ex.unshift({ id: 'EXP-9911', rm: '9911', job: 'Filme Exemplo', cli: 'Cliente', sp: td(), rp: addDays(td(), 1), phase: 'SEPARACAO', hist: [], items: [{ id: 991101, eq, qty: 1, ck_s: {}, ck_r: {}, es: '', er: '' }] });
    save(); openEx('EXP-9911'); return { n: a.n, eq, q: EQ.find(e => e.n == a.n).q, idx: kitOf(eq).findIndex(k => k[0] == a.n) }; });
  await sincronizado(page);
  await page.evaluate(i => { accDlg(991101); lnCancGo(991101, String(i), 'Faltante'); }, a.idx); await sincronizado(page);
  expect(await fk(page)).toEqual([{ equipamento: a.eq, peca: a.n, qtd: expect.any(Number), aberta: true, po: null }]);
  expect((await sql(page, 'select qtd from equipamentos where nome = $1', [a.n]))[0].qtd).toBe(a.q);   // o cadastro não muda
  await page.evaluate(() => close_());

  await entrar(page, 'estoque'); await page.evaluate(() => proDe(''));
  await card(page).getByRole('button', { name: 'Não achamos: pedir compra' }).click(); await d(page).getByRole('button', { name: 'Pedir compra', exact: true }).click();
  await sincronizado(page);
  const [f] = await fk(page), po = await sql(page, 'select equipamento, peca, qtd, etapa from pedidos_compra where codigo = $1', [f.po]);
  expect(po).toEqual([{ equipamento: a.eq, peca: a.n, qtd: f.qtd, etapa: 'Solicitado' }]);

  // recusado por Diretoria: volta a procurar sem ninguém mexer no alerta, e a Manutenção encontra
  await sql(page, "update pedidos_compra set etapa = 'Recusado' where codigo = $1", [f.po]);
  await entrar(page, 'manutencao'); await page.evaluate(() => proDe(''));
  await expect(card(page)).toContainText('foi recusado');
  await card(page).getByRole('button', { name: 'Encontrei' }).click();
  if (f.qtd > 1) await d(page).getByRole('button', { name: 'Salvar', exact: true }).click();
  await sincronizado(page);
  expect((await fk(page))[0].aberta).toBe(false);
  expect(await recusas(page)).toEqual([]); expect(erros).toEqual([]);
});

test('contagem menor no Estoque grava o jogo completo e a diferença em busca', async ({ page }) => {
  const erros = await abrir(page); await entrar(page, 'estoque');
  const a = await page.evaluate(() => { go('eq'); eqAba('ac'); const a = acTodosL().find(a => a.sit == 'acertar' && a.precisa > 2 && !isMode(a.n)); acContagem(a.n, a.precisa - 2); return a; });
  await sincronizado(page);
  expect(await sql(page, "select qtd, (extra->'ac'->>'nec')::int nec from equipamentos where nome = $1", [a.n])).toEqual([{ qtd: a.precisa, nec: a.precisa }]);
  expect(await sql(page, 'select qtd, aberta, idx from faltas_conhecidas where peca = $1', [a.n])).toEqual([{ qtd: 2, aberta: true, idx: 'est' }]);
  await entrar(page, 'locacao');
  expect(await page.evaluate(n => [use(n, td(), td()).proc, acUm(n).tem], a.n)).toEqual([2, a.precisa - 2]);
  expect(await recusas(page)).toEqual([]); expect(erros).toEqual([]);
});
