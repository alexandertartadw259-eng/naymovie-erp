import { test, expect } from '@playwright/test';
import { openAs, go, toast } from './helpers.js';

const JOB = 'Job E2E Expedição';

async function trocarPara(page, login) {
  await page.evaluate(() => logout());
  await page.locator(`#lg button[data-u="${login}"]`).click();
  await expect(page.locator('#lg')).toBeHidden();
}

async function criarReserva(page) {
  await page.evaluate(job => {
    resDlg();
    Object.assign(RN, { rm: '99001', job, c: '2027-02-10', d: '2027-02-12', s: 'RESERVADO', l: [{ eq: 'SKYPANEL S60-C', q: 1, o: 'PRÓPRIO', fn: '' }] });
    resSave();
  }, JOB);
}

const btn = (page, name) => page.locator('#v button', { hasText: name }).first();

test('RM ida e volta com falta de acessório', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await criarReserva(page);
  await trocarPara(page, 'expedicao');

  await go(page, 'exp');
  await page.getByRole('button', { name: 'Nova expedição' }).click();
  await page.locator('#exdl .row', { hasText: JOB }).click();
  await expect(page.locator('#v h1')).toHaveText('RM 99001');

  await btn(page, 'Mostrar itens').click();
  await btn(page, 'Confirmar todos os pendentes').click();
  // a Separação ficou vazia: a fase passou sozinha para a Conferência de saída (abas)
  await btn(page, 'Confirmar todos os pendentes').click();
  await btn(page, 'Confirmar saída').click();
  await page.locator('#pn').fill('Motorista Teste');
  await page.locator('#pd').fill('RG 123');
  await page.locator('#dlg button', { hasText: 'Confirmar' }).click();
  await expect(page.locator('.rmb')).toContainText('Alugado');

  await btn(page, 'Iniciar retorno').click();
  await page.locator('#pn').fill('Produtor Teste');
  await page.locator('#pd').fill('RG 456');
  await page.locator('#dlg button', { hasText: 'Confirmar' }).click();
  await expect(page.locator('.rmb')).toContainText('Retorno iniciado');

  await page.locator('#v .acb').first().click();                 // acessórios ficam num pop-up
  // devolução parcial: o acessório não vai voltar (2026-12-22: no retorno não há Cancelado)
  await page.locator('#dlg .li.sub .b-parc').first().click();
  await page.locator('#pv').fill('0');
  await page.locator('#dlg button', { hasText: 'Não vai voltar (faltou)' }).click();
  await page.locator('#dlg button', { hasText: 'Salvar' }).click();
  await page.locator('#dlg .accp button', { hasText: 'Fechar' }).click();
  await btn(page, 'Confirmar todos os pendentes').click();
  // antes do prazo: registra um item por vez
  const reg = page.locator('#v button', { hasText: 'Registrar devolução deste item' });
  while (await reg.count()) {
    await reg.first().click();
    await page.locator('#dlg button', { hasText: 'Registrar' }).click();
  }
  await expect(page.locator('.rmb')).toContainText('Retorno parcial');

  await btn(page, 'Finalizar retorno').click();
  await page.locator('#dlg button', { hasText: 'Encerrar' }).click();
  await expect(page.locator('.rmb')).toContainText('Devolvido com pendências');

  await go(page, 'bo');
  await expect(page.locator('#v .row:visible', { hasText: 'Acessório faltando' }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('Locação não inicia expedição', async ({ page }) => {
  await openAs(page, 'locacao');
  await go(page, 'exp');
  await page.getByRole('button', { name: 'Nova expedição' }).click();
  await expect(toast(page)).toContainText('Só o setor Expedição');
});

test('chat: setor fora da conversa não vê a mensagem', async ({ page }) => {
  const MSG = 'mensagem-e2e-' + Date.now();
  await openAs(page, 'manutencao');
  await page.locator('#tbChat').click();
  await page.locator('#fp .cv', { hasText: 'Compras' }).click();
  await page.locator('#cmp').fill(MSG);
  await page.locator('#cmp').press('Enter');
  await expect(page.locator('#fp .ml')).toContainText(MSG);

  await trocarPara(page, 'locacao');
  const visto = await page.evaluate(m => SEC.concat(['Avisos']).some(c => convMsgs(c).some(x => x.t == m)), MSG);
  expect(visto).toBe(false);

  await trocarPara(page, 'compras');
  await page.locator('#tbChat').click();
  await page.locator('#fp .cv', { hasText: 'Manutenção' }).click();
  await expect(page.locator('#fp .ml')).toContainText(MSG);

  await trocarPara(page, 'admin');
  await go(page, 'chat');
  await page.locator('#v .tabs button', { hasText: 'Tudo' }).click();
  await expect(page.locator('#v .ml')).toContainText(MSG);
});

test('alerta de compra atrasada pulsa até ser visualizado', async ({ page }) => {
  await openAs(page, 'compras');
  await page.evaluate(() => {
    const ts = Date.now() - 6 * 864e5;
    S.po.unshift({ id: 'PO-e2e', eq: 'SKYPANEL S60-C', piece: 'Fonte', qty: 1, urg: 'Normal', desc: '', st: 'Solicitado', mot: '', val: '', by: 'x', hist: [{ ts, st: 'Solicitado', by: 'x' }] });
    go('av');
  });
  await expect(page.locator('#poBan')).toContainText('atraso(s) de compra sem visualização');
  // o menu Compras também pulsa
  await expect(page.locator('#nav button[onclick=\'go("po")\']')).toHaveClass(/\bpulse\b/);
  await page.locator('#poBan').click();
  await page.locator('#dlg button', { hasText: 'Visualizado' }).first().click();
  await expect(page.locator('#poBan')).toHaveCount(0);
});

// Etapa 5: o alerta diário fica marcado só no aparelho; o pedido não muda (dois aparelhos não entram em conflito por causa do alerta).
test('alerta de atraso sai uma vez por dia e não altera o pedido', async ({ page }) => {
  await openAs(page, 'compras');
  const n = await page.evaluate(() => {
    const ts = Date.now() - 6 * 864e5;
    S.po.unshift({ id: 'PO-e2e2', eq: 'SKYPANEL S60-C', piece: 'Fonte', qty: 1, urg: 'Normal', desc: '', st: 'Solicitado', mot: '', val: '', by: 'x', hist: [{ ts, st: 'Solicitado', by: 'x' }] });
    go('av'); go('dash'); go('av');
    return { msgs: M.filter(m => m.t.startsWith('ATRASO DE COMPRA') && m.t.includes('PO-e2e2') || (m.t.startsWith('ATRASO DE COMPRA') && m.t.includes('Fonte'))).length, alD: S.po[0].alD };
  });
  expect(n).toEqual({ msgs: 3, alD: undefined });
});

