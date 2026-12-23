import { test, expect } from '@playwright/test';
import { openAs } from './helpers.js';

// As cinco fases da RM aparecem iguais na lista da Expedição e dentro da RM:
// concluída = verde, atual = pulsando na cor do status, vermelha só com problema, próxima = cinza. Pedido de 2026-12-17.
const FASES = ['Conferência de separação', 'Conferência de saída', 'Alugado', 'Conferência de retorno', 'Devolvido'];
const PHS = ['SEPARACAO', 'CONFERINDO_SAIDA', 'EM_CAMPO', 'CONFERINDO_RETORNO', 'ENCERRADA'];

async function abrir(page) {
  const errors = await openAs(page, 'admin');
  await page.evaluate(() => {
    resDlg();
    Object.assign(RN, { rm: '99016', job: 'Job Fases', c: '2027-05-10', d: '2027-05-12', s: 'RESERVADO', l: [{ eq: 'SKYPANEL S60-C', q: 2, o: 'PRÓPRIO', fn: '' }] });
    resSave();
    go('exp');
  });
  await page.getByRole('button', { name: 'Nova expedição' }).click();
  await page.locator('#exdl .row', { hasText: 'Job Fases' }).click();
  await expect(page.locator('#v h1')).toHaveText('RM 99016');
  return errors;
}
const ler = trilha => trilha.evaluate(t => [...t.querySelectorAll('.fs')].map(e => ({
  t: e.textContent.trim(), k: e.classList.contains('at') ? 'atual' : e.classList.contains('ok') ? 'feita' : 'proxima',
  pulsa: getComputedStyle(e, '::after').animationName, step: e.getAttribute('aria-current'),
})));

