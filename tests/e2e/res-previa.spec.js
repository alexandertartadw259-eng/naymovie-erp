import { test, expect } from '@playwright/test';
import { openAs, go } from './helpers.js';

// Reservas: tocar numa reserva abre a prévia (só leitura) com tudo dela; "Editar reserva" abre o formulário.
test('reserva abre prévia completa e o botão Editar reserva abre o formulário', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await page.evaluate(async () => {
    resDlg();
    Object.assign(RN, { rm: '9911', job: 'Prévia Teste', c: '2027-03-01', d: '2027-03-04', s: 'RESERVADO',
      l: [{ eq: 'SKYPANEL S60-C', q: 2, o: 'PRÓPRIO', fn: '' }, { eq: 'Grua alugada', q: 1, o: 'TERCEIRO', fn: 'Locadora Z' }] });
    await resSave();
  });
  await go(page, 'res');
  await page.locator('#v .row.c', { hasText: 'Prévia Teste' }).first().click();
  const d = page.locator('#dlg');
  await expect(d.locator('h2')).toContainText('RM 9911 · Prévia Teste');
  await expect(d).toContainText('01/03/27');
  await expect(d).toContainText('04/03/27');
  await expect(d).toContainText('4 dias');
  const sky = d.locator('.avl', { hasText: 'SKYPANEL S60-C' });
  await expect(sky).toContainText('2 un');
  await expect(sky).toContainText('Nosso estoque');
  await expect(d.locator('.avl', { hasText: 'Grua alugada' })).toContainText('Terceiro · Locadora Z');
  await expect(d.locator('input, select')).toHaveCount(0);           // prévia não tem campos para editar
  await d.getByRole('button', { name: 'Editar reserva' }).click();
  await expect(d.locator('.epl').first()).toHaveValue('SKYPANEL S60-C');
  await expect(d.getByRole('button', { name: 'Salvar alterações' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('prévia da reserva tem Gerar RM, que cria a RM com os dados da reserva', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await page.evaluate(async () => {
    resDlg();
    Object.assign(RN, { rm: '9912', job: 'Prévia RM', c: '2027-03-01', d: '2027-03-04', s: 'RESERVADO', l: [{ eq: 'SKYPANEL S60-C', q: 2, o: 'PRÓPRIO', fn: '' }] });
    await resSave();
  });
  await go(page, 'res');
  await page.locator('#v .row.c', { hasText: 'Prévia RM' }).first().click();
  await page.locator('#dlg').getByRole('button', { name: 'Gerar RM' }).click();
  const o = await page.evaluate(() => { const o = S.orc[0]; return { num: o.num, job: o.job, ini: o.ini, fim: o.fim, items: o.items } });
  expect(o).toEqual({ num: 9912, job: 'Prévia RM', ini: '2027-03-01', fim: '2027-03-04', items: [{ q: 2, d: 'SKYPANEL S60-C' }] });
  expect(errors).toEqual([]);
});
