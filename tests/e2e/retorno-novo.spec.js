import { test, expect } from '@playwright/test';
import { openAs, toast, confirmaExclusao } from './helpers.js';

// Conferência de retorno nova (pedido de 2026-12-22):
// - kit: o equipamento só fica Confirmado com todos os acessórios decididos (separação, saída e retorno);
// - quantidade de volta à da RM desliga o alerta (vira Confirmado);
// - no retorno: sem Cancelado, sem Alterar quantidade, sem Observações, sem "Não encontrei";
//   entram Devolução parcial e Registrar B.O.;
// - antes do prazo registra um item por vez; na data (ou depois) confere tudo e Finaliza sem pendência.

const btn = (page, name) => page.locator('#v button', { hasText: name }).first();
const fase = page => page.evaluate(() => EX(cx).phase);
const principal = page => page.locator('#v .li:not(.sub)').first();
const abrirAcc = page => page.locator('#v .acb').first().click();
const fecharAcc = page => page.locator('#dlg .accp button', { hasText: 'Fechar' }).click();
const kitN = page => page.evaluate(() => { const t = EX(cx).items[0]; return kitOf(t.eq, t).length; });

async function novaExpedicao(page) {
  const errors = await openAs(page, 'admin');
  await page.evaluate(() => {
    resDlg();
    Object.assign(RN, { rm: '99021', job: 'Job Retorno', c: '2027-04-10', d: '2027-04-12', s: 'RESERVADO', l: [{ eq: 'SKYPANEL S60-C', q: 2, o: 'PRÓPRIO', fn: '' }] });
    resSave();
    go('exp');
  });
  await page.getByRole('button', { name: 'Nova expedição' }).click();
  await page.locator('#exdl .row', { hasText: 'Job Retorno' }).click();
  await expect(page.locator('#v h1')).toHaveText('RM 99021');
  await btn(page, 'Mostrar itens').click();
  return errors;
}

async function ateRetorno(page) {
  const errors = await novaExpedicao(page);
  await btn(page, 'Confirmar todos os pendentes').click();
  await btn(page, 'Confirmar todos os pendentes').click();
  await btn(page, 'Confirmar saída').click();
  await page.locator('#pn').fill('Motorista Teste');
  await page.locator('#pd').fill('RG 123');
  await page.locator('#dlg button', { hasText: 'Confirmar' }).click();
  await btn(page, 'Iniciar retorno').click();
  await page.locator('#pn').fill('Produtor Teste');
  await page.locator('#pd').fill('RG 456');
  await page.locator('#dlg button', { hasText: 'Confirmar' }).click();
  expect(await fase(page)).toBe('CONFERINDO_RETORNO');
  return errors;
}

// confirma cada acessório pelo pop-up, um a um
async function confirmarKit(page) {
  await abrirAcc(page);
  const n = await kitN(page);
  for (let j = 0; j < n; j++) {
    const row = page.locator('#dlg .accl .li.sub').nth(j);
    if (await row.evaluate(e => e.classList.contains('conf') || e.classList.contains('qtd'))) continue;
    await row.locator('.b-conf').click();
  }
  await fecharAcc(page);
}

async function registrarItem(page) {
  await btn(page, 'Registrar devolução deste item').click();
  await page.locator('#rt').fill('Produtor Teste');
  await page.locator('#rr2').fill('Estoque');
  await page.locator('#dlg button', { hasText: 'Registrar' }).click();
}

test('kit: o equipamento só fica Confirmado com todos os acessórios decididos (separação)', async ({ page }) => {
  const errors = await novaExpedicao(page);
  const n = await kitN(page);
  expect(n).toBeGreaterThan(1);
  await expect(principal(page).locator('.b-conf')).toHaveAttribute('aria-disabled', 'true');
  await principal(page).locator('.b-conf').click({ force: true });   // bloqueado só no aspecto: o toque mostra o motivo
  await expect(toast(page)).toContainText(`Confira os acessórios antes de confirmar (0 de ${n})`);
  expect(await page.evaluate(() => getL(EX(cx).items[0], 'm', 'p'))).toBeNull();

  await confirmarKit(page);
  await expect(principal(page).locator('.b-conf')).not.toHaveAttribute('aria-disabled', 'true');
  await principal(page).locator('.b-conf').click();
  expect(await page.evaluate(() => getL(EX(cx).items[0], 'm', 'p').st)).toBe('conf');
  expect(errors).toEqual([]);
});

