import { test, expect } from '@playwright/test';
import { openAs } from './helpers.js';

// Três conferências: separação → saída → (Alugado) → retorno → Encerrado. Pedido de 2026-12-02.

const btn = (page, name) => page.locator('#v button', { hasText: name }).first();
const fase = page => page.evaluate(() => S.ex.find(e => e.rm == '99003').phase);
const card = page => page.locator('#v .card', { has: page.locator('h3', { hasText: 'Conferência' }) }).first();

async function novaExpedicao(page) {
  const errors = await openAs(page, 'admin');
  await page.evaluate(() => {
    resDlg();
    Object.assign(RN, { rm: '99003', job: 'Job Conferências', c: '2027-04-10', d: '2027-04-12', s: 'RESERVADO', l: [{ eq: 'SKYPANEL S60-C', q: 2, o: 'PRÓPRIO', fn: '' }] });
    resSave();
    go('exp');
  });
  await page.getByRole('button', { name: 'Nova expedição' }).click();
  await page.locator('#exdl .row', { hasText: 'Job Conferências' }).click();
  await expect(page.locator('#v h1')).toHaveText('RM 99003');
  await btn(page, 'Mostrar itens').click();
  return errors;
}

// Acessórios ficam num pop-up: abre pelo botão "Acessórios N/M" e fecha pelo "Fechar".
const abrirAcc = page => page.locator('#v .acb').first().click();
const fecharAcc = page => page.locator('#dlg .accp button', { hasText: 'Fechar' }).click();

async function obs(page, row, texto) {
  await row.locator('.b-obs').first().click();
  await page.locator('#lo').fill(texto);
  await page.locator('#dlg button', { hasText: 'Salvar' }).click();
}

test('fluxo completo com observações acompanhando até o retorno e histórico na RM', async ({ page }) => {
  const errors = await novaExpedicao(page);

  // 1. Separação: conferência própria; só avança com tudo decidido.
  await expect(card(page).locator('h3')).toContainText('Conferência de separação');
  await btn(page, 'Confirmar separação').click();
  expect(await fase(page)).toBe('SEPARACAO');
  const principal = page.locator('#v .li:not(.sub)').first();
  await obs(page, principal, 'arranhão na lateral');
  await abrirAcc(page);
  await page.locator('#dlg .li.sub .b-canc').first().click();
  await page.locator('#dlg button', { hasText: 'Cancelado pelo cliente' }).click();
  await fecharAcc(page);
  await btn(page, 'Confirmar todos os pendentes').click();
  // a Separação ficou vazia: a fase passou sozinha para a Conferência de saída (abas)
  expect(await fase(page)).toBe('CONFERINDO_SAIDA');

  // 2. Saída: começa pendente, mas o cancelado da separação já vem pronto e a observação aparece.
  await expect(card(page).locator('h3')).toContainText('Conferência de saída');
  await abrirAcc(page);
  await expect(page.locator('#dlg .li.sub.canc').first()).toBeVisible();
  await fecharAcc(page);
  await expect(page.locator('#v .li:not(.sub)').first()).toContainText('Separação');
  await expect(page.locator('#v .li:not(.sub)').first()).toContainText('arranhão na lateral');
  const pend = await page.evaluate(() => countPend(EX(cx), 's'));
  expect(pend).toBeGreaterThan(0);
  await obs(page, page.locator('#v .li:not(.sub)').first(), 'cabo trocado');
  await btn(page, 'Confirmar todos os pendentes').click();
  await btn(page, 'Confirmar saída').click();
  await page.locator('#pn').fill('Motorista Teste');
  await page.locator('#pd').fill('RG 123');
  await page.locator('#dlg button', { hasText: 'Confirmar' }).click();
  expect(await fase(page)).toBe('EM_CAMPO');
  await expect(page.locator('#v .fases .fs.at', { hasText: 'Alugado' }).first()).toBeVisible();

  // 3. Retorno: as observações da separação e da saída continuam aparecendo.
  await btn(page, 'Iniciar retorno').click();
  await page.locator('#pn').fill('Produtor Teste');
  await page.locator('#pd').fill('RG 456');
  await page.locator('#dlg button', { hasText: 'Confirmar' }).click();
  expect(await fase(page)).toBe('CONFERINDO_RETORNO');
  await expect(card(page).locator('h3')).toContainText('Conferência de retorno');
  const p0 = page.locator('#v .li:not(.sub)').first();
  await expect(p0).toContainText('arranhão na lateral');
  await expect(p0).toContainText('cabo trocado');
  // O acessório que o cliente cancelou não saiu, então não é cobrado no retorno.
  const cobrados = await page.evaluate(() => lines(EX(cx), 'r').map(l => l.idx));
  const canceladoNaSep = await page.evaluate(() => { const t = EX(cx).items[0]; return Object.keys(t.ac || {}).find(j => (t.ac[j].p || {}).st == 'canc'); });
  expect(cobrados).not.toContain(canceladoNaSep);
  await page.evaluate(() => { EX(cx).rp = '2026-01-01'; render(); });   // na data da devolução: confere tudo e finaliza (2026-12-22)
  await btn(page, 'Confirmar todos os pendentes').click();
  await btn(page, 'Finalizar retorno').click();
  await page.locator('#dlg button', { hasText: 'Encerrar' }).click();
  expect(await fase(page)).toBe('ENCERRADA');
  // sem ocorrência aberta: Encerrado verde, sem o anel de pendência
  expect(await page.evaluate(() => pendRM(EX(cx)).length)).toBe(0);
  await expect(page.locator('#v .fases .chip.fs.ok:not([data-pend])', { hasText: 'Encerrado' }).first()).toBeVisible();

  // 4. Histórico da RM guarda as decisões de cada conferência.
  await page.locator('#v #exbt').getByRole('button', { name: /Histórico/ }).click();   // pop-up desde 2026-12-22
  const hist = page.locator('#dlg');
  await expect(hist).toContainText('Separação');
  await expect(hist).toContainText('arranhão na lateral');
  await expect(hist).toContainText('Saída');
  await expect(hist).toContainText('cabo trocado');
  await expect(hist).toContainText('Cancelado pelo cliente');
  expect(errors).toEqual([]);
});

