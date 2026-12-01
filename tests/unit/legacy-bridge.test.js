// Todo nome declarado no topo de legacy/app.js precisa estar na ponte com window (onclick inline).
// Se falhar: rode `node scripts/legacy-names.mjs` para regenerar a lista.
import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { topLevelNames, bridgeList } from '../../scripts/legacy-names.mjs';

const SRC = readFileSync('app/src/legacy/app.js', 'utf8');

test('a ponte cobre todas as declarações de topo', () => {
  const nomes = topLevelNames(SRC);
  expect(nomes.length).toBeGreaterThan(300);
  const ponte = new Set(bridgeList(SRC));
  expect(nomes.filter(n => !ponte.has(n))).toEqual([]);
});

test('nomes declarados sem valor (ex.: let pt;) também são ligados', () => {
  expect(SRC).not.toMatch(/__t==='undefined'/);
});