test('quantidade de volta à da RM desliga o alerta e vira Confirmado', async ({ page }) => {
  const errors = await novaExpedicao(page);
  const qtd = async (row, q) => {
    await row.locator('.b-qtd').first().click();
    await page.locator('#lq').fill(String(q));
    await page.locator('#dlg button', { hasText: 'Salvar' }).click();
    if (await page.locator('#dlg #exq').isVisible().catch(() => false)) await confirmaExclusao(page, {});   // diminuir é exclusão (2026-12-23)
  };
  // acessório
  await abrirAcc(page);
  const a0 = () => page.locator('#dlg .accl .li.sub').first();
  const q0 = await page.evaluate(() => accQ(EX(cx), EX(cx).items[0], '0'));
  await qtd(a0(), q0 - 1);
  await expect(a0()).toHaveClass(/\bqtd\b/);
  await qtd(a0(), q0);
  await expect(a0()).toHaveClass(/\bconf\b/);
  expect(await page.evaluate(() => getL(EX(cx).items[0], '0', 'p').st)).toBe('conf');
  await fecharAcc(page);
  // equipamento com o kit ainda sem decisão: de volta à da RM, fica só pendente (sem alerta)
  await qtd(principal(page), 1);
  await expect(principal(page)).toHaveClass(/\bqtd\b/);
  await qtd(principal(page), 2);
  await expect(principal(page)).not.toHaveClass(/\bqtd\b/);
  expect(await page.evaluate(() => [EX(cx).items[0].qty, getL(EX(cx).items[0], 'm', 'p')])).toEqual([2, null]);
  // na saída, com o kit conferido: de volta à da RM, vira Confirmado
  await btn(page, 'Confirmar todos os pendentes').click();
  expect(await fase(page)).toBe('CONFERINDO_SAIDA');
  await confirmarKit(page);
  await qtd(principal(page), 1);
  await expect(principal(page)).toHaveClass(/\bqtd\b/);
  await qtd(principal(page), 2);
  await expect(principal(page)).toHaveClass(/\bconf\b/);
  expect(await page.evaluate(() => [EX(cx).items[0].qty, getL(EX(cx).items[0], 'm', 's').st])).toEqual([2, 'conf']);
  expect(errors).toEqual([]);
});

test('retorno: sem Cancelado, Alterar quantidade, Observações e Não encontrei; com Devolução parcial e B.O.', async ({ page }) => {
  const errors = await ateRetorno(page);
  const p = principal(page);
  await expect(p.locator('.b-conf')).toBeVisible();
  await expect(p.locator('.b-parc')).toBeVisible();
  await expect(p.locator('.b-bo')).toBeVisible();
  await expect(p.locator('.b-qtd, .b-canc, .b-obs')).toHaveCount(0);
  // trava do kit também no retorno
  await expect(p.locator('.b-conf')).toHaveAttribute('aria-disabled', 'true');
  await abrirAcc(page);
  const a0 = page.locator('#dlg .accl .li.sub').first();
  await expect(a0.locator('.b-parc')).toBeVisible();
  await expect(a0.locator('.b-bo')).toBeVisible();
  await expect(a0.locator('.b-qtd, .b-canc, .b-obs')).toHaveCount(0);
  await expect(page.locator('#dlg button', { hasText: 'Não encontrei' })).toHaveCount(0);
  await fecharAcc(page);
  // quantidade não muda no retorno, nem chamando direto
  await page.evaluate(() => lnQtd(EX(cx).items[0].id, 'm'));
  await expect(toast(page)).toContainText('No retorno a quantidade não muda');
  expect(errors).toEqual([]);
});

test('antes do prazo: devolução parcial com o cliente, registro por item e Finalizar só sem pendência', async ({ page }) => {
  const errors = await ateRetorno(page);
  const tid = await page.evaluate(() => EX(cx).items[0].id);
  // nada registrado: Finalizar bloqueado
  await btn(page, 'Finalizar retorno').click();
  await expect(toast(page)).toContainText('Faltam 1 item(ns) para conferir');
  expect(await fase(page)).toBe('CONFERINDO_RETORNO');

  // voltou 1 de 2; o outro ainda está com o cliente
  await confirmarKit(page);
  await principal(page).locator('.b-parc').click();
  await expect(page.locator('#dlg h2')).toHaveText('Devolução parcial');
  await page.locator('#pv').fill('1');
  await page.locator('#dlg button', { hasText: 'Ainda está com o cliente' }).click();
  await page.locator('#dlg button', { hasText: 'Salvar' }).click();
  await expect(principal(page)).toContainText('Voltou 1 de 2 · 1 ainda com o cliente');
  // conferido, mas não registrado: antes do prazo o Finalizar pede o registro
  await btn(page, 'Finalizar retorno').click();
  await expect(toast(page)).toContainText('com o cliente');

  await registrarItem(page);
  const r = await page.evaluate(tid => { const x = EX(cx), t = x.items.find(i => i.id == tid); return { rets: x.rets.length, rv: t.rv, ret: t.ret, m: getL(t, 'm', 'r'), lin: x.rets[0].lines.find(l => l.idx == 'm') }; }, tid);
  expect(r.rets).toBe(1);
  expect(r.rv).toEqual({ m: 1 });
  expect(r.ret).toBe(1);                                    // o que voltou já conta no estoque
  expect(r.m).toBeNull();                                   // o resto volta a esperar na aba Retorno
  expect(r.lin).toMatchObject({ exp: 2, got: 1, miss: 0, cli: 1 });
  await expect(page.locator('#v .abas button.on')).toContainText('Retorno');
  await expect(principal(page)).toContainText('1×');
  await expect(principal(page)).toContainText('com o cliente');
  expect(await page.evaluate(() => S.bo.filter(b => b.exid == EX(cx).id).length)).toBe(0);

  // o que faltava voltou: confirma, registra e finaliza
  await principal(page).locator('.b-conf').click();
  await registrarItem(page);
  expect(await page.evaluate(() => abaDe(EX(cx), EX(cx).items[0]))).toBe('dev');
  await btn(page, 'Finalizar retorno').click();
  await page.locator('#dlg button', { hasText: 'Encerrar RM' }).click();
  expect(await fase(page)).toBe('ENCERRADA');
  expect(errors).toEqual([]);
});

