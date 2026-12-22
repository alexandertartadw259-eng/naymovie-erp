import { test, expect } from '@playwright/test';
import { openAs, go } from './helpers.js';

// Pedidos de 2026-12-22: a mensagem do sistema aparece por cima de uma janela aberta (sem ficar embaçada)
// e a barra de selecionados da Disponibilidade fica em contraste com a tela.
// Com uma janela aberta o resto da página fica inativo e elementFromPoint pula a mensagem mesmo na frente;
// por isso a prova é: a mensagem está na camada do topo (popover aberto) e foi posta lá DEPOIS da janela abrir.
const naFrente = page => page.evaluate(() => { const t = document.querySelector('#toast');
  return t.matches(':popover-open') && getComputedStyle(t).opacity == '1' && (window.__ultimo || []).at(-1) === 'toast'; });
const espiar = page => page.evaluate(() => { window.__ultimo = [];
  const sp = HTMLElement.prototype.showPopover, sm = HTMLDialogElement.prototype.showModal;
  HTMLElement.prototype.showPopover = function () { window.__ultimo.push(this.id || 'pop'); return sp.call(this); };
  HTMLDialogElement.prototype.showModal = function () { window.__ultimo.push('janela'); return sm.call(this); }; });

test('mensagem do sistema fica na frente da janela aberta, antes ou depois de abrir', async ({ page }) => {
  const erros = await openAs(page, 'admin');
  await espiar(page);
  await page.evaluate(() => dlg('<h2>Janela de teste</h2><p>conteúdo</p><div class="act"><button class="btn" onclick="close_()">Fechar</button></div>'));
  await page.evaluate(() => say('Salvo com janela aberta'));
  await expect(page.locator('#toast')).toHaveText('Salvo com janela aberta');
  await expect.poll(() => naFrente(page)).toBe(true);
  await page.evaluate(() => close_());
  // mensagem já na tela e uma janela abre depois: a mensagem continua na frente
  await page.evaluate(() => { say('Antes da janela'); dlg('<h2>Outra janela</h2><div class="act"><button class="btn" onclick="close_()">Fechar</button></div>'); });
  await expect.poll(() => naFrente(page)).toBe(true);
  await page.screenshot({ path: 'C:/Users/AlexCE/AppData/Local/Temp/claude/s/519324463960/scratchpad/toast-depois.png' });
  expect(erros).toEqual([]);
});

test('barra de selecionados da Disponibilidade em contraste com a tela', async ({ page }) => {
  const erros = await openAs(page, 'locacao');
  await go(page, 'av');
  await page.evaluate(() => { avMarca(EQ.findIndex(e => e.n == 'SKYPANEL S60-C'), 2, true); avBarra(); });
  const bar = page.locator('#avbar');
  await expect(bar).toBeVisible();
  const lum = await page.evaluate(() => { const L = c => { const [r, g, b] = c.match(/[\d.]+/g).map(Number); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
    return [L(getComputedStyle(document.querySelector('#avbar')).backgroundColor), L(getComputedStyle(document.querySelector('main') || document.body).backgroundColor || 'rgb(246,246,247)'), L(getComputedStyle(document.querySelector('.card') || document.body).backgroundColor)]; });
  expect(lum[0]).toBeLessThan(0.3);   // barra escura sobre a tela clara
  expect(lum[2]).toBeGreaterThan(0.8);
  await page.screenshot({ path: 'C:/Users/AlexCE/AppData/Local/Temp/claude/s/519324463960/scratchpad/avbar-depois.png' });
  expect(erros).toEqual([]);
});
