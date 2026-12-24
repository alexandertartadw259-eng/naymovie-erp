import { test, expect } from '@playwright/test';
import { openAs, go } from './helpers.js';

// Manutenção (2026-12-24): tocar no equipamento abre uma prévia completa; cada "Salvar alterações" do Editar
// grava no histórico o que mudou (de → para), quem e quando.
const d = page => page.locator('#dlg');
const novaMt = page => page.evaluate(() => {
  const eq = EQ[0].n, id = Date.now();
  S.mt.unshift({ id, eq, qty: 1, obs: 'tela trincada', st: 'Entrada', ent: td(), rm: '9902', by_in: 'Fulano', rec: 'Ciclano', hist: [{ ts: Date.now(), st: 'Entrada', by: me() }] });
  save(); render(); return { id, eq };
});

test('tocar no nome abre a prévia com situação, textos, datas, pessoas e histórico', async ({ page }) => {
  const erros = await openAs(page, 'gestao');
  await go(page, 'mt');
  const m = await novaMt(page);
  await page.locator('#mtl .row', { hasText: 'tela trincada' }).locator('.m').click();
  await expect(d(page).locator('h2')).toBeVisible();
  for (const t of ['Entrada', 'Parado há 0 d', 'tela trincada', 'Ainda não informado', 'Quem entregou', 'Fulano', 'Ciclano', 'RM 9902', 'Peças e compras', 'Histórico desta manutenção', 'Manutenções anteriores'])
    await expect(d(page)).toContainText(t);
  await d(page).getByRole('button', { name: 'Editar' }).click();
  await expect(d(page).locator('h2')).toHaveText('Editar manutenção');
  expect(erros).toEqual([]);
  expect(m.id).toBeTruthy();
});

test('salvar o Editar registra cada campo alterado, de → para, e aparece no histórico', async ({ page }) => {
  const erros = await openAs(page, 'gestao');
  await go(page, 'mt');
  const m = await novaMt(page);
  await page.evaluate(id => mtEdit(id), m.id);
  await d(page).locator('#mq2').fill('3');
  await d(page).locator('#mpl').fill('Beltrano');
  await d(page).locator('#ms2').fill('troquei a tela');
  await d(page).locator('#mst').selectOption('Em reparo');
  await d(page).locator('button', { hasText: 'Salvar alterações' }).click();
  const h = await page.evaluate(id => S.mt.find(x => x.id == id).hist, m.id);
  expect(h[0]).toMatchObject({ t: 'Edição', st: 'Em reparo' });
  const ch = Object.fromEntries(h[0].ch.map(x => [x.c, [x.de, x.para]]));
  expect(ch['Quantidade']).toEqual(['1', '3']);
  expect(ch['Quem liberou']).toEqual(['—', 'Beltrano']);
  expect(ch['Manutenção realizada']).toEqual(['—', 'troquei a tela']);
  expect(Object.keys(ch)).toContain('Início do reparo');           // a etapa "Em reparo" preencheu a data
  expect(h[1]).toMatchObject({ st: 'Em reparo' });                   // a troca de etapa continua com a sua linha
  // aparece na prévia e no próprio Editar
  await page.evaluate(id => mtVer(id), m.id);
  await expect(d(page).locator('.tl').first()).toContainText('Quantidade: 1 → 3');
  await expect(d(page).locator('.tl').first()).toContainText('Quem liberou: — → Beltrano');
  await page.evaluate(id => mtEdit(id), m.id);
  await expect(d(page)).toContainText('Histórico (cada alteração salva)');
  await expect(d(page)).toContainText('Manutenção realizada: — → troquei a tela');
  expect(await page.evaluate(() => S.ev[0].txt)).toContain('Manutenção editada: Quantidade');
  expect(erros).toEqual([]);
});

test('salvar sem mudar nada não suja o histórico', async ({ page }) => {
  await openAs(page, 'gestao');
  await go(page, 'mt');
  const m = await novaMt(page);
  await page.evaluate(id => mtEdit(id), m.id);
  await d(page).locator('button', { hasText: 'Salvar alterações' }).click();
  await expect(page.locator('#toast')).toContainText('Nada foi alterado');
  expect(await page.evaluate(id => S.mt.find(x => x.id == id).hist.length, m.id)).toBe(1);
});