test('desfazer um cancelamento apaga os avisos e a entrada automática na manutenção', async ({ page }) => {
  const errors = await novaExpedicao(page);
  const avisos = () => page.evaluate(() => M.filter(m => m.by == 'Sistema' && m.t.includes('RM 99003')).map(m => m.ch + ':' + m.t.split(':')[0]));
  const mt = () => page.evaluate(() => S.mt.filter(m => m.rm == '99003').length);
  const principal = () => page.locator('#v .li:not(.sub)').first();

  await principal().locator('.b-canc').click();
  await page.locator('#dlg button', { hasText: 'Faltante' }).click();
  expect((await avisos()).sort()).toEqual(['Estoque:Faltante', 'Locação:Faltante']);

  // Troca o motivo: os avisos do motivo anterior saem.
  await principal().locator('.b-canc').click();
  await page.locator('#dlg button', { hasText: 'Manutenção' }).click();
  expect(await avisos()).toEqual(['Manutenção:Enviado à manutenção']);
  expect(await mt()).toBe(1);

  // Volta ao que estava confirmado: nenhum aviso nem entrada na manutenção.
  await principal().locator('.b-conf').click();
  expect(await avisos()).toEqual([]);
  expect(await mt()).toBe(0);
  const hist = await page.evaluate(() => EX(cx).log.map(l => l.t).join('\n'));
  expect(hist).toContain('avisos desfeitos');
  expect(errors).toEqual([]);
});

// ---- correções da verificação (agente de testes) ----
const qtd = async (page, row, n) => {
  await row.locator('.b-qtd').first().click();
  await page.locator('#lq').fill(String(n));
  await page.locator('#dlg button', { hasText: 'Salvar' }).click();
};

