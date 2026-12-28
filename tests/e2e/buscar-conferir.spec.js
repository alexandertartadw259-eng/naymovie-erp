import { test, expect } from '@playwright/test';
import { openAs } from './helpers.js';

// Buscar e conferir (pedido do dono, 2026-12-28): busca inteligente dentro da conferência da expedição.
// Spec: docs/superpowers/specs/2026-12-28-buscar-conferir-design.md
const dlg = page => page.locator('#dlg');
// RM com um equipamento de kit, sem unidade rastreada (não exige foto) e um segundo equipamento qualquer
async function abrir(page, login = 'admin') {
  const errors = await openAs(page, login);
  const eq = await page.evaluate(() => {
    const k = EQ.find(e => !isMode(e.n) && (kitOf(e.n) || []).length >= 2 && e.q >= 1), o = EQ.find(e => !isMode(e.n) && e.n != k.n && !(kitOf(e.n) || []).length && e.q >= 1);
    resDlg();
    Object.assign(RN, { rm: '99031', job: 'Job Busca', c: '2027-06-10', d: '2027-06-12', s: 'RESERVADO', l: [{ eq: k.n, q: 1, o: 'PRÓPRIO', fn: '' }, { eq: o.n, q: 1, o: 'PRÓPRIO', fn: '' }] });
    resSave(); go('exp');
    return { kit: k.n, peca: kitOf(k.n)[0][0], outro: o.n };
  });
  await page.getByRole('button', { name: 'Nova expedição' }).click();
  await page.locator('#exdl .row', { hasText: 'Job Busca' }).click();
  await expect(page.locator('#v h1')).toHaveText('RM 99031');
  return { errors, eq };
}
const estado = (page, eq, idx = 'm') => page.evaluate(([n, idx]) => { const x = EX(cx), t = x.items.find(i => i.eq == n); return getL(t, idx, phk(x))?.st || ''; }, [eq, idx]);

test('busca acha o equipamento e o acessório do kit e confirma pela janela', async ({ page }) => {
  const { errors, eq } = await abrir(page);
  await page.locator('#v').getByRole('button', { name: 'Buscar e conferir' }).click();
  await expect(dlg(page).locator('h2')).toHaveText('Buscar e conferir');
  await expect(dlg(page).locator('#bc_q')).toBeFocused();
  await dlg(page).locator('#bc_q').fill(eq.kit.slice(0, 8).toLowerCase());
  // o kit avisa que os acessórios vêm antes (regra de sempre)
  const kit = dlg(page).locator('.bcr', { hasText: eq.kit }).first();
  await expect(kit).toContainText('Pendente');
  await expect(kit).toContainText('Confira os acessórios antes');
  await expect(kit).toContainText('1 un');
  await expect(dlg(page).locator('#bc_l')).not.toContainText('undefined');
  // acessório do kit aparece pelo próprio nome e confirma pela janela, que continua aberta e atualizada
  await dlg(page).locator('#bc_q').fill(eq.peca);
  const ac = dlg(page).locator('.bcr', { hasText: 'acessório de ' + eq.kit }).first();
  await ac.getByRole('button', { name: 'Confirmar' }).click();
  await expect.poll(() => estado(page, eq.kit, '0')).toBe('conf');
  await expect(ac).toContainText('Confirmado');
  await ac.getByRole('button', { name: 'Desfazer' }).click();
  await expect.poll(() => estado(page, eq.kit, '0')).toBe('');
  expect(errors).toEqual([]);
});

test('Enter confirma o primeiro pendente e limpa o campo; erro de digitação ainda acha', async ({ page }) => {
  const { eq } = await abrir(page);
  await page.locator('#v').getByRole('button', { name: 'Buscar e conferir' }).click();
  const q = eq.outro.replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).filter(w => w.length >= 4)[0] || eq.outro;
  const torto = q.length > 4 ? q.slice(0, 2) + q.slice(3) : q;             // tira uma letra
  await dlg(page).locator('#bc_q').fill(torto);
  await expect(dlg(page).locator('.bcr', { hasText: eq.outro })).toHaveCount(1);
  await dlg(page).locator('#bc_q').fill(q);
  await dlg(page).locator('#bc_q').press('Enter');
  await expect.poll(() => estado(page, eq.outro)).toBe('conf');
  await expect(dlg(page).locator('#bc_q')).toHaveValue('');
  await expect(dlg(page).locator('#bc_q')).toBeFocused();
});

test('sem permissão de conferir, o botão não aparece', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => { U.f = 'Comercial'; U.admin = false; render(); });
  await expect(page.locator('#v').getByRole('button', { name: 'Buscar e conferir' })).toHaveCount(0);
});
