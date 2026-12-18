import { test, expect } from '@playwright/test';
import { openAs, toast } from './helpers.js';

// Trocar para DEVOLVIDO pelo Editar reserva não pode ser barrado por nome antigo da planilha (fora do cadastro)
// nem por data vazia: fechar a reserva não mexe no estoque. Bug relatado pelo dono em 15/12/2026.
async function semearEAbrir(page, linhas) {
  await page.evaluate(L => { L.forEach(l => S.res.push({ s: 'ALUGADO', job: 'DEVOLVER', v: 't', o: 'PRÓPRIO', fn: '', ...l })); save(); render(); }, linhas);
  await page.evaluate(rm => { RF = resAbaDe(S.res.find(r => r.rm == rm)); SQ.res = ''; go('res'); RGL = resGroups(); resOpen(RGL.findIndex(g => String(g.rm) == rm)) }, linhas[0].rm);
  await page.locator('#dlg button', { hasText: 'Editar reserva' }).click();
}
const status = (page, rm) => page.evaluate(rm => [...new Set(RESA().filter(r => r.rm == rm).map(r => r.s))].join(','), rm);

for (const novo of ['DEVOLVIDO', 'CANCELADO']) {
  test(`${novo} salva mesmo com item fora do cadastro`, async ({ page }) => {
    await openAs(page, 'gestao');
    const [c, d, eq] = await page.evaluate(() => [addDays(td(), -1), addDays(td(), 4), EQ[0].n]);
    await semearEAbrir(page, [{ rm: '77001', eq, q: 1, c, d }, { rm: '77001', eq: 'VELVET 2 67X30 BICOLOR LED', q: 5, c, d }]);
    await page.locator('#dlg select').first().selectOption(novo);
    await page.locator('#dlg button', { hasText: /^Salvar/ }).last().click();
    if (novo == 'CANCELADO' && await page.locator('#dlg button', { hasText: /Cancelar reserva|Confirmar/ }).count())
      await page.locator('#dlg button', { hasText: /Cancelar reserva|Confirmar/ }).last().click();
    await expect.poll(() => status(page, '77001')).toBe(novo);
  });
}

test('DEVOLVIDO salva reserva antiga sem data de devolução', async ({ page }) => {
  await openAs(page, 'gestao');
  const [c, eq] = await page.evaluate(() => [addDays(td(), -30), EQ[0].n]);
  await semearEAbrir(page, [{ rm: '77002', eq, q: 1, c, d: '' }]);
  await page.locator('#dlg select').first().selectOption('DEVOLVIDO');
  await page.locator('#dlg button', { hasText: /^Salvar/ }).last().click();
  await expect.poll(() => status(page, '77002')).toBe('DEVOLVIDO');
});

test('RESERVADO com item fora do cadastro continua pedindo o nome da lista', async ({ page }) => {
  await openAs(page, 'gestao');
  const [c, d] = await page.evaluate(() => [addDays(td(), 10), addDays(td(), 12)]);
  await semearEAbrir(page, [{ rm: '77003', s: 'RESERVADO', eq: 'NOME QUE NAO EXISTE', q: 1, c, d }]);
  await page.locator('#dlg button', { hasText: /^Salvar/ }).last().click();
  await expect(toast(page)).toContainText('Escolha na lista o equipamento');
});
