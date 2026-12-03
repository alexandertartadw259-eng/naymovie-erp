import { test, expect } from '@playwright/test';
import { openAs, toast } from './helpers.js';

// Vendas simultâneas: quem salvou primeiro garante; no outro formulário o item fica travado
// até mudar a quantidade, tirar o item ou salvar como PRÉ-RESERVA.
const ITEM = 'SKYPANEL S60-C', A = '2027-04-01', B = '2027-04-03';

async function encherEstoque(page) {
  return page.evaluate(async ([A, B, ITEM]) => {
    const F = use(ITEM, A, B).free;
    resDlg();
    Object.assign(RN, { job: 'Primeira', c: A, d: B, s: 'RESERVADO', l: [{ eq: ITEM, q: F, o: 'PRÓPRIO', fn: '' }] });
    await resSave();
    resDlg();
    Object.assign(RN, { job: 'Segunda', c: A, d: B, s: 'RESERVADO', l: [{ eq: ITEM, q: 1, o: 'PRÓPRIO', fn: '' }] });
    resR();
    return F;
  }, [A, B, ITEM]);
}

test('item sem estoque fica travado e o formulário não fecha nem salva', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await encherEstoque(page);
  const d = page.locator('#dlg');
  await expect(d.locator('.rtrav')).toContainText('Travado');
  await expect(d.locator('.rtrav')).toContainText('só há 0');
  await d.locator('#rfSave').click();
  await expect(toast(page)).toContainText('Item travado');
  await expect(d).toBeVisible();
  expect(await page.evaluate(() => S.res.filter(r => r.job == 'Segunda').length)).toBe(0);

  await d.locator('select').filter({ has: page.locator('option', { hasText: 'PRÉ-RESERVA' }) }).first().selectOption('PRÉ-RESERVA');
  await expect(d.locator('.rtrav')).toHaveCount(0);
  await d.locator('#rfSave').click();
  await expect(d).toBeHidden();
  expect(await page.evaluate(() => S.res.filter(r => r.job == 'Segunda').map(r => r.s))).toEqual(['PRÉ-RESERVA']);
  expect(errors).toEqual([]);
});

test('trava sai sozinha quando o estoque libera ou quando tira o item', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await encherEstoque(page);
  const d = page.locator('#dlg');
  await expect(d.locator('.rtrav')).toHaveCount(1);
  await page.evaluate(() => { S.res = S.res.filter(r => r.job != 'Primeira'); resLiv(); });
  await expect(d.locator('.rtrav')).toHaveCount(0);
  await expect(d.locator('.rlv')).toContainText('livre(s) no período');
  await d.locator('#rfSave').click();
  await expect(d).toBeHidden();
  expect(await page.evaluate(() => S.res.filter(r => r.job == 'Segunda').map(r => r.s))).toEqual(['RESERVADO']);
  expect(errors).toEqual([]);
});

test('aviso do banco (outra pessoa salvou antes) trava o item com o número que o banco mandou', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await page.evaluate(([A, B, ITEM]) => {
    resDlg();
    Object.assign(RN, { job: 'Terceira', c: A, d: B, s: 'RESERVADO', l: [{ eq: ITEM, q: 2, o: 'PRÓPRIO', fn: '' }] });
    resR();
    resTravar({ tipo: 'estoque', eq: ITEM, livre: 1 });
  }, [A, B, ITEM]);
  const d = page.locator('#dlg');
  await expect(d.locator('.rtrav')).toContainText('só há 1');
  await d.locator('.rq').first().fill('1');
  await expect(d.locator('.rtrav')).toHaveCount(0);
  expect(errors).toEqual([]);
});
