import { test, expect } from '@playwright/test';
import { openAs, go, toast } from './helpers.js';

// Montar o kit com busca (spec docs/superpowers/specs/2026-12-18-kits-busca-design.md)
const d = page => page.locator('#dlg'), bt = (p, n) => p.getByRole('button', { name: n, exact: true });
const peca = (page, n) => page.locator('#kdr .kdp', { has: page.locator('b', { hasText: n }) }).first();
const noKit = (page, n) => page.locator('#kdk .kdl', { hasText: n });
const abrir = async (page, quem = 'admin') => {
  const erros = await openAs(page, quem);
  await page.evaluate(() => {
    const e = (n, q, t = 'Acessório') => ({ n, q, p: '', t });
    EQ.splice(0, EQ.length, e('PAINEL TESTE A1', 12, 'Painel'), e('PAINEL TESTE B2', 4, 'Painel'), e('PAINEL TESTE C3', 2, 'Painel'),
      e('GARRA UNIVERSAL', 13), e('GARRA DO B2', 5), e('CABO AC', 11), e('CASE PAINEL TESTE C3', 2), e("BOLSA D'AGUA <b>", 3));
    for (const k in DATA.kit) delete DATA.kit[k];
    S.kitx = { 'PAINEL TESTE A1': [['CABO AC', 1], ['GARRA UNIVERSAL', 1]], 'PAINEL TESTE B2': [['CABO AC', 1], ['GARRA DO B2', 2], ['GARRA UNIVERSAL', 1]] };
    S.ex = []; S.fk = [];
  });
  await go(page, 'eq');
  return erros;
};
const kit = (page, n) => page.evaluate(n => kitDlg(EQ.findIndex(e => e.n == n)), n);
const gravado = (page, n) => page.evaluate(n => S.kitx[n] || null, n);

test('busca com quantidade, total antes de adicionar e aviso de peça repetida', async ({ page }) => {
  const erros = await abrir(page);
  await kit(page, 'PAINEL TESTE C3');
  await expect(page.locator('#kdr')).toContainText('Sugestões para este equipamento'); await expect(peca(page, 'CASE PAINEL TESTE C3')).toContainText('serve neste equipamento');
  const q = page.locator('#kdq'); await q.fill('2 garra');
  await expect(peca(page, 'GARRA UNIVERSAL')).toContainText('13 no total'); await expect(peca(page, 'GARRA UNIVERSAL')).toContainText('outros kits usam 16, sobram 0 · este precisa de 4 · faltam 4');
  await peca(page, 'GARRA UNIVERSAL').getByRole('button').click();
  await expect(noKit(page, 'GARRA UNIVERSAL').locator('.kdq span')).toHaveText('2');
  await peca(page, 'GARRA UNIVERSAL').getByRole('button').click();               // de novo: avisa e não soma
  await expect(page.locator('#kdr [role=alert]')).toContainText('já está neste kit, com 2 por unidade'); await expect(noKit(page, 'GARRA UNIVERSAL').locator('.kdq span')).toHaveText('2');
  await bt(page, 'Deixar como está').click(); await expect(page.locator('#kdr [role=alert]')).toHaveCount(0);
  await peca(page, 'GARRA UNIVERSAL').getByRole('button').click(); await bt(page, 'Aumentar para 4').click();
  await expect(noKit(page, 'GARRA UNIVERSAL').locator('.kdq span')).toHaveText('4');
  await q.fill("bolsa d'agua"); await q.press('Enter'); await expect(noKit(page, "BOLSA D'AGUA <b>")).toHaveCount(1);
  expect(await gravado(page, 'PAINEL TESTE C3')).toBe(null);                       // nada muda antes de salvar
  await page.locator('.kdd summary').click(); await expect(page.locator('.kdd')).toContainText("Entra 1× BOLSA D'AGUA <b>");
  await bt(page, 'Salvar').click(); await expect(toast(page)).toContainText('Kit salvo');
  expect(await gravado(page, 'PAINEL TESTE C3')).toEqual([['GARRA UNIVERSAL', 4], ["BOLSA D'AGUA <b>", 1]]);
  expect(erros).toEqual([]);
});

