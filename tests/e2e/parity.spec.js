// Garante que o motor de estoque modularizado dá exatamente o mesmo resultado do protótipo.
import { test, expect } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { st, loadCatalog, fix } from '../../app/src/state.js';
import { use } from '../../app/src/domain/stock.js';

const PERIODS = [['2026-12-01', '2026-12-01'], ['2026-12-04', '2026-12-15'], ['2027-01-04', '2027-03-09']];

test.skip(!existsSync('referencia/expedicao-app.html') || !existsSync('scripts/import/out/data.json'), 'precisa do protótipo e do data.json locais');

test('use() idêntico ao protótipo em três períodos', async ({ page }) => {
  const DATA = JSON.parse(readFileSync('scripts/import/out/data.json', 'utf8'));
  loadCatalog(DATA);
  st.S = fix({ ex: JSON.parse(JSON.stringify(DATA.ex)), mt: DATA.mt, ev: [], ts: 0 });

  await page.goto(pathToFileURL(resolve('referencia/expedicao-app.html')).href);
  await page.waitForFunction(() => typeof use === 'function' && typeof EQ !== 'undefined');

  for (const [a, b] of PERIODS) {
    const proto = await page.evaluate(([a, b]) => EQ.map(e => { const u = use(e.n, a, b); return [e.n, u.free, u.h, u.sf, u.man, u.ind]; }), [a, b]);
    const mine = st.EQ.map(e => { const u = use(e.n, a, b); return [e.n, u.free, u.h, u.sf, u.man, u.ind]; });
    expect(mine).toEqual(proto);
  }
});
