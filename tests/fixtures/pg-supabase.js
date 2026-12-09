// Cliente no formato do supabase-js que fala com o PGlite (migrations reais), como um usuário logado.
// Segue o PostgREST no que importa para achar defeitos de servidor:
// - RLS e gatilhos valem (role authenticated + request.jwt.claims);
// - .select() depois de insert/update vira RETURNING (a linha devolvida precisa passar na RLS de leitura);
// - insert só lista as colunas enviadas (as outras ficam com o default);
// - datas voltam como o PostgREST manda (to_jsonb: '2026-12-08T15:38:38.123456+00:00').
// Tempo real não acontece (um navegador só). Storage guarda na memória.

const ident = c => '"' + String(c).replace(/"/g, '""') + '"';

export function criarPgCliente(db, usuario) {
  const log = [];
  const uidAgora = typeof usuario === 'function' ? usuario : () => usuario;

  async function comoUsuario(fn) {
    try {
      return await db.transaction(async tx => {
        await tx.exec('set local role authenticated');
        await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uidAgora(), role: 'authenticated' })]);
        return fn(tx);
      });
    } catch (e) {
      return { erro: { code: e.code || '', message: e.message, details: e.detail || null, hint: e.hint || null } };
    }
  }

  function from(tabela) {
    const st = { op: 'select', cols: '*', filtros: [], ordem: [], lim: null, de: 0, retorna: false, dados: null, conflito: null };
    const where = (p, pre = '') => {
      if (!st.filtros.length) return '';
      return ' where ' + st.filtros.map(([t, c, v]) => {
        if (t === 'in') { p.push(JSON.stringify(v.map(String))); return `${pre}${ident(c)}::text in (select jsonb_array_elements_text($${p.length}::jsonb))`; }
        if (t === 'is') return `${pre}${ident(c)} is ${v === null ? 'null' : v ? 'true' : 'false'}`;
        p.push(v === null ? null : String(v));
        return `${pre}${ident(c)} ${t === 'eq' ? '=' : '<>'} $${p.length}`;
      }).join(' and ');
    };
    const tab = 'public.' + ident(tabela);
    const retorno = () => (st.retorna ? ' returning to_jsonb(' + tab + '.*) as j' : '');

    async function exec() {
      const p = [];
      let sql;
      if (st.op === 'select') {
        sql = `select to_jsonb(x) as j from (select * from ${tab}${where(p)}` +
          (st.ordem.length ? ' order by ' + st.ordem.map(([c, a]) => ident(c) + (a ? ' asc' : ' desc')).join(', ') : '') +
          (st.lim != null ? ` limit ${st.lim}` : '') + (st.de ? ` offset ${st.de}` : '') + ') x';
      } else if (st.op === 'insert') {
        const linhas = [].concat(st.dados);
        const cols = [...new Set(linhas.flatMap(Object.keys))];
        p.push(JSON.stringify(linhas));
        sql = `insert into ${tab} (${cols.map(ident).join(', ')}) select ${cols.map(c => 'r.' + ident(c)).join(', ')} from jsonb_populate_recordset(null::${tab}, $1::jsonb) r` +
          (st.conflito ? ` on conflict (${st.conflito.split(',').map(c => ident(c.trim())).join(', ')}) do nothing` : '') + retorno();
      } else if (st.op === 'update') {
        const cols = Object.keys(st.dados);
        p.push(JSON.stringify(st.dados));
        const w = where(p, tab + '.');
        sql = `update ${tab} set ${cols.map(c => ident(c) + ' = r.' + ident(c)).join(', ')} from jsonb_populate_record(null::${tab}, $1::jsonb) r${w}${retorno()}`;
      } else {
        sql = `delete from ${tab}${where(p)}${retorno()}`;
      }
      const r = await comoUsuario(tx => tx.query(sql, p));
      log.push({ tabela, op: st.op, dados: st.dados, filtros: st.filtros, erro: r.erro ? r.erro.message : null });
      if (r.erro) return { data: null, error: r.erro };
      const rows = r.rows.map(x => x.j);
      if (st.op !== 'select' && !st.retorna) return { data: null, error: null };
      const cols = st.cols === '*' ? null : st.cols.split(',').map(s => s.trim());
      return { data: cols ? rows.map(x => Object.fromEntries(cols.map(c => [c, x[c]]))) : rows, error: null };
    }

    const b = {
      select(cols = '*') { st.cols = cols; if (st.op !== 'select') st.retorna = true; return b; },
      insert(d) { st.op = 'insert'; st.dados = d; return b; },
      // só o que o app usa: upsert com ignoreDuplicates (ON CONFLICT DO NOTHING)
      upsert(d, o = {}) { if (!o.ignoreDuplicates) throw new Error('upsert sem ignoreDuplicates não suportado no teste'); st.op = 'insert'; st.dados = d; st.conflito = o.onConflict || 'id'; return b; },
      update(d) { st.op = 'update'; st.dados = d; return b; },
      delete() { st.op = 'delete'; return b; },
      eq(c, v) { st.filtros.push(['eq', c, v]); return b; },
      neq(c, v) { st.filtros.push(['neq', c, v]); return b; },
      in(c, v) { st.filtros.push(['in', c, v]); return b; },
      is(c, v) { st.filtros.push(['is', c, v]); return b; },
      order(c, o = {}) { st.ordem.push([c, o.ascending !== false]); return b; },
      range(a, z) { st.de = a; st.lim = z - a + 1; return b; },
      limit(n) { st.lim = n; return b; },
      then(ok, ko) { return exec().then(ok, ko); },
    };
    return b;
  }

  async function rpc(nome, args = {}) {
    const info = await db.query(`select p.proargnames as nomes, array(select format_type(t, null) from unnest(p.proargtypes) t) as tipos, p.proretset as conj,
        format_type(p.prorettype, null) as ret from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1`, [nome]);
    if (!info.rows.length) return { data: null, error: { code: 'PGRST202', message: 'função não existe: ' + nome } };
    const { nomes, tipos, conj, ret } = info.rows[0];
    const p = [], partes = [];
    (nomes || []).slice(0, tipos.length).forEach((n, i) => {
      if (!(n in args)) return;
      const v = args[n];
      p.push(v === null ? null : tipos[i].startsWith('json') ? JSON.stringify(v) : String(v));
      partes.push(`${ident(n)} => $${p.length}::${tipos[i]}`);
    });
    const chamada = `public.${ident(nome)}(${partes.join(', ')})`;
    const sql = conj || ret === 'record' ? `select to_jsonb(x) as j from ${chamada} x` : `select to_jsonb(${chamada}) as j`;
    const r = await comoUsuario(tx => tx.query(sql, p));
    log.push({ rpc: nome, args, erro: r.erro ? r.erro.message : null });
    if (r.erro) return { data: null, error: r.erro };
    return { data: conj ? r.rows.map(x => x.j) : r.rows[0]?.j ?? null, error: null };
  }

  const canal = { on() { return canal; }, subscribe(cb) { if (cb) cb('SUBSCRIBED'); return canal; }, send() {}, track() {}, untrack() {}, presenceState() { return {}; } };
  // Storage: confere tamanho e tipo do bucket e a RLS de storage.objects; guarda os bytes na memória.
  const arquivos = new Map();
  const url = (b, c) => (globalThis.URL?.createObjectURL && arquivos.has(b + '/' + c) ? URL.createObjectURL(arquivos.get(b + '/' + c)) : 'https://x/' + c);
  const storage = {
    from(bucket) {
      return {
        async upload(caminho, blob, o = {}) {
          const k = (await db.query('select file_size_limit, allowed_mime_types from storage.buckets where id = $1', [bucket])).rows[0];
          const tipo = o.contentType || blob.type || 'application/octet-stream';
          if (k && k.file_size_limit && blob.size > k.file_size_limit) return { data: null, error: { statusCode: '413', message: 'The object exceeded the maximum allowed size' } };
          if (k && k.allowed_mime_types && !k.allowed_mime_types.includes(tipo)) return { data: null, error: { statusCode: '415', message: 'mime type ' + tipo + ' is not supported' } };
          const r = await comoUsuario(tx => tx.query('insert into storage.objects(bucket_id, name) values ($1, $2)', [bucket, caminho]));
          log.push({ storage: bucket, caminho, erro: r.erro ? r.erro.message : null });
          if (r.erro) return { data: null, error: { statusCode: '403', message: 'new row violates row-level security policy' } };
          arquivos.set(bucket + '/' + caminho, blob);
          return { data: { path: caminho }, error: null };
        },
        async download(caminho) { const b = arquivos.get(bucket + '/' + caminho); return b ? { data: b, error: null } : { data: null, error: { statusCode: '404', message: 'Object not found' } }; },
        createSignedUrls: async c => ({ data: c.map(path => ({ path, signedUrl: url(bucket, path) })), error: null }),
        createSignedUrl: async c => ({ data: { signedUrl: url(bucket, c) }, error: null }),
        async remove(c) { c.forEach(x => arquivos.delete(bucket + '/' + x)); return { data: [], error: null }; },
      };
    },
  };

  return { from, rpc, storage, channel: () => canal, removeChannel() {}, log };
}
