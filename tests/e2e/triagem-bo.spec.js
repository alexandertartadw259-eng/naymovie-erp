import { test, expect } from '@playwright/test';
import { openAs, go, toast } from './helpers.js';

// Triagem de BO: o BO espera a Gestão; frentes com setor responsável; liberar; fechar só com tudo concluído.
const ITEM = 'SKYPANEL S60-C', A = '2027-05-01', B = '2027-05-03';
const d = page => page.locator('#dlg');

async function novoBO(page, desc = 'tela trincada') {
  return page.evaluate(([ITEM, desc]) => { const id = openBO({ eq: ITEM, qty: 1, rm: '', desc }); save(); render(); return id; }, [ITEM, desc]);
}
async function trocar(page, login) {
  await page.evaluate(() => logout());
  await page.locator(`#lg button[data-u="${login}"]`).click();
  await expect(page.locator('#lg')).toBeHidden();
}
async function abrirBO(page, id) { await go(page, 'bo'); await page.evaluate(id => boDlg(id), id); }
async function novaFrente(page, tipo, campos = {}) {
  await d(page).locator('#frNova').click();
  await d(page).locator('#frT').selectOption(tipo);
  for (const [k, v] of Object.entries(campos)) await d(page).locator(k).fill(v);
  await d(page).locator('button', { hasText: 'Criar frente' }).click();
}

test('BO novo fica em triagem e não cria manutenção', async ({ page }) => {
  const errors = await openAs(page, 'gestao');
  const mt0 = await page.evaluate(() => S.mt.length);
  await novoBO(page);
  expect(await page.evaluate(() => S.mt.length)).toBe(mt0);
  await go(page, 'bo');
  await expect(page.locator('#v .tabs button.on', { hasText: 'Em triagem' })).toBeVisible();
  await expect(page.locator('#v .row.c', { hasText: 'tela trincada' })).toBeVisible();
  expect(await page.evaluate(() => M.filter(m => m.ch == 'Gestão' && /Novo B\.O\. para triagem/.test(m.t)).length)).toBe(1);
  expect(errors).toEqual([]);
});

test('Gestão cria frente Manutenção; concluir a manutenção conclui a frente; fecha sem pedir motivo', async ({ page }) => {
  const errors = await openAs(page, 'gestao');
  const id = await novoBO(page);
  await abrirBO(page, id);
  await d(page).locator('#boPar').fill('Mandar para bancada');
  await d(page).locator('#boPar').blur();
  await novaFrente(page, 'Manutenção');
  await expect(d(page).locator('.frl')).toContainText('Manutenção');
  await expect(d(page).locator('.frl')).toContainText('Aberta');
  const mt = await page.evaluate(id => S.mt.find(m => m.bo == id), id);
  expect(mt).toMatchObject({ st: 'Entrada', eq: ITEM });
  expect(await page.evaluate(id => S.bo.find(b => b.id == id).parecer, id)).toBe('Mandar para bancada');

  await page.locator('body').press('Escape');
  await trocar(page, 'manutencao');
  await page.evaluate(id => { const m = S.mt.find(x => x.bo == id); mtApply(m, 'Concluído'); save(); }, id);
  expect(await page.evaluate(() => M.filter(m => m.ch == 'Gestão' && /Frente concluída/.test(m.t)).length)).toBe(1);

  await trocar(page, 'gestao');
  await abrirBO(page, id);
  await expect(d(page).locator('.frl')).toContainText('Concluída');
  await d(page).locator('button', { hasText: 'Fechar B.O.' }).click();
  await expect(d(page).locator('#boMot')).toHaveCount(0);
  expect(await page.evaluate(id => S.bo.find(b => b.id == id).st, id)).toBe('Fechado');
  expect(errors).toEqual([]);
});

test('Compras vê a frente em Minhas frentes, anda com ela e não pode cancelar', async ({ page }) => {
  const errors = await openAs(page, 'gestao');
  const id = await novoBO(page);
  await abrirBO(page, id);
  await novaFrente(page, 'Garantia');
  await expect(d(page).locator('.frl')).toContainText('Compras');
  expect(await page.evaluate(() => M.filter(m => m.ch == 'Compras' && /Nova frente: Garantia/.test(m.t)).length)).toBe(1);

  await page.locator('body').press('Escape');
  await trocar(page, 'compras');
  await expect(page.locator('#nav button[onclick=\'go("fr")\']')).toBeVisible();
  await go(page, 'fr');
  await expect(page.locator('#v .frl')).toContainText('Garantia');
  await page.locator('#v .frl').first().click();
  await expect(d(page).locator('button', { hasText: 'Cancelar frente' })).toHaveCount(0);
  await d(page).locator('#frN').fill('Fornecedor pediu a nota');
  await d(page).locator('button', { hasText: 'Em andamento' }).click();
  const f = await page.evaluate(id => S.bo.find(b => b.id == id).fr[0], id);
  expect(f.st).toBe('Em andamento');
  expect(f.hist[0].t).toMatch(/Fornecedor pediu a nota/);
  expect(errors).toEqual([]);
});

