import { test, expect } from '@playwright/test';
import { openAs, go, toast } from './helpers.js';

// Disponibilidade → orçamento → pré-reserva (spec docs/superpowers/specs/2026-12-17-disponibilidade-orcamento-prereserva-design.md)
const A = '2027-03-10', B = '2027-03-12', SKY = 'SKYPANEL S60-C';
const abrir = async (page, quem = 'locacao') => { const erros = await openAs(page, quem); await go(page, 'av'); return erros; };
const datas = async (page, job = 'Filme Massa') => { if (job) await page.fill('#av_n', job); for (const [i, v] of [['#av_a', A], ['#av_b', B]]) { await page.fill(i, v); await page.locator(i).dispatchEvent('change'); } };
const linha = (page, n) => page.locator('#avl .avr', { has: page.locator('b', { hasText: n }) }).first();
const outro = page => page.evaluate(n => EQ.find(e => e.n != n && e.q >= 2 && use(e.n, '2027-03-10', '2027-03-12').free >= 2).n, SKY);
const gerar = page => page.locator('#avbar').getByRole('button', { name: 'Gerar orçamento' }).click();
const pre = page => page.locator('#orcpre');
const minhas = (page, job = 'Filme Massa') => page.evaluate(j => S.res.filter(r => r.job == j).map(r => [r.s, r.eq, r.q, r.c, r.d]).sort(), job);
const montar = async page => { await abrir(page); await datas(page); await page.fill('#av_s', SKY); await linha(page, SKY).locator('[data-ck]').check(); await linha(page, SKY).locator('.avq').fill('2'); await gerar(page); await expect(pre(page)).toBeVisible(); };

test('busca vários, marca, muda a busca sem perder, gera orçamento e pré-reserva com um clique cada', async ({ page }) => {
  const erros = await abrir(page); await datas(page);
  const X = await outro(page);
  await page.fill('#av_s', `${SKY}, ${X}`);
  await expect(page.locator('.avg')).toHaveCount(2);
  await linha(page, SKY).locator('[data-ck]').check();
  await linha(page, SKY).locator('.avq').fill('2');
  await page.fill('#av_s', X);
  await linha(page, X).locator('[data-ck]').check();
  await expect(page.locator('#avbar')).toContainText('2 selecionados');
  await gerar(page);
  await expect(page.locator('h1')).toContainText('RM');
  expect(await page.evaluate(() => { const o = S.orc[0]; return [o.job, o.car, o.dev, o.ini, o.fim, o.items]; })).toEqual(['Filme Massa', A, B, A, B, [{ q: 2, d: SKY }, { q: 1, d: X }]]);
  await pre(page).getByRole('button', { name: 'Gerar pré-reserva' }).click();
  await expect(pre(page)).toContainText('Pré-reserva criada');
  await expect(pre(page).getByRole('button', { name: /pré-reserva/ })).toHaveCount(0);
  expect(await minhas(page)).toEqual([['PRÉ-RESERVA', SKY, 2, A, B], ['PRÉ-RESERVA', X, 1, A, B]].sort());
  await page.waitForTimeout(750);
  await pre(page).getByRole('button', { name: 'Abrir reserva' }).click();
  await expect(page.locator('#dlg')).toContainText('Editar reserva');
  await page.locator('#dlg').getByRole('button', { name: 'Fechar' }).click();
  await go(page, 'av'); await expect(page.locator('#avbar')).toBeHidden();
  expect(erros).toEqual([]);
});

test('colar lista: nome do cadastro entra marcado com a quantidade; o resto mostra opções; texto fica de fora', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Colar lista' }).click();
  await page.fill('#avc', `Boa tarde!\n3 ${SKY}\n2x skypanel\n1x LIDER DE ILUMINAÇÃO\n1 zzzqqq xxyy`);
  await page.locator('#dlg').getByRole('button', { name: 'Procurar' }).click();
  await expect(page.locator('.avg')).toHaveCount(3);
  await expect(page.locator('.avlst')).toContainText('1 já marcado · 2 linhas de texto ou serviço ficaram de fora');
  await expect(page.locator('#avbar')).toContainText('1 selecionado');
  await expect(linha(page, SKY).locator('.avq')).toHaveValue('3');
  await expect(page.locator('.avg').nth(2)).toContainText('Nada parecido');
  const g = page.locator('.avg').nth(1).locator('[data-ck]').first(); await expect(g).not.toBeChecked(); await g.click();
  expect(await page.evaluate(() => [...AVS.values()])).toEqual([3, 2]);
  await page.getByRole('button', { name: 'Sair da lista' }).click();
  await expect(page.locator('#avbar')).toContainText('2 selecionados');
});

test('falta avisa sem bloquear; sem job ou sem datas pede o que falta', async ({ page }) => {
  await abrir(page);
  await page.fill('#av_s', SKY); await linha(page, SKY).locator('[data-ck]').check(); await linha(page, SKY).locator('.avq').fill('999');
  await expect(page.locator('#avbar')).toContainText('1 com falta');
  await expect(linha(page, SKY).locator('.chip.bad')).toBeVisible();
  await gerar(page); await expect(toast(page)).toContainText('cliente / job'); await expect(page.locator('#av_n')).toBeFocused();
  await page.fill('#av_n', 'Filme Falta'); await gerar(page); await expect(toast(page)).toContainText('data de carregamento');
  expect(await page.evaluate(() => S.orc.filter(o => o.job == 'Filme Falta').length)).toBe(0);
  await datas(page, 'Filme Falta'); await gerar(page);
  await expect(toast(page)).toContainText('1 item com falta');
  await expect(pre(page).locator('.orcft')).toContainText(SKY);
  await pre(page).getByRole('button', { name: 'Gerar pré-reserva' }).click();
  expect((await minhas(page, 'Filme Falta')).length).toBe(1);
});

