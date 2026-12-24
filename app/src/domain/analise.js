// Agente que confere orçamentos: a conferência é feita aqui, por regras (testável);
// a IA só reescreve a orientação no jeito da Gestão. Spec: docs/superpowers/specs/2026-12-23-agente-orcamentos-design.md
// Regra fixa: preço e desconto são sempre decisão da Gestão — nunca sugerimos valor.

const fdc = s => (s ? String(s).slice(8, 10) + '/' + String(s).slice(5, 7) : '');
const lista = L => (L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' e ' + L[L.length - 1]);
// palavras do nome que contam para dizer se dois equipamentos são parecidos (3+ letras, sem acento)
const pals = n => new Set(String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(w => /^[a-z]{3,}$/.test(w)));
export const bemParecido = (a, b) => { const A = pals(a), B = pals(b); let k = 0; for (const w of A) if (B.has(w)) k++; return k >= Math.min(2, A.size); };
export const PEDE_PRECO = /desconto|pre[çc]o|valor|mais barat|negocia/i;

// pedido = { itens: [{ d, q }], ini, fim, rec }
// deps = { EQ: [{ n, t, q }], livre(n) → quantos livres no período, quem(n) → [{ rm, job, d, q }],
//          junto([[n, q]]) → acessórios que saem junto (saemJunto), hist: [[{ n, q }]] pedidos antigos,
//          parecidos(n) → nomes parecidos, do mais parecido ao menos (domain/pedido.js) }
export function analisar(pedido, deps) {
  const { EQ = [], livre = () => 0, quem = () => [], junto = () => [], hist = [], parecidos = null } = deps || {};
  const cad = new Map(EQ.map(e => [e.n, e]));
  const soma = new Map();
  for (const it of pedido.itens || []) {
    const n = String(it.d || '').trim(), q = Math.max(0, +it.q || 0);
    if (n && q) soma.set(n, (soma.get(n) || 0) + q);
  }
  const itens = [...soma].map(([n, q]) => ({ n, q }));
  const achados = [], ajustes = [], livres = [];
  const temData = !!(pedido.ini && pedido.fim);
  if (!temData) achados.push({ tipo: 'atencao', t: 'Orçamento sem datas', x: 'Sem início e fim da locação não dá para conferir a disponibilidade.', o: 'Preencham as datas da locação para eu conferir a disponibilidade.' });

  for (const { n, q } of itens) {
    if (!cad.has(n)) { achados.push({ tipo: 'atencao', t: n + ': fora do cadastro', x: 'O nome não bate com nenhum equipamento cadastrado.', o: 'Confiram o nome de "' + n + '": não está no cadastro.' }); continue; }
    if (!temData) continue;
    const L = Math.max(0, +livre(n) || 0), falta = Math.max(0, q - L);
    if (!falta) { livres.push(n); continue; }
    const com = (quem(n) || []).filter(r => r.rm || r.job).slice(0, 2).map(r => (r.rm ? 'RM ' + r.rm : r.job) + (r.d ? ' até ' + fdc(r.d) : ''));
    // substituto: os parecidos da Disponibilidade (mesmo tipo e palavras do nome), na ordem de parecença; sem eles, o mesmo tipo
    const tipo = cad.get(n).t;
    const cands = parecidos ? parecidos(n) || [] : tipo && tipo != '—' ? EQ.filter(e => e.t == tipo && e.n != n).map(e => e.n).sort((a, b) => (+livre(b) || 0) - (+livre(a) || 0) || a.localeCompare(b, 'pt')) : [];
    const subs = cands.filter(c => cad.has(c) && c != n && !soma.has(c) && (!parecidos || bemParecido(n, c))).map(c => ({ n: c, L: Math.max(0, +livre(c) || 0) })).filter(s => s.L >= falta).slice(0, 2);
    const x = 'Pediram ' + q + ', há ' + L + (L == 1 ? ' livre' : ' livres') + '.' + (com.length ? ' As outras estão ' + (com.length > 1 ? 'em ' : 'na ') + lista(com) + '.' : '')
      + (subs.length ? ' Sugestão: completar com ' + subs.map(s => falta + '× ' + s.n).join(' ou ') + '.' : ' Não há substituto livre do mesmo tipo: avaliar parceiro.');
    const o = n + ': só temos ' + L + '. ' + (subs.length ? 'Ofereçam ' + falta + '× ' + subs[0].n + ' no lugar ' + (falta == 1 ? 'da que falta.' : 'das outras ' + falta + '.') : 'Vejam com parceiro as ' + falta + ' que faltam.');
    achados.push({ tipo: 'falta', t: n + ': faltam ' + falta, x, o });
    if (subs.length) ajustes.push({ k: 'troca', de: n, para: subs[0].n, q: falta });
  }

  if (temData) {
    for (const a of junto(itens.filter(i => cad.has(i.n)).map(i => [i.n, i.q])) || []) {
      if (a.sit != 'falta') continue;
      achados.push({ tipo: 'atencao', t: 'Acessório do kit: ' + a.n, x: 'Os equipamentos levam ' + a.q + ' e há ' + a.livre + ' livres nas datas (faltam ' + a.falta + ').', o: 'Acessório ' + a.n + ': faltam ' + a.falta + ' para os kits. Avisem a Expedição.' });
    }
  }

  // o que costuma sair junto: em pelo menos 3 pedidos antigos com o item, aparece em 60% ou mais
  const esq = new Map();
  for (const { n } of itens) {
    const com = hist.filter(h => h.some(x => x.n == n));
    if (com.length < 3) continue;
    const cont = new Map();
    for (const h of com) {
      const base = h.find(x => x.n == n);
      for (const c of new Set(h.map(x => x.n))) if (c != n && !soma.has(c) && cad.has(c)) {
        const v = cont.get(c) || { k: 0, r: 0 };
        v.k++; v.r += (h.filter(x => x.n == c).reduce((s, x) => s + (+x.q || 0), 0)) / Math.max(1, +base.q || 1);
        cont.set(c, v);
      }
    }
    for (const [c, v] of cont) if (v.k / com.length >= 0.6) {
      const old = esq.get(c);
      if (!old || v.k / com.length > old.f) esq.set(c, { c, de: n, k: v.k, y: com.length, f: v.k / com.length, q: Math.max(1, Math.round(v.r / v.k * soma.get(n))) });
    }
  }
  for (const e of [...esq.values()].sort((a, b) => b.f - a.f || a.c.localeCompare(b.c, 'pt')).slice(0, 3)) {
    achados.push({ tipo: 'esquecido', t: e.c, x: 'Costuma sair junto com ' + e.de + ' (em ' + e.k + ' de ' + e.y + ' pedidos) e não está no pedido.', o: 'Incluam ' + e.q + '× ' + e.c + ': costuma sair junto com ' + e.de + '.' });
    ajustes.push({ k: 'add', n: e.c, q: e.q });
  }

  if (PEDE_PRECO.test(pedido.rec || '')) achados.push({ tipo: 'atencao', t: 'Preço ou desconto', x: 'O recado fala de preço ou desconto. A decisão é da Gestão: o agente não sugere valor.', o: 'Desconto: [SUA DECISÃO]' });
  if (livres.length) achados.push({ tipo: 'livre', t: 'Livres nas datas', x: lista(livres.length > 4 ? livres.slice(0, 4).concat(['mais ' + (livres.length - 4)]) : livres) + '.' });

  const c = t => achados.filter(a => a.tipo == t).length;
  return { resumo: { itens: itens.length, livres: livres.length, faltas: c('falta'), esquecidos: c('esquecido'), atencoes: c('atencao') }, achados, ajustes };
}