test('a lista e a RM mostram a mesma trilha em cada fase', async ({ page }) => {
  const errors = await abrir(page);
  for (const [i, ph] of PHS.entries()) {
    const fim = ph == 'ENCERRADA';
    await page.evaluate(ph => { const x = S.ex.find(x => x.rm == '99016'); x.phase = ph; openEx(x.id); }, ph);
    const dentro = await ler(page.locator('#v .fases'));
    await page.evaluate(fim => { go('exp'); EXT = fim ? 'e' : 'a'; render(); }, fim);
    const rg = page.locator('#exl .rg', { hasText: 'RM 99016' });
    const fora = await ler(rg.locator('.fases'));
    expect(fora).toEqual(dentro);
    expect(fora.map(f => f.t)).toEqual(FASES);
    expect(fora.map(f => f.k)).toEqual(FASES.map((_, k) => k < i || fim ? 'feita' : k == i ? 'atual' : 'proxima'));
    expect(fora.map(f => f.pulsa != 'none')).toEqual(FASES.map((_, k) => k == i && !fim));
    expect(fora.map(f => f.step)).toEqual(FASES.map((_, k) => k == i ? 'step' : null));
    // a etiqueta solta da fase saiu do cartão: a trilha já diz
    await expect(rg.locator('.row .chip', { hasText: FASES[i] })).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('quem pede menos movimento no computador não vê a fase pulsar, só a cor', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page);
  const f = (await ler(page.locator('#v .fases')))[0];
  expect(f).toMatchObject({ k: 'atual', pulsa: 'none' });
});

test('no celular a trilha quebra linha sem rolar a tela para o lado', async ({ page }) => {
  await abrir(page);
  await page.setViewportSize({ width: 375, height: 740 });
  await page.evaluate(() => { EXT = 'a'; go('exp'); });
  await expect(page.locator('#exl .fases').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  for (const b of await page.locator('#exl .fs').evaluateAll(L => L.map(e => e.getBoundingClientRect().right))) expect(b).toBeLessThanOrEqual(375);
});

test('cada status tem a sua cor, a mesma na lista e dentro da RM', async ({ page }) => {
  const errors = await abrir(page);
  const cor = l => l.evaluate(e => getComputedStyle(e).color + ' ' + getComputedStyle(e).backgroundColor);
  const vistas = [];
  for (const [ph, t] of [['SEPARACAO', 'Em separação'], ['CONFERINDO_SAIDA', 'Conferindo saída'], ['EM_CAMPO', 'Alugado'], ['CONFERINDO_RETORNO', 'Retorno iniciado']]) {
    await page.evaluate(ph => { const x = S.ex.find(x => x.rm == '99016'); x.phase = ph; openEx(x.id); }, ph);
    const faixa = page.locator('#v .rmb', { hasText: t });
    await expect(faixa).toBeVisible();
    const dentro = await cor(faixa);
    await page.evaluate(() => { EXT = 'a'; go('exp'); });
    expect(await cor(page.locator('#exl .rg', { hasText: 'RM 99016' }).locator('.chip:not(.fs)', { hasText: t }))).toBe(dentro);
    vistas.push(dentro);
  }
  expect(new Set(vistas).size).toBe(4);
  expect(errors).toEqual([]);
});

test('a fase atual pulsa na cor do momento; vermelho só quando a RM atrasa', async ({ page }) => {
  await abrir(page);
  const fundo = (ph, rp) => page.evaluate(([ph, rp]) => {
    const x = S.ex.find(x => x.rm == '99016'); x.phase = ph; x.rp = rp; openEx(x.id);
    const hex = v => { const e = document.createElement('i'); e.style.color = `var(${v})`; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; };
    const c = getComputedStyle(document.querySelector('#v .fs.at')).backgroundColor;
    return ['--s-sepf', '--s-ini', '--s-ruaf', '--s-retf', '--bad'].find(v => hex(v) == c) || c;
  }, [ph, rp]);
  expect(await fundo('SEPARACAO', '2999-01-01')).toBe('--s-sepf');
  expect(await fundo('CONFERINDO_SAIDA', '2999-01-01')).toBe('--s-ini');
  expect(await fundo('EM_CAMPO', '2999-01-01')).toBe('--s-ruaf');
  expect(await fundo('CONFERINDO_RETORNO', '2999-01-01')).toBe('--s-retf');
  expect(await fundo('EM_CAMPO', '2020-01-01')).toBe('--bad');
});

test('a seta se mexe em cima da fase atual, só nela, e some quando a RM encerra', async ({ page }) => {
  await abrir(page);
  const setas = () => page.locator('#v .fs').evaluateAll(L => L.map(e => { const i = e.querySelector('.seta'); return !!i && getComputedStyle(i, '::before').animationName == 'seta'; }));
  expect(await setas()).toEqual([true, false, false, false, false]);
  await page.evaluate(() => { const x = S.ex.find(x => x.rm == '99016'); x.phase = 'ENCERRADA'; openEx(x.id); });
  expect(await setas()).toEqual([false, false, false, false, false]);
});

test('reserva sem expedição iniciada não mostra as fases nas listas', async ({ page }) => {
  await openAs(page, 'admin');
  await page.evaluate(() => {
    resDlg();
    Object.assign(RN, { rm: '99017', job: 'Job Parado', c: '2027-05-10', d: '2027-05-12', s: 'RESERVADO', l: [{ eq: 'SKYPANEL S60-C', q: 1, o: 'PRÓPRIO', fn: '' }] });
    resSave(); EXT = 'a'; go('exp');
  });
  await expect(page.locator('#exl')).not.toContainText('Job Parado');
  await page.evaluate(() => go('res'));
  await expect(page.locator('#v')).toContainText('Job Parado');
  await expect(page.locator('#v .fases')).toHaveCount(0);
});

test('passar o mouse na seta mostra "Você está aqui!", dentro e na lista', async ({ page }) => {
  await abrir(page);
  const dica = l => l.evaluate(e => { const c = getComputedStyle(e, '::after'); return [c.content, c.opacity]; });
  for (const alvo of ['#v .seta', '#exl .rg:has-text("RM 99016") .seta']) {
    if (alvo.startsWith('#exl')) await page.evaluate(() => { EXT = 'a'; go('exp'); });
    const s = page.locator(alvo);
    await page.mouse.move(0, 0);
    await expect.poll(() => dica(s)).toEqual(['"Você está aqui!"', '0']);
    await s.hover();
    await expect.poll(() => dica(s)).toEqual(['"Você está aqui!"', '1']);
  }
});

test('encerrada com pendência: Encerrado verde pulsando vermelho; o mouse mostra a prévia das ocorrências', async ({ page }) => {
  const errors = await abrir(page);
  await page.evaluate(() => {
    const x = S.ex.find(x => x.rm == '99016'); x.phase = 'ENCERRADA';
    const b = (id, desc, st) => S.bo.unshift({ id, eq: 'SKYPANEL S60-C', unit: '', rm: x.rm, qty: 1, desc: desc + ' · RM ' + x.rm, st, ts: Date.now(), by: 'Teste', exid: x.id, hist: [] });
    b('BO-A', 'Faltou na devolução <img src=x onerror=window.XSS=1>', 'Aberto'); b('BO-B', 'Tela riscada', 'Aberto'); b('BO-C', 'Já resolvida', 'Fechado');
    go('exp'); EXT = 'e'; render();
  });
  const lista = page.locator('#exl .rg', { hasText: 'RM 99016' }).locator('[data-pend]'), pv = page.locator('#pdv');
  const confere = async c => {
    await expect(c).toHaveClass(/ok/);
    expect(await c.evaluate(e => getComputedStyle(e, '::after').animationName)).toBe('fasePulsa');
    await c.hover();
    await expect(pv).toBeVisible();
    await expect(pv).toContainText('2 pendências no retorno');
    await expect(pv).toContainText('Faltou na devolução');
    await expect(pv).toContainText('Tela riscada');
    await expect(pv).not.toContainText('Já resolvida');
    await page.mouse.move(2, 2);
    await expect(pv).toBeHidden();
  };
  await confere(lista);
  await page.setViewportSize({ width: 375, height: 740 });
  await lista.click();
  const r = await pv.boundingBox();
  expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.width).toBeLessThanOrEqual(375);
  await page.evaluate(() => openEx(S.ex.find(x => x.rm == '99016').id));
  await confere(page.locator('#v .fases [data-pend]'));
  // resolvidas todas: volta a ser só verde
  await page.evaluate(() => { S.bo.forEach(b => { b.st = 'Fechado'; }); render(); });
  await expect(page.locator('[data-pend]')).toHaveCount(0);
  expect(await page.evaluate(() => window.XSS)).toBeUndefined();
  expect(errors).toEqual([]);
});

test('reserva cancelada: o mouse em Cancelada mostra o motivo, na lista e na janela', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await page.evaluate(() => {
    const nova = (rm, job, mot) => S.res.push({ s: 'CANCELADO', rm, job, v: 'Teste', eq: 'SKYPANEL S60-C', q: 1, c: '2027-05-10', d: '2027-05-12', o: 'PRÓPRIO', fn: '', ...(mot ? { mot } : {}) });
    nova('99018', 'Job Desistiu', 'Cliente desistiu'); nova('99019', 'Job Sem Motivo');
    RF = 'c'; go('res');
  });
  const pv = page.locator('#pdv'), linha = job => page.locator('#rl .row.c', { hasText: job });
  await linha('Job Desistiu').locator('[data-canc]').hover();
  await expect(pv).toContainText('Motivo do cancelamento');
  await expect(pv).toContainText('Cliente desistiu');
  await linha('Job Sem Motivo').locator('[data-canc]').hover();
  await expect(pv).toContainText('Não informado');
  await linha('Job Desistiu').click();
  await page.locator('#dlg .rmb[data-canc]').hover();
  await expect(page.locator('#dlg #pdv')).toBeVisible();
  await expect(pv).toContainText('Cliente desistiu');
  // por cima da janela de verdade, não atrás dela
  expect(await pv.evaluate(e => { e.style.pointerEvents = 'auto'; const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); })).toBe(true);
  expect(errors).toEqual([]);
});

