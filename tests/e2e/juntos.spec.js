import { test, expect } from '@playwright/test';
import { openAs, go, toast } from './helpers.js';

// Acessórios saem junto e descontam (spec docs/superpowers/specs/2026-12-18-acessorios-design.md, etapa 21)
const bt = (p, n) => p.getByRole('button', { name: n, exact: true });
const lin = (p, n) => p.locator('.junl', { hasText: n });
const abrir = async (page, quem = 'admin') => {
  const erros = await openAs(page, quem);
  await page.evaluate(() => {
    const e = (n, q, t = 'Acessório') => ({ n, q, p: '', t });
    EQ.splice(0, EQ.length, e('PAINEL TESTE A1', 4, 'Painel'), e('PAINEL TESTE B2', 2, 'Painel'), e('GARRA TESTE', 10), e('CABO <b>', 1), { ...e('CASE TESTE', 3), ac: { nec: 4 } });
    for (const k in DATA.kit) delete DATA.kit[k];
    S.kitx = { 'PAINEL TESTE A1': [['GARRA TESTE', 2], ['CABO <b>', 1], ['CASE TESTE', 1]], 'PAINEL TESTE B2': [['GARRA TESTE', 1]] };
    S.res = []; S.rx = []; S.ex = []; S.fk = []; S.mt = []; S.bo = []; S.ind = []; RES.splice(0);
  });
  return erros;
};
const livre = (page, n) => page.evaluate(n => use(n, addDays(td(), 10), addDays(td(), 12)).free, n);

test('reserva: mostra o que sai junto, falta só avisa, e salvar desconta o acessório', async ({ page }) => {
  const erros = await abrir(page);
  await go(page, 'res');
  await page.evaluate(() => { resDlg(); Object.assign(RN, { rm: '7001', job: 'Job Teste', c: addDays(td(), 10), d: addDays(td(), 12), s: 'RESERVADO', l: [{ eq: 'PAINEL TESTE A1', q: 3, o: 'PRÓPRIO', fn: '' }] }); resR(); });
  const j = page.locator('#rfj');
  await expect(lin(j, 'GARRA TESTE')).toContainText('6× GARRA TESTE'); await expect(lin(j, 'GARRA TESTE')).toContainText('4 livres depois desta reserva, de 10'); await expect(lin(j, 'GARRA TESTE')).toContainText('Disponível');
  await expect(lin(j, 'CABO <b>')).toContainText('Ainda não desconta'); await expect(j).not.toContainText('Falta');
  await page.locator('#dlg .rq').fill('4');
  await expect(lin(j, 'CASE TESTE')).toContainText('Falta 1'); await expect(j.locator('.junf')).toContainText('É só um aviso');
  await page.locator('#rfSave').click(); await expect(page.locator('#dlg')).toBeHidden();
  expect(await livre(page, 'GARRA TESTE')).toBe(2); expect(await livre(page, 'CABO <b>')).toBe(1); expect(await livre(page, 'PAINEL TESTE A1')).toBe(0);
  expect(erros).toEqual([]);
});

test('editar a reserva não conta ela mesma duas vezes; vender acessório avulso só trava pelo que já foi vendido avulso', async ({ page }) => {
  const erros = await abrir(page);
  await page.evaluate(() => { const r = (rm, eq, q) => ({ rm, job: 'Job ' + rm, eq, q, o: 'PRÓPRIO', c: addDays(td(), 10), d: addDays(td(), 12), s: 'RESERVADO' }); S.res = [r('7001', 'PAINEL TESTE A1', 4)]; });
  await go(page, 'res'); await page.evaluate(() => resAbrir(S.res[0])); await bt(page.locator('#dlg'), 'Editar reserva').click();
  await expect(lin(page.locator('#rfj'), 'GARRA TESTE')).toContainText('2 livres depois desta reserva, de 10');
  await page.keyboard.press('Escape');
  await page.evaluate(() => { resDlg(); Object.assign(RN, { rm: '7002', job: 'Avulso', c: addDays(td(), 10), d: addDays(td(), 12), s: 'RESERVADO', l: [{ eq: 'GARRA TESTE', q: 5, o: 'PRÓPRIO', fn: '' }] }); resR(); });
  await expect(page.locator('#dlg .rlv')).toContainText('2 livre(s) no período'); await expect(page.locator('#dlg .rlv .junf')).toContainText('Faltam 3: outros equipamentos já levam'); await expect(page.locator('#dlg .rtrav')).toHaveCount(0);
  await page.locator('#rfSave').click(); await expect(page.locator('#dlg')).toBeHidden();
  expect(await livre(page, 'GARRA TESTE')).toBe(-3);
  expect(erros).toEqual([]);
});

test('disponibilidade, orçamento e expedição mostram o mesmo quadro', async ({ page }) => {
  const erros = await abrir(page);
  await go(page, 'av'); await page.evaluate(() => { AV.a = addDays(td(), 10); AV.b = addDays(td(), 12); AVS.set('PAINEL TESTE A1', 2); AVS.set('PAINEL TESTE B2', 2); render(); avVer(); });
  await expect(lin(page.locator('#avj'), 'GARRA TESTE')).toContainText('6× GARRA TESTE');
  await page.locator('#dlg .avq').first().fill('4'); await expect(lin(page.locator('#avj'), 'GARRA TESTE')).toContainText('10× GARRA TESTE'); await expect(lin(page.locator('#avj'), 'GARRA TESTE')).toContainText('0 livres depois deste pedido');
  await bt(page.locator('#dlg'), 'Fechar').click(); await page.evaluate(() => avDlg(0)); await expect(lin(page.locator('#dlg'), 'GARRA TESTE')).toHaveCount(1); await page.keyboard.press('Escape');
  await page.evaluate(() => { const c = addDays(td(), 10), d = addDays(td(), 12); S.res = [{ rm: '7003', job: 'Job RM', eq: 'PAINEL TESTE A1', q: 4, o: 'PRÓPRIO', c, d, s: 'RESERVADO' }];
    S.ex = [{ id: 'x1', rm: '7003', job: 'Job RM', rk: rk(S.res[0]), phase: 'SEPARACAO', sp: c, rp: d, log: [], items: [{ id: 'a', eq: 'PAINEL TESTE A1', qty: 4 }] }]; openEx('x1'); });
  const x = page.locator('#v .jun'); await expect(lin(x, 'GARRA TESTE')).toContainText('2 livres depois desta RM, de 10'); await expect(lin(x, 'CASE TESTE')).toContainText('Falta 1');
  expect(await livre(page, 'GARRA TESTE')).toBe(2);
  await bt(x, 'Acertar as quantidades').click(); await expect(page.locator('#acl')).toContainText('CABO <b>');
  expect(erros).toEqual([]);
});

test('orçamento mostra o quadro; no celular cabe na tela', async ({ page }) => {
  const erros = await abrir(page); await page.setViewportSize({ width: 360, height: 740 });
  await go(page, 'av'); await page.evaluate(() => { AV.a = addDays(td(), 10); AV.b = addDays(td(), 12); AV.n = 'Job Orc'; AVS.set('PAINEL TESTE A1', 4); render(); });
  await bt(page.locator('#avbar'), 'Gerar orçamento').click();
  const x = page.locator('#orcpre .jun'); await expect(lin(x, 'GARRA TESTE')).toContainText('2 livres depois deste orçamento, de 10'); await expect(lin(x, 'CASE TESTE')).toContainText('Falta 1');
  expect(await x.evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  expect(erros).toEqual([]);
});
