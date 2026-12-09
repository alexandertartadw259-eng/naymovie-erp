import { test, expect } from '@playwright/test';

// QR do equipamento: etiqueta com link, leitor com formato antigo e abertura pela câmera do celular.
const d = page => page.locator('#dlg');
test.use({ actionTimeout: 15000 });

async function abrir(page) {
  const erros = [];
  page.on('pageerror', e => erros.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') erros.push('console: ' + m.text()); });
  page.on('dialog', x => x.accept());
  await page.goto('/');
  await expect(page.locator('#lg button[data-u="admin"]')).toBeVisible({ timeout: 90000 });
  await page.evaluate(() => { const s = globalThis.say; globalThis.say = m => { (globalThis.__avisos ||= []).push(m); return s(m); }; });
  return erros;
}
async function entrar(page, login) {
  if (await page.locator('#lg').isHidden()) await page.evaluate(() => logout());
  await page.locator(`#lg button[data-u="${login}"]`).click();
  await expect(page.locator('#lg')).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.body.innerText.includes('Carregando dados') === false && !!globalThis.U)).toBe(true);
}
async function sincronizado(page) {
  await page.waitForTimeout(900);
  await expect.poll(() => page.evaluate(() => !st.store.pendente()), { timeout: 15000 }).toBe(true);
}
const avisos = page => page.evaluate(() => globalThis.__avisos || []);

// como admin: põe um equipamento por unidade, cria as unidades e dá série à primeira
async function criarUnidades(page) {
  await entrar(page, 'admin');
  const r = await page.evaluate(() => {
    const i = EQ.findIndex(e => e.q >= 1 && e.q <= 3 && !isMode(e.n) && !/'/.test(e.n));
    modeSet(i); unitGen(i);
    const L = S.units[EQ[i].n]; L[0].sn = 'sn-qr-abc'; save(); close_();
    return { i, n: EQ[i].n, id: L[0].id, sn: L[0].sn };
  });
  await sincronizado(page);
  return r;
}

test('etiqueta da unidade guarda o link', async ({ page }) => {
  const erros = await abrir(page);
  const u = await criarUnidades(page);
  await page.evaluate(id => qrDlg(id), u.id);
  await expect(d(page)).toContainText('#qr/u/' + u.id);
  expect(erros).toEqual([]);
});

test('equipamento por quantidade tem "QR do modelo"', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'admin');
  const i = await page.evaluate(() => EQ.findIndex(e => !isMode(e.n) && !/'/.test(e.n)));
  await page.evaluate(i => eqDlg(i), i);
  await d(page).getByRole('button', { name: 'QR do modelo' }).click();
  await expect(d(page)).toContainText('#qr/e/');
  const txt = await d(page).innerText();
  expect(txt).toMatch(/#qr\/e\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
  expect(erros).toEqual([]);
});

test('abrir link sem login', async ({ page }) => {
  const erros = await abrir(page);
  const u = await criarUnidades(page);
  await page.evaluate(() => logout());
  await expect(page.locator('#lg')).toBeVisible();
  await page.goto('/#qr/u/' + u.id);
  await expect(page.locator('#lg button[data-u="expedicao"]')).toBeVisible();
  await entrar(page, 'expedicao');
  await expect(d(page)).toContainText(u.n);
  expect(await page.evaluate(() => location.hash)).toBe('');
  expect(erros).toEqual([]);
});

test('formato antigo continua valendo', async ({ page }) => {
  const erros = await abrir(page);
  const u = await criarUnidades(page);
  await page.evaluate(id => scanGo(id), u.id);
  await expect(d(page)).toContainText(u.n);
  await page.evaluate(() => close_());
  await page.evaluate(sn => scanGo(sn.toUpperCase()), u.sn);
  await expect(d(page)).toContainText(u.n);
  expect(erros).toEqual([]);
});

test('etiqueta desconhecida', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'admin');
  await page.evaluate(() => abrirQR('lixo'));
  expect(await avisos(page)).toContain('Etiqueta não reconhecida');
  expect(erros).toEqual([]);
});
