import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { extractData } from '../../scripts/import/extract-prototype.mjs';

test('extrai DATA completo do protótipo', () => {
  const D = extractData(readFileSync('referencia/expedicao-app.html', 'utf8'));
  expect(D.eq).toHaveLength(728);
  expect(D.res).toHaveLength(1062);
  expect(D.bo).toHaveLength(45);
  expect(Object.keys(D.kit)).toHaveLength(72);
  expect(Object.keys(D.unm)).toHaveLength(44);
  expect(D.canc).toHaveLength(133);
  expect(D.ppl).toHaveLength(17);
});

test('falha com mensagem clara se o HTML não tiver DATA', () => {
  expect(() => extractData('<html></html>')).toThrow(/DATA/);
});
