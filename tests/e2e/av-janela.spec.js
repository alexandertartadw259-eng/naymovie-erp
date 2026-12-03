import { test, expect } from '@playwright/test';
import { openAs, go } from './helpers.js';

// Janela do item em Disponibilidade: resposta clara, conta do período, quem está usando em linhas,
// pré-reservas separadas, "Hoje" em linhas, sem "RM" vazio.
const ITEM = 'SKYPANEL S60-C', A = '2027-02-01', B = '2027-02-03';

test('janela do item organiza resposta, conta, uso no período e hoje', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await page.evaluate(async ([A, B, ITEM]) => {
    for (const [s, q] of [['RESERVADO', 2], ['PRÉ-RESERVA', 1]]) {
      resDlg();
      Object.assign(RN, { job: 'Teste ' + s, c: A, d: B, s, l: [{ eq: ITEM, q, o: 'PRÓPRIO', fn: '' }] });
      await resSave();
    }
    Object.assign(AV, { n: 'Fulano', a: A, b: B, q: 1 });
  }, [A, B, ITEM]);
  await go(page, 'av');
  await page.getByPlaceholder('Buscar por nome ou patrimônio').fill(ITEM);
  await page.locator('#avl .row', { has: page.locator('b', { hasText: ITEM }) }).first().click();
  const d = page.locator('#dlg');

  await expect(d.locator('.avres')).toContainText('Dá para reservar');
  await expect(d.locator('.avres')).toContainText('01/02');
  const conta = d.locator('.avconta');
  await expect(conta).toContainText('Estoque total');
  await expect(conta).toContainText('Reservado / na rua');
  await expect(conta).toContainText('Livre');

  const uso = d.locator('.avuso .avl', { hasText: 'Teste RESERVADO' });
  await expect(uso).toContainText('2 un');
  await expect(uso).toContainText('Reservado');
  await expect(uso).not.toContainText('RM');              // reserva sem número não mostra "RM" vazio

  const pre = d.locator('.avpre');
  await expect(pre).toContainText('não descontam do estoque');
  await expect(pre.locator('.avl', { hasText: 'Teste PRÉ-RESERVA' })).toContainText('1 un');
  await expect(d.locator('.avuso .avl', { hasText: 'Teste PRÉ-RESERVA' })).toHaveCount(0);

  await expect(d.locator('.avhoje .avl', { hasText: 'No estoque' })).toHaveCount(1);
  await d.getByRole('button', { name: 'Pré-reservar 1 para Fulano' }).click();
  await expect(d).toBeHidden();
  expect(await page.evaluate(() => S.res.filter(r => r.job == 'Fulano').map(r => r.s + ' ' + r.q))).toEqual(['PRÉ-RESERVA 1']);
  expect(errors).toEqual([]);
});