test('peça nova: nome que já existe usa a existente; nome novo entra em Equipamentos', async ({ page }) => {
  const erros = await abrir(page);
  await kit(page, 'PAINEL TESTE C3'); const q = page.locator('#kdq');
  await q.fill('cabo  ac '); await page.getByRole('button', { name: /^Cadastrar “/ }).click();
  await expect(page.locator('#kdj')).toContainText('Já existe em Equipamentos: CABO AC, 11 no total'); await expect(page.locator('#kdnq')).toBeHidden();
  await bt(page, 'Usar a que já existe').click(); await expect(noKit(page, 'CABO AC')).toHaveCount(1);
  await q.fill('2 pino zebra'); await expect(page.locator('#kdr')).toContainText('Nenhuma peça parecida'); await page.getByRole('button', { name: /^Cadastrar “/ }).click();
  await bt(page, 'Cadastrar e adicionar').click(); await expect(toast(page)).toContainText('número inteiro');
  await page.fill('#kdnq', '8'); await bt(page, 'Cadastrar e adicionar').click();
  await expect(noKit(page, 'PINO ZEBRA')).toContainText('Precisa de 4 · 8 no total');
  expect(await page.evaluate(() => EQ.filter(e => e.n == 'PINO ZEBRA' || e.n == 'CABO AC').map(e => [e.n, e.q]))).toEqual([['CABO AC', 11], ['PINO ZEBRA', 8]]);
  expect(erros).toEqual([]);
});

test('copiar de outro kit: a peça própria do outro vem desmarcada', async ({ page }) => {
  const erros = await abrir(page);
  await kit(page, 'PAINEL TESTE C3'); await bt(page, 'Copiar de outro').click();
  await page.locator('.kdo .kdp', { hasText: 'PAINEL TESTE B2' }).getByRole('button').click();
  const c = n => page.locator('label.kdk', { hasText: n }).locator('input');
  await expect(c('CABO AC')).toBeChecked(); await expect(c('GARRA DO B2')).not.toBeChecked(); await expect(page.locator('label.kdk', { hasText: 'GARRA DO B2' })).toContainText('Própria de PAINEL TESTE B2');
  await bt(page, 'Adicionar 2 peças').click(); await expect(page.locator('#kdk .kdl')).toHaveCount(2);
  expect(erros).toEqual([]);
});

test('kit com nome errado e peça repetida só salva depois de corrigido', async ({ page }) => {
  const erros = await abrir(page);
  await page.evaluate(() => { S.kitx['PAINEL TESTE A1'] = [['CABO AC', 1], ['GARRA UNIVERSSAL', 1], ['CABO AC', 2]]; });
  await kit(page, 'PAINEL TESTE A1');
  await expect(page.locator('#kdk')).toContainText('2 a corrigir'); await expect(bt(page, 'Salvar')).toBeDisabled();
  await bt(page, 'Juntar em uma').click(); await expect(noKit(page, 'CABO AC').locator('.kdq span')).toHaveText('2');
  await bt(page, 'Escolher a certa').click(); await page.locator('#kdq').fill('garra uni'); await peca(page, 'GARRA UNIVERSAL').getByRole('button').click();
  await bt(page, 'Salvar').click();
  expect(await gravado(page, 'PAINEL TESTE A1')).toEqual([['CABO AC', 2], ['GARRA UNIVERSAL', 1]]);
  expect(erros).toEqual([]);
});

test('lista dos sem kit: monta um atrás do outro e tira quem não usa acessórios', async ({ page }) => {
  const erros = await abrir(page);
  await page.evaluate(() => { EQ.push({ n: 'PAINEL TESTE D4', q: 1, p: '', t: 'Painel' }, { n: 'PAINEL TESTE E5', q: 1, p: '', t: 'Painel' }); render(); });
  await page.locator('.tabs button', { hasText: 'Acessórios' }).click(); await page.locator('.acn button', { hasText: 'Equipamentos sem kit' }).click();
  const l = n => page.locator('#acl .acr', { hasText: n });
  await expect(l('PAINEL TESTE C3')).toContainText('1 sugestão pronta'); await expect(page.locator('#acl')).toContainText('(3)');
  await l('PAINEL TESTE E5').getByRole('button', { name: 'Não usa acessórios' }).click(); await expect(page.locator('#acl')).toContainText('(2)');
  await l('PAINEL TESTE C3').getByRole('button', { name: 'Montar kit' }).click();
  await bt(page, 'Adicionar a sugestão').click(); await bt(page, 'Salvar e ir para o próximo sem kit').click();
  await expect(page.locator('.kdm').first()).toContainText('Kit de PAINEL TESTE C3 salvo. Próximo: PAINEL TESTE D4');
  await expect(bt(page, 'Salvar e ir para o próximo sem kit')).toHaveCount(0);      // não há outro depois deste
  await page.keyboard.press('Escape'); await page.locator('.kdd summary').click(); await bt(page, 'Voltar para a lista').click(); await expect(l('PAINEL TESTE E5')).toHaveCount(1);
  expect(erros).toEqual([]);
});

