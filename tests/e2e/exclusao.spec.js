import { test, expect } from '@playwright/test';
import { openAs, confirmaExclusao } from './helpers.js';

// Tirar equipamento da expedição antes da saída: só a Gestão ou a Diretoria, com explicação obrigatória.
// Expedição, Locação e Comercial só pedem a exclusão; a RM não anda com pedido aberto. Pedido de 2026-12-23.

const RM = '99017';
const linha = page => page.locator('#v .li:not(.sub)').first();
const troca = async (page, u) => {
  await page.evaluate(() => logout());
  await page.locator(`#lg button[data-u="${u}"]`).click();
  await expect(page.locator('#lg')).toBeHidden();
  await page.evaluate(rm => { cx = S.ex.find(e => e.rm == rm).id; view = 'exd'; EXI[cx] = true; render(); }, RM);
};

async function novaExpedicao(page) {
  const errors = await openAs(page, 'admin');
  await page.evaluate(rm => {
    resDlg();
    Object.assign(RN, { rm, job: 'Job Exclusão', c: '2027-05-10', d: '2027-05-12', s: 'RESERVADO', l: [{ eq: 'SKYPANEL S60-C', q: 2, o: 'PRÓPRIO', fn: '' }] });
    resSave();
    go('exp');
  }, RM);
  await page.getByRole('button', { name: 'Nova expedição' }).click();
  await page.locator('#exdl .row', { hasText: 'Job Exclusão' }).click();
  await expect(page.locator('#v h1')).toHaveText('RM ' + RM);
  return errors;
}
const qtd = page => page.evaluate(rm => (S.ex.find(e => e.rm == rm).items[0] || {}).qty || 0, RM);
const avisos = (page, ch) => page.evaluate(c => M.filter(m => m.by == 'Sistema' && m.ch == c).map(m => m.t).join('\n'), ch);

test('expedição só pede; a RM trava; a Gestão analisa e exclui em 2 passos', async ({ page }) => {
  const errors = await novaExpedicao(page);
  await troca(page, 'expedicao');
  // sem Retirar e sem Cancelado: só "Pedir exclusão"
  await expect(linha(page).locator('button', { hasText: 'Retirar' })).toHaveCount(0);
  await expect(linha(page).locator('.b-canc')).toHaveCount(0);
  await linha(page).locator('button.exb', { hasText: 'Pedir exclusão' }).click();
  const dlg = page.locator('#dlg');
  await dlg.locator('#exq').fill('1');
  await dlg.locator('label.exo', { hasText: 'Quebrado ou com defeito' }).click();
  await dlg.locator('#exx').fill('curto');
  await dlg.getByRole('button', { name: 'Enviar pedido' }).click();
  await expect(page.locator('#toast')).toContainText('pelo menos 15 letras');
  await dlg.locator('#exx').fill('o painel caiu na separação e não liga mais');
  await dlg.getByRole('button', { name: 'Enviar pedido' }).click();
  await expect(linha(page).locator('.exq')).toContainText('Exclusão pedida');
  expect(await avisos(page, 'Gestão')).toContain('Pedido de exclusão · RM ' + RM);
  expect(await avisos(page, 'Diretoria')).toContain('Pedido de exclusão · RM ' + RM);
  // a RM não anda com o pedido aberto
  const fase0 = await page.evaluate(() => EX(cx).phase);
  await page.evaluate(() => advance());
  await expect(page.locator('#toast')).toContainText('pedido de exclusão esperando');
  expect(await page.evaluate(() => EX(cx).phase)).toBe(fase0);
  // pelo banco do navegador também não tira: retirar() vira pedido
  await page.evaluate(() => { close_(); retirar(EX(cx).items[0].id); });
  await expect(page.locator('#dlg h2')).toHaveText('Pedir exclusão');
  await page.evaluate(() => close_());
  expect(await qtd(page)).toBe(2);

  // Gestão analisa: a janela já vem com o pedido; passo 1 exige as respostas
  await troca(page, 'gestao');
  await expect(linha(page).locator('.exq')).toContainText('Exclusão pedida');
  await linha(page).locator('.exq button', { hasText: 'Analisar pedido' }).click();
  await expect(dlg).toContainText('passo 1 de 2');
  await expect(dlg.locator('#exq')).toHaveValue('1');
  await dlg.locator('#exx').fill('confirmado com a equipe: painel sem conserto hoje');
  await dlg.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.locator('#toast')).toContainText('cliente foi avisado');
  await dlg.locator('input[name="exa"][value="Sim"]').check();
  await dlg.locator('input[name="exs"][value="Sim"]').check();
  await dlg.getByRole('button', { name: 'Continuar' }).click();
  await expect(dlg).toContainText('passo 2 de 2');
  await expect(dlg.locator('.exres')).toContainText('1× SKYPANEL S60-C');
  await expect(dlg.locator('.exres')).toContainText('ficam 1');
  await dlg.getByRole('button', { name: 'Confirmo a exclusão' }).click();
  expect(await qtd(page)).toBe(1);
  await expect(linha(page).locator('.exq')).toHaveCount(0);
  const hist = await page.evaluate(() => EX(cx).log.map(l => l.t).join('\n'));
  expect(hist).toContain('Pedido de exclusão: 1× SKYPANEL S60-C');
  expect(hist).toContain('Exclusão: 1× SKYPANEL S60-C · motivo: Quebrado ou com defeito');
  expect(hist).toContain('cliente avisado: Sim · substituto: Sim');
  for (const s of ['Gestão', 'Diretoria', 'Expedição', 'Locação']) expect(await avisos(page, s)).toContain('Exclusão na RM ' + RM);
  // sem pedido aberto, a RM volta a poder andar
  expect(await page.evaluate(() => exclPedidos(EX(cx)).length)).toBe(0);
  expect(errors).toEqual([]);
});

