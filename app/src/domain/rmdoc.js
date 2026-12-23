// Conteúdo da RM em PDF no modelo atual da empresa (2026-12-23):
// - lista em ordem alfabética; acessórios dos kits (se listados) entram como linhas normais; nomes iguais somam;
// - observações em blocos separados por linha em branco: datas (dd/mm/aa), apresentação, texto livre e
//   "ACOMPANHA OS EQUIPAMENTOS:" (o que vai junto sem entrar na lista).

const chave = s => String(s || '').trim().replace(/\s+/g, ' ').toUpperCase();

export function linhasRM(items, { acc = false, kitOf = () => null } = {}) {
  const soma = new Map();
  const add = (d, q) => {
    const nome = String(d || '').trim().replace(/\s+/g, ' ');
    if (!nome) return;
    const k = chave(nome), n = Number(q) || 0;
    const v = soma.get(k);
    if (v) v.q += n; else soma.set(k, { q: n, d: nome });
  };
  for (const i of items || []) {
    if (!String(i.d || '').trim()) continue;
    add(i.d, i.q);
    const kit = acc ? kitOf(i.d) : null;
    if (kit) for (const a of kit) add(a[0], (Number(a[1]) || 0) * (Number(i.q) || 0));
  }
  return [...soma.values()].filter(r => r.q > 0)
    .sort((a, b) => a.d.localeCompare(b.d, 'pt-BR', { sensitivity: 'base', numeric: true }));
}

// '2026-12-19' → '19/12/26'
export const dataCurta = iso => iso && iso.length >= 10 ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(2, 4) : '';

const linhas = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);

// blocos de linhas; quem desenha põe uma linha em branco entre um bloco e outro
export function obsRM(o) {
  const B = [];
  if (o.car) B.push(['CARREGAMENTO: ' + dataCurta(o.car)]);
  if (o.uti) B.push(['UTILIZAÇÃO: ' + dataCurta(o.uti)]);
  if (o.dev) B.push(['DEVOLUÇÃO: ' + dataCurta(o.dev)]);
  if (String(o.apres || '').trim()) B.push(['APRESENTAÇÃO: ' + String(o.apres).trim()]);
  for (const l of linhas(o.obs)) B.push([l]);
  const ac = linhas(o.acomp);
  if (ac.length) B.push(['ACOMPANHA OS EQUIPAMENTOS:'], ac);
  return B;
}
