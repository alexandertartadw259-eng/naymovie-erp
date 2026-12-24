import { expect } from '@playwright/test';

// Abre o app limpo, registra erros de JavaScript e entra com um perfil de teste.
export async function openAs(page, login, { clean = true } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto('/');
  if (clean) {
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  }
  await page.locator(`#lg button[data-u="${login}"]`).click();
  await expect(page.locator('#lg')).toBeHidden();
  return errors;
}

export const go = (page, view) => page.evaluate(v => window.go(v), view);
export const toast = page => page.locator('#toast');

// Exclusão de item antes da saída (só Gestão/Diretoria, 2 passos, 2026-12-23).
// motivo do Cancelado antigo → motivo da exclusão
export const MOT_EXCL = { 'Cancelado pelo cliente': 'Cliente pediu para tirar', Faltante: 'Não está no estoque', 'Manutenção': 'Quebrado ou com defeito' };
// preenche e confirma a janela "Excluir item da expedição" já aberta
export async function confirmaExclusao(page, { motivo = 'Cliente pediu para tirar', q, explica = 'teste automático da exclusão de item' } = {}) {
  const dlg = page.locator('#dlg');
  if (q != null) await dlg.locator('#exq').fill(String(q));
  await dlg.locator('label.exo', { hasText: MOT_EXCL[motivo] || motivo }).click();
  await dlg.locator('#exx').fill(explica);
  await dlg.locator('input[name="exa"][value="Não se aplica"]').check();
  await dlg.locator('input[name="exs"][value="Não"]').check();
  await dlg.getByRole('button', { name: 'Continuar' }).click();
  await dlg.getByRole('button', { name: 'Confirmo a exclusão' }).click();
}
// clica Excluir na linha e confirma
export async function excluir(page, row, opts) {
  await row.locator('button.exb').first().click();
  await confirmaExclusao(page, opts);
}
