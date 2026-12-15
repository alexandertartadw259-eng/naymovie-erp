import { test, expect } from '@playwright/test';
import { openAs, go } from './helpers.js';

// Aba Conflitos em Equipamentos (spec docs/superpowers/specs/2026-12-15-conflitos-design.md)
const ITEM = 'SKYPANEL S60-C';

// semeia uma reserva própria e redesenha
async function semear(page, linhas) {
  await page.evaluate(L => { L.forEach(l => S.res.push({ v: 'teste', o: 'PRÓPRIO', fn: '', ...l })); save(); render(); }, linhas);
}
const hoje = page => page.evaluate(() => td());
const somar = (page, iso, n) => page.evaluate(([i, n]) => addDays(i, n + 1), [iso, n]);
const abrirConflitos = async page => { await go(page, 'eq'); await page.locator('#v .tabs button', { hasText: 'Conflitos' }).click(); };

test('aba Conflitos lista o conflito e abre a ficha do modelo', async ({ page }) => {
  const errors = await openAs(page, 'gestao');
  const h = await hoje(page), q = await page.evaluate(n => EQ.find(e => e.n == n).q, ITEM);
  await semear(page, [{ s: 'RESERVADO', rm: '99001', job: 'CONFLITO TESTE', eq: ITEM, q: q + 5, c: h, d: await somar(page, h, 2) }]);
  await abrirConflitos(page);
  const sec = page.locator('#v .cfsec', { hasText: 'Reservado acima do estoque' });
  await expect(sec).toBeVisible();
  const linha = sec.locator('.row', { hasText: ITEM });
  await expect(linha).toContainText('99001');
  await linha.locator('.m').click();
  await expect(page.locator('#dlg')).toBeVisible();
  await expect(page.locator('#dlg h2')).toContainText(ITEM);
  expect(errors).toEqual([]);
});

test('filtro Avisos esconde os críticos', async ({ page }) => {
  await openAs(page, 'gestao');
  const h = await hoje(page), q = await page.evaluate(n => EQ.find(e => e.n == n).q, ITEM);
  await semear(page, [{ s: 'RESERVADO', rm: '99002', job: 'CRITICO', eq: ITEM, q: q + 5, c: h, d: await somar(page, h, 2) }]);
  await abrirConflitos(page);
  await page.locator('#v .cff button', { hasText: 'Avisos' }).click();
  await expect(page.locator('#v .cfsec', { hasText: 'Reservado acima do estoque' })).toHaveCount(0);
});

test('job com < aparece como texto', async ({ page }) => {
  await openAs(page, 'gestao');
  const h = await hoje(page), ontem = await somar(page, h, -1);
  await semear(page, [{ s: 'RESERVADO', rm: '99003', job: '<b>X</b>', eq: ITEM, q: 1, c: ontem, d: await somar(page, h, 3) }]);
  await abrirConflitos(page);
  await expect(page.locator('#v .cfsec', { hasText: 'Saída não registrada' })).toContainText('<b>X</b>');
});

test('modelo com conflito tem ! na lista', async ({ page }) => {
  await openAs(page, 'gestao');
  const h = await hoje(page), q = await page.evaluate(n => EQ.find(e => e.n == n).q, ITEM);
  await semear(page, [{ s: 'RESERVADO', rm: '99004', job: 'LISTA', eq: ITEM, q: q + 5, c: h, d: await somar(page, h, 2) }]);
  await go(page, 'eq');
  await page.fill('#sq_eq', 'SKYPANEL S60-C');
  await expect(page.locator('#eql .row', { hasText: ITEM }).first().locator('.chip.cfx')).toBeVisible();
});

// ---- resolver com um clique, por equipamento e busca ----
const linhaRM = (page, rm) => page.locator('#v .cfsec .row', { hasText: 'RM ' + rm });
const statusRM = (page, rm) => page.evaluate(rm => [...new Set(RESA().filter(r => r.rm == rm).map(r => r.s))].join(','), rm);

