import { test, expect } from '@playwright/test';
import { openAs, go, toast } from './helpers.js';

// Importar pedido dentro da Disponibilidade (spec docs/superpowers/specs/2026-12-17-importar-pedido-disponibilidade-design.md)
const A = '2027-03-10', B = '2027-03-12', SKY = 'SKYPANEL S60-C';
const bt = (page, n) => page.getByRole('button', { name: n, exact: true });
const dl = page => page.locator('#dlg');
const linha = (page, i = 0) => page.locator('.avp').nth(i);
const barra = page => page.locator('#avbar');
const janela = async (page, quem = 'locacao') => { const e = await openAs(page, quem); await go(page, 'av'); await bt(page, 'Importar pedido').click(); await expect(dl(page)).toContainText('Importar pedido'); return e; };
const ler = async (page, t) => { await page.fill('#pd_txt', t); await bt(page, 'Ler pedido').click(); await expect(dl(page)).toBeHidden(); };
const cab = (itens, job = 'Filme Azul') => `JOB: ${job}\nCliente: Produtora Teste\nPeríodo: 10/03/2027 a 12/03/2027\n${itens}`;
const livres = (page, n = SKY, a = A, b = B) => page.evaluate(([n, a, b]) => Math.max(0, use(n, a, b).free), [n, a, b]);
const L = page => page.evaluate(() => PI.L.map(l => [l.q, l.eq, l.como]));

test('texto preenche job, cliente e datas, compara com o estoque e gera o orçamento', async ({ page }) => {
  const erros = await janela(page);
  await ler(page, cab(`2 - ${SKY}`));
  await expect(page.locator('#av_n')).toHaveValue('Filme Azul'); await expect(page.locator('#av_c')).toHaveValue(/Produtora Teste/i);
  await expect(page.locator('#av_a')).toHaveValue(A); await expect(page.locator('#av_b')).toHaveValue(B);
  await expect(linha(page)).toContainText('Disponível'); await expect(page.locator('#avl')).toBeHidden();
  // acrescenta outro equipamento pela busca
  const X = await page.evaluate(([n, a, b]) => EQ.find(e => e.n != n && e.q >= 2 && use(e.n, a, b).free >= 2).n, [SKY, A, B]);
  await page.fill('#av_s', X); await page.locator('#avl .avr', { has: page.locator('b', { hasText: X }) }).first().locator('[data-ck]').check();
  await expect(barra(page)).toContainText('2 selecionados');
  await bt(page, 'Gerar orçamento').click();
  await expect(page.locator('#orcpre')).toBeVisible();
  expect(await page.evaluate(() => { const o = S.orc[0]; return [o.job, o.car, o.dev, o.items]; })).toEqual(['Filme Azul', A, B, [{ q: 2, d: SKY }, { q: 1, d: X }]]);
  expect(await page.evaluate(() => [PI, AVS.size])).toEqual([null, 0]);
  await go(page, 'av'); await expect(bt(page, 'Importar pedido')).toBeVisible(); await expect(barra(page)).toBeHidden();
  expect(erros).toEqual([]);
});

test('falta: reduzir, terceiro e parecido livre; o terceiro chega até a pré-reserva', async ({ page }) => {
  await janela(page); const n = await livres(page);
  await ler(page, cab(`${n + 2} - ${SKY}`));
  await expect(linha(page)).toContainText('Falta 2'); await expect(barra(page)).toContainText('1 com falta');
  await bt(page, `Reduzir para ${n}`).click(); await expect(linha(page)).toContainText('Disponível');
  await linha(page).locator('input[type=number]').fill(String(n + 2)); await page.locator('h1').click();
  await expect(linha(page)).toContainText('Falta 2');
  await bt(page, 'Ver parecidos livres').click();
  const usar = page.locator('.avppar').getByRole('button', { name: /^Usar/ }).first();
  await expect(usar).toBeVisible(); await usar.click();
  expect((await L(page)).length).toBe(2); await expect(linha(page, 1)).toContainText('no lugar de ' + SKY);
  await page.evaluate(() => { PI.L.splice(1); PI.L[0].q = 0; }); // volta a uma linha só
  await page.evaluate(q => { PI.L[0].q = q; render(); }, n + 2);
  await bt(page, '2 com terceiro').click();
  expect(await L(page)).toEqual([[n, SKY, ''], [2, SKY, 'terceiro']]); await expect(barra(page)).not.toContainText('com falta');
  await bt(page, 'Gerar orçamento').click();
  await expect(page.locator('#orcpre')).toContainText('Com terceiro: 2× ' + SKY); await expect(page.locator('.orcft')).toHaveCount(0);
  await page.locator('#orcpre').getByRole('button', { name: 'Gerar pré-reserva' }).click();
  await expect(page.locator('#orcpre')).toContainText('Pré-reserva criada');
  expect(await page.evaluate(() => S.res.filter(r => r.job == 'Filme Azul').map(r => [r.eq, r.q, r.o]).sort((a, b) => a[2] < b[2] ? -1 : 1))).toEqual([[SKY, n, 'PRÓPRIO'], [SKY, 2, 'TERCEIRO']]);
});

