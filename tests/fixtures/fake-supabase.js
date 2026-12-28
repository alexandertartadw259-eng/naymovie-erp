// Cliente Supabase falso, em memória, só com o que o store usa. Registra cada chamada em `log`.
// Falhas: `fake.falhar = ({tabela, op}) => erro|null` (erro = {message, code}).
// RLS que filtra em silêncio: `fake.semLinhas = ({tabela, op}) => true` faz o update não achar nenhuma linha.
const VERSIONADAS = ['equipamentos', 'unidades', 'reservas', 'manutencoes', 'orcamentos', 'empresa', 'pedidos_compra', 'expedicoes', 'bos', 'bo_frentes'];

export function criarFake(tabelas = {}) {
  const db = {};
  for (const k of ['equipamentos', 'kit_itens', 'kits_sem_vinculo', 'unidades', 'reservas', 'reserva_itens', 'manutencoes', 'indisponiveis',
    'orcamentos', 'empresa', 'eventos', 'demanda_perdida', 'pedido_apelidos', 'tipos_equipamento', 'pedidos_compra', 'mensagens',
    'expedicoes', 'exp_itens', 'exp_linhas', 'retornos', 'bos', 'bo_frentes', 'faltas_conhecidas', 'arquivamentos', 'checklist_marcas', 'fotos']) db[k] = (tabelas[k] || []).map(r => ({ ...r }));
  let relogio = Date.UTC(2026, 11, 3, 12), evId = 1000;
  const carimbo = () => new Date(++relogio).toISOString();
  const fake = { db, nome: 'Ana', log: [], falhar: null, semLinhas: null, atrasoLeitura: 0, canais: [], arquivos: {} };

  function query(tabela) {
    const st = { op: 'select', filtros: [], ordem: null, de: 0, ate: Infinity, lim: Infinity, retorna: false, dados: null };
    const exec = () => {
      fake.log.push({ tabela, op: st.op, dados: st.dados, filtros: st.filtros });
      const err = st.erroCol || (fake.falhar && fake.falhar({ tabela, op: st.op, dados: st.dados, retorna: st.retorna }));
      if (err) return { data: null, error: err };
      const rows = db[tabela];
      const casa = r => st.filtros.every(([t, c, v]) => t === 'eq' ? r[c] === v : t === 'neq' ? r[c] !== v : t === 'is' ? (r[c] ?? null) === v : v.includes(r[c]));
      // id repetido: como a chave primária do banco
      if (st.op === 'insert' && !st.conflito && [].concat(st.dados).some(r => r.id != null && rows.some(x => x.id === r.id)))
        return { data: null, error: { message: 'duplicate key value violates unique constraint', code: '23505' } };
      if (st.op === 'insert' && tabela === 'mensagens') {
        const novos = [];
        for (const r of [].concat(st.dados)) {
          if (r.chave_unica && rows.some(x => x.chave_unica === r.chave_unica)) return { data: null, error: { message: 'duplicate key value violates unique constraint', code: '23505' } };
          novos.push({ par: null, rm: null, chave_unica: null, ref_linha: null, ...r, id: r.id || 'm' + (++evId), em: carimbo(), autor_nome: r.sistema ? 'Sistema' : fake.nome });
        }
        rows.push(...novos);
        return { data: st.retorna ? novos.map(r => ({ ...r })) : null, error: null };
      }
      if (st.op === 'insert' && tabela === 'fotos') {
        const novos = [].concat(st.dados).map(r => ({ ...r, id: r.id || 'f' + (++evId), em: carimbo(), por_nome: fake.nome }));
        rows.push(...novos);
        return { data: st.retorna ? novos.map(r => ({ ...r })) : null, error: null };
      }
      if (st.op === 'insert') {
        const dados = st.conflito ? [].concat(st.dados).filter(r => !rows.some(x => x[st.conflito] != null && x[st.conflito] === r[st.conflito])) : [].concat(st.dados);
        const novos = dados.map(r => ({ ...r, ...(tabela === 'eventos' ? { id: ++evId, em: r.em || carimbo() } : {}),
          ...(VERSIONADAS.includes(tabela) ? { atualizado_em: carimbo(), criado_em: carimbo() } : {}) }));
        rows.push(...novos);
        return { data: st.retorna ? novos.map(r => ({ ...r })) : null, error: null };
      }
      if (st.op === 'update') {
        const alvo = fake.semLinhas && fake.semLinhas({ tabela, op: st.op }) ? [] : rows.filter(casa);
        alvo.forEach(r => { Object.assign(r, st.dados); if (VERSIONADAS.includes(tabela)) r.atualizado_em = carimbo(); });
        return { data: st.retorna ? alvo.map(r => ({ ...r })) : null, error: null };
      }
      if (st.op === 'delete') {
        const fora = fake.semLinhas && fake.semLinhas({ tabela, op: st.op }) ? [] : rows.filter(casa);
        db[tabela] = rows.filter(r => !fora.includes(r));
        return { data: st.retorna ? fora.map(r => ({ ...r })) : null, error: null };
      }
      let out = rows.filter(casa);
      if (st.ordem) { const [c, asc] = st.ordem; out = [...out].sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1)); }
      out = out.slice(st.de, Math.min(st.ate + 1, st.de + st.lim));
      return { data: out.map(r => ({ ...r })), error: null };
    };
    const b = {
      select(cols = '*') {
        if (st.op !== 'select') st.retorna = true;
        // como o PostgREST: pedir coluna que a tabela não tem é erro
        if (/atualizado_em/.test(cols) && !VERSIONADAS.includes(tabela)) st.erroCol = { message: `column ${tabela}.atualizado_em does not exist`, code: '42703' };
        return b;
      },
      insert(d) { st.op = 'insert'; st.dados = d; return b; },
      upsert(d, o = {}) { st.op = 'insert'; st.dados = d; st.conflito = o.onConflict || 'id'; return b; },
      update(d) { st.op = 'update'; st.dados = d; return b; },
      delete() { st.op = 'delete'; return b; },
      eq(c, v) { st.filtros.push(['eq', c, v]); return b; },
      neq(c, v) { st.filtros.push(['neq', c, v]); return b; },
      in(c, v) { st.filtros.push(['in', c, v]); return b; },
      is(c, v) { st.filtros.push(['is', c, v]); return b; },
      order(c, o = {}) { st.ordem = [c, o.ascending !== false]; return b; },
      range(de, ate) { st.de = de; st.ate = ate; return b; },
      limit(n) { st.lim = n; return b; },
      then(ok, ko) {
        const espera = st.op === 'select' && fake.atrasoLeitura ? new Promise(r => setTimeout(r, fake.atrasoLeitura)) : Promise.resolve();
        return espera.then(exec).then(ok, ko);
      },
    };
    return b;
  }

  return Object.assign(fake, {
    from: query,
    async rpc(nome, args) {
      fake.log.push({ rpc: nome, args });
      const err = fake.falhar && fake.falhar({ rpc: nome, args });
      if (err) return { data: null, error: err };
      if (nome === 'salvar_kit') {
        db.kit_itens = db.kit_itens.filter(k => k.equipamento_id !== args.eq);
        args.pecas.forEach(([peca, qtd], ordem) => db.kit_itens.push({ id: 'k' + (++evId), equipamento_id: args.eq, peca, qtd, ordem }));
        return { data: null, error: null };
      }
      if (nome === 'aplicar_reservas') {
        const p = args.plano, tocar = new Set();
        for (const r of p.reservas) {
          const { base, ...campos } = r;
          const atual = db.reservas.find(x => x.id === r.id);
          if (atual) Object.assign(atual, campos); else db.reservas.push({ ...campos, da_planilha: false });
          tocar.add(r.id);
        }
        for (const i of p.itens) {
          const atual = db.reserva_itens.find(x => x.id === i.id);
          if (atual) { tocar.add(atual.reserva_id); Object.assign(atual, i); } else db.reserva_itens.push({ ...i });
          tocar.add(i.reserva_id);
        }
        db.reserva_itens = db.reserva_itens.filter(x => { if (p.apagar_itens.includes(x.id)) { tocar.add(x.reserva_id); return false; } return true; });
        const fora = p.apagar_reservas.map(r => r.id);
        db.reservas = db.reservas.filter(x => !fora.includes(x.id));
        const data = db.reservas.filter(x => tocar.has(x.id)).map(x => { x.atualizado_em = carimbo(); return { id: x.id, atualizado_em: x.atualizado_em }; });
        return { data, error: null };
      }
      if (nome === 'renomear_equipamento' && fake.renomear) return fake.renomear(args, db);   // gancho do teste: devolve {data, error}
      if (nome === 'apagar_avisos') {
        const antes = db.mensagens.length;
        db.mensagens = db.mensagens.filter(m => !(m.sistema && m.ref_linha === args.ref && (args.manter_setor == null || m.setor_destino !== args.manter_setor)));
        return { data: antes - db.mensagens.length, error: null };
      }
      return { data: null, error: { message: 'rpc desconhecida' } };
    },
    channel(nome) {
      const c = { nome, ouvintes: [], on(tipo, filtro, cb) { c.ouvintes.push({ filtro, cb }); return c; }, subscribe(cb) { c.ativo = true; c.aoStatus = cb; if (cb) cb('SUBSCRIBED'); return c; } };
      fake.canais.push(c);
      return c;
    },
    removeChannel(c) { c.ativo = false; },
    reconectar() { for (const c of fake.canais) if (c.ativo && c.aoStatus) { c.aoStatus('CHANNEL_ERROR'); c.aoStatus('SUBSCRIBED'); } },
    emitir(tabela, payload) {
      for (const c of fake.canais) if (c.ativo) for (const o of c.ouvintes) if (!o.filtro.table || o.filtro.table === tabela) o.cb({ table: tabela, ...payload });
    },
    storage: {
      from(bucket) {
        return {
          async upload(path, blob) {
            fake.log.push({ upload: bucket + '/' + path });
            const err = fake.falhar && fake.falhar({ upload: bucket + '/' + path });
            if (err) return { data: null, error: err };
            fake.arquivos[bucket + '/' + path] = blob; return { data: { path }, error: null };
          },
          async download(path) {
            fake.log.push({ download: bucket + '/' + path });
            const err = fake.falhar && fake.falhar({ download: bucket + '/' + path });
            if (err) return { data: null, error: err };
            return { data: fake.arquivos[bucket + '/' + path] || new Blob([new Uint8Array([255, 216, 255])], { type: 'image/jpeg' }), error: null };
          },
          async remove(paths) { fake.log.push({ remove: bucket, paths }); for (const p of paths) delete fake.arquivos[bucket + '/' + p]; return { data: [], error: null }; },
          async createSignedUrl(path) { return { data: { signedUrl: 'https://x/' + path + '?t' }, error: null }; },
          async createSignedUrls(paths) { return { data: paths.map(path => ({ path, signedUrl: 'https://x/' + path + '?t', error: null })), error: null }; },
        };
      },
    },
  });
}
