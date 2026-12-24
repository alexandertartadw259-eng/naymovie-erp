import { test, expect } from '@playwright/test';
import { openAs, go } from './helpers.js';

const ITEM = 'SKYPANEL S60-C', A = '2027-02-01', B = '2027-02-03';

async function livres(page) {
  await go(page, 'av');
  await page.locator('#v input[type=date]').nth(0).fill(A);
  await page.locator('#v input[type=date]').nth(0).dispatchEvent('change');
  await page.locator('#v input[type=date]').nth(1).fill(B);
  await page.locator('#v input[type=date]').nth(1).dispatchEvent('change');
  await page.getByPlaceholder('Buscar por nome ou patrimônio').fill(ITEM);
  const chip = page.locator('#avl .row', { has: page.locator('b', { hasText: ITEM }) }).first().locator('.chip').last();
  const txt = await chip.textContent();
  return Number(/· (-?\d+)\//.exec(txt)[1]);
}

async function reservar(page, status, q) {
  await page.evaluate(([s, q, A, B, ITEM]) => {
    resDlg();
    Object.assign(RN, { job: 'Teste ' + s, c: A, d: B, s, l: [{ eq: ITEM, q, o: 'PRÓPRIO', fn: '' }] });
    resSave();
  }, [status, q, A, B, ITEM]);
}

test('reserva desconta na disponibilidade', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  const antes = await livres(page);
  await reservar(page, 'RESERVADO', 2);
  expect(await livres(page)).toBe(antes - 2);
  expect(errors).toEqual([]);
});

test('pré-reserva não desconta e aparece em Equipamentos', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  const antes = await livres(page);
  await reservar(page, 'PRÉ-RESERVA', 1);
  expect(await livres(page)).toBe(antes);
  await go(page, 'eq');
  await page.locator('#sq_eq').fill(ITEM);
  await expect(page.locator('#eql .row', { hasText: ITEM }).first()).toContainText('Pré-reserva 1');
  expect(errors).toEqual([]);
});

test('PDF da RM baixa com o nome do documento', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await page.evaluate(() => { orcNew(); orcSet('num', '123'); orcSet('cli', 'Cliente Teste'); orcItem(0, 'd', 'SKYPANEL S60-C'); });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Baixar PDF' }).click()]);
  expect(dl.suggestedFilename()).toBe('RM-000123-A.pdf');
  const path = await dl.path();
  const { statSync } = await import('node:fs');
  expect(statSync(path).size).toBeGreaterThan(10_000);
  expect(errors).toEqual([]);
});

// Texto que o PDF desenha: abre os blocos comprimidos e lê os textos em hexadecimal (fonte padrão = Latin-1).
async function textoPdf(path) {
  const { readFileSync } = await import('node:fs'), { inflateSync } = await import('node:zlib');
  const buf = readFileSync(path), raw = buf.toString('latin1'), out = [];
  for (const m of raw.matchAll(/stream\r?\n/g)) {
    const ini = m.index + m[0].length, fim = raw.indexOf('endstream', ini);
    let s; try { s = inflateSync(buf.subarray(ini, fim)).toString('latin1'); } catch { continue; }
    for (const h of s.matchAll(/<([0-9A-Fa-f]+)> Tj/g)) out.push(Buffer.from(h[1], 'hex').toString('latin1'));
  }
  return out;
}

// pedido do dono (2026-12-23): a RM não traz mais o resumo automático de conferências e B.O.
test('PDF da RM traz as observações e não traz mais o resumo das análises', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await page.evaluate(() => {
    S.ex.unshift({ id: 'EXP-T', rm: '124', job: 'J', phase: 'CONFERINDO_SAIDA', log: [], rets: [],
      items: [{ id: 1, eq: 'SKYPANEL S60-C', qty: 2, cf: { p: { st: 'canc', m: 'Faltante', by: 'Ana', ts: Date.now() } } }] });
    S.bo.unshift({ id: 'BO-T', eq: 'SKYPANEL S60-C', rm: '124', desc: 'lente riscada', st: 'Aberto', ts: Date.now(), hist: [] });
    orcNew(); orcSet('num', '124'); orcSet('cli', 'Cliente Teste'); orcSet('obs', 'Entregar na portaria'); orcItem(0, 'd', 'SKYPANEL S60-C');
  });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Baixar PDF' }).click()]);
  const txt = await textoPdf(await dl.path());
  expect(txt.join('\n')).toContain('Entregar na portaria');
  expect(txt.join('\n')).not.toContain('ANÁLISES DO SISTEMA');
  expect(txt.join('\n')).not.toContain('lente riscada');
  expect(errors).toEqual([]);
});

test('busca de equipamentos tolera erro de digitação', async ({ page }) => {
  await openAs(page, 'admin');
  await go(page, 'eq');
  await page.locator('#sq_eq').fill('aputre 600');
  const first = page.locator('#eql .row b').first();
  await expect(first).toContainText('APUTURE');
  await expect(first).toContainText('600');
});

test('calendário alterna semana e mês sem erro', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await go(page, 'cal');
  await page.getByRole('button', { name: 'Mês' }).click();
  await expect(page.locator('.cal.cm')).toBeVisible();
  await page.getByRole('button', { name: 'Semana' }).click();
  await expect(page.locator('.cal.cw')).toBeVisible();
  expect(errors).toEqual([]);
});
