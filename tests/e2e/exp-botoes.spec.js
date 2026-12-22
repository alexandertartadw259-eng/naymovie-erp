import { test, expect } from '@playwright/test';
import { openAs } from './helpers.js';

// Expedição enxuta: Itinerário, Histórico e Chat viram botões no topo, cada um abre um pop-up.
// Na página ficam só o status (aviso da fase e etapas) e a conferência. Pedido de 2026-12-22.
async function abrir(page) {
  const errors = await openAs(page, 'admin');
  await page.evaluate(() => {
    resDlg();
    Object.assign(RN, { rm: '99011', job: 'Job Botões', c: '2027-05-10', d: '2027-05-12', s: 'RESERVADO', l: [{ eq: 'SKYPANEL S60-C', q: 2, o: 'PRÓPRIO', fn: '' }] });
    resSave();
    go('exp');
  });
  await page.getByRole('button', { name: 'Nova expedição' }).click();
  await page.locator('#exdl .row', { hasText: 'Job Botões' }).click();
  await expect(page.locator('#v h1')).toHaveText('RM 99011');
  return errors;
}
const bar = page => page.locator('#v #exbt');
const dlg = page => page.locator('#dlg');

test('a página mostra só status e conferência; os três botões ficam antes do status', async ({ page }) => {
  const errors = await abrir(page);
  await expect(bar(page).getByRole('button', { name: /Itinerário/ })).toBeVisible();
  await expect(bar(page).getByRole('button', { name: /Histórico/ })).toBeVisible();
  await expect(bar(page).getByRole('button', { name: /Chat/ })).toBeVisible();
  // a barra vem antes do aviso da fase
  const ordem = await page.evaluate(() => { const b = document.querySelector('#v #exbt'), r = document.querySelector('#v .rmb'); return !!(b && r && (b.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING)); });
  expect(ordem).toBe(true);
  await expect(page.locator('#v .rmb')).toBeVisible();
  await expect(page.locator('#v .fases')).toBeVisible();
  await expect(page.locator('#v h3', { hasText: 'Conferência' }).first()).toBeVisible();
  // o resto saiu da página
  await expect(page.locator('#v .card.itc')).toHaveCount(0);
  await expect(page.locator('#v details', { hasText: 'Histórico da RM' })).toHaveCount(0);
  await expect(page.locator('#v h3', { hasText: 'Chat desta expedição' })).toHaveCount(0);
  await expect(page.locator('#v .ml')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('itinerário: Marcar agora fica ao lado; o pop-up tem trechos, transporte e dados da entrega', async ({ page }) => {
  const errors = await abrir(page);
  const bt = bar(page).getByRole('button', { name: /Itinerário/ });
  await expect(bt).toContainText('nenhum trecho marcado');
  await bar(page).getByRole('button', { name: 'Marcar agora' }).click();
  await expect(bt).toContainText('Saiu do depósito (1/5)');
  await bt.click();
  await expect(dlg(page).locator('h2')).toHaveText('Itinerário e acompanhamento');
  await expect(dlg(page).locator('.itl li')).toHaveCount(5);
  await expect(dlg(page).getByRole('button', { name: /Expandir|Recolher/ })).toHaveCount(0);
  // marcar dentro do pop-up atualiza o pop-up e o botão
  await dlg(page).getByRole('button', { name: 'Marcar agora' }).click();
  await expect(dlg(page).locator('.itl li.done')).toHaveCount(2);
  await expect(dlg(page)).toBeVisible();
  await dlg(page).locator('summary', { hasText: 'Dados da entrega' }).click();
  await dlg(page).getByLabel('Motorista').fill('João');
  await dlg(page).getByLabel('Motorista').press('Tab');
  expect(await page.evaluate(() => S.ex.find(e => e.rm == '99011').it.mot)).toBe('João');
  // transporte do cliente: some o Marcar agora ao lado
  await dlg(page).getByRole('radio', { name: 'Transporte do cliente' }).check();
  await expect(dlg(page)).toContainText('retira e devolve');
  await dlg(page).getByRole('button', { name: 'Fechar' }).click();
  await expect(dlg(page)).toBeHidden();
  await expect(bar(page).getByRole('button', { name: /Itinerário/ })).toContainText('Transporte do cliente');
  await expect(bar(page).getByRole('button', { name: 'Marcar agora' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('histórico: o botão resume e o pop-up lista os registros da RM', async ({ page }) => {
  const errors = await abrir(page);
  const bt = bar(page).getByRole('button', { name: /Histórico/ });
  await expect(bt).toContainText(/1 registro/);
  await bt.click();
  await expect(dlg(page).locator('h2')).toHaveText('Histórico da RM');
  await expect(dlg(page)).toContainText('Expedição iniciada');
  await dlg(page).getByRole('button', { name: 'Fechar' }).click();
  await expect(dlg(page)).toBeHidden();
  expect(errors).toEqual([]);
});

test('chat: bolinha de novas, pop-up com o chat da RM e marca como lido', async ({ page }) => {
  const errors = await abrir(page);
  const bt = bar(page).getByRole('button', { name: /Chat/ });
  await expect(bt.locator('.exn')).toHaveCount(0);
  await page.evaluate(() => { M.push({ ch: 'RM 99011', t: 'Cliente chega 13h', by: 'Fulano', f: 'Locação', ts: Date.now() }); ml(); });
  await expect(bt.locator('.exn')).toHaveText('1');
  await bt.click();
  await expect(dlg(page).locator('h2')).toHaveText('Chat desta expedição');
  await expect(dlg(page).locator('.ml')).toContainText('Cliente chega 13h');
  await dlg(page).getByPlaceholder('Mensagem para RM 99011').fill('Separando agora');
  await dlg(page).getByRole('button', { name: 'Enviar' }).click();
  await expect(dlg(page).locator('.ml')).toContainText('Separando agora');
  // mensagem nova com o chat aberto já conta como lida
  await page.evaluate(() => { M.push({ ch: 'RM 99011', t: 'Ok', by: 'Fulano', f: 'Locação', ts: Date.now() + 5 }); ml(); });
  await expect(dlg(page).locator('.ml')).toContainText('Ok');
  await dlg(page).getByRole('button', { name: 'Fechar' }).click();
  await expect(bt.locator('.exn')).toHaveCount(0);
  await expect(bt).toContainText('3 mensagens');
  expect(errors).toEqual([]);
});
