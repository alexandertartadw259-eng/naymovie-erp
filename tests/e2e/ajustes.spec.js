import { test, expect } from '@playwright/test';
import { openAs } from './helpers.js';

// Ajustes pedidos na validação da etapa 2 (2026-12-02).

test('orçamento: lista de equipamentos abre por cima das observações', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await page.evaluate(() => window.orcNew());
  const inp = page.locator('.oepl').first();
  await inp.click();
  await inp.fill('a');
  const ops = page.locator('.el:not([hidden]) button');
  await expect(ops.first()).toBeVisible();
  // A parte de baixo da lista fica sobre o cartão de observações; quem recebe o clique tem de ser a lista.
  const list = page.locator('.el:not([hidden])');
  await list.scrollIntoViewIfNeeded();
  const box = await list.boundingBox();
  const hit = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.el'), [box.x + box.width / 2, box.y + box.height - 12]);
  expect(hit).toBe(true);
  expect(errors).toEqual([]);
});

test('chat e ajuda: dá para tirar os botões da tela e usar os ícones do topo', async ({ page }) => {
  const errors = await openAs(page, 'locacao');
  await expect(page.locator('#fb')).toBeVisible();
  await expect(page.locator('#hb')).toBeVisible();
  await expect(page.locator('#tbChat')).toBeVisible();
  await expect(page.locator('#tbHelp')).toBeVisible();

  await page.locator('#fb').click();
  await page.locator('#fp').getByRole('button', { name: 'Tirar botões da tela' }).click();
  await expect(page.locator('#fb')).toBeHidden();
  await expect(page.locator('#hb')).toBeHidden();

  // Continua acessível pelo topo, e a escolha fica gravada.
  await page.reload();
  await expect(page.locator('#fb')).toBeHidden();
  await page.locator('#tbChat').click();
  await expect(page.locator('#fp')).toBeVisible();
  await page.locator('#tbHelp').click();
  await expect(page.locator('#hpp')).toBeVisible();
  await expect(page.locator('#hq')).toBeFocused();

  await page.locator('#hpp').getByRole('button', { name: 'Mostrar botões na tela' }).click();
  await expect(page.locator('#fb')).toBeVisible();
  await expect(page.locator('#hb')).toBeVisible();
  expect(errors).toEqual([]);
});

test('chat: quem recebe a mensagem é avisado com som e na tela', async ({ context }) => {
  await context.addInitScript(() => {
    window.__beeps = 0;
    class FakeAudio {
      constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; }
      resume() { return Promise.resolve(); }
      createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} }; }
      createOscillator() { return { frequency: { setValueAtTime() {} }, type: '', connect() {}, start() { window.__beeps++; }, stop() {} }; }
    }
    window.AudioContext = FakeAudio;
  });
  const rec = await context.newPage();
  const errors = await openAs(rec, 'locacao');
  await rec.locator('#v').click({ position: { x: 5, y: 5 } }); // gesto do usuário libera o som

  const snd = await context.newPage();
  await snd.goto('/');
  await snd.evaluate(() => localStorage.removeItem('nm-v2s')); // a outra aba guardou a sessão dela
  await snd.reload();
  await snd.locator('#lg button[data-u="compras"]').click();
  await expect(snd.locator('#lg')).toBeHidden();
  await snd.evaluate(() => { window.PCH = 'Locação'; window.fab(); window.fabT(1); });
  await snd.locator('#cmp').fill('Peça chegou');
  await snd.locator('#cmp').press('Enter');

  const ban = rec.locator('#ntf');
  await expect(ban).toBeVisible();
  await expect(ban).toContainText('Peça chegou');
  await expect(rec.locator('#tbChat .tbn')).toHaveText('1');
  await expect.poll(() => rec.evaluate(() => document.title)).toMatch(/^\(1\) /);
  expect(await rec.evaluate(() => window.__beeps)).toBeGreaterThan(0);

  // Quem enviou não é avisado da própria mensagem.
  await expect(snd.locator('#ntf')).toBeHidden();

  // Abrir o chat pelo aviso zera o contador.
  await ban.click();
  await expect(rec.locator('#fp')).toBeVisible();
  await expect(rec.locator('#tbChat .tbn')).toBeHidden();
  await expect.poll(() => rec.evaluate(() => document.title)).not.toMatch(/^\(/);
  expect(errors).toEqual([]);
});
