import { test, expect } from '@playwright/test';
import { openAs } from './helpers.js';

// Vendas simultâneas: quem está online aparece no topo; duas pessoas olhando o mesmo equipamento
// recebem um alerta pequeno, que não bloqueia e pode ser fechado.
const ITEM = 'SKYPANEL S60-C', A = '2027-05-01', B = '2027-05-03';

test('duas vendedoras se veem online e recebem alerta do mesmo equipamento', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const a = await ctx.newPage(), b = await ctx.newPage();
  const ea = await openAs(a, 'admin');
  const eb = await openAs(b, 'locacao');

  await expect(a.locator('#tbOn')).toContainText('Locação Teste');
  await expect(b.locator('#tbOn')).toContainText('Admin Teste');
  await expect(b.locator('#tbOn')).toContainText('você');

  await b.evaluate(([A, B, ITEM]) => {
    resDlg();
    Object.assign(RN, { job: 'Cliente B', c: A, d: B, s: 'RESERVADO', l: [{ eq: ITEM, q: 2, o: 'PRÓPRIO', fn: '' }] });
    resR();
  }, [A, B, ITEM]);
  await a.evaluate(([A, B, ITEM]) => {
    Object.assign(AV, { n: 'Cliente A', a: A, b: B, q: use(ITEM, A, B).free });
    avDlg(EQ.findIndex(e => e.n == ITEM));
  }, [A, B, ITEM]);

  const alA = a.locator('#presAl .pal');
  await expect(alA).toContainText('Locação Teste também está olhando ' + ITEM);
  await expect(alA).toContainText('2 un');
  await expect(alA).toHaveClass(/bad/);                       // juntas pedem mais do que há livre
  await expect(alA).toContainText('quem salvar primeiro como RESERVADO garante');
  await expect(b.locator('#presAl .pal')).toContainText('Admin Teste também está olhando ' + ITEM);
  await expect(b.locator('#dlg .pres-row')).toContainText('Admin Teste');

  // não atrapalha: o formulário continua usável com o alerta na tela
  await b.locator('#dlg .rq').first().fill('1');
  expect(await b.evaluate(() => RN.l[0].q)).toBe(1);

  await b.locator('#presAl .pal button').click();
  await expect(b.locator('#presAl .pal')).toHaveCount(0);

  await b.evaluate(() => close_());
  await expect(alA).toHaveCount(0);
  expect(ea).toEqual([]);
  expect(eb).toEqual([]);
  await ctx.close();
});

// segunda aba do mesmo navegador: mantém os dados da primeira e entra com outro perfil
async function segundaAba(page, login) {
  const erros = [];
  page.on('pageerror', e => erros.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto('/');
  await page.waitForFunction(() => typeof globalThis.logout === 'function' && (globalThis.U || document.querySelector('#lg button[data-u]')));
  if (await page.locator('#lg').isHidden()) await page.evaluate(() => logout());
  await page.locator(`#lg button[data-u="${login}"]`).click();
  await expect(page.locator('#lg')).toBeHidden();
  return erros;
}

// Prévia ao vivo na lista de expedições: quem está dentro da RM aparece para quem olha a lista.
test('prévia mostra quem está na RM', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const a = await ctx.newPage(), b = await ctx.newPage();
  const ea = await openAs(a, 'expedicao');
  await a.evaluate(() => {
    const mk = (id, eq, o) => Object.assign({ id, eq, qty: 1, es: '', er: '', os_o: '', or_o: '' }, o);
    S.ex.push({ id: 'EXP-PREV', rk: 'rk-prev', rm: '9901', job: 'Prévia', cli: 'Cli', sp: '2031-06-10', rp: '2031-06-12', phase: 'SEPARACAO', rets: [],
      items: [mk(1, 'SKYPANEL S60-C', { add: { por: 'Ana', em: Date.now() } }), mk(2, 'SKYPANEL S60-C')],
      log: [{ ts: Date.now() - 180000, by: 'Ana', t: 'Item conferido' }] });
    save();
  });
  const eb = await segundaAba(b, 'gestao');
  await b.evaluate(() => go('exp'));
  const linha = b.locator('#exl .row', { hasText: 'RM 9901' });
  await expect(linha).toContainText('Separação 2 (● 1 novo)');
  await expect(linha).toContainText('Última alteração: Ana Item conferido · há 3 min');
  await expect(linha).not.toContainText('conferindo a aba');
  await a.evaluate(() => openEx('EXP-PREV'));
  await expect(linha).toContainText('● Expedição Teste (Expedição) conferindo a aba Separação');
  await a.evaluate(() => go('exp'));
  await expect(linha).not.toContainText('conferindo a aba');
  expect(ea).toEqual([]);
  expect(eb).toEqual([]);
  await ctx.close();
});

test('chat mostra digitando e online', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const a = await ctx.newPage(), b = await ctx.newPage();
  const ea = await openAs(a, 'expedicao');
  const eb = await segundaAba(b, 'locacao');
  for (const p of [a, b]) await p.evaluate(() => fabT(1));
  await expect(b.locator('#fp .chon')).toContainText('● 2 online');
  await a.locator('#cmp').fill('oi pessoal');
  await a.locator('#cmp').press('Enter');
  await expect(b.locator('#fp .mb', { hasText: 'oi pessoal' }).locator('small .on')).toHaveCount(1);
  await a.locator('#cmp').pressSequentially('olá');
  await expect(b.locator('#fp .dig')).toContainText('Expedição Teste está digitando…');
  await expect(b.locator('#fp .dig')).toHaveText('', { timeout: 6000 });   // some sozinho 3 s depois da última tecla
  await a.locator('#cmp').pressSequentially('x');
  await expect(b.locator('#fp .dig')).toContainText('está digitando…');
  await a.locator('#cmp').press('Enter');
  await expect(b.locator('#fp .dig')).toHaveText('');
  expect(ea).toEqual([]);
  expect(eb).toEqual([]);
  await ctx.close();
});

// Conversa entre a Gestão e um setor: cada lado a vê pelo nome do outro, e o "digitando" tem de casar nos dois sentidos.
test('digitando casa entre Gestão e Locação nos dois sentidos', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const a = await ctx.newPage(), b = await ctx.newPage();
  const ea = await openAs(a, 'admin');
  const eb = await segundaAba(b, 'locacao');
  await a.evaluate(() => { CHN = 'Locação'; go('chat'); });
  await b.evaluate(() => { PCH = 'Gestão'; fabT(1); });
  await expect(b.locator('#fp .dig')).toHaveAttribute('data-ch', 'Gestão');
  await a.locator('#cmg').pressSequentially('ola');
  await expect(b.locator('#fp .dig')).toContainText('Admin Teste está digitando…');
  await a.locator('#cmg').fill('');
  await expect(b.locator('#fp .dig')).toHaveText('');
  await b.locator('#cmp').pressSequentially('oi');
  await expect(a.locator('#v .dig')).toContainText('Locação Teste está digitando…');
  expect(ea).toEqual([]);
  expect(eb).toEqual([]);
  await ctx.close();
});
