import { test, expect } from '@playwright/test';
import { openAs, go, toast } from './helpers.js';

// Importar pedido: ler → conferir → criar (spec docs/superpowers/specs/2026-12-15-orcamento-por-arquivo-design.md)
const ITEM = 'SKYPANEL S60-C';
const abrir = async (page, texto, { quem = 'locacao', datas = true } = {}) => {
  const erros = await openAs(page, quem);
  await go(page, 'orc');
  await page.getByRole('button', { name: 'Importar pedido' }).click();
  await page.fill('#pd_txt', texto);
  await page.getByRole('button', { name: 'Ler pedido' }).click();
  await expect(page.locator('.pdl').first()).toBeVisible();
  if (datas) await porDatas(page);
  return erros;
};
const porDatas = async (page, a = '2027-03-10', b = '2027-03-12') => { for (const [id, v] of [['#pd_a', a], ['#pd_b', b]]) { await page.fill(id, v); await page.locator(id).dispatchEvent('change'); } };
const linha = (page, t) => page.locator('.pdl', { hasText: t });
const criar = (page, nome = 'Criar orçamento') => page.getByRole('button', { name: nome, exact: true }).click();
const conta = page => page.evaluate(() => [S.orc.length, S.res.length, (S.ape || []).length]);
const livre = page => page.evaluate(n => use(n, '2027-03-10', '2027-03-12').free, ITEM);

test('colar, conferir e criar o orçamento com cabeçalho, datas e itens', async ({ page }) => {
  const erros = await abrir(page, `JOB: Filme Exemplo\nGaffer: Beto\n2 - ${ITEM}\n1 - ${ITEM.toLowerCase()}`);
  const antes = await conta(page);
  await expect(linha(page, ITEM).first().locator('.chip.ok')).toBeVisible();
  await page.fill('#pd_cli', 'Produtora Teste');
  await criar(page);
  await expect(page.locator('h1')).toContainText('RM');
  const o = await page.evaluate(() => S.orc[0]);
  expect(o).toMatchObject({ job: 'Filme Exemplo', cli: 'Produtora Teste', eletric: 'Beto', ini: '2027-03-10', fim: '2027-03-12', car: '2027-03-10', dev: '2027-03-12', items: [{ q: 3, d: ITEM }] });
  expect(await conta(page)).toEqual([antes[0] + 1, antes[1], antes[2]]);
  expect(erros).toEqual([]);
});

test('criar com pré-reserva', async ({ page }) => {
  await abrir(page, `JOB: Filme Pre\n2 - ${ITEM}\n4 - Item Inexistente Zzz`);
  await linha(page, 'Item Inexistente Zzz').getByRole('button', { name: 'Terceiro' }).click();
  await criar(page, 'Criar orçamento + pré-reserva');
  const r = await page.evaluate(() => S.res.filter(r => r.job == 'Filme Pre').map(r => [r.s, r.eq, r.q, r.c, r.d, r.o]));
  expect(r).toEqual([['PRÉ-RESERVA', ITEM, 2, '2027-03-10', '2027-03-12', 'PRÓPRIO'], ['PRÉ-RESERVA', 'Item Inexistente Zzz', 4, '2027-03-10', '2027-03-12', 'TERCEIRO']]);
});

test('escolher na lista memoriza, e o próximo pedido vem certo', async ({ page }) => {
  await abrir(page, 'JOB: A\n1 - Luz Mole Zzz');
  await expect(linha(page, 'Luz Mole Zzz').locator('.chip.bad')).toBeVisible();
  await criar(page);
  await expect(toast(page)).toContainText('Resolva');
  await linha(page, 'Luz Mole Zzz').locator('input.pdep').fill(ITEM);
  await page.locator('.ep button[role=option]').filter({ hasText: ITEM }).first().click();
  await expect(linha(page, 'Luz Mole Zzz').locator('.chip.ok')).toBeVisible();
  expect((await conta(page))[2]).toBe(0);                       // nada gravado antes de criar
  await criar(page);
  expect(await page.evaluate(() => S.ape.map(a => [a.chave, a.eq]))).toEqual([['luz mole zzz', ITEM]]);
  await go(page, 'orc');
  await page.getByRole('button', { name: 'Importar pedido' }).click();
  await page.fill('#pd_txt', '3 x LUZ MOLE ZZZ');
  await page.getByRole('button', { name: 'Ler pedido' }).click();
  await expect(linha(page, 'LUZ MOLE ZZZ').locator('.chip.ok')).toBeVisible();
});

test('falta de estoque soma as linhas repetidas e oferece reduzir ou terceiro', async ({ page }) => {
  await openAs(page, 'locacao');
  const n = await livre(page);
  expect(n).toBeGreaterThan(1);
  await abrir(page, `JOB: B\n${n} - ${ITEM}\n2 - ${ITEM.toLowerCase()}`);
  const l = linha(page, ITEM.toLowerCase()).last();
  await expect(l).toContainText('faltam 2');
  await l.getByRole('button', { name: /Diferença com terceiro/ }).click();
  await expect(page.locator('#v')).not.toContainText('faltam');
  await criar(page);
  expect(await page.evaluate(() => S.orc[0].items.reduce((s, i) => s + i.q, 0))).toBe(n + 2);
});