export function textoModelo(res) {
  const L = res.achados.filter(a => a.o).map(a => a.o);
  if (!L.length) return 'Pode fechar o orçamento: está tudo livre nas datas.';
  return 'Pode fechar o orçamento, com estes ajustes:\n' + L.map((o, i) => (i + 1) + '. ' + o).join('\n');
}

// aplica um ajuste nos itens do orçamento (cópia nova)
export function aplicarAjuste(items, a) {
  const L = items.map(i => ({ ...i }));
  if (a.k == 'add') {
    const j = L.findIndex(i => i.d == a.n);
    if (j >= 0) L[j].q = (+L[j].q || 0) + a.q; else L.push({ d: a.n, q: a.q });
    return L;
  }
  if (a.k == 'troca') {
    let resto = a.q;
    for (let j = L.length - 1; j >= 0 && resto > 0; j--) if (L[j].d == a.de) {
      const tira = Math.min(resto, +L[j].q || 0); L[j].q = (+L[j].q || 0) - tira; resto -= tira;
    }
    const tirou = a.q - resto, L2 = L.filter(i => !(i.d == a.de && !(+i.q > 0)));
    if (tirou) { const j = L2.findIndex(i => i.d == a.para); if (j >= 0) L2[j].q = (+L2[j].q || 0) + tirou; else L2.push({ d: a.para, q: tirou }); }
    return L2;
  }
  return L;
}
