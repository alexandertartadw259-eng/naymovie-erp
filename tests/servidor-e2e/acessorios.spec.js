import { test, expect } from '@playwright/test';

// Aba Acessórios gravando no banco: lote, recarregar, desfazer e troca da peça no kit.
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
const v = (page, n) => page.locator('#v').getByRole('button', { name: n, exact: true });

test('Estoque aceita em lote, o banco guarda a quantidade e quem conferiu, e continua após recarregar', async ({ page }) => {
  const erros = await abrir(page); await entrar(page, 'estoque');
  const alvo = await page.evaluate(() => { go('eq'); eqAba('ac'); return acVe().slice(0, ACL).map(a => [a.n, a.precisa]); });
  expect(alvo.length).toBeGreaterThan(0);
  await page.evaluate(() => { if (!acVe().slice(0, ACL).every(a => ACM.has(a.n))) acTodos(); });
  await v(page, `Aceitar jogo completo (${alvo.length})`).click(); await d(page).getByRole('button', { name: 'Aceitar', exact: true }).click();
  await sincronizado(page);
  const lidos = await sql(page, 'select nome, qtd, (extra->\'ac\'->>\'nec\')::int nec, extra->\'ac\'->>\'by\' quem from equipamentos where nome = any($1)', [alvo.map(a => a[0])]);
  const M = new Map(lidos.map(r => [r.nome, r]));
  for (const [n, q] of alvo) expect([n, M.get(n).qtd, M.get(n).nec, !!M.get(n).quem]).toEqual([n, q, q, true]);
  // outra pessoa entra e vê certo, sem poder corrigir
  await entrar(page, 'locacao'); await page.evaluate(() => { go('eq'); eqAba('ac'); acFil('ok'); });
  expect(await page.evaluate(([n, q]) => { const a = acUm(n); return [a.tem, a.sit == 'ok' || a.precisa > q]; }, alvo[0])).toEqual([alvo[0][1], true]);
  await expect(page.locator('#acl .steps button')).toHaveCount(0);
  expect(await recusas(page)).toEqual([]); expect(erros).toEqual([]);
});

test('contagem menor grava e Desfazer volta ao que era no banco', async ({ page }) => {
  const erros = await abrir(page); await entrar(page, 'estoque');
  const a = await page.evaluate(() => { go('eq'); eqAba('ac'); const a = acVe().find(a => a.precisa > 1 && !isMode(a.n)); acGrava([{ n: a.n, q: a.precisa - 1 }]); return a; });
  await v(page, 'Desfazer').or(page.locator('#acdesf button')).first().click();
  await sincronizado(page);
  expect(await sql(page, "select qtd, extra ? 'ac' tem from equipamentos where nome = $1", [a.n])).toEqual([{ qtd: a.tem, tem: false }]);
  await page.evaluate(a => acGrava([{ n: a.n, q: a.precisa - 1 }]), a); await sincronizado(page);
  expect((await sql(page, 'select qtd from equipamentos where nome = $1', [a.n]))[0].qtd).toBe(a.precisa - 1);
  expect(await page.evaluate(n => acUm(n).sit, a.n)).toBe('falta');
  expect(await recusas(page)).toEqual([]); expect(erros).toEqual([]);
});

test('peça fora de Equipamentos: cadastrar cria o equipamento, ligar troca a peça no kit', async ({ page }) => {
  const erros = await abrir(page); await entrar(page, 'estoque');
  const eq = await page.evaluate(() => { const e = EQ.find(e => e.q > 0 && !kitOf(e.n)); S.kitx[e.n] = [['Peça  Sumida Um', 2], ['Peça Sumida Dois', 1]]; save(); go('eq'); eqAba('ac'); acFil('sem'); return [e.n, e.q]; });
  await sincronizado(page);
  await page.evaluate(() => acCadastrar('Peça  Sumida Um')); await sincronizado(page);
  await page.evaluate(() => acTroca('Peça Sumida Dois', 'Peça Sumida Um')); await sincronizado(page);
  expect(await sql(page, 'select k.peca, k.qtd from kit_itens k join equipamentos e on e.id = k.equipamento_id where e.nome = $1 order by k.ordem', [eq[0]])).toEqual([{ peca: 'Peça Sumida Um', qtd: 2 }, { peca: 'Peça Sumida Um', qtd: 1 }]);
  expect((await sql(page, "select qtd from equipamentos where nome = 'Peça Sumida Um'"))[0].qtd).toBe(eq[1] * 2);
  expect(await page.evaluate(() => acUm('Peça Sumida Um').sit)).toBe('acertar');   // o jogo cresceu: pede nova conferência
  expect(await recusas(page)).toEqual([]); expect(erros).toEqual([]);
});
