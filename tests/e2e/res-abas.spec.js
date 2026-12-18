import { test, expect } from '@playwright/test';
import { openAs, go } from './helpers.js';

// Reservas: uma aba para cada situação, na ordem em que a reserva anda. Pedido de 2026-12-18.
const abas = page => page.locator('#v .tabs button');
const aba = (page, n) => abas(page).filter({ hasText: n }).click();
const semear = page => page.evaluate(() => {
  const r = (rm, s, eq = 'SKYPANEL S60-C') => ({ s, rm, job: 'Job ' + rm, v: 'Bia', eq, q: 1, c: '2027-05-10', d: '2027-05-12', o: 'PRÓPRIO', fn: '' });
  RES.length = 0; S.res = [r('901', 'PRÉ-RESERVA'), r('902', 'RESERVADO'), r('903', 'ALUGADO'), r('904', 'DEVOLVIDO'), r('905', 'CANCELADO'),
    r('906', 'RESERVADO'), r('906', 'ALUGADO', 'SKYPANEL S30-C')];   // 906: metade já saiu
  go('res');
});

test('abas na ordem do fluxo, cada situação só na sua', async ({ page }) => {
  const erros = await openAs(page, 'admin'); await semear(page);
  await expect(abas(page)).toHaveText(['Pré-reservas (1)', 'Reservadas (1)', 'Alugadas (2)', 'Devolvidas (1)', 'Canceladas (1)']);
  await expect(abas(page).nth(1)).toHaveClass('on');
  for (const [n, rms] of [['Pré-reservas', ['901']], ['Reservadas', ['902']], ['Alugadas', ['903', '906']], ['Devolvidas', ['904']], ['Canceladas', ['905']]]) {
    await aba(page, n);
    expect((await page.locator('#rl .row.c b').allTextContents()).map(t => t.match(/RM (\d+)/)[1]).sort()).toEqual(rms);
  }
  await aba(page, 'Alugadas'); await expect(page.locator('#rl .row.c', { hasText: 'RM 906' })).toContainText('2 equipamentos');   // inteira, sem dividir
  expect(erros).toEqual([]);
});

test('salvar leva para a aba da situação nova, e a busca continua', async ({ page }) => {
  await openAs(page, 'admin'); await semear(page); await aba(page, 'Pré-reservas');
  await page.locator('#rl .row.c').click(); await page.locator('#dlg button', { hasText: 'Editar reserva' }).click();
  await page.evaluate(async () => { RN.s = 'RESERVADO'; await resSave(); });
  await expect(page.locator('#v .tabs .on')).toHaveText('Reservadas (2)'); await expect(page.locator('#rl')).toContainText('RM 901');
  await page.fill('#sq_res', '902'); await expect(page.locator('#rl .row.c')).toHaveCount(1);
  await page.setViewportSize({ width: 375, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
