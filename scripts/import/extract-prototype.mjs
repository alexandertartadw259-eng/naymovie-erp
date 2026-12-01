// Extrai o objeto DATA embutido no protótipo (expedicao-app.html) para um JSON local.
// O JSON gerado contém dados de clientes: fica em scripts/import/out/ (gitignored).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';

function between(s, start, end) {
  const a = s.indexOf(start);
  if (a < 0) return null;
  const b = s.indexOf(end, a + start.length);
  if (b < 0) return null;
  return s.slice(a + start.length, b);
}

export function extractData(html) {
  html = html.replace(/
/g, "
");
  const base = between(html, 'const DATA=', ';\nObject.assign(DATA,');
  const extra = between(html, 'Object.assign(DATA,', ');\nconst $=');
  if (!base || !extra) throw new Error('Não encontrei o objeto DATA no HTML do protótipo');
  return Object.assign(JSON.parse(base), JSON.parse(extra));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const src = process.argv[2] || 'referencia/expedicao-app.html';
  const out = resolve(dirname(fileURLToPath(import.meta.url)), 'out');
  const html = readFileSync(src, 'utf8').replace(/\r\n/g, '\n');
  const D = extractData(html);
  mkdirSync(out, { recursive: true });
  writeFileSync(resolve(out, 'data.json'), JSON.stringify(D));
  console.log(`data.json: ${D.eq.length} equipamentos, ${D.res.length} linhas de reserva`);
}
