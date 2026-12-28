// Tipos de equipamento editáveis (pedido do dono, 2026-12-28): Gestão/Diretoria/admin adicionam e excluem;
// Acessório é fixo; tipo em uso não sai. Spec: docs/superpowers/specs/2026-12-28-tipos-editaveis-design.md
import { test, expect } from '@playwright/test';
import { openAs, go, toast } from './helpers.js';

const dlg = p => p.locator('#dlg');
async function abreGerir(page) {
  await go(page, 'eq');
  await page.locator('#v').getByRole('button', { name: 'Gerenciar tipos' }).click();
  await expect(dlg(page).locator('h2')).toHaveText('Tipos de equipamento');
}
async function novoEq(page, n, t) {
  return page.evaluate(([n, t]) => { EQ.push({ n, p: '', t, q: 2 }); save(); render(); return EQ.length - 1; }, [n, t]);
}
async function abreCadastro(page, i) {
  await page.evaluate(i => eqDlg(i), i);
  await dlg(page).getByRole('button', { name: 'Editar cadastro' }).click();
}

test('Gestão cria tipo na aba Tipos e ele aparece no filtro e no Editar cadastro', async ({ page }) => {
  const erros = await openAs(page, 'gestao');
  await go(page, 'eq');
  await page.locator('.tabs button', { hasText: 'Tipos' }).click();
  await page.locator('#tpl').getByRole('button', { name: 'Gerenciar tipos' }).click();
  await dlg(page).locator('#tg_novo').fill('Lentes');
  await dlg(page).getByRole('button', { name: 'Adicionar' }).click();
  await expect(dlg(page).locator('.tgr', { hasText: 'Lentes' })).toContainText('0 equipamentos');
  await dlg(page).locator('#tg_novo').fill('lentes');
  await dlg(page).getByRole('button', { name: 'Adicionar' }).click();
  await expect(toast(page)).toContainText('Já existe o tipo Lentes');
  await page.evaluate(() => close_());
  const i = await novoEq(page, 'ZEISS 50MM TESTE', 'Sem tipo');
  await abreCadastro(page, i);
  await dlg(page).locator('#cc_t').selectOption('Lentes');
  await dlg(page).getByRole('button', { name: 'Salvar' }).click();
  await page.evaluate(() => { close_(); eqAba('mod'); });
  await expect(page.locator('select[aria-label="Filtrar por tipo"] option', { hasText: 'Lentes' })).toHaveCount(1);
  expect(await page.evaluate(() => EQ.find(e => e.n == 'ZEISS 50MM TESTE').tp)).toEqual(['u-lentes']);
  expect(erros).toEqual([]);
});

test('+ Novo tipo… no Editar cadastro cria e já escolhe', async ({ page }) => {
  await openAs(page, 'admin');
  const i = await novoEq(page, 'GRUA TESTE', 'Sem tipo');
  await abreCadastro(page, i);
  await dlg(page).locator('#cc_t').selectOption('__novo');
  await dlg(page).locator('#cc_tn').fill('Gruas');
  await dlg(page).getByRole('button', { name: 'Adicionar tipo' }).click();
  await expect(dlg(page).locator('#cc_t')).toHaveValue('Gruas');
  await dlg(page).getByRole('button', { name: 'Salvar' }).click();
  expect(await page.evaluate(() => EQ.find(e => e.n == 'GRUA TESTE').t)).toBe('Gruas');
});

test('não exclui tipo em uso (mensagem com a contagem)', async ({ page }) => {
  await openAs(page, 'gestao');
  const n = await page.evaluate(() => EQ.filter(e => tpDe(e).tp.includes('painel') || e.t == 'Painel').length);
  expect(n).toBeGreaterThan(0);
  await abreGerir(page);
  await dlg(page).locator('.tgr[data-k="painel"]').getByRole('button', { name: 'Excluir' }).click();
  await expect(toast(page)).toContainText(`${n} equipamento`);
  await expect(dlg(page).locator('.tgr[data-k="painel"]')).toHaveCount(1);
});

test('exclui tipo sem uso e some do filtro', async ({ page }) => {
  await openAs(page, 'diretoria');
  await abreGerir(page);
  await dlg(page).locator('#tg_novo').fill('Cabos especiais');
  await dlg(page).getByRole('button', { name: 'Adicionar' }).click();
  await dlg(page).locator('.tgr', { hasText: 'Cabos especiais' }).getByRole('button', { name: 'Excluir' }).click();
  await expect(dlg(page).locator('.tgr', { hasText: 'Cabos especiais' })).toHaveCount(0);
  expect(await page.evaluate(() => S.ev.slice(0, 2).map(e => e.txt))).toEqual(['Tipo excluído: Cabos especiais', 'Tipo criado: Cabos especiais']);
});

test('Acessório não tem Excluir', async ({ page }) => {
  await openAs(page, 'admin');
  await abreGerir(page);
  const r = dlg(page).locator('.tgr[data-k="acessorio"]');
  await expect(r).toContainText('Fixo');
  await expect(r.getByRole('button', { name: 'Excluir' })).toHaveCount(0);
});

test('Estoque não vê gerir', async ({ page }) => {
  await openAs(page, 'estoque');
  await go(page, 'eq');
  await expect(page.locator('#v').getByRole('button', { name: 'Gerenciar tipos' })).toHaveCount(0);
  await page.locator('.tabs button', { hasText: 'Tipos' }).click();
  await expect(page.locator('#tpl').getByRole('button', { name: 'Gerenciar tipos' })).toHaveCount(0);
  const i = await novoEq(page, 'CAIXA TESTE', 'Sem tipo');
  await abreCadastro(page, i);
  await expect(dlg(page).locator('#cc_t option[value="__novo"]')).toHaveCount(0);
  await expect(dlg(page).getByRole('button', { name: 'Gerenciar tipos' })).toHaveCount(0);
});

test('tipo fora da lista continua', async ({ page }) => {
  await openAs(page, 'gestao');
  const i = await novoEq(page, 'SACO DE AREIA TESTE', 'Maquinária');
  await abreCadastro(page, i);
  await expect(dlg(page).locator('#cc_t')).toHaveValue('Maquinária');
  await dlg(page).locator('#cc_p').fill('999');
  await dlg(page).getByRole('button', { name: 'Salvar' }).click();
  expect(await page.evaluate(() => EQ.find(e => e.n == 'SACO DE AREIA TESTE').t)).toBe('Maquinária');
});
