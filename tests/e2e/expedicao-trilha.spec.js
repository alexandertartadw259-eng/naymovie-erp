import { test, expect } from '@playwright/test';
import { openAs } from './helpers.js';

// Pedido de 2026-12-16: fotos e sinalizações coloridas (item e acessórios) continuam à vista em todas as fases, até depois do fechamento.
const FOTO = c => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><rect width="9" height="9" fill="${c}"/></svg>`);

// RM com 2 equipamentos; o 1º tem acessórios. Marcas gravadas como as telas gravam; a fase é a pedida.
async function rmNaFase(page, fase, { fotos = true } = {}) {
  const errors = await openAs(page, 'admin');
  await page.evaluate(({ fase, fotos, f1, f2 }) => {
    const com = EQ.find(e => !isMode(e.n) && (kitOf(e.n) || []).length >= 3).n, sem = EQ.find(e => !isMode(e.n) && !kitOf(e.n)).n;
    const m = (st, o) => Object.assign({ st, by: 'Rui', ts: Date.UTC(2026, 11, 16, 12, 30) }, o);
    const kit = kitOf(com), foi = k => ({ p: 1, s: fase != 'SEPARACAO' && fase != 'CONFERINDO_SAIDA', r: fase == 'ENCERRADA' })[k];
    const marcas = (p, s, r) => { const o = {}; if (p) o.p = p; if (s && foi('s')) o.s = s; if (r && foi('r')) o.r = r; return o; };
    const ac = {};
    kit.forEach((_, j) => { ac[j] = marcas(m('conf'), j == 1 ? m('canc', { m: 'Faltante' }) : m('conf'), m('conf')); });
    const x = { id: 'EXP-T1', rm: '99100', job: 'Job Trilha', cli: 'Cliente Teste', sp: '2027-04-10', rp: '2027-04-12', phase: fase, log: [], items: [
      { id: 501, eq: com, qty: 1, unit: '', es: 'OK', er: fase == 'ENCERRADA' ? 'OK' : '', os_o: 'riscado na base', or_o: '', cf: marcas(m('obs', { o: 'riscado na base' }), m('conf'), m('conf')), ac },
      { id: 502, eq: sem, qty: 1, unit: '', es: 'Cancelado', er: 'Cancelado', os_o: '', or_o: '', cf: marcas(m('canc', { m: 'Cancelado pelo cliente' }), m('canc', { m: 'Cancelado pelo cliente', from: 'p' })) }] };
    S.ex.unshift(x);
    P = fotos ? [{ ex: 'EXP-T1', item: 501, kind: 'retorno', d: f2, by: 'Bia', ts: 2 }, { ex: 'EXP-T1', item: 501, kind: 'saida', d: f1, by: 'Rui', ts: 1 }] : [];
    if (fase != 'ENCERRADA') P = P.filter(p => p.kind == 'saida');
    openEx('EXP-T1');
  }, { fase, fotos, f1: FOTO('red'), f2: FOTO('blue') });
  const b = page.locator('#v button', { hasText: 'Mostrar itens' });
  if (await b.count()) await b.first().click();
  return errors;
}
const item = page => page.locator('#v .lg', { has: page.locator('[onclick*="itemDlg(501)"]') }).first();

for (const [fase, etapas] of [['CONFERINDO_SAIDA', ['Separação']], ['EM_CAMPO', ['Separação', 'Saída']], ['CONFERINDO_RETORNO', ['Separação', 'Saída']], ['ENCERRADA', ['Separação', 'Saída', 'Retorno']]]) {
  test(`${fase}: as cores das etapas já feitas continuam no item e nos acessórios`, async ({ page }) => {
    const errors = await rmNaFase(page, fase);
    const t = item(page).locator('.li:not(.sub) .tri');
    await expect(t).toHaveCount(etapas.length);
    for (const [i, e] of etapas.entries()) await expect(t.nth(i)).toContainText(e);
    await expect(t.first()).toHaveClass(/\bobs\b/);
    await expect(t.first()).toHaveAttribute('title', /Observação.*riscado na base.*Rui/);
    if (etapas.length > 1) await expect(t.nth(1)).toHaveClass(/\bconf\b/);
    // acessórios: resumo colorido por etapa no próprio item…
    const a = item(page).locator('.tria .tri');
    await expect(a).toHaveCount(etapas.length);
    await expect(a.first()).toHaveClass(/\bconf\b/);
    if (etapas.length > 1) { await expect(a.nth(1)).toHaveClass(/\bcanc\b/); await expect(a.nth(1)).toContainText('✕1'); }
    // …e etapa por etapa na janela
    await item(page).locator('.acb').first().click();
    await expect(page.locator('#dlg .accl .li').nth(1).locator('.tri')).toHaveCount(etapas.length);
    if (etapas.length > 1) await expect(page.locator('#dlg .accl .li').nth(1).locator('.tri.canc')).toContainText('Saída');
    expect(errors).toEqual([]);
  });

  test(`${fase}: as fotos continuam à vista na linha e na janela do item`, async ({ page }) => {
    const errors = await rmNaFase(page, fase), n = fase == 'ENCERRADA' ? 2 : 1;
    await expect(item(page).locator('.li:not(.sub) .phl img')).toHaveCount(n);
    await item(page).locator('.phl img').first().click();
    await expect(page.locator('#dlg .phg', { hasText: 'Fotos da saída' }).locator('img')).toHaveCount(1);
    await expect(page.locator('#dlg .phg', { hasText: 'Fotos da saída' })).toContainText('Rui');
    await expect(page.locator('#dlg .phg', { hasText: 'Fotos do retorno' })).toHaveCount(n - 1);
    if (n > 1) await expect(page.locator('#dlg .phg', { hasText: 'Fotos do retorno' }).locator('img')).toHaveCount(1);
    if (fase == 'CONFERINDO_RETORNO') await expect(page.locator('#dlg')).toContainText('Na saída: OK · riscado na base');
    expect(errors).toEqual([]);
  });
}

test('separação em andamento: sem trilha repetindo a cor da própria linha', async ({ page }) => {
  await rmNaFase(page, 'SEPARACAO', { fotos: false });
  await page.evaluate(() => { const x = EX('EXP-T1'); delete x.items[0].ac[0].p; render(); });
  await page.locator('#v .abas button', { hasText: 'Separação' }).click();
  await expect(item(page).locator('.li.obs')).toHaveCount(1);
  await expect(item(page).locator('.tri')).toHaveCount(0);
});

test('etapa atual sem decisão não fica pintada como conferida', async ({ page }) => {
  await rmNaFase(page, 'CONFERINDO_RETORNO');
  expect((await item(page).locator('.li:not(.sub)').getAttribute('class')).trim()).toBe('li');
  await expect(page.locator('#v')).toContainText('0 de ');
});

test('item cancelado antes da saída continua consultável no retorno e no encerrado, sem entrar na conta', async ({ page }) => {
  for (const fase of ['CONFERINDO_RETORNO', 'ENCERRADA']) {
    await rmNaFase(page, fase);
    const c = page.locator('#v details.cansai');
    if (!await c.count()) await page.locator('#v .abas button', { hasText: 'Devolvido' }).click();
    await expect(c).toHaveCount(1);
    await c.locator('summary').click();
    await expect(c.locator('.li.canc')).toContainText('Cancelado pelo cliente');
    await expect(c.locator('.b-conf')).toHaveCount(0);
  }
});

test('item que faltou no retorno mantém a trilha dos acessórios', async ({ page }) => {
  await rmNaFase(page, 'ENCERRADA');
  await page.evaluate(() => { const t = EX('EXP-T1').items[0]; t.cf.r = { st: 'canc', m: 'Faltante', by: 'Rui', ts: 1 }; for (const j in t.ac) delete t.ac[j].r; render(); });
  await expect(item(page).locator('.tria .tri')).toHaveCount(2);
  await item(page).locator('.tria').click();
  await expect(page.locator('#dlg .accl .li').first()).toBeVisible();
});

test('muitas fotos: a linha mostra 4 e diz quantas faltam', async ({ page }) => {
  await rmNaFase(page, 'EM_CAMPO');
  await page.evaluate(() => { P = Array.from({ length: 7 }, (_, i) => Object.assign({}, P[0], { ts: i })); render(); });
  await expect(item(page).locator('.phl img')).toHaveCount(4);
  await expect(item(page).locator('.phl')).toContainText('+3');
});

test('confirmar a separação em lote não deixa as caixinhas do retorno já marcadas', async ({ page }) => {
  await rmNaFase(page, 'SEPARACAO', { fotos: false });
  await page.evaluate(() => { const t = EX('EXP-T1').items[0]; for (const j in t.ac) delete t.ac[j].p; render(); });
  await page.locator('#v .abas button', { hasText: 'Separação' }).click();
  await page.evaluate(() => confPend());
  expect(await page.evaluate(() => Object.values(EX('EXP-T1').items[0].ac).every(a => a.p))).toBe(true);
  expect(await page.evaluate(() => Object.values(EX('EXP-T1').items[0].ck_r || {}).filter(Boolean).length)).toBe(0);
});
