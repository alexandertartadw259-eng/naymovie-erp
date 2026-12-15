import { test, expect } from '@playwright/test';
import { openAs, go } from './helpers.js';

// Aba Conflitos em Equipamentos (spec docs/superpowers/specs/2026-12-15-conflitos-design.md)
const ITEM = 'SKYPANEL S60-C';

// semeia uma reserva própria e redesenha
async function semear(page, linhas) {
  await page.evaluate(L => { L.forEach(l => S.res.push({ v: 'teste', o: 'PRÓPRIO', fn: '', ...l })); save(); render(); }, linhas);
}
const hoje = page => page.evaluate(() => td());
const somar = (page, iso, n) => page.evaluate(([i, n]) => addDays(i, n + 1), [iso, n]);
const abrirConflitos = async page => { await go(page, 'eq'); await page.locator('#v .tabs button', { hasText: 'Conflitos' }).click(); };

test('aba Conflitos lista o conflito e abre a ficha do modelo', async ({ page }) => {
  const errors = await openAs(page, 'gestao');
  const h = await hoje(page), q = await page.evaluate(n => EQ.find(e => e.n == n).q, ITEM);
  await semear(page, [{ s: 'RESERVADO', rm: '99001', job: 'CONFLITO TESTE', eq: ITEM, q: q + 5, c: h, d: await somar(page, h, 2) }]);
  await abrirConflitos(page);
  const sec = page.locator('#v .cfsec', { hasText: 'Reservado acima do estoque' });
  await expect(sec).toBeVisible();
  const linha = sec.locator('.row', { hasText: ITEM });
  await expect(linha).toContainText('99001');
  await linha.locator('.m').click();
  await expect(page.locator('#dlg')).toBeVisible();
  await expect(page.locator('#dlg h2')).toContainText(ITEM);
  expect(errors).toEqual([]);
});

test('filtro Avisos esconde os críticos', async ({ page }) => {
  await openAs(page, 'gestao');
  const h = await hoje(page), q = await page.evaluate(n => EQ.find(e => e.n == n).q, ITEM);
  await semear(page, [{ s: 'RESERVADO', rm: '99002', job: 'CRITICO', eq: ITEM, q: q + 5, c: h, d: await somar(page, h, 2) }]);
  await abrirConflitos(page);
  await page.locator('#v .cff button', { hasText: 'Avisos' }).click();
  await expect(page.locator('#v .cfsec', { hasText: 'Reservado acima do estoque' })).toHaveCount(0);
});

test('job com < aparece como texto', async ({ page }) => {
  await openAs(page, 'gestao');
  const h = await hoje(page), ontem = await somar(page, h, -1);
  await semear(page, [{ s: 'RESERVADO', rm: '99003', job: '<b>X</b>', eq: ITEM, q: 1, c: ontem, d: await somar(page, h, 3) }]);
  await abrirConflitos(page);
  await expect(page.locator('#v .cfsec', { hasText: 'Saída não registrada' })).toContainText('<b>X</b>');
});

test('modelo com conflito tem ! na lista', async ({ page }) => {
  await openAs(page, 'gestao');
  const h = await hoje(page), q = await page.evaluate(n => EQ.find(e => e.n == n).q, ITEM);
  await semear(page, [{ s: 'RESERVADO', rm: '99004', job: 'LISTA', eq: ITEM, q: q + 5, c: h, d: await somar(page, h, 2) }]);
  await go(page, 'eq');
  await page.fill('#sq_eq', 'SKYPANEL S60-C');
  await expect(page.locator('#eql .row', { hasText: ITEM }).first().locator('.chip.cfx')).toBeVisible();
});
