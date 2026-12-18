import { test, expect } from '@playwright/test';
import { openAs, go, toast } from './helpers.js';

// Aba Acessórios em Equipamentos (spec docs/superpowers/specs/2026-12-18-acessorios-design.md)
const bt = (p, n) => p.getByRole('button', { name: n, exact: true });
const linha = (page, n) => page.locator('#acl .acr', { has: page.locator('.act1', { hasText: n }) });
// catálogo pequeno e conhecido: dois painéis dividem a garra; a bolsa está no kit, mas não em Equipamentos
const abrir = async (page, quem = 'admin') => {
  const erros = await openAs(page, quem);
  await page.evaluate(() => {
    const e = (n, q) => ({ n, q, p: '', t: 'Sem tipo' });
    EQ.splice(0, EQ.length, e('PAINEL A', 12), e('PAINEL B', 4), e('GARRA X', 1), e('CABO X', 1), e('CASE X', 12), e('BOLSA CERTA', 12));
    for (const k in DATA.kit) delete DATA.kit[k];
    S.kitx = { 'PAINEL A': [['GARRA X', 1], ['CABO X', 2], ['CASE X', 1], ["BOLSA D'AGUA <b>", 1]], 'PAINEL B': [['GARRA X', 1]] };
  });
  await go(page, 'eq');
  return erros;
};
const aba = page => page.locator('.tabs button', { hasText: 'Acessórios' }).click();
const q = (page, n) => page.evaluate(n => EQ.find(e => e.n == n)?.q, n);

test('alerta na entrada, soma dos compartilhados e aceite em lote com Desfazer', async ({ page }) => {
  const erros = await abrir(page);
  await expect(page.locator('.acav')).toContainText('2 acessórios com quantidade defasada');
  await bt(page, 'Ver e acertar').click();
  await expect(linha(page, 'GARRA X')).toContainText('1 de 16'); await expect(linha(page, 'GARRA X')).toContainText('Compartilhado');
  await expect(linha(page, 'GARRA X')).toContainText('PAINEL B: 4'); await expect(linha(page, 'CABO X')).toContainText('12 × 2 = 24');
  await bt(page, 'Marcar todos').click(); await bt(page, 'Aceitar jogo completo (2)').click();
  await expect(page.locator('#dlg')).toContainText('1 → 16');
  expect(await q(page, 'GARRA X')).toBe(1);                       // nada muda antes de confirmar
  await bt(page, 'Aceitar').click();
  expect([await q(page, 'GARRA X'), await q(page, 'CABO X')]).toEqual([16, 24]);
  await expect(page.locator('#acl')).toContainText('Nada pendente');
  await bt(page, 'Desfazer').click();
  expect([await q(page, 'GARRA X'), await q(page, 'CABO X')]).toEqual([1, 1]);
  await expect(linha(page, 'GARRA X')).toContainText('Defasado: faltam 15');
  expect(erros).toEqual([]);
});

test('contagem menor vira falta de verdade; aumentar o equipamento pede nova conferência', async ({ page }) => {
  await abrir(page); await aba(page);
  await linha(page, 'GARRA X').getByRole('button', { name: 'Contei outro número' }).click();
  await page.fill('#ac_q', '-3'); await bt(page, 'Salvar contagem').click(); await expect(toast(page)).toContainText('número inteiro');
  await page.fill('#ac_q', '14'); await bt(page, 'Salvar contagem').click();
  await page.locator('.acn button', { hasText: 'Faltando de verdade' }).click();
  await expect(linha(page, 'GARRA X')).toContainText('Conferido: faltam 2');
  await page.evaluate(() => { EQ.find(e => e.n == 'PAINEL B').q = 6; acFil('acertar'); });
  await expect(linha(page, 'GARRA X')).toContainText('14 de 18');
});

test('fora de Equipamentos: cadastrar ou ligar a um que existe corrige o kit', async ({ page }) => {
  await abrir(page); await aba(page);
  await page.locator('.acn button', { hasText: 'Fora de Equipamentos' }).click();
  await expect(page.locator('#acl')).toContainText("BOLSA D'AGUA <b>");
  await bt(page, 'Ligar a um equipamento').click(); await page.fill('#ac_l', 'bolsa certa'); await page.locator('#dlg button', { hasText: 'BOLSA CERTA' }).first().click();
  expect(await page.evaluate(() => S.kitx['PAINEL A'][3])).toEqual(['BOLSA CERTA', 1]);
  await page.evaluate(() => { S.kitx['PAINEL B'].push(['NOVA  PEÇA', 2]); render(); });
  await bt(page, 'Cadastrar com 8').click();
  expect(await page.evaluate(() => [EQ.at(-1).n, EQ.at(-1).q, S.kitx['PAINEL B'][1]])).toEqual(['NOVA PEÇA', 8, ['NOVA PEÇA', 2]]);
  await expect(page.locator('#acl')).toContainText('Nada pendente');
});

test('dentro do equipamento avisa e leva para a lista certa', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => eqDlg(0));
  await expect(page.locator('#dlg .acnt')).toContainText('3 acessórios deste equipamento precisam de acerto');
  await page.evaluate(() => eqDlg(2));
  await expect(page.locator('#dlg .acnt')).toContainText('Quantidade defasada: 1 de 16, usado em 2 equipamentos');
  await page.locator('#dlg .acnt').getByRole('button').click();
  await expect(page.locator('#dlg')).toBeHidden(); await expect(linha(page, 'GARRA X')).toBeVisible();
  await page.fill('#acq', 'cabo'); await expect(page.locator('.acr')).toHaveCount(1);
});

test('outros setores veem, mas não corrigem', async ({ page }) => {
  await abrir(page, 'locacao'); await expect(page.locator('.acav')).toHaveCount(0); await aba(page);
  await expect(linha(page, 'GARRA X')).toContainText('faltam 15');
  await expect(page.locator('#acl input')).toHaveCount(0); await expect(page.locator('#acl .steps button')).toHaveCount(0);
  await page.evaluate(() => { acGrava([{ n: 'GARRA X', q: 9 }]); acUmOk('CABO X'); });
  expect([await q(page, 'GARRA X'), await q(page, 'CABO X')]).toEqual([1, 1]);
});

test('lista grande vai de 50 em 50 e cabe no celular', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => { S.kitx['PAINEL B'] = Array.from({ length: 60 }, (_, i) => { EQ.push({ n: 'PEÇA ' + i, q: 1, p: '', t: 'Sem tipo' }); return ['PEÇA ' + i, 1]; }); render(); });
  await page.setViewportSize({ width: 375, height: 740 }); await aba(page);
  await expect(page.locator('.acr')).toHaveCount(50); await expect(page.locator('.acm')).toContainText('Mostrando 50 de 62');
  await bt(page, 'Marcar estes 50').click(); await expect(bt(page, 'Aceitar jogo completo (50)')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => [...document.querySelectorAll('#v input')].filter(i => !i.labels?.length && !i.getAttribute('aria-label')).length)).toBe(0);
});
