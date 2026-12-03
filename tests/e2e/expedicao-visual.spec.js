import { test, expect } from '@playwright/test';
import { openAs } from './helpers.js';

// Tela da expedição enxuta: ícones nas linhas, acessórios num pop-up, progresso em uma linha,
// itinerário e dados da entrega fechados por padrão. Pedido de 2026-12-03.
async function abrir(page) {
  const errors = await openAs(page, 'admin');
  await page.evaluate(() => {
    resDlg();
    Object.assign(RN, { rm: '99007', job: 'Job Visual', c: '2027-05-10', d: '2027-05-12', s: 'RESERVADO', l: [{ eq: 'SKYPANEL S60-C', q: 2, o: 'PRÓPRIO', fn: '' }] });
    resSave();
    go('exp');
  });
  await page.getByRole('button', { name: 'Nova expedição' }).click();
  await page.locator('#exdl .row', { hasText: 'Job Visual' }).click();
  await expect(page.locator('#v h1')).toHaveText('RM 99007');
  return errors;
}

test('itinerário e dados da entrega começam fechados; fechado ainda mostra Marcar agora', async ({ page }) => {
  const errors = await abrir(page);
  const itc = page.locator('#v .card.itc');
  await expect(itc.locator('.itl')).toHaveCount(0);
  await expect(itc.getByRole('button', { name: 'Expandir' })).toBeVisible();
  await expect(itc.getByRole('button', { name: 'Marcar agora' })).toBeVisible();
  await itc.getByRole('button', { name: 'Expandir' }).click();
  await expect(itc.locator('.itl')).toBeVisible();
  await expect(itc.getByLabel('Motorista')).toBeHidden();
  await itc.locator('summary', { hasText: 'Dados da entrega' }).click();
  await expect(itc.getByLabel('Motorista')).toBeVisible();
  expect(errors).toEqual([]);
});

test('linhas usam ícones; acessórios abrem num pop-up que volta depois das perguntas', async ({ page }) => {
  const errors = await abrir(page);
  await page.locator('#v button', { hasText: 'Mostrar itens' }).first().click();
  const card = page.locator('#v .card', { has: page.locator('h3', { hasText: 'Conferência' }) }).first();
  await expect(card.locator('.cfp')).toContainText('0 de 6 decididos');
  await expect(card).not.toContainText('Qtd alterada 0');
  const p = page.locator('#v .li:not(.sub)').first();
  for (const [c, n] of [['b-conf', 'Confirmado'], ['b-qtd', 'Alterar quantidade'], ['b-canc', 'Cancelado'], ['b-obs', 'Observações'], ['b-foto', 'Estado e fotos']]) {
    await expect(p.locator('.' + c)).toHaveAttribute('aria-label', n);
    expect((await p.locator('.' + c).textContent()).trim()).toBe('');
  }
  await expect(p).not.toContainText('Pendente');
  await expect(page.locator('#v .li.sub')).toHaveCount(0);           // acessórios não ficam abertos na tela
  const acb = page.locator('#v .acb').first();
  await expect(acb).toContainText('Acessórios 0/5');
  await acb.click();
  const d = page.locator('#dlg');
  await expect(d.locator('.accp .li.sub')).toHaveCount(5);
  await d.locator('.li.sub .b-conf').first().click();
  await expect(d.locator('.li.sub').first()).toHaveClass(/conf/);
  await d.locator('.li.sub .b-canc').nth(1).click();                  // abre a pergunta do motivo
  await d.getByRole('button', { name: 'Faltante' }).click();
  await expect(d.locator('.accp')).toBeVisible();                     // pop-up dos acessórios volta
  await expect(d.locator('.li.sub').nth(1)).toHaveClass(/canc/);
  await d.getByRole('button', { name: 'Fechar' }).click();
  await expect(d).toBeHidden();
  await expect(acb).toContainText('Acessórios 2/5');
  await expect(card.locator('.cfp')).toContainText('2 de 6 decididos');
  expect(errors).toEqual([]);
});
