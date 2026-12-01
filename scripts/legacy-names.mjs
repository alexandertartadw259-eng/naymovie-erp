// Mantém a lista de nomes da ponte window<->módulo em app/src/legacy/app.js.
// Uso: node scripts/legacy-names.mjs   (reescreve a linha `const __N=[...]`)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAst } from 'rolldown/parseAst';

const FILE = 'app/src/legacy/app.js';
const LIST_RE = /const __N=(\[[^\]]*\]);/;

function patternNames(p, out) {
  if (!p) return;
  if (p.type === 'Identifier') out.push(p.name);
  else if (p.type === 'ObjectPattern') p.properties.forEach(x => patternNames(x.value || x.argument, out));
  else if (p.type === 'ArrayPattern') p.elements.forEach(x => patternNames(x, out));
  else if (p.type === 'AssignmentPattern') patternNames(p.left, out);
  else if (p.type === 'RestElement') patternNames(p.argument, out);
}

export function topLevelNames(src) {
  const out = [];
  for (const n of parseAst(src, { sourceType: 'module' }).body) {
    if (n.type === 'FunctionDeclaration' && n.id) out.push(n.id.name);
    else if (n.type === 'VariableDeclaration') n.declarations.forEach(d => patternNames(d.id, out));
    else if (n.type === 'ImportDeclaration') n.specifiers.forEach(s => out.push(s.local.name));
  }
  return [...new Set(out)];
}

export function bridgeList(src) {
  const m = LIST_RE.exec(src);
  return m ? JSON.parse(m[1]) : [];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const src = readFileSync(FILE, 'utf8');
  const names = topLevelNames(src);
  if (!LIST_RE.test(src)) throw new Error('lista __N não encontrada em ' + FILE);
  writeFileSync(FILE, src.replace(LIST_RE, () => `const __N=${JSON.stringify(names)};`));
  console.log(`ponte atualizada: ${names.length} nomes`);
}
