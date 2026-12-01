// Todo botão/campo gerado pelas telas chama funções que precisam existir em window.
import { test, expect } from '@playwright/test';
import { openAs } from './helpers.js';

const VIEWS = ['dash', 'cal', 'av', 'orc', 'res', 'exp', 'eq', 'mt', 'bo', 'ind', 'po', 'rep', 'chat', 'adm'];

test('handlers inline de todas as telas existem e nenhuma tela dá erro', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  const faltando = new Set();
  for (const v of VIEWS) {
    const miss = await page.evaluate(v => {
      go(v);
      const KW = new Set(['if', 'for', 'while', 'function', 'return', 'typeof', 'switch', 'catch']);
      const out = [];
      document.querySelectorAll('[onclick],[onchange],[oninput],[onkeydown]').forEach(el => {
        for (const a of ['onclick', 'onchange', 'oninput', 'onkeydown']) {
          const code = el.getAttribute(a);
          if (!code) continue;
          for (const m of code.matchAll(/(?<![\w$.'"])([A-Za-z_$][\w$]*)\s*\(/g)) {
            if (!KW.has(m[1]) && typeof window[m[1]] !== 'function') out.push(v + ':' + m[1]);
          }
          for (const m of code.matchAll(/(?<![\w$.'"])([A-Za-z_$][\w$]*)\s*(?:=(?!=)|\.|\[)/g)) {
            if (!['this', 'event', 'document'].includes(m[1]) && !(m[1] in window)) out.push(v + ':' + m[1]);
          }
        }
      });
      return out;
    }, v);
    miss.forEach(m => faltando.add(m));
  }
  expect([...faltando]).toEqual([]);
  expect(errors).toEqual([]);
});
