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
