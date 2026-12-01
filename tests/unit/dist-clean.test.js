// O site publicado (repositório público) não pode carregar dados da planilha.
import { test, expect } from 'vitest';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const PROIBIDOS = ['CASAMENTO REAL', 'Lucimar', 'GLOBO COMUNICA', 'SKYPANEL S60-C', 'VIRANDO O JOGO'];

function files(dir) {
  return readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : [p]; });
}

test('dist/ sem dados de clientes nem data.json', () => {
  expect(existsSync('dist/index.html'), 'rode npm run build antes').toBe(true);
  const all = files('dist');
  expect(all.some(f => f.endsWith('data.json'))).toBe(false);
  for (const f of all) {
    const txt = readFileSync(f, 'latin1');
    for (const p of PROIBIDOS) expect(txt.includes(p), `${p} em ${f}`).toBe(false);
  }
});
