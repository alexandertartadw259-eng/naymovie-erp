import { expect } from '@playwright/test';

// Abre o app limpo, registra erros de JavaScript e entra com um perfil de teste.
export async function openAs(page, login, { clean = true } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto('/');
  if (clean) {
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  }
  await page.locator(`#lg button[data-u="${login}"]`).click();
  await expect(page.locator('#lg')).toBeHidden();
  return errors;
}

export const go = (page, view) => page.evaluate(v => window.go(v), view);
export const toast = page => page.locator('#toast');