test('fechar com frente aberta é recusado; sem frentes pede motivo', async ({ page }) => {
  const errors = await openAs(page, 'gestao');
  const id = await novoBO(page);
  await abrirBO(page, id);
  await novaFrente(page, 'Outra', { '#frTi': 'Ligar para o cliente' });
  await d(page).locator('button', { hasText: 'Fechar B.O.' }).click();
  await expect(toast(page)).toContainText('Há frentes em aberto');

  const id2 = await novoBO(page, 'sumiu');
  await abrirBO(page, id2);
  await d(page).locator('button', { hasText: 'Fechar B.O.' }).click();
  await expect(d(page).locator('#boMot')).toBeVisible();
  await d(page).locator('button', { hasText: 'Fechar B.O.' }).click();
  await expect(toast(page)).toContainText('motivo');
  await d(page).locator('#boMot').fill('Item apareceu no estoque');
  await d(page).locator('button', { hasText: 'Fechar B.O.' }).click();
  expect(await page.evaluate(id => S.bo.find(b => b.id == id), id2)).toMatchObject({ st: 'Fechado', motivo: 'Item apareceu no estoque' });
  expect(errors).toEqual([]);
});

test('liberar devolve o equipamento à disponibilidade e o BO continua aberto', async ({ page }) => {
  const errors = await openAs(page, 'gestao');
  const livre = () => page.evaluate(([I, A, B]) => use(I, A, B).free, [ITEM, A, B]);
  const f0 = await livre();
  const id = await novoBO(page);
  expect(await livre()).toBe(f0 - 1);
  await abrirBO(page, id);
  await d(page).locator('button', { hasText: 'Liberar equipamento' }).click();
  expect(await livre()).toBe(f0);
  await expect(d(page)).toContainText('Liberado por');
  await expect(d(page).locator('button', { hasText: 'Liberar equipamento' })).toHaveCount(0);
  expect(await page.evaluate(id => S.bo.find(b => b.id == id).st, id)).toBe('Aberto');
  expect(errors).toEqual([]);
});

test('setor sem ser Gestão não vê os botões de decisão', async ({ page }) => {
  const errors = await openAs(page, 'gestao');
  const id = await novoBO(page);
  await trocar(page, 'manutencao');
  await abrirBO(page, id);
  await expect(d(page)).toContainText('tela trincada');
  for (const t of ['Liberar equipamento', 'Fechar B.O.']) await expect(d(page).locator('button', { hasText: t })).toHaveCount(0);
  await expect(d(page).locator('#frNova')).toHaveCount(0);
  await expect(d(page).locator('#boPar')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Gestão redistribui a frente para outro setor', async ({ page }) => {
  const errors = await openAs(page, 'gestao');
  const id = await novoBO(page);
  await abrirBO(page, id);
  await novaFrente(page, 'Garantia');
  await d(page).locator('.frl').first().click();
  await d(page).locator('#frRS').selectOption('Estoque');
  await d(page).locator('button', { hasText: 'Redistribuir' }).click();
  expect(await page.evaluate(id => S.bo.find(b => b.id == id).fr[0].setor, id)).toBe('Estoque');
  expect(await page.evaluate(() => M.filter(m => m.ch == 'Estoque' && /Frente redistribuída/.test(m.t)).length)).toBe(1);
  await trocar(page, 'compras');
  await abrirBO(page, id);
  await d(page).locator('.frl').first().click();
  await expect(d(page).locator('#frRS')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('anexo PDF abre por um link que o navegador aceita (não data:)', async ({ page }) => {
  const errors = await openAs(page, 'gestao');
  const id = await novoBO(page);
  await abrirBO(page, id);
  await novaFrente(page, 'Garantia');
  await d(page).locator('.frl').first().click();
  await d(page).locator('input[type=file]').setInputFiles({ name: 'nota.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
  const a = d(page).locator('.ph .btn', { hasText: 'PDF' });
  await expect(a).toBeVisible();
  expect(await a.getAttribute('href')).toBeNull();
  await page.evaluate(() => { window.__ab = []; window.open = u => { window.__ab.push(u); return null; }; });
  await a.click();
  expect(await page.evaluate(() => window.__ab)).toEqual([expect.stringMatching(/^blob:/)]);
  expect(errors).toEqual([]);
});

test('Nova ocorrência pela tela: a descrição aparece e o BO é aberto', async ({ page }) => {
  const errors = await openAs(page, 'gestao');
  const i = await page.evaluate(n => EQ.findIndex(e => e.n == n), ITEM);
  await page.evaluate(i => boNew(i, ''), i);
  await d(page).locator('textarea').fill('TESTE TRIAGEM');
  await d(page).locator('button', { hasText: 'Abrir ocorrência' }).click();
  expect(await page.evaluate(() => S.bo[0].desc)).toBe('TESTE TRIAGEM');
  expect(errors).toEqual([]);
});