test('quantidade mudada na separação: saída avança e o retorno espera a quantidade nova', async ({ page }) => {
  const errors = await novaExpedicao(page);
  const principal = page.locator('#v .li:not(.sub)').first();
  await qtd(page, principal, 1);
  const accName = await page.evaluate(() => kitOf(EX(cx).items[0].eq)[0][0]);
  const accPrev = await page.evaluate(() => kitOf(EX(cx).items[0].eq)[0][1]); // por unidade
  await abrirAcc(page);
  await qtd(page, page.locator('#dlg .li.sub').first(), 0);
  await fecharAcc(page);
  await btn(page, 'Confirmar todos os pendentes').click();
  // a Separação ficou vazia: a fase passou sozinha para a Conferência de saída (abas)
  await btn(page, 'Confirmar todos os pendentes').click();
  await btn(page, 'Confirmar saída').click();
  await page.locator('#pn').fill('Motorista');
  await page.locator('#pd').fill('RG 1');
  await page.locator('#dlg button', { hasText: 'Confirmar' }).click();
  expect(await fase(page)).toBe('EM_CAMPO');

  await btn(page, 'Iniciar retorno').click();
  await page.locator('#pn').fill('Produtor');
  await page.locator('#pd').fill('RG 2');
  await page.locator('#dlg button', { hasText: 'Confirmar' }).click();
  // O acessório saiu com 0: o retorno espera 0 dele.
  await abrirAcc(page);
  await expect(page.locator('#dlg .li.sub').first()).toContainText('0× ' + accName);
  await fecharAcc(page);
  await btn(page, 'Confirmar todos os pendentes').click();
  await btn(page, 'Registrar devolução deste item').click();   // antes do prazo: um item por vez (2026-12-22)
  await page.locator('#dlg button', { hasText: 'Registrar' }).click();
  const miss = await page.evaluate(() => EX(cx).rets.at(-1).lines.filter(l => l.miss > 0).length);
  expect(miss).toBe(0);
  expect(await page.evaluate(() => S.bo.filter(b => b.rm == '99003').length)).toBe(0);
  expect(accPrev).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('item cancelado antes de sair não aparece para conferir no retorno', async ({ page }) => {
  await novaExpedicao(page);
  await page.evaluate(() => { const x = EX(cx); x.items.push(Object.assign({}, x.items[0], { id: 777, cf: {}, ac: {}, eq: 'SKYPANEL S60-C' })); save(); render(); });
  const segundo = page.locator('#v .li:not(.sub)').nth(1);
  await segundo.locator('.b-canc').click();
  await page.locator('#dlg button', { hasText: 'Cancelado pelo cliente' }).click();
  await btn(page, 'Confirmar todos os pendentes').click();
  // a Separação ficou vazia: a fase passou sozinha para a Conferência de saída (abas)
  await btn(page, 'Confirmar todos os pendentes').click();
  await btn(page, 'Confirmar saída').click();
  await page.locator('#pn').fill('M'); await page.locator('#pd').fill('1');
  await page.locator('#dlg button', { hasText: 'Confirmar' }).click();
  await btn(page, 'Iniciar retorno').click();
  await page.locator('#pn').fill('P'); await page.locator('#pd').fill('2');
  await page.locator('#dlg button', { hasText: 'Confirmar' }).click();
  // para conferir, só o que saiu; o cancelado fica recolhido, só para consulta (2026-12-16)
  await expect(page.locator('#v .li:not(.sub):visible')).toHaveCount(1);
  await expect(page.locator('#v .li:not(.sub):has(.b-conf)')).toHaveCount(1);
  await expect(page.locator('#v .cansai .li.canc')).toHaveCount(1);
  // e a janela dele não grava conferência de retorno
  await page.locator('#v .cansai summary').click();
  await page.locator('#v .cansai .b-foto').click();
  await page.locator('#dlg #st').selectOption('Avaria');
  await page.locator('#dlg button', { hasText: 'Salvar conferência' }).click();
  expect(await page.evaluate(() => EX(cx).items.find(t => t.id == 777).er)).toBe('Cancelado');
});

test('locação vê a conferência mas não decide as linhas', async ({ page }) => {
  await novaExpedicao(page);
  await page.evaluate(() => logout());
  await page.locator('#lg button[data-u="locacao"]').click();
  await page.evaluate(() => { cx = S.ex.find(e => e.rm == '99003').id; view = 'exd'; EXI[cx] = true; render(); });
  await expect(page.locator('#v .li').first()).toBeVisible();
  await expect(page.locator('#v .li .b-conf')).toHaveCount(0);
  await page.evaluate(() => confPend());
  expect(await page.evaluate(() => lines(EX(cx), 'p').filter(l => l.L).length)).toBe(0);
});

test('restaurar na saída apaga também os avisos do cancelamento feito na separação', async ({ page }) => {
  await novaExpedicao(page);
  const avisos = () => page.evaluate(() => M.filter(m => m.by == 'Sistema' && m.t.includes('RM 99003')).length);
  await page.locator('#v .li:not(.sub)').first().locator('.b-canc').click();
  await page.locator('#dlg button', { hasText: 'Cancelado pelo cliente' }).click();
  expect(await avisos()).toBe(1);
  // a Separação ficou vazia: a fase passou sozinha para a Conferência de saída (abas)
  await page.locator('#v .li:not(.sub)').first().locator('.b-conf').click();
  expect(await avisos()).toBe(0);
});

test('manutenção já em andamento mantém a entrada e o aviso ao desfazer', async ({ page }) => {
  await novaExpedicao(page);
  const p = () => page.locator('#v .li:not(.sub)').first();
  await p().locator('.b-canc').click();
  await page.locator('#dlg button', { hasText: 'Manutenção' }).click();
  await page.evaluate(() => { S.mt.find(m => m.rm == '99003').st = 'Em reparo'; save(); });
  await p().locator('.b-conf').click();
  expect(await page.evaluate(() => S.mt.filter(m => m.rm == '99003').length)).toBe(1);
  expect(await page.evaluate(() => M.filter(m => m.ch == 'Manutenção' && m.t.includes('RM 99003')).length)).toBe(1);
});
