import { test, expect } from '@playwright/test';
import { openAs } from './helpers.js';

// A janela de "Nova reserva" (e todas as do #dlg) abre no centro da tela.
test('janela de nova reserva abre centralizada', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await page.evaluate(() => resDlg());
  const d = page.locator('#dlg');
  await expect(d).toBeVisible();
  await page.waitForTimeout(300);                      // fim da animação de abertura
  const b = await d.boundingBox(), v = page.viewportSize();
  expect(Math.abs(b.x + b.width / 2 - v.width / 2)).toBeLessThan(4);
  expect(Math.abs(b.y + b.height / 2 - v.height / 2)).toBeLessThan(4);
  expect(errors).toEqual([]);
});

// Tocar na borda interna da janela (o espaçamento em volta do conteúdo) não pode fechá-la; tocar fora, no fundo escuro, fecha.
test('toque na borda da janela não fecha; toque fora fecha', async ({ page }) => {
  await openAs(page, 'admin');
  await page.evaluate(() => resDlg());
  const d = page.locator('#dlg');
  await expect(d).toBeVisible();
  await page.waitForTimeout(300);
  const b = await d.boundingBox();
  for (const [x, y] of [[b.x + 4, b.y + b.height / 2], [b.x + b.width - 4, b.y + b.height / 2], [b.x + b.width / 2, b.y + 4], [b.x + b.width / 2, b.y + b.height - 4]]) {
    await page.mouse.click(x, y);
    await expect(d).toBeVisible();
  }
  await page.mouse.click(Math.max(2, b.x / 2), Math.max(2, b.y / 2));
  await expect(d).toBeHidden();
});