test('Marcar devolvido resolve e Desfazer volta', async ({ page }) => {
  const errors = await openAs(page, 'gestao');
  const h = await hoje(page);
  await semear(page, [{ s: 'ALUGADO', rm: '99010', job: 'VENCIDA', eq: ITEM, q: 1, c: await somar(page, h, -10), d: await somar(page, h, -3) },
    { s: 'ALUGADO', rm: '99010', job: 'VENCIDA', eq: 'ASTERA BOX WIRELESS DMX', q: 1, c: await somar(page, h, -10), d: await somar(page, h, -3) }]);
  await abrirConflitos(page);
  await linhaRM(page, '99010').first().locator('button', { hasText: 'Marcar devolvido' }).click();
  await expect(linhaRM(page, '99010')).toHaveCount(0);
  expect(await statusRM(page, '99010')).toBe('DEVOLVIDO');
  await page.locator('#cfdesf button', { hasText: 'Desfazer' }).click();
  expect(await statusRM(page, '99010')).toBe('ALUGADO');
  await expect(linhaRM(page, '99010').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('Marcar alugado', async ({ page }) => {
  await openAs(page, 'gestao');
  const h = await hoje(page);
  await semear(page, [{ s: 'RESERVADO', rm: '99011', job: 'SAIU', eq: ITEM, q: 1, c: await somar(page, h, -2), d: await somar(page, h, 3) }]);
  await abrirConflitos(page);
  await linhaRM(page, '99011').locator('button', { hasText: 'Marcar alugado' }).click();
  expect(await statusRM(page, '99011')).toBe('ALUGADO');
});

test('Trocar para nome sugerido', async ({ page }) => {
  await openAs(page, 'gestao');
  const h = await hoje(page);
  const alvo = await page.evaluate(() => EQ.map(e => e.n).find(n => sugerirNome(n.toLowerCase()) == n && n != n.toLowerCase()));
  await semear(page, [{ s: 'RESERVADO', rm: '99012', job: 'NOME', eq: alvo.toLowerCase(), q: 1, c: await somar(page, h, 5), d: await somar(page, h, 6) }]);
  await abrirConflitos(page);
  await page.locator('#v .cfsec', { hasText: 'Fora do cadastro' }).locator('button', { hasText: 'Trocar para' }).first().click();
  expect(await page.evaluate(() => S.res.filter(r => r.rm == '99012').map(r => r.eq))).toEqual([alvo]);
});

test('Juntar duplicada deixa uma linha', async ({ page }) => {
  await openAs(page, 'gestao');
  const h = await hoje(page), c = await somar(page, h, 5), d = await somar(page, h, 6);
  const l = { s: 'RESERVADO', rm: '99013', job: 'DUP', eq: ITEM, q: 1, c, d };
  await semear(page, [l, { ...l }]);
  await abrirConflitos(page);
  await page.locator('#v .cfsec', { hasText: 'Linha duplicada' }).locator('.row', { hasText: '99013' }).locator('button', { hasText: 'Juntar' }).click();
  expect(await page.evaluate(() => S.res.filter(r => r.rm == '99013').length)).toBe(1);
});

test('setor sem Gestão não vê botões', async ({ page }) => {
  await openAs(page, 'locacao');
  const h = await hoje(page);
  await semear(page, [{ s: 'RESERVADO', rm: '99014', job: 'SEM BOTAO', eq: ITEM, q: 1, c: await somar(page, h, -2), d: await somar(page, h, 3) }]);
  await abrirConflitos(page);
  await expect(linhaRM(page, '99014')).toBeVisible();
  await expect(linhaRM(page, '99014').locator('button')).toHaveCount(0);
});

test('busca com erro de digitação acha o modelo', async ({ page }) => {
  await openAs(page, 'gestao');
  const h = await hoje(page), q = await page.evaluate(n => EQ.find(e => e.n == n).q, ITEM);
  await semear(page, [{ s: 'RESERVADO', rm: '99015', job: 'BUSCA', eq: ITEM, q: q + 5, c: h, d: await somar(page, h, 2) }]);
  await abrirConflitos(page);
  await page.fill('#cfq', 'skypanl s60');
  await expect(page.locator('#v .cfsec .row', { hasText: ITEM }).first()).toBeVisible();
  await page.fill('#cfq', '99015');
  await expect(page.locator('#v .cfsec .row', { hasText: ITEM }).first()).toBeVisible();
});

test('Por equipamento junta os conflitos do modelo', async ({ page }) => {
  await openAs(page, 'gestao');
  const h = await hoje(page), q = await page.evaluate(n => EQ.find(e => e.n == n).q, ITEM);
  await semear(page, [{ s: 'RESERVADO', rm: '99016', job: 'POR EQ', eq: ITEM, q: q + 5, c: h, d: await somar(page, h, 2) },
    { s: 'RESERVADO', rm: '99017', job: 'POR EQ 2', eq: ITEM, q: 1, c: await somar(page, h, -2), d: await somar(page, h, 3) }]);
  await abrirConflitos(page);
  await page.locator('#v .cfv button', { hasText: 'Por equipamento' }).click();
  const g = page.locator('#v .cfsec', { has: page.locator('h3', { hasText: ITEM }) });
  await expect(g).toContainText('99016');
  await expect(g).toContainText('99017');
});
