import { test, expect } from '@playwright/test';
import { openAs, go } from './helpers.js';

// B.O. de acessório (2026-12-23): Manutenção e Compras são do acessório, não do kit inteiro.
const d = page => page.locator('#dlg');
// um kit qualquer do cadastro de desenvolvimento e o 1º acessório dele
const kit = page => page.evaluate(() => { const e = EQ.find(e => (kitOf(e.n) || []).length); return { eq: e.n, acc: kitOf(e.n)[0][0] }; });
const boAcessorio = (page, k, { comAcc = true } = {}) => page.evaluate(({ k, comAcc }) => {
  const id = remBO({ eq: k.eq, rm: '9901', qty: 2, desc: `B.O. na devolução · Avaria · 2× ${k.acc} (acessório de ${k.eq}) · Amassado · RM 9901` });
  if (comAcc) S.bo.find(b => b.id == id).acc = k.acc;
  save(); render(); return id;
}, { k, comAcc });
async function frente(page, id, tipo) {
  await go(page, 'bo'); await page.evaluate(id => boDlg(id), id);
  await d(page).locator('#frNova').click();
  await d(page).locator('#frT').selectOption(tipo);
}

test('frente de Manutenção de um B.O. de acessório entra com o acessório; o kit fica livre', async ({ page }) => {
  const erros = await openAs(page, 'gestao');
  const k = await kit(page);
  const id = await boAcessorio(page, k);
  await frente(page, id, 'Manutenção');
  await d(page).locator('button', { hasText: 'Criar frente' }).click();
  const mt = await page.evaluate(id => S.mt.find(m => m.bo == id), id);
  expect(mt).toMatchObject({ eq: k.acc, qty: 2 });
  expect(mt.obs).toContain('acessório de ' + k.eq);
  expect(await page.evaluate(eq => S.mt.filter(m => m.eq == eq && m.st != 'Concluído').length, k.eq)).toBe(0);
  expect(erros).toEqual([]);
});

test('frente de Compras de um B.O. de acessório já vem com a peça e a quantidade', async ({ page }) => {
  await openAs(page, 'gestao');
  const k = await kit(page);
  const id = await boAcessorio(page, k, { comAcc: false });   // B.O. antigo: o nome sai da descrição
  await frente(page, id, 'Compras');
  await expect(d(page).locator('#frPeca')).toHaveValue(k.acc);
  await expect(d(page).locator('#frQ')).toHaveValue('2');
});

test('manutenção antiga aberta com o kit é corrigida para o acessório', async ({ page }) => {
  await openAs(page, 'gestao');
  const k = await kit(page);
  const id = await boAcessorio(page, k, { comAcc: false });
  await page.evaluate(({ id, k }) => {
    S.mt.unshift({ id: 777001, _id: crypto.randomUUID(), eq: k.eq, qty: 2, obs: 'B.O. na devolução', st: 'Entrada', ent: td(), rm: '9901', bo: id, by_in: 'X', rec: '', hist: [{ ts: Date.now(), st: 'Entrada', by: 'X' }] });
    boAccCorrige();
  }, { id, k });
  const mt = await page.evaluate(() => S.mt.find(m => m.id == 777001));
  expect(mt.eq).toBe(k.acc);
  expect(mt.obs).toContain('acessório de ' + k.eq);
  expect(mt.hist.at(-1).t).toContain('Corrigido');
  // "Pedir peça" abre a compra no kit, com a peça escrita
  await go(page, 'mt');
  await page.evaluate(() => mtPedirPeca(777001));
  await expect(d(page).locator('#pp')).toHaveValue(k.acc);
  expect(await page.evaluate(() => EQ[+$('#pe').value].n)).toBe(k.eq);
});
