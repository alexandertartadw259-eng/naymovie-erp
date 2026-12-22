import { test, expect } from '@playwright/test';
import { openAs, go, toast } from './helpers.js';

// Acessório não encontrado: alerta, procurar e comprar (spec docs/superpowers/specs/2026-12-18-acessorios-design.md, etapa 20)
const bt = (p, n) => p.getByRole('button', { name: n, exact: true });
const d = page => page.locator('#dlg');
const card = (page, n) => page.locator(`.pro[data-pro="${n}"]`);
const abrir = async (page, quem = 'admin') => {
  const erros = await openAs(page, quem);
  await page.evaluate(() => {
    const e = (n, q, x) => ({ n, q, p: '', t: 'Sem tipo', ...x });
    EQ.splice(0, EQ.length, e('PAINEL A', 12), e('PAINEL B', 4), e('GARRA X', 16, { ac: { nec: 16 } }), e('CABO X', 24, { ac: { nec: 24 } }));
    for (const k in DATA.kit) delete DATA.kit[k];
    S.kitx = { 'PAINEL A': [['GARRA X', 1], ['CABO X', 2]], 'PAINEL B': [['GARRA X', 1]] };
    S.fk = []; S.po = []; S.bo = []; S.mt = [];
    S.ex = [{ id: 'EXP-P1', rm: '901', job: 'Filme Exemplo', cli: 'Cliente', sp: td(), rp: addDays(td(), 2), phase: 'SEPARACAO', hist: [],
      items: [{ id: 1, eq: 'PAINEL A', qty: 1, ck_s: {}, ck_r: {}, es: '', er: '' }, { id: 2, eq: 'PAINEL A', qty: 3, ck_s: {}, ck_r: {}, es: '', er: '' }] }];
    save();
  });
  return erros;
};
const conf = async (page, item) => { await page.evaluate(() => openEx('EXP-P1')); await page.evaluate(i => accDlg(i), item); };
const ln = (page, n) => d(page).locator('.li', { hasText: n });
const livre = (page, n) => page.evaluate(n => use(n, td(), td()).free, n);
const situ = page => page.evaluate(() => S.fk.map(f => [f.name, f.q, sitBusca(f, S.po)]));

test('Não encontrei abre o alerta, tira do livre, e Encontrei devolve', async ({ page }) => {
  const erros = await abrir(page); await conf(page, 1);
  // a RM tem 4 PAINEL A e o kit leva 1 GARRA X: desde a etapa 21 elas saem junto e descontam do livre
  expect(await livre(page, 'GARRA X')).toBe(12);
  const b = await ln(page, 'GARRA X').getByRole('button', { name: 'Não encontrei' }).boundingBox();
  expect(b.width).toBeGreaterThan(80); expect(b.height).toBeLessThan(50);   // já saiu espremido dentro da linha
  await ln(page, 'GARRA X').getByRole('button', { name: 'Não encontrei' }).click();
  await expect(ln(page, 'GARRA X')).toContainText('A equipe foi avisada para procurar');
  await expect(ln(page, 'GARRA X').getByRole('button', { name: 'Não encontrei' })).toHaveCount(0);
  expect(await situ(page)).toEqual([['GARRA X', 1, 'procurando']]);
  // a garra que não apareceu já estava entre as 4 que saem junto: muda de motivo, não desconta duas vezes
  expect(await livre(page, 'GARRA X')).toBe(12); expect(await page.evaluate(() => EQ.find(e => e.n == 'GARRA X').q)).toBe(16);
  await page.evaluate(() => { close_(); go('exp'); });
  await expect(page.locator('#proBan')).toContainText('1 alerta de acessório não encontrado');
  await page.locator('#proBan button').click();
  const c = card(page, 'GARRA X');
  await expect(c).toContainText('Não encontrado na conferência · RM 901'); await expect(c).toContainText('case de PAINEL A, cases de PAINEL B');
  await bt(c, 'Encontrei').click();
  await expect(toast(page)).toContainText('De volta ao estoque');
  expect(await livre(page, 'GARRA X')).toBe(12); await expect(page.locator('#proBan')).toHaveCount(0);
  await conf(page, 1); await expect(ln(page, 'GARRA X')).toContainText('toque em Confirmado');
  await ln(page, 'GARRA X').getByRole('button', { name: 'Confirmado' }).click();
  await expect(ln(page, 'GARRA X')).not.toContainText('Encontrado por');
  expect(erros).toEqual([]);
});