test('fechar sem salvar não perde a montagem; mudança de outro aparelho pede nova conferência', async ({ page }) => {
  const erros = await abrir(page);
  await kit(page, 'PAINEL TESTE A1'); await page.getByRole('button', { name: 'Tirar CABO AC do kit' }).click();
  await page.keyboard.press('Escape'); await expect(d(page)).toBeHidden();
  await kit(page, 'PAINEL TESTE A1'); await expect(page.locator('.kdm').first()).toContainText('Nada foi perdido'); await expect(page.locator('#kdk .kdl')).toHaveCount(1);
  await page.evaluate(() => { S.kitx['PAINEL TESTE A1'] = [['CABO AC', 3], ['GARRA UNIVERSAL', 1]]; });
  await bt(page, 'Salvar').click(); await expect(toast(page)).toContainText('mudou em outro aparelho'); expect(await gravado(page, 'PAINEL TESTE A1')).toHaveLength(2);
  await bt(page, 'Salvar').click(); expect(await gravado(page, 'PAINEL TESTE A1')).toEqual([['GARRA UNIVERSAL', 1]]);
  expect(erros).toEqual([]);
});

test('RM aberta mantém o que foi conferido; a que já saiu fica com o jogo que saiu', async ({ page }) => {
  const erros = await abrir(page);
  await page.evaluate(() => {
    const it = id => ({ id, eq: 'PAINEL TESTE A1', qty: 1 }), x = (id, phase, t) => ({ id, rm: id, job: 'Job ' + id, phase, sp: td(), rp: td(), items: [t], log: [] });
    S.ex = [x('9001', 'SEPARACAO', { ...it('a'), ac: { 1: { p: { st: 'conf', by: 'T', ts: 1 } } } }), x('9002', 'EM_CAMPO', it('b')), x('9003', 'SEPARACAO', it('c'))];
  });
  await kit(page, 'PAINEL TESTE A1'); await page.getByRole('button', { name: 'Tirar CABO AC do kit' }).click();
  await page.locator('#kdq').fill('bolsa'); await page.locator('#kdq').press('Enter');
  await expect(page.locator('#kdk')).toContainText('Está nas RMs 9001, 9003, antes da saída');
  await bt(page, 'Salvar').click();
  const L = id => page.evaluate(id => { const t = S.ex.find(x => x.id == id).items[0]; return (kitOf(t.eq, t) || []).map(a => a[0]); }, id);
  expect(await L('9001')).toEqual(['CABO AC', 'GARRA UNIVERSAL', "BOLSA D'AGUA <b>"]);   // a garra conferida continua na posição 1
  expect(await L('9002')).toEqual(['CABO AC', 'GARRA UNIVERSAL']); expect(await L('9003')).toEqual(['GARRA UNIVERSAL', "BOLSA D'AGUA <b>"]);
  expect(erros).toEqual([]);
});

test('outro setor vê o kit sem poder mudar; no celular tudo cabe na tela', async ({ page }) => {
  const erros = await abrir(page, 'locacao');
  await kit(page, 'PAINEL TESTE A1'); await expect(d(page)).toContainText('Só Estoque e Gestão mudam o kit'); await expect(page.locator('#kdq')).toHaveCount(0);
  await page.evaluate(() => { U.f = 'Estoque'; }); await page.setViewportSize({ width: 360, height: 740 });
  await kit(page, 'PAINEL TESTE A1'); await page.locator('#kdq').fill('2 garra');
  expect(await d(page).evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  for (const b of await page.locator('.kdq button, .kdx').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(40);
  expect(erros).toEqual([]);
});