test('devolução parcial "não vai voltar" no acessório abre ocorrência e alerta de procura', async ({ page }) => {
  const errors = await ateRetorno(page);
  await abrirAcc(page);
  const a0 = page.locator('#dlg .accl .li.sub').first();
  const q = await page.evaluate(() => accQ(EX(cx), EX(cx).items[0], '0'));
  await a0.locator('.b-parc').click();
  await page.locator('#pv').fill(String(q - 1));
  await page.locator('#dlg button', { hasText: 'Não vai voltar (faltou)' }).click();
  await page.locator('#dlg button', { hasText: 'Salvar' }).click();
  await expect(page.locator('#dlg .accl .li.sub').first()).toContainText(`Voltou ${q - 1} de ${q} · 1 faltou (ocorrência)`);
  await fecharAcc(page);
  await confirmarKit(page);
  await principal(page).locator('.b-conf').click();
  await registrarItem(page);
  const o = await page.evaluate(() => ({ bo: S.bo.filter(b => b.exid == EX(cx).id).map(b => b.desc), fk: S.fk.filter(f => f.rm == '99021' && f.open).length }));
  expect(o.bo.join(' ')).toContain('Acessório faltando');
  expect(o.fk).toBe(1);
  expect(errors).toEqual([]);
});

test('Registrar B.O.: dois passos, entra em triagem e avisa Manutenção e Gestão; a linha continua para decidir', async ({ page }) => {
  const errors = await ateRetorno(page);
  await principal(page).locator('.b-bo').click();
  await expect(page.locator('#dlg h2')).toHaveText('Registrar B.O.');
  await page.locator('#boq').fill('1');
  await page.locator('#dlg button', { hasText: 'Avaria' }).click();
  await page.locator('#bod').fill('lente trincada');
  await page.locator('#dlg button', { hasText: /^Registrar$/ }).click();
  await expect(page.locator('#dlg')).toContainText('1× SKYPANEL S60-C · Avaria · lente trincada');
  await page.locator('#dlg button', { hasText: 'Voltar e corrigir' }).click();
  await expect(page.locator('#bod')).toHaveValue('lente trincada');
  await page.locator('#dlg button', { hasText: /^Registrar$/ }).click();
  await page.locator('#dlg button', { hasText: 'Confirmar e avisar' }).click();
  const r = await page.evaluate(() => {
    const x = EX(cx), b = S.bo.find(b => b.exid == x.id);
    return { fase: b && faseBO(b, S), desc: b && b.desc, avisos: M.filter(m => m.by == 'Sistema' && m.t.includes('B.O. na devolução')).map(m => m.ch).sort(), linha: getL(x.items[0], 'm', 'r') };
  });
  expect(r.fase).toBe('Em triagem');
  expect(r.desc).toContain('Avaria');
  expect(r.desc).toContain('lente trincada');
  expect(r.avisos).toEqual(['Gestão', 'Manutenção']);
  expect(r.linha).toBeNull();
  await expect(principal(page)).toContainText('B.O. registrado');
  expect(errors).toEqual([]);
});

test('na data: sem registro por item; Finalizar só com tudo conferido', async ({ page }) => {
  const errors = await ateRetorno(page);
  await page.evaluate(() => { EX(cx).rp = '2026-01-01'; render(); });
  await confirmarKit(page);
  await expect(page.locator('#v button', { hasText: 'Registrar devolução deste item' })).toHaveCount(0);
  await btn(page, 'Finalizar retorno').click();
  await expect(toast(page)).toContainText('Faltam 1 item(ns) para conferir');
  await principal(page).locator('.b-conf').click();
  // conferido na data: o item já aparece em Devolvido
  expect(await page.evaluate(() => abaDe(EX(cx), EX(cx).items[0]))).toBe('dev');
  await btn(page, 'Finalizar retorno').click();
  await expect(page.locator('#dlg button', { hasText: 'Encerrar com pendências' })).toHaveCount(0);
  await page.locator('#dlg button', { hasText: 'Encerrar RM' }).click();
  expect(await fase(page)).toBe('ENCERRADA');
  expect(await page.evaluate(() => EX(cx).rets.length)).toBe(1);
  expect(errors).toEqual([]);
});