test('faltou parte: a linha segue com a quantidade menor, e desfazer fecha o alerta', async ({ page }) => {
  await abrir(page); await conf(page, 2);
  await ln(page, 'CABO X').getByRole('button', { name: 'Não encontrei' }).click();
  await page.fill('#lnf', '7'); await bt(d(page), 'Avisar a equipe').click(); await expect(toast(page)).toContainText('1 a 6');
  await page.fill('#lnf', '2'); await bt(d(page), 'Avisar a equipe').click();
  await expect(ln(page, 'CABO X')).toContainText('2 não encontrados'); await expect(ln(page, 'CABO X')).toContainText('6 → 4');
  expect(await situ(page)).toEqual([['CABO X', 2, 'procurando']]);
  // a mesma peça do mesmo equipamento já está em busca: não conta duas vezes
  await page.evaluate(() => lnCancGo(1, '1', 'Faltante'));
  expect(await situ(page)).toEqual([['CABO X', 2, 'procurando']]);
  await page.evaluate(() => accDlg(2)); await ln(page, 'CABO X').getByRole('button', { name: 'Confirmado' }).click();
  expect(await situ(page)).toEqual([['CABO X', 2, 'desfeito']]);
});

test('pedir compra é do Estoque e da Gestão; recebida, o alerta encerra; recusada, volta a procurar', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => { proNovo({ eq: 'PAINEL A', idx: '0', name: 'GARRA X', q: 2, rm: '901', lk: 'x' }); save(); proDe('GARRA X'); });
  await bt(card(page, 'GARRA X'), 'Não achamos: pedir compra').click(); await bt(d(page), 'Pedir compra').click();
  await expect(card(page, 'GARRA X')).toContainText('Compra pedida'); expect(await livre(page, 'GARRA X')).toBe(10);   // 16 − 4 que saem junto − 2 do alerta
  expect(await page.evaluate(() => S.po.map(p => [p.eq, p.piece, p.qty, p.st]))).toEqual([['PAINEL A', 'GARRA X', 2, 'Solicitado']]);
  await page.evaluate(() => { S.po[0].st = 'Recusado'; render(); }); await expect(card(page, 'GARRA X')).toContainText('foi recusado');
  await page.evaluate(() => { S.po[0].st = 'Recebido'; render(); }); await expect(card(page, 'GARRA X')).toHaveCount(0);
  await page.getByRole('button', { name: 'Resolvidos' }).click(); await expect(card(page, 'GARRA X')).toContainText('Reposto');
  expect(await livre(page, 'GARRA X')).toBe(12);
});

test('encontrar só uma parte deixa o resto no alerta; Expedição encontra, mas não pede compra', async ({ page }) => {
  await abrir(page, 'expedicao');
  await page.evaluate(() => { proNovo({ eq: 'PAINEL A', idx: '1', name: 'CABO X', q: 3, rm: '901', lk: 'x' }); proDe(''); });
  await expect(bt(card(page, 'CABO X'), 'Não achamos: pedir compra')).toHaveCount(0);
  await bt(card(page, 'CABO X'), 'Encontrei').click(); await page.fill('#pa_q', '2'); await bt(d(page), 'Salvar').click();
  expect(await situ(page)).toEqual([['CABO X', 1, 'procurando']]);
});

test('contagem menor abre alerta, Desfazer desfaz tudo e nova contagem ajusta', async ({ page }) => {
  await abrir(page); await go(page, 'eq'); await page.evaluate(() => { EQ.find(e => e.n == 'GARRA X').q = 1; delete EQ.find(e => e.n == 'GARRA X').ac; eqAba('ac'); });
  const contar = async n => { await page.evaluate(() => acContar('GARRA X')); await page.fill('#ac_q', n); await bt(d(page), 'Salvar contagem').click(); };
  const est = () => page.evaluate(() => { const a = acUm('GARRA X'); return [EQ.find(e => e.n == 'GARRA X').q, a.tem, a.sit]; });
  await contar('14'); expect(await est()).toEqual([16, 14, 'falta']); expect(await situ(page)).toEqual([['GARRA X', 2, 'procurando']]);
  await page.locator('#acdesf button').click(); expect(await est()).toEqual([1, 1, 'acertar']); expect((await situ(page))[0][2]).toBe('desfeito');
  await contar('13'); await contar('15'); expect(await est()).toEqual([16, 15, 'falta']);
  await page.locator('#acdesf button').click(); expect(await est()).toEqual([16, 13, 'falta']);
  await contar('16'); expect(await est()).toEqual([16, 16, 'ok']);
  await page.locator('.acn button', { hasText: 'Certos' }).click(); await expect(page.locator('#acl')).toContainText('GARRA X');
});

test('quem só consulta não resolve alerta; celular sem rolagem para o lado', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 }); await abrir(page);
  await page.evaluate(() => { proNovo({ eq: 'PAINEL A', idx: '0', name: 'GARRA X', q: 1, rm: '901', lk: 'x' }); proDe(''); });
  await expect(card(page, 'GARRA X')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() => { U = { ...U, f: 'Diretoria', admin: false, tabs: null }; render(); });
  await expect(bt(page, 'Encontrei')).toHaveCount(0);
  await page.evaluate(() => proAchei(S.fk[0].id)); expect((await situ(page))[0][2]).toBe('procurando');
});
