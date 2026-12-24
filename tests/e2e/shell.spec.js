import { test, expect } from '@playwright/test';
import { openAs } from './helpers.js';

test('entra como admin e vê o Painel', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await expect(page.locator('#v h1')).toHaveText('Painel');
  await expect(page.locator('#nav .nb')).toHaveCount(14);   // inclui Minhas frentes (triagem de BO) e Acessos
  expect(errors).toEqual([]);
});

test('setor Locação não vê o Painel', async ({ page }) => {
  const errors = await openAs(page, 'locacao');
  await expect(page.locator('#v h1')).not.toHaveText('Painel');
  await expect(page.locator('#nav .nb', { hasText: 'Painel' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('tema alterna', async ({ page }) => {
  await openAs(page, 'admin');
  const before = await page.evaluate(() => document.documentElement.dataset.theme || '');
  await page.getByRole('button', { name: 'Alternar tema' }).click();
  const after = await page.evaluate(() => document.documentElement.dataset.theme);
  expect(after).toBeTruthy();
  expect(after).not.toBe(before);
});

test('celular: gaveta do menu abre e fecha', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'só no celular');
  await openAs(page, 'admin');
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.locator('body')).toHaveClass(/open/);
  await page.locator('#bd').click({ position: { x: 350, y: 300 } });
  await expect(page.locator('body')).not.toHaveClass(/open/);
});