test('mudar a data recalcula na hora', async ({ page }) => {
  await janela(page); const n = await livres(page);
  await page.evaluate(([e, q]) => { S.res.push({ s: 'RESERVADO', rm: '991', job: 'Outro Filme', v: 'Bia', eq: e, q, c: '2027-05-01', d: '2027-05-05', o: 'PRÓPRIO', fn: '' }); }, [SKY, n]);
  await ler(page, cab(`1 - ${SKY}`)); await expect(linha(page)).toContainText('Disponível');
  for (const [i, v] of [['#av_b', '2027-05-03'], ['#av_a', '2027-05-02']]) { await page.fill(i, v); await page.locator(i).dispatchEvent('change'); }
  await expect(linha(page)).toContainText('Falta 1'); await expect(barra(page)).toContainText('1 com falta');
});

test('pendência segura o orçamento; desmarcar tira do pedido; vazio pede datas e job', async ({ page }) => {
  await janela(page); await ler(page, `1 - ${SKY}\n2 - zzzqqq xxyy`);
  await expect(page.locator('.avp.pend')).toHaveCount(1); await expect(barra(page)).toContainText('1 para resolver');
  await page.fill('#av_n', ''); await bt(page, 'Gerar orçamento').click(); await expect(page.locator('#av_n')).toBeFocused();
  await page.fill('#av_n', 'Filme Pendente'); for (const [i, v] of [['#av_a', A], ['#av_b', B]]) { await page.fill(i, v); await page.locator(i).dispatchEvent('change'); }
  await bt(page, 'Gerar orçamento').click(); await expect(toast(page)).toContainText('1 linha pendente');
  await page.locator('.avp.pend').getByRole('button', { name: 'Terceiro' }).click();
  await linha(page).getByRole('checkbox').uncheck(); await expect(linha(page)).toContainText('Fora do pedido');
  await bt(page, 'Gerar orçamento').click(); await expect(page.locator('#orcpre')).toBeVisible();
  expect(await page.evaluate(() => S.orc[0].items.map(i => i.q))).toEqual([2]);
});

test('lista só com nomes entra com a quantidade padrão e aviso; conversa fica à parte', async ({ page }) => {
  await janela(page); await ler(page, `${SKY}, zzzqqq xxyy`);
  expect((await L(page))[0]).toEqual([1, SKY, '']); await expect(linha(page)).toContainText('Sem quantidade no pedido: confira');
});

test('cancelar ou Esc não deixa resto; reimportar e desistir volta ao pedido anterior', async ({ page }) => {
  await janela(page); await page.keyboard.press('Escape'); await expect(dl(page)).toBeHidden();
  await expect.poll(() => page.evaluate(() => PI)).toBe(null);
  await bt(page, 'Importar pedido').click(); await page.fill('#pd_txt', 'bom dia'); await bt(page, 'Ler pedido').click();
  await expect(dl(page).getByRole('alert')).toContainText('Não encontrei itens');
  await ler(page, cab(`1 - ${SKY}`)); await bt(page, 'Importar outro').click(); await bt(page, 'Cancelar importação').click();
  await expect(linha(page)).toContainText(SKY);
  // pedido aberto aqui: Orçamentos avisa antes de descartar
  await go(page, 'orc'); await expect(page.locator('h1')).not.toContainText('Importar pedido'); await bt(page, 'Importar pedido').click();
  await expect(dl(page)).toContainText('Há um pedido aberto'); await bt(page, 'Voltar para ele').click(); await expect(linha(page)).toContainText(SKY);
  await bt(page, 'Sair do pedido').click(); await expect(page.locator('.avp')).toHaveCount(0);
});

test('Esc durante a leitura cancela sem reabrir', async ({ page }) => {
  await janela(page);
  await page.evaluate(() => { const p = PI; p.fase = 'lendo'; p.msg = 'Lendo…'; p.ctl = new AbortController(); window.__c = p.ctl; pedDesenha(); });
  await expect(page.locator('#pd_msg')).toHaveText('Lendo…'); await page.keyboard.press('Escape');
  await expect(dl(page)).toBeHidden(); await expect.poll(() => page.evaluate(() => [PI, __c.signal.aborted])).toEqual([null, true]);
});

test('arquivo de texto é lido pela janela', async ({ page }) => {
  await janela(page);
  await page.setInputFiles('#pd_arq', { name: 'pedido.txt', mimeType: 'text/plain', buffer: Buffer.from(cab(`2 - ${SKY}`)) });
  await expect(linha(page)).toContainText(SKY); await expect(dl(page)).toBeHidden();
});

test('celular sem rolagem lateral, nomes acessíveis e texto do cliente sem virar código', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await janela(page); const n = await livres(page);
  await ler(page, cab(`${n + 1} - ${SKY}\n1 - <img src=x onerror=window.__x=1> "refletor' estranho`));
  await bt(page, 'Ver parecidos livres').click();
  expect(await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth <= 0, window.__x, document.querySelectorAll('#v img[src="x"]').length])).toEqual([true, undefined, 0]);
  expect(await page.evaluate(() => [...document.querySelectorAll('#v input:not([type=hidden])')].filter(i => !i.labels?.length && !i.getAttribute('aria-label')).length)).toBe(0);
});

test('sugestão de equipamento desconta o que o próprio pedido já usa', async ({ page }) => {
  await janela(page); const n = await livres(page);
  await ler(page, cab(`${n} - ${SKY}\n2 skypanel`));
  await expect(page.locator('.avp.pend').getByRole('button', { name: `${SKY} · 0 livres` })).toBeVisible();
});