test('sem datas não cria; datas trocadas também não', async ({ page }) => {
  await abrir(page, `1 - ${ITEM}`, { datas: false });
  const antes = await conta(page);
  await criar(page); await expect(toast(page)).toContainText('datas');
  await porDatas(page, '2027-03-12', '2027-03-10');
  await criar(page); await expect(toast(page)).toContainText('devolução');
  expect(await conta(page)).toEqual(antes);
});

test('linha não entendida bloqueia até completar ou descartar', async ({ page }) => {
  await abrir(page, `JOB: C\n1 - ${ITEM}\n${ITEM} urgente\nver com a produção`);
  await expect(page.locator('.pdd')).toHaveCount(2);
  await criar(page); await expect(toast(page)).toContainText('Resolva');
  const d = page.locator('.pdd').first();
  await d.locator('input[type=number]').fill('2');
  await d.locator('input.pdt').fill(ITEM);
  await d.getByRole('button', { name: 'Pôr na lista' }).click();
  await page.locator('.pdd').first().getByRole('button', { name: 'Descartar' }).click();
  await criar(page);
  expect(await page.evaluate(() => S.orc[0].items)).toEqual([{ q: 3, d: ITEM }]);
});

test('cancelar não grava nada', async ({ page }) => {
  await abrir(page, `1 - ${ITEM}\n1 - Nome Qualquer Zzz`);
  const antes = await conta(page);
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('button', { name: 'Importar pedido' })).toBeVisible();
  expect(await conta(page)).toEqual(antes);
});

test('texto do arquivo com < aparece como texto', async ({ page }) => {
  const erros = await abrir(page, 'JOB: <img src=x onerror=window.mal=1>\n1 - <b>Refletor</b> "x" \'y\'\n<i>solta</i>');
  await expect(page.locator('.pdl').first()).toContainText('<b>Refletor</b>');
  expect(await page.evaluate(() => window.mal)).toBeUndefined();
  expect(erros).toEqual([]);
});

test('Cadastrar só para quem pode, e o novo já entra na linha', async ({ page }) => {
  await abrir(page, '4 - Tripé Novo Zzz');
  await expect(linha(page, 'Tripé Novo Zzz').getByRole('button', { name: 'Cadastrar' })).toHaveCount(0);
  await abrir(page, '4 - Tripé Novo Zzz', { quem: 'gestao' });
  await linha(page, 'Tripé Novo Zzz').getByRole('button', { name: 'Cadastrar' }).click();
  await expect(page.locator('#cn_n')).toHaveValue('Tripé Novo Zzz');
  await page.fill('#cn_q', '10');
  await page.locator('#dlg button', { hasText: 'Criar' }).click();
  await expect(linha(page, 'Tripé Novo Zzz').locator('.chip.ok')).toBeVisible();
});

test('arquivo: lê, e cancelar no meio não abre a conferência depois', async ({ page }) => {
  await openAs(page, 'locacao'); await go(page, 'orc');
  await page.getByRole('button', { name: 'Importar pedido' }).click();
  await page.setInputFiles('#pd_arq', { name: 'l.txt', mimeType: 'text/plain', buffer: Buffer.from(`2 - ${ITEM}`) });
  await expect(linha(page, ITEM)).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Importar pedido' }).click();
  const b64 = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 300; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 900, 300); g.fillStyle = '#000'; g.font = '40px Arial'; g.fillText('2 - Garra Universal', 40, 100); return c.toDataURL().split(',')[1]; });
  const img = { name: 'f.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') };
  await page.setInputFiles('#pd_arq', img);
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await page.waitForTimeout(4000);
  await expect(page.locator('.pdl')).toHaveCount(0);
  await page.getByRole('button', { name: 'Importar pedido' }).click();
  await page.setInputFiles('#pd_arq', img);
  await expect(linha(page, 'Garra Universal')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('#v')).toContainText('Confira com o papel');
  await expect(page.locator('.pdimg img')).toBeVisible();
});

