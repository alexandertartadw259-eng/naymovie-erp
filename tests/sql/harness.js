// Postgres em memória (PGlite) com stubs do Supabase + todas as migrations do projeto.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const MIG = 'supabase/migrations';

export async function newDb({ seed = null } = {}) {
  const db = new PGlite();
  await db.exec(readFileSync('tests/sql/stubs.sql', 'utf8'));
  for (const f of readdirSync(MIG).filter(f => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(`${MIG}/${f}`, 'utf8'));
  }
  if (seed) await db.exec(seed);
  return db;
}

// Executa fn como usuário autenticado (uid) ou anônimo (null), dentro de uma transação desfeita ao final.
export async function asUser(db, uid, fn) {
  return db.transaction(async tx => {
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(uid ? { sub: uid, role: 'authenticated' } : { role: 'anon' })]);
    const r = await fn(tx);
    await tx.rollback();
    return r;
  });
}

// Como asUser, mas confirma a transação (para preparar dados de cenários).
export async function commitAs(db, uid, fn) {
  return db.transaction(async tx => {
    await tx.exec('set local role authenticated');
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: 'authenticated' })]);
    return fn(tx);
  });
}

export async function mkUser(db, { setor = 'Locação', admin = false, ativo = true, login } = {}) {
  const id = randomUUID();
  await db.query('insert into auth.users(id, email) values ($1, $2)', [id, (login || id) + '@naymovie.app']);
  await db.query('insert into public.perfis(id, login, nome, setor, admin, ativo, must_change) values ($1,$2,$3,$4,$5,$6,false)',
    [id, login || id.slice(0, 8), 'Teste ' + setor, setor, admin, ativo]);
  return id;
}

// Espera que fn falhe (erro de RLS/constraint) e devolve a mensagem.
export async function fails(p) {
  try { await p; } catch (e) { return e.message; }
  throw new Error('esperava falhar, mas passou');
}
