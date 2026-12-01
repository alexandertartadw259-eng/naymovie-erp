// Gera o seed SQL (dados da planilha) para colar no SQL Editor do Supabase.
// Saída: scripts/import/out/seed.sql — contém dados de clientes, fica fora do Git.
// Uso: node scripts/import/make-seed.mjs [caminho/data.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const CO0 = {
  nome: 'Estúdios NMI Ltda', endereco: 'Rua Figueira de melo, n° 283, Sao Cristovao, Rio de Janeiro, RJ',
  cnpj: '06.234.708/0001-93', ie: '', cidade: 'Rio de Janeiro',
  rodape: 'Rua Figueira de melo, 283 - Sao Cristovao - CEP: 20941-001 - TEL: 21 3621-0123',
};

const q = s => (s == null || s === '') ? 'null' : `'${String(s).replace(/'/g, "''")}'`;
const d = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? `'${s}'` : 'null';
const j = o => `${q(JSON.stringify(o))}::jsonb`;
const eqId = nome => `(select id from public.equipamentos where nome = ${q(nome)})`;
const tipo = t => (!t || t === 'nan') ? 'Sem tipo' : t;

function insert(table, cols, rows, chunk = 200) {
  const out = [];
  for (let i = 0; i < rows.length; i += chunk) {
    out.push(`insert into public.${table} (${cols.join(', ')}) values\n  ${rows.slice(i, i + chunk).map(r => `(${r.join(', ')})`).join(',\n  ')};`);
  }
  return out.join('\n');
}

export function buildSeed(D) {
  const S = ['-- Seed gerado a partir da planilha. Não versionar.', 'begin;'];

  const c = CO0;
  S.push(`insert into public.empresa (id, nome, endereco, cnpj, ie, cidade, rodape) values (1, ${q(c.nome)}, ${q(c.endereco)}, ${q(c.cnpj)}, ${q(c.ie)}, ${q(c.cidade)}, ${q(c.rodape)}) on conflict (id) do nothing;`);

  // Equipamentos: nomes repetidos na planilha (acessórios com 2 patrimônios) viram um só, somando a quantidade.
  const eq = new Map();
  for (const e of D.eq) {
    const cur = eq.get(e.n);
    if (cur) { cur.q += e.q; cur.p = [cur.p, e.p].filter(Boolean).join('/'); }
    else eq.set(e.n, { n: e.n, p: e.p, t: tipo(e.t), q: e.q });
  }
  S.push(insert('equipamentos', ['nome', 'patrimonio', 'tipo', 'qtd', 'spec'],
    [...eq.values()].map(e => [q(e.n), q(e.p), q(e.t), String(e.q), j(D.spec[e.n] || {})])));

  const kitRows = [];
  for (const [nome, pecas] of Object.entries(D.kit)) {
    if (!eq.has(nome)) continue;
    pecas.forEach(([peca, qtd], i) => kitRows.push([eqId(nome), q(peca), String(qtd), String(i)]));
  }
  S.push(insert('kit_itens', ['equipamento_id', 'peca', 'qtd', 'ordem'], kitRows));
  S.push(insert('kits_sem_vinculo', ['nome', 'pecas'], Object.entries(D.unm).map(([n, p]) => [q(n), j(p)])));

  // Reservas: uma por RM + job + datas + status; cada linha da planilha vira um item.
  const grupos = new Map();
  for (const r of D.res) {
    const [s, rm, job, v, nome, qtd, ini, fim] = r;
    const k = [rm, job, ini, fim, s].join('|');
    if (!grupos.has(k)) grupos.set(k, { id: randomUUID(), s, rm, job, v, ini, fim, itens: [] });
    grupos.get(k).itens.push({ nome, qtd });
  }
  const G = [...grupos.values()];
  S.push(insert('reservas', ['id', 'rm', 'job', 'vendedor', 'carregamento', 'devolucao', 'status', 'da_planilha'],
    G.map(g => [q(g.id), q(g.rm), q(g.job || '(sem job)'), q(g.v), d(g.ini), d(g.fim), q(g.s), 'true'])));
  S.push(insert('reserva_itens', ['reserva_id', 'equipamento', 'equipamento_id', 'qtd'],
    G.flatMap(g => g.itens.map(i => [q(g.id), q(i.nome), eq.has(i.nome) ? eqId(i.nome) : 'null', String(i.qtd)]))));

  S.push(insert('indisponiveis', ['equipamento', 'qtd', 'motivo', 'local', 'desde'],
    D.ind.map(m => [q(m.eq), String(m.q || 1), q(m.motivo), q(m.local), d(m.ent) === 'null' ? 'current_date' : d(m.ent)])));
  S.push(insert('manutencoes', ['equipamento', 'qtd', 'status', 'entrada', 'ocorrido', 'rm'],
    D.mt.map(m => [q(m.eq), String(m.qty || 1), q(m.st), d(m.ent) === 'null' ? 'current_date' : d(m.ent), q(m.obs), q(m.rm)])));
  S.push(insert('eventos', ['tipo', 'equipamento', 'texto', 'autor_nome', 'em'],
    D.bo.map(b => [q('manutencao_historico'), q(b.eq),
      q(['Manutenção', b.obsE, b.obsR, b.sai ? 'saída ' + b.sai : ''].filter(Boolean).join(' · ')), q('Planilha'),
      b.ent ? `${d(b.ent)}::timestamptz` : 'now()'])));
  S.push(insert('demanda_perdida', ['equipamento', 'motivo', 'inicio'],
    D.canc.map(([nome, dt]) => [q(nome), q('Cancelamento (planilha)'), d(dt)])));

  S.push('commit;');
  return S.join('\n\n') + '\n';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const here = dirname(fileURLToPath(import.meta.url));
  const src = process.argv[2] || resolve(here, 'out/data.json');
  const sql = buildSeed(JSON.parse(readFileSync(src, 'utf8')));
  writeFileSync(resolve(here, 'out/seed.sql'), sql);
  console.log(`seed.sql gerado (${Math.round(sql.length / 1024)} KB)`);
}