test('mudar o orçamento vira Atualizar no primeiro toque, sem duplicar', async ({ page }) => {
  await montar(page);
  await pre(page).getByRole('button', { name: 'Gerar pré-reserva' }).dblclick();
  await expect(pre(page)).toContainText('Pré-reserva criada');
  // computador lento: o segundo toque do duplo chega depois da trava de tempo e mesmo assim não abre a reserva
  await page.evaluate(() => { OPT = 0; orcPreAbrir({ detail: 2 }); });
  await expect(page.locator('#dlg')).toBeHidden();
  await page.getByLabel('Quantidade').first().fill('1');
  await page.locator('h1').click();
  await pre(page).getByRole('button', { name: 'Atualizar pré-reserva' }).click();
  await expect(pre(page)).toContainText('Pré-reserva criada');
  expect(await minhas(page)).toEqual([['PRÉ-RESERVA', SKY, 1, A, B]]);
  // job digitado e clique direto no botão
  const job = page.locator('label:text-is("Filme / job") + input'); await job.fill('Filme Outro'); await page.locator('h1').click();
  await pre(page).getByRole('button', { name: 'Atualizar pré-reserva' }).click();
  await expect(pre(page)).toContainText('Pré-reserva criada');
  expect(await minhas(page)).toEqual([]); expect((await minhas(page, 'Filme Outro')).length).toBe(1);
});

test('digitar o job e tocar direto em Gerar funciona no primeiro toque', async ({ page }) => {
  await abrir(page); await go(page, 'orc'); await page.getByRole('button', { name: 'Nova RM' }).click();
  await page.evaluate(n => { O().items = [{ q: 1, d: n }]; save(); render(); }, SKY);
  await page.locator('label:text-is("Filme / job") + input').fill('Filme Direto');
  await pre(page).getByRole('button', { name: 'Gerar pré-reserva' }).click({ delay: 120 });
  await expect(pre(page)).toContainText('Pré-reserva criada');
  expect((await minhas(page, 'Filme Direto')).length).toBe(1);
});

test('editar em Reservas mantém a ligação; confirmada não é mexida pelo orçamento; revisão não duplica', async ({ page }) => {
  await montar(page);
  await pre(page).getByRole('button', { name: 'Gerar pré-reserva' }).click();
  await expect(pre(page)).toContainText('Pré-reserva criada');
  await page.getByRole('button', { name: 'Nova revisão' }).click();
  await expect(pre(page)).toContainText('Pré-reserva criada');
  await pre(page).getByRole('button', { name: 'Abrir reserva' }).click();
  await page.locator('#dlg').getByRole('button', { name: 'Editar reserva' }).click();
  await page.evaluate(async () => { RN.d = '2027-03-14'; RN.s = 'RESERVADO'; await resSave(); });
  await expect(page.locator('#dlg')).toBeHidden();
  await page.evaluate(() => orcOpen(S.orc[0].id));
  await expect(pre(page)).toContainText('Reserva: RESERVADO');
  await expect(pre(page).getByRole('button', { name: /pré-reserva/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Duplicar' }).click();
  await expect(pre(page)).toContainText('Ainda não gerada');
});

test('já existe reserva do mesmo job e datas: avisa e não cria outra', async ({ page }) => {
  await montar(page);
  await page.evaluate(([e, a, b]) => { S.res.push({ s: 'RESERVADO', rm: '77', job: 'Filme Massa', v: 'Bia', eq: e, q: 1, c: a, d: b, o: 'PRÓPRIO', fn: '' }); }, [SKY, A, B]);
  await pre(page).getByRole('button', { name: 'Gerar pré-reserva' }).click();
  await expect(toast(page)).toContainText('Já existe reserva');
  expect((await minhas(page)).length).toBe(1);
});

test('pré-reserva criada pelo Importar pedido já aparece ligada ao orçamento', async ({ page }) => {
  await abrir(page); await go(page, 'orc'); await page.getByRole('button', { name: 'Importar pedido' }).click();
  await page.fill('#pd_txt', `JOB: Filme Imp\nPeríodo: 10/03/2027 a 12/03/2027\n1 - ${SKY}`); await page.getByRole('button', { name: 'Ler pedido' }).click();
  await page.getByRole('button', { name: 'Criar orçamento + pré-reserva' }).click();
  await expect(pre(page)).toContainText('Pré-reserva criada');
});

test('quem não pode criar orçamento não vê caixas nem barra; celular sem rolagem para o lado', async ({ page }) => {
  await abrir(page, 'admin');
  await page.setViewportSize({ width: 375, height: 740 });
  await page.fill('#av_s', 'skypanel, tripé'); await page.locator('#avl [data-ck]').first().check();
  await expect(page.locator('#avbar')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.evaluate(() => { U = { ...U, admin: false, f: 'Financeiro', tabs: ['av'] }; AVS.clear(); render(); });
  await expect(page.locator('#avl .avr').first()).toBeVisible();
  await expect(page.locator('[data-ck]')).toHaveCount(0);
});
