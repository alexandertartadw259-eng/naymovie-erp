import { test, expect } from '@playwright/test';
import { openAs, go } from './helpers.js';

const ITEM = 'SKYPANEL S60-C', A = '2027-02-01', B = '2027-02-03';

async function livres(page) {
  await go(page, 'av');
  await page.locator('#v input[type=date]').nth(0).fill(A);
  await page.locator('#v input[type=date]').nth(0).dispatchEvent('change');
  await page.locator('#v input[type=date]').nth(1).fill(B);
  await page.locator('#v input[type=date]').nth(1).dispatchEvent('change');
  await page.getByPlaceholder('Buscar por nome ou patrimônio').fill(ITEM);
  const chip = page.locator('#avl .row', { has: page.locator('b', { hasText: ITEM }) }).first().locator('.chip').last();
  const txt = await chip.textContent();
  return Number(/· (-?\d+)\//.exec(txt)[1]);
}

async function reservar(page, status, q) {
  await page.evaluate(([s, q, A, B, ITEM]) => {
    resDlg();
    Object.assign(RN, { job: 'Teste ' + s, c: A, d: B, s, l: [{ eq: ITEM, q, o: 'PRÓPRIO', fn: '' }] });
    resSave();
  }, [status, q, A, B, ITEM]);
}

test('reserva desconta na disponibilidade', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  const antes = await livres(page);
  await reservar(page, 'RESERVADO', 2);
  expect(await livres(page)).toBe(antes - 2);
  expect(errors).toEqual([]);
});

test('pré-reserva não desconta e aparece em Equipamentos', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  const antes = await livres(page);
  await reservar(page, 'PRÉ-RESERVA', 1);
  expect(await livres(page)).toBe(antes);
  await go(page, 'eq');
  await page.locator('#sq_eq').fill(ITEM);
  await expect(page.locator('#eql .row', { hasText: ITEM }).first()).toContainText('Pré-reserva 1');
  expect(errors).toEqual([]);
});

test('PDF da RM baixa com o nome do documento', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await page.evaluate(() => { orcNew(); orcSet('num', '123'); orcSet('cli', 'Cliente Teste'); orcItem(0, 'd', 'SKYPANEL S60-C'); });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Baixar PDF' }).click()]);
  expect(dl.suggestedFilename()).toBe('RM-000123-A.pdf');
  const path = await dl.path();
  const { statSync } = await import('node:fs');
  expect(statSync(path).size).toBeGreaterThan(10_000);
  expect(errors).toEqual([]);
});

test('busca de equipamentos tolera erro de digitação', async ({ page }) => {
  await openAs(page, 'admin');
  await go(page, 'eq');
  await page.locator('#sq_eq').fill('aputre 600');
  const first = page.locator('#eql .row b').first();
  await expect(first).toContainText('APUTURE');
  await expect(first).toContainText('600');
});

test('calendário alterna semana e mês sem erro', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await go(page, 'cal');
  await page.getByRole('button', { name: 'Mês' }).click();
  await expect(page.locator('.cal.cm')).toBeVisible();
  await page.getByRole('button', { name: 'Semana' }).click();
  await expect(page.locator('.cal.cw')).toBeVisible();
  expect(errors).toEqual([]);
});