test('Gestão recusa o pedido com motivo e o item fica', async ({ page }) => {
  await novaExpedicao(page);
  await troca(page, 'locacao');
  await expect(linha(page).locator('button', { hasText: 'Retirar' })).toHaveCount(0);
  await linha(page).locator('button.exb', { hasText: 'Pedir exclusão' }).click();
  await page.locator('#dlg label.exo', { hasText: 'Cliente pediu para tirar' }).click();
  await page.locator('#dlg #exx').fill('o cliente ligou pedindo menos luz no set');
  await page.locator('#dlg').getByRole('button', { name: 'Enviar pedido' }).click();
  await troca(page, 'gestao');
  await linha(page).locator('.exq button', { hasText: 'Recusar' }).click();
  await page.locator('#dlg #exr').fill('o diretor de foto quer os dois painéis');
  await page.locator('#dlg').getByRole('button', { name: 'Recusar pedido' }).click();
  await expect(linha(page).locator('.exq')).toHaveCount(0);
  expect(await qtd(page)).toBe(2);
  expect(await avisos(page, 'Locação')).toContain('Pedido de exclusão recusado na RM ' + RM);
});

test('Diretoria exclui o item inteiro; diminuir a quantidade também passa pelos 2 passos', async ({ page }) => {
  await novaExpedicao(page);
  // Gestão diminuindo pela quantidade cai na janela de exclusão já com a diferença
  await troca(page, 'gestao');
  await linha(page).locator('.b-qtd').click();
  await page.locator('#lq').fill('1');
  await page.locator('#dlg button', { hasText: 'Salvar' }).click();
  await expect(page.locator('#dlg h2')).toHaveText('Excluir item da expedição');
  await expect(page.locator('#dlg #exq')).toHaveValue('1');
  await page.evaluate(() => close_());
  expect(await qtd(page)).toBe(2);

  await troca(page, 'diretoria');
  await linha(page).locator('button.exb', { hasText: 'Excluir' }).click();
  await confirmaExclusao(page, { motivo: 'Cliente pediu para tirar' });
  // pedido do cliente segue o Retirar: ainda não separado, o item some e solta a reserva
  expect(await page.evaluate(rm => S.ex.find(e => e.rm == rm).items.length, RM)).toBe(0);
  const hist = await page.evaluate(rm => S.ex.find(e => e.rm == rm).log.map(l => l.t).join('\n'), RM);
  expect(hist).toContain('Exclusão: 2× SKYPANEL S60-C');
  expect(hist).toContain('(Diretoria)');
});
