import { test, expect } from '@playwright/test';
import { openAs, go } from './helpers.js';

// Buscas das listas: abreviação acha o equipamento, ele vem primeiro, e listas longas têm "Mostrar mais".
test('Equipamentos: "sky60" traz o SKYPANEL S60-C em primeiro', async ({ page }) => {
  await openAs(page, 'admin');
  await go(page, 'eq');
  await page.locator('#sq_eq').fill('sky60');
  await expect(page.locator('#v .row.c b').first()).toHaveText(/^SKYPANEL S60-C(KIT)?$/);
});

test('Disponibilidade: "sky60" traz o SKYPANEL S60-C em primeiro', async ({ page }) => {
  await openAs(page, 'admin');
  await go(page, 'av');
  await page.getByPlaceholder('Buscar por nome ou patrimônio').fill('sky60');
  await expect(page.locator('#avl .row b').first()).toHaveText(/^SKYPANEL S60-C(KIT)?$/);
});

test('Equipamentos: lista longa mostra mais ao pedir', async ({ page }) => {
  await openAs(page, 'admin');
  await go(page, 'eq');
  const linhas = page.locator('#v .row.c');
  const antes = await linhas.count();
  expect(antes).toBe(60);
  await page.getByRole('button', { name: /Mostrar mais/ }).click();
  await expect(linhas).toHaveCount(120);
});

test('Disponibilidade: lista longa mostra mais ao pedir', async ({ page }) => {
  await openAs(page, 'admin');
  await go(page, 'av');
  const linhas = page.locator('#avl .row');
  expect(await linhas.count()).toBe(50);
  await page.locator('#avl').getByRole('button', { name: /Mostrar mais/ }).click();
  await expect(linhas).toHaveCount(100);
});

test('Nova reserva: "sky60" no campo do equipamento sugere o SKYPANEL S60-C primeiro', async ({ page }) => {
  await openAs(page, 'admin');
  await page.evaluate(() => resDlg());
  await page.locator('#dlg .epl').first().fill('sky60');
  await expect(page.locator('#dlg .el button').first()).toContainText('SKYPANEL S60-C');
  expect(await page.locator('#dlg .el button').count()).toBeGreaterThan(8);
});
