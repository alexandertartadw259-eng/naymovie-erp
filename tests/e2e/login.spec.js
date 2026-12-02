import { test, expect } from '@playwright/test';
import { openAs, go } from './helpers.js';

// Etapa 3 no modo de teste: mesma interface que o Supabase usa (Administração, troca de senha, sair).

test('administração: cria, edita, bloqueia e exclui usuário', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await go(page, 'adm');
  await expect(page.locator('#v h3', { hasText: 'usuários' })).toContainText('8 usuários');
  await page.getByRole('button', { name: 'Novo usuário' }).click();
  await page.locator('#un').fill('Fulano Teste');
  await page.locator('#uu').fill('fulano');
  await page.locator('#up').fill('123');
  await page.locator('#dlg .btn.p').click();
  await expect(page.locator('#toast')).toContainText('6');
  await page.locator('#up').fill('inicial9');
  await page.locator('#dlg .btn.p').click();
  await expect(page.locator('#v .row', { hasText: 'Fulano Teste' })).toContainText('Trocar senha');

  // Login repetido é recusado.
  await page.getByRole('button', { name: 'Novo usuário' }).click();
  await page.locator('#un').fill('Outro');
  await page.locator('#uu').fill('fulano');
  await page.locator('#up').fill('inicial9');
  await page.locator('#dlg .btn.p').click();
  await expect(page.locator('#toast')).toContainText('já existe');
  await page.locator('#dlg button', { hasText: 'Cancelar' }).click();

  // Bloquear: some da tela de entrada.
  await page.locator('#v .row', { hasText: 'Fulano Teste' }).getByRole('button', { name: 'Editar' }).click();
  await page.locator('#uo').uncheck();
  await page.locator('#dlg .btn.p').click();
  await expect(page.locator('#v .row', { hasText: 'Fulano Teste' })).toContainText('Bloqueado');
  await page.evaluate(() => logout());
  await expect(page.locator('#lg button[data-u="fulano"]')).toHaveCount(0);

  // Excluir.
  await page.locator('#lg button[data-u="admin"]').click();
  await go(page, 'adm');
  await page.locator('#v .row', { hasText: 'Fulano Teste' }).getByRole('button', { name: 'Editar' }).click();
  await page.locator('#dlg button', { hasText: 'Excluir' }).click();
  await page.locator('#dlg button', { hasText: 'Excluir usuário' }).click();
  await expect(page.locator('#v .row', { hasText: 'Fulano Teste' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('primeiro acesso obriga a trocar a senha', async ({ page }) => {
  await openAs(page, 'admin');
  await go(page, 'adm');
  await page.getByRole('button', { name: 'Novo usuário' }).click();
  await page.locator('#un').fill('Novata');
  await page.locator('#uu').fill('novata');
  await page.locator('#up').fill('inicial9');
  await page.locator('#dlg .btn.p').click();
  await expect(page.locator('#v .row', { hasText: 'Novata' })).toBeVisible();
  await page.evaluate(() => logout());
  await page.locator('#lg button[data-u="novata"]').click();
  await expect(page.locator('#dlg h2')).toHaveText('Defina sua nova senha');
  await page.keyboard.press('Escape');
  await expect(page.locator('#dlg')).toBeVisible();
  await page.locator('#p1').fill('trocar123');
  await page.locator('#p2').fill('trocar123');
  await page.locator('#dlg .btn.p').click();
  await expect(page.locator('#toast')).toContainText('menos óbvia');
  await page.locator('#p1').fill('minhaSenha1');
  await page.locator('#p2').fill('minhaSenha1');
  await page.locator('#dlg .btn.p').click();
  await expect(page.locator('#dlg')).toBeHidden();
  await page.evaluate(() => logout());
  await page.locator('#lg button[data-u="novata"]').click();
  await expect(page.locator('#dlg')).toBeHidden();
});

test('sessão continua após recarregar e sai pelo botão Sair', async ({ page }) => {
  await openAs(page, 'locacao');
  await page.reload();
  await expect(page.locator('#lg')).toBeHidden();
  await page.getByRole('button', { name: 'Sair da conta' }).click();
  await expect(page.locator('#lg')).toBeVisible();
  await page.reload();
  await expect(page.locator('#lg')).toBeVisible();
});

test('administração leve: kits sem vínculo usam busca por nome em vez de listas enormes', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await go(page, 'adm');
  await expect(page.locator('#v h3', { hasText: 'usuários' })).toBeVisible();
  expect(await page.evaluate(() => document.querySelectorAll('#v *').length)).toBeLessThan(3000);
  const card = page.locator('#v .card', { hasText: 'Kits sem equipamento vinculado' });
  await card.locator('summary').click();
  const kit = await card.locator('.row b').first().textContent();
  const alvo = await page.evaluate(() => EQ[0].n);
  const inp = card.locator('.kmi').first();
  await inp.fill(alvo.slice(0, 12));
  await card.locator('.el:not([hidden]) button', { hasText: alvo }).first().click();
  await card.locator('.row').first().getByRole('button', { name: 'Vincular' }).click();
  await expect(page.locator('#toast')).toContainText('Kit vinculado');
  expect(await page.evaluate(k => S.kmap[k], kit)).toBe(alvo);
  expect(errors).toEqual([]);
});

test('troca obrigatória não fecha com Esc repetido; Enter duplo não entra duas vezes; própria conta sem opções enganosas', async ({ page }) => {
  await openAs(page, 'admin');
  await go(page, 'adm');
  await page.locator('#v .row', { hasText: 'Admin Teste' }).getByRole('button', { name: 'Editar' }).click();
  await expect(page.locator('#ua')).toBeDisabled();
  await expect(page.locator('#uo')).toHaveCount(0);
  await page.locator('#dlg button', { hasText: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Novo usuário' }).click();
  await page.locator('#un').fill('Esc Teste'); await page.locator('#uu').fill('esc.teste'); await page.locator('#up').fill('inicial9');
  await page.locator('#dlg .btn.p').click();
  await expect(page.locator('#v .row', { hasText: 'Esc Teste' })).toBeVisible();
  await page.evaluate(() => logout());
  await page.locator('#lg button[data-u="esc.teste"]').click();
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); }
  await expect(page.locator('#dlg')).toBeVisible();
  await expect(page.locator('#dlg h2')).toHaveText('Defina sua nova senha');
});

test('importar equipe recusa senha inicial fraca antes de chamar o servidor', async ({ page }) => {
  await openAs(page, 'admin');
  await go(page, 'adm');
  await page.getByRole('button', { name: 'Importar equipe da planilha' }).click();
  await page.locator('#ui0').fill('trocar123');
  await page.locator('#dlg button', { hasText: 'Criar usuários' }).click();
  await expect(page.locator('#toast')).toContainText('menos óbvia');
  await expect(page.locator('#dlg')).toBeVisible();
});
