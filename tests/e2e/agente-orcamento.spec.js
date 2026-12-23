import { test, expect } from '@playwright/test';
import { openAs, go, toast } from './helpers.js';

// Agente que confere orçamentos (spec docs/superpowers/specs/2026-12-23-agente-orcamentos-design.md).
// Sem servidor não há IA: vale o texto-modelo das regras — o fluxo é o mesmo.
const A = '2027-05-10', B = '2027-05-12';
const card = page => page.locator('.anc');

// um equipamento com falta (pede 2 a mais que o livre) e um parecido com livre para cobrir
const montar = page => page.evaluate(([a, b]) => {
  const f = n => use(n, a, b).free;
  for (const e of EQ) {
    if (f(e.n) < 1) continue;
    const sn = parecidos(e.n, EQ).find(n => f(n) >= 2 && bemParecido(e.n, n)), s = sn && EQ.find(x => x.n == sn);
    if (!s) continue;
    const o = { id: 'orc-agente', num: 4242, rev: 'A', cli: 'Cliente Exemplo', job: 'Job Exemplo', ini: a, fim: b, items: [{ q: f(e.n) + 2, d: e.n }], acc: false, ts: Date.now() };
    S.orc.unshift(o); save();
    return { eq: e.n, sub: s.n, livre: f(e.n) };
  }
  return null;
}, [A, B]);
const troca = async (page, u) => { await page.evaluate(() => logout()); await page.locator(`#lg button[data-u="${u}"]`).click(); await expect(page.locator('#lg')).toBeHidden(); };
const msgs = (page, ch) => page.evaluate(c => M.filter(m => m.ch == c).map(m => m.t), ch);

test('equipe envia, Gestão aprova (preço fica com ela), equipe recebe e aplica o ajuste', async ({ page }) => {
  const erros = await openAs(page, 'locacao');
  const x = await montar(page);
  expect(x).not.toBeNull();
  await page.evaluate(() => orcOpen('orc-agente'));
  await card(page).getByRole('button', { name: 'Enviar para análise' }).click();
  await page.fill('#anrec', 'cliente pediu desconto');
  await page.locator('#dlg').getByRole('button', { name: 'Enviar para análise' }).click();
  await expect(card(page)).toContainText('Em análise');
  await expect(toast(page)).toContainText('A Gestão foi avisada');
  expect((await msgs(page, 'Gestão')).some(t => t.includes('RM 004242/A') && t.includes('enviado para análise'))).toBe(true);

  // Gestão: fila, parecer e aprovação
  await troca(page, 'gestao');
  await go(page, 'orc');
  await expect(page.locator('.anfila')).toContainText('Esperando você');
  await page.locator('.anfila .row', { hasText: 'RM 004242/A' }).click();
  await expect(card(page)).toContainText('Parecer do agente');
  await expect(card(page).locator('.anl', { hasText: x.eq + ': faltam 2' })).toContainText('Falta');
  await expect(card(page).locator('.anl', { hasText: 'Preço ou desconto' })).toBeVisible();
  await expect(page.locator('#antx')).toHaveValue(/\[SUA DECISÃO\]/);
  await card(page).getByRole('button', { name: 'Aprovar e devolver' }).click();
  await expect(toast(page)).toContainText('Troque [SUA DECISÃO]');
  const txt = (await page.locator('#antx').inputValue()).replace('[SUA DECISÃO]', 'liberado 5%');
  await page.fill('#antx', txt); await page.locator('#antx').dispatchEvent('change');
  await card(page).getByRole('button', { name: 'Aprovar e devolver' }).click();
  await expect(toast(page)).toContainText('Orientação aprovada');
  expect((await msgs(page, 'Locação')).some(t => t.includes('Orientação da Gestão · RM 004242/A') && t.includes('liberado 5%'))).toBe(true);

  // equipe: recebe e aplica a troca sugerida
  await troca(page, 'locacao');
  await page.evaluate(() => orcOpen('orc-agente'));
  await expect(card(page)).toContainText('Orientação recebida');
  await expect(card(page).locator('.antxt')).toContainText('liberado 5%');
  await expect(card(page).locator('.anajl')).toContainText(`Trocar 2× ${x.eq} por 2× ${x.sub}`);
  await card(page).getByRole('button', { name: 'Aplicar ajustes no orçamento' }).click();
  await expect(toast(page)).toContainText('Ajuste aplicado');
  expect(await page.evaluate(() => S.orc.find(o => o.id == 'orc-agente').items)).toEqual([{ q: x.livre, d: x.eq }, { d: x.sub, q: 2 }].filter(i => i.q > 0));
  await expect(card(page).getByRole('button', { name: 'Aplicar ajustes no orçamento' })).toHaveCount(0);
  expect(erros).toEqual([]);
});

test('orçamento sem equipamentos não vai para análise; Pedir nova análise refaz o parecer', async ({ page }) => {
  const erros = await openAs(page, 'gestao');
  await page.evaluate(([a, b]) => { S.orc.unshift({ id: 'orc-vazio', num: 4243, rev: 'A', cli: 'C', job: 'J', ini: a, fim: b, items: [{ q: 1, d: '' }], acc: false, ts: Date.now() }); save(); orcOpen('orc-vazio'); }, [A, B]);
  await card(page).getByRole('button', { name: 'Enviar para análise' }).click();
  await expect(toast(page)).toContainText('Coloque os equipamentos');
  await page.evaluate(() => { const o = S.orc.find(x => x.id == 'orc-vazio'); o.items = [{ q: 1, d: 'Coisa que não existe' }]; save(); render(); });
  await card(page).getByRole('button', { name: 'Enviar para análise' }).click();
  await page.locator('#dlg').getByRole('button', { name: 'Enviar para análise' }).click();
  await expect(card(page)).toContainText('fora do cadastro');
  await page.evaluate(() => { const o = S.orc.find(x => x.id == 'orc-vazio'); o.items = [{ q: 1, d: EQ[0].n }]; save(); });
  await card(page).getByRole('button', { name: 'Pedir nova análise' }).click();
  await expect(card(page)).not.toContainText('fora do cadastro');
  expect(erros).toEqual([]);
});