test('cada RM tem o próprio quadro, com espaço e faixa na cor do status', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await page.evaluate(() => {
    const P = ['SEPARACAO', 'CONFERINDO_SAIDA', 'EM_CAMPO', 'CONFERINDO_RETORNO', 'EM_CAMPO'];
    S.ex = P.map((phase, i) => ({ id: 'q' + i, rm: String(99100 + i), job: 'Job ' + i, cli: 'Cliente', sp: '2026-01-01', rp: i == 4 ? '2026-01-02' : '2099-01-01', phase, items: [{ id: 't' + i, eq: 'SKYPANEL S60-C', qty: 1 }], log: [] }));
    go('exp');
  });
  const Q = page.locator('#exl > .rgx');
  await expect(Q).toHaveCount(5);
  // de uma vez só: a lista se redesenha quando a presença muda, e um quadro trocado no meio mediria zero
  const r = await page.evaluate(() => [...document.querySelectorAll('#exl > .rgx')].map(e => ({ a: e.getBoundingClientRect().top, b: e.getBoundingClientRect().bottom, borda: getComputedStyle(e).borderTopWidth, faixa: getComputedStyle(e, '::before').backgroundColor })));
  for (let i = 1; i < r.length; i++) expect(r[i].a - r[i - 1].b).toBeGreaterThanOrEqual(10);
  expect(r.every(x => x.borda == '1px')).toBe(true);
  expect(new Set(r.map(x => x.faixa)).size).toBe(5);   // rosa, azul, laranja, lilás e vermelho (atrasada)
  await page.setViewportSize({ width: 375, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByPlaceholder(/Buscar por RM/).fill('99102'); await expect(Q).toHaveCount(1);
  await Q.locator('.row.c').click(); await expect(page.locator('#v h1')).toHaveText('RM 99102');
  expect(errors).toEqual([]);
});
