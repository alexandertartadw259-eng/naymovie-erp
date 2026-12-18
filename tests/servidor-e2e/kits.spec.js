import { test, expect } from '@playwright/test';

// Kit montado com busca gravando no banco, com a RM que já usa o kit protegida.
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
const recusas = page => page.evaluate(() => (globalThis.__avisos || []).filter(m => /permiss|alterou|Não foi possível|Falha|inválido/i.test(m)));

test('Estoque muda o kit: grava a ordem, a RM na rua guarda o jogo que saiu e a conferida não troca de lugar', async ({ page }) => {
  const erros = await abrir(page); await entrar(page, 'expedicao');
  const a = await page.evaluate(() => { const e = EQ.find(e => (kitOf(e.n) || []).length >= 3 && !isMode(e.n) && kitOf(e.n).every((k, i, L) => EQ.some(x => x.n == k[0]) && L.findIndex(y => y[0] == k[0]) == i)),
      nova = EQ.find(x => x.n != e.n && kitAces(x.n) && !kitOf(e.n).some(k => k[0] == x.n)).n, x = (id, phase, ac) => ({ id: 'EXP-' + id, rm: String(id), job: 'Filme Exemplo', cli: 'Cliente', sp: td(), rp: addDays(td(), 1), phase, log: [], items: [{ id: id * 100, eq: e.n, qty: 1, es: '', er: '', ...(ac ? { ac } : {}) }] });
    S.ex.unshift(x(9921, 'EM_CAMPO'), x(9922, 'SEPARACAO', { 2: { p: { st: 'conf', by: 'T', ts: 1 } } })); save(); go('eq'); return { eq: e.n, nova, kit: kitOf(e.n).map(k => [...k]) }; });
  await sincronizado(page);
  await entrar(page, 'estoque');   // não pode gravar em RMs: o jogo delas vai no equipamento
  await page.evaluate(n => kitDlg(EQ.findIndex(e => e.n == n)), a.eq);
  await d(page).getByRole('button', { name: `Tirar ${a.kit[0][0]} do kit`, exact: true }).click();
  await page.fill('#kdq', a.nova); await page.locator('#kdr .kdp', { has: page.getByRole('button', { name: 'Adicionar ' + a.nova, exact: true }) }).getByRole('button').click();
  await d(page).getByRole('button', { name: 'Salvar', exact: true }).click(); await sincronizado(page);
  const novo = [...a.kit.slice(1), [a.nova, 1]];
  expect((await sql(page, 'select k.peca, k.qtd from kit_itens k join equipamentos e on e.id = k.equipamento_id where e.nome = $1 order by k.ordem', [a.eq])).map(r => [r.peca, r.qtd])).toEqual(novo);
  // outro setor, com os dados lidos de novo do banco
  await entrar(page, 'expedicao');
  const jogo = rm => page.evaluate(rm => { const t = S.ex.find(x => x.rm == rm).items[0]; return kitOf(t.eq, t); }, rm);
  expect(await jogo('9921')).toEqual(a.kit); expect(await jogo('9922')).toEqual([...a.kit, [a.nova, 1]]);
  expect(await page.evaluate(() => S.ex.find(x => x.rm == '9922').items[0].ac[2].p.st)).toBe('conf');
  await page.evaluate(n => kitDlg(EQ.findIndex(e => e.n == n)), a.eq); await expect(d(page)).toContainText('Só Estoque e Gestão mudam o kit');
  expect(await recusas(page)).toEqual([]); expect(erros).toEqual([]);
});
