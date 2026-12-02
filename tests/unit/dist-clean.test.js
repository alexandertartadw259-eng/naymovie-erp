// O site publicado (repositório público) não pode carregar dados da planilha.
// Os textos proibidos vêm do data.json local (fora do Git), para não versionar nomes de clientes.
import { test, expect } from 'vitest';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const DATA_JSON = 'scripts/import/out/data.json';
const pronto = existsSync('dist/index.html') && existsSync(DATA_JSON);

function files(dir) {
  return readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : [p]; });
}

function proibidos() {
  const D = JSON.parse(readFileSync(DATA_JSON, 'utf8'));
  const GENERICOS = new Set(['Manutenção', 'Expedição', 'Locação', 'Compras', 'Diretoria', 'A informar', 'A INFORMAR', 'CLIENTE NOVO', 'Cliente Novo']);
  const jobs = [...new Set(D.res.map(r => r[2]).filter(j => j && j.length >= 8 && !GENERICOS.has(j)))];
  const pessoas = D.ppl.map(p => p.n).filter(n => n.length >= 5 && !/gestor/i.test(n));
  const equip = D.eq.filter(e => e.n.length >= 12).slice(0, 50).map(e => e.n);
  return [...jobs, ...pessoas, ...equip];
}

test.skipIf(!pronto)('dist/ sem dados da planilha nem data.json (rode npm run build e npm run extract)', () => {
  const all = files('dist');
  expect(all.some(f => f.endsWith('data.json'))).toBe(false);
  const P = proibidos();
  expect(P.length).toBeGreaterThan(100);
  for (const f of all) {
    const txt = readFileSync(f, 'utf8');
    const achados = P.filter(p => txt.includes(p));
    expect(achados, f).toEqual([]);
  }
});

test.skipIf(!existsSync('dist/index.html'))('dist/ sem login de teste (perfis de desenvolvimento)', () => {
  for (const f of files('dist')) {
    const txt = readFileSync(f, 'utf8');
    for (const p of ['Modo desenvolvimento', 'DEV_PROFILES', 'Admin Teste', 'devLogin(\'']) expect(txt.includes(p), f + ' contém ' + p).toBe(false);
  }
});
