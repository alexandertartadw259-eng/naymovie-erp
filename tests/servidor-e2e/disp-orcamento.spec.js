import { test, expect } from '@playwright/test';

// Disponibilidade → orçamento → pré-reserva gravados no banco: ligação, atualização sem duplicar e recarga.
const sql = (page, q, p = []) => page.evaluate(([q, p]) => globalThis.__pg.query(q, p).then(r => r.rows), [q, p]);
const sincronizado = async page => { await page.waitForTimeout(900); await expect.poll(() => page.evaluate(() => !st.store.pendente()), { timeout: 15000 }).toBe(true); };
const pre = page => page.locator('#orcpre');

test('o caminho inteiro fica gravado e ligado', async ({ page }) => {
  const erros = []; page.on('pageerror', e => erros.push(e.message));
  await page.goto('/');
  await expect(page.locator('#lg button[data-u="locacao"]')).toBeVisible({ timeout: 90000 });
  await page.locator('#lg button[data-u="locacao"]').click(); await expect(page.locator('#lg')).toBeHidden();
  await expect.poll(() => page.evaluate(() => EQ.length)).toBeGreaterThan(1);
  await page.evaluate(() => { globalThis.__av = []; const s = globalThis.say; globalThis.say = m => { __av.push(m); return s(m); }; go('av'); });
  const N = await page.evaluate(() => EQ.filter(e => e.q >= 1).slice(0, 2).map(e => e.n));
  await page.fill('#av_n', 'Filme Banco');
  for (const [i, v] of [['#av_a', '2027-05-10'], ['#av_b', '2027-05-12']]) { await page.fill(i, v); await page.locator(i).dispatchEvent('change'); }
  for (const n of N) await page.evaluate(n => avMarca(EQ.findIndex(e => e.n == n), 1, true), n);
  await page.locator('#avbar').getByRole('button', { name: 'Gerar orçamento' }).click();
  await pre(page).getByRole('button', { name: 'Gerar pré-reserva' }).click();       // logo em seguida, antes de o orçamento terminar de gravar
  await expect(pre(page)).toContainText('Pré-reserva criada');
  await sincronizado(page);
  const ler = () => sql(page, `select r.id, r.status, r.job, r.devolucao::text d, i.equipamento e, i.qtd q, i.extra->>'orc' orc from reservas r join reserva_itens i on i.reserva_id=r.id where r.job like 'Filme Banco%' order by 5`);
  const a = await ler();
  expect(a.map(x => [x.status, x.e, x.q, x.d])).toEqual([...N].sort().map(n => ['PRÉ-RESERVA', n, 1, '2027-05-12']));
  const [o] = await sql(page, `select dados->>'id' id, jsonb_array_length(itens) n from orcamentos where dados->>'job'='Filme Banco'`);
  expect(o.n).toBe(2); expect(a.every(x => x.orc === o.id)).toBe(true);
  // muda o job e tira um item: a mesma reserva é atualizada
  await page.evaluate(() => { O().items.pop(); orcSet('job', 'Filme Banco 2'); });
  await pre(page).getByRole('button', { name: 'Atualizar pré-reserva' }).click();
  await expect(pre(page)).toContainText('Pré-reserva criada');
  await sincronizado(page);
  const b = await ler();
  expect(b.length).toBe(1); expect(b[0]).toMatchObject({ id: a[0].id, job: 'Filme Banco 2', status: 'PRÉ-RESERVA' });
  expect(await page.evaluate(() => __av.filter(m => /permiss|alterou|Não foi|Falha|inválid|recus/i.test(m)))).toEqual([]);
  expect(erros).toEqual([]);
});