test('celular: sem rolagem para o lado', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await abrir(page, `JOB: D\n2 - ${ITEM}\n1 - Nome Muito Comprido De Equipamento Que Nao Existe No Cadastro Zzz\nlinha solta`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

// ---- achados da revisão (2026-12-15) ----
test('corrigir um apelido errado para o próprio nome do cadastro fica memorizado', async ({ page }) => {
  await openAs(page, 'locacao');
  await page.evaluate(n => { S.ape = [{ chave: chaveApelido(n), eq: EQ.find(e => e.n != n).n }]; save(); }, ITEM);
  await go(page, 'orc');
  await page.getByRole('button', { name: 'Importar pedido' }).click();
  await page.fill('#pd_txt', `1 - ${ITEM}`);
  await page.getByRole('button', { name: 'Ler pedido' }).click();
  await porDatas(page);
  await page.evaluate(n => pedEscolhe(0, n), ITEM);
  await criar(page);
  expect(await page.evaluate(() => S.ape.at(-1).eq)).toBe(ITEM);
});

test('mudar a quantidade e tocar direto em Criar funciona no primeiro toque', async ({ page }) => {
  await abrir(page, `JOB: Q\n1 - ${ITEM}`);
  await page.locator('.pdl input[type=number]').fill('3');
  await criar(page);
  expect(await page.evaluate(() => S.orc[0].items)).toEqual([{ q: 3, d: ITEM }]);
});

test('atualização de outra pessoa espera quem está digitando', async ({ page }) => {
  await abrir(page, '1 - Luz Zzz');
  await page.locator('input.pdep').pressSequentially('sky');
  await page.evaluate(() => { window.__ap = 0; PEND4 = async () => { window.__ap++; throw 0; }; return aplicar4(); });
  await expect(page.locator('input.pdep')).toHaveValue('sky');
  expect(await page.evaluate(() => window.__ap)).toBe(0);
  await page.locator('input.pdep').blur();
  await expect.poll(() => page.evaluate(() => window.__ap)).toBe(1);
});

test('setor que não opera não vê o botão nem cria', async ({ page }) => {
  await openAs(page, 'gestao');
  await page.evaluate(() => { U = { ...U, admin: false, f: 'Financeiro' }; view = 'orc'; document.querySelector('#v').innerHTML = V.orc(); });
  await expect(page.locator('#v h1')).toContainText('Orçamentos');
  await expect(page.locator('#v').getByRole('button', { name: 'Importar pedido' })).toHaveCount(0);
});

test('escolher de novo não desfaz a parte passada para terceiro; sair do sistema limpa o pedido', async ({ page }) => {
  await abrir(page, `JOB: T\n2 - ${ITEM}\n3 - ${ITEM}`);
  await page.evaluate(n => { PI.L[1].como = 'terceiro'; pedEscolhe(0, n); }, ITEM);
  expect(await page.evaluate(() => PI.L.map(l => l.como))).toEqual(['', 'terceiro']);
  await page.evaluate(() => logout());
  await expect.poll(() => page.evaluate(() => PI)).toBeNull();
});

test('pedido por e-mail: conversa à parte, datas lidas, equipe nas observações', async ({ page }) => {
  const erros = await abrir(page, `Beltrano <b@exemplo.com> 16 de dezembro de 2026 às 15:36\nPrezados, boa tarde!\nFavor orçar e nos retornar até dia 17/12, às 12hs.\nPROJETO : FILME EMAIL\nPERÍODO: 10/03/2027 a 12/03/2027\nESCOPO:\n2x ${ITEM} (ou equivalente)\n1x Luz Que Nao Existe Zzz\nEQUIPE:\n1x LIDER DE ILUMINAÇÃO\n3x ASSISTENTES DE ILUMINAÇÃO\nAtenciosamente,\nBeltrano`, { datas: false });
  await expect(page.locator('#pd_job')).toHaveValue('FILME EMAIL');
  await expect(page.locator('#pd_a')).toHaveValue('2027-03-10'); await expect(page.locator('#pd_b')).toHaveValue('2027-03-12');
  await expect(page.locator('#pd_lido')).toContainText('10/03/2027 a 12/03/2027');
  await expect(page.locator('.pdd')).toHaveCount(0);
  await expect(linha(page, ITEM)).toContainText('Aceita equivalente');
  await expect(linha(page, ITEM).locator('.chip.ok')).toBeVisible();
  await expect(linha(page, 'LIDER DE ILUMINAÇÃO')).toContainText('Serviço');
  // uma linha guardada pode voltar como item
  await page.locator('.pdcv summary').click();
  await page.locator('.pdc', { hasText: 'Favor orçar' }).getByRole('button', { name: 'É um item' }).click();
  await expect(page.locator('.pdd')).toHaveCount(1);
  await page.locator('.pdd').getByRole('button', { name: 'Descartar' }).click();
  await linha(page, 'Luz Que Nao Existe Zzz').getByRole('button', { name: 'É serviço' }).click();
  await criar(page, 'Criar orçamento + pré-reserva');
  const r = await page.evaluate(() => [S.orc[0].items, S.orc[0].obs, S.res.filter(r => r.job == 'FILME EMAIL').map(r => [r.eq, r.q])]);
  expect(r).toEqual([[{ q: 2, d: ITEM }], 'EQUIPE E SERVIÇOS PEDIDOS: 1x Luz Que Nao Existe Zzz; 1x LIDER DE ILUMINAÇÃO; 3x ASSISTENTES DE ILUMINAÇÃO', [[ITEM, 2]]]);
  expect(erros).toEqual([]);
});

test('depois da despedida, linha que lembra o cadastro não some na conversa', async ({ page }) => {
  await abrir(page, `1 - ${ITEM}\nObrigada!\nSkypanel\nBeltrana`);
  await expect(page.locator('.pdd')).toHaveCount(1);
  await expect(page.locator('.pdd')).toContainText('Skypanel');
  await expect(page.locator('.pdc')).toHaveCount(2);
});
