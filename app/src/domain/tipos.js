// Tipo de cada equipamento, reconhecido pelo nome. A coluna "tipo" que veio da planilha está desalinhada (gerador
// como "Tapete LED"), então ela só vale depois de conferida: e.tp = chaves conferidas por uma pessoa
// (lista vazia = tipo livre, escrito à mão).
// Spec: docs/superpowers/specs/2026-12-18-buscas-design.md
import { nz } from './text.js';

// k = chave; t = como aparece; n = nome gravado em e.t (o que as outras regras do sistema já conhecem)
export const TIPOS_EQ = [
  { k: 'painel', t: 'Painéis', n: 'Painel' }, { k: 'focal', t: 'Focais', n: 'Focal' }, { k: 'fresnel', t: 'Fresnéis', n: 'Fresnel' },
  { k: 'hmi', t: 'HMIs', n: 'HMI' }, { k: 'tubular', t: 'Tubulares', n: 'Tubular' }, { k: 'tapete', t: 'Tapetes LED', n: 'Tapete LED' },
  { k: 'acessorio', t: 'Acessórios', n: 'Acessório' }, { k: 'energia', t: 'Energia', n: 'Geradores' }, { k: 'efeito', t: 'Máquinas de efeito', n: 'Maquinas' },
  { k: 'movimento', t: 'Movimento', n: 'MOVIMENTO' }, { k: 'controle', t: 'Controle e DMX', n: 'Controle e DMX' },
  { k: 'lampada', t: 'Tungstênio, lâmpadas e ribaltas', n: 'Lâmpadas e ribaltas' }, { k: 'tecido', t: 'Tecidos e grip', n: 'Tecidos e grip' },
];
export const TIPOS_PRINCIPAIS = 7;                       // os primeiros aparecem direto; o resto fica em "Mais tipos"
// a lista vem do banco (tabela tipos_equipamento, 0019) e a Gestão/Diretoria muda; estes são os de fábrica
export const TIPOS_PADRAO = Object.freeze(TIPOS_EQ.map(x => Object.freeze({ ...x })));
const POR = new Map(TIPOS_EQ.map(x => [x.k, x]));
// troca a lista no lugar (quem importou TIPOS_EQ continua vendo a mesma); null = os de fábrica
export function definirTipos(lista) {
  TIPOS_EQ.splice(0, TIPOS_EQ.length, ...(lista && lista.length ? lista : TIPOS_PADRAO).map(x => ({ k: x.k, t: x.t, n: x.n })));
  POR.clear(); TIPOS_EQ.forEach(x => POR.set(x.k, x));
}
// chave de um tipo criado por uma pessoa: u-<nome sem acento>, com -2, -3… se já existir
export function novaChave(nome, existentes) {
  const b = 'u-' + (nz(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'tipo');
  let k = b, i = 2; while (existentes.includes(k)) k = b + '-' + i++;
  return k;
}
export const tipoRepetido = nome => { const x = nz(nome).trim(); return TIPOS_EQ.find(y => nz(y.n) == x || nz(y.t) == x); };
export const tipoTxt = k => POR.get(k)?.t || '';
export const tipoNome = k => POR.get(k)?.n || '';
// nome digitado por uma pessoa no cadastro → chave ("Painel", "painéis")
export const tipoChave = txt => { const x = nz(txt).trim(); return TIPOS_EQ.find(y => nz(y.n) == x || nz(y.t) == x || y.k == x)?.k || ''; };

// a primeira regra que combina vale; HMI fresnel é a exceção: entra nos dois
const REGRAS = [
  ['hmi', /\bhmi\b|arrimax|\bm(8|18|40|90)\b/],
  ['fresnel', /\bfresnel\b/],
  ['painel', /skypanel|\bnova p\d|gemini|painel|\bdyno\b|vortex|celeb|softpanel|freestyle|amaran p60|knowled f\d+r? .*ballast|\bmc 8 pro|aputure mc-4|dmg dash/],
  ['focal', /amaran (60x|100x|200x|300c)|aputure ls|electro storm|aputure storm|evoke|\bforza\b|\borion\b|orbiter|monolight|\bmg\dk|dedolight|prolycht spotlight/],
  ['lampada', /lunabulb|\bb7c\b|\bnyx\b|maxi ?brute|ribalta|set light|moving light/],
  ['tubular', /tube|tubo led|infinibar|onnebar|ligeirinho|caixa ho|liteflow|lampada .*(helios|titan)/],
  ['tapete', /tapete|infinitmat|amaran f2\dc/],
  ['energia', /gerador|ecoflow/],
  ['efeito', /maquina de/],
  ['movimento', /\bdolly\b|\bslider\b/],
  ['controle', /ratpac|cinelex|wireless dmx|dmx 8/],
  ['tecido', /\bmanta\b|blackout|dot dash/],
];
// nome que começa assim é acessório, mesmo citando o equipamento ("CABO AC SKYPANEL")
const ACESSORIO = /^(case|bolsa|cabo|multicabo|colmeia|tecidos?|ban?r?n?doo?r|ballast|fonte|saia|snapgrid|snapbag|soft ?box|chimera|octodome|lente|tampinha|(mini )?parabolico|suporte|armacao|braco|base|garra|difusor (dome|palno|plano)|egg|velcro|corta luz|protetor|acolchoado|carrinho|colchao|air tube|reflector|aputure spotlight|spotlight max|mini spotlight|kit com \d+ algemas|vara|adaptador|prolycht (lantern|fresnel)|lanterna|nanlux (octagonal|space)|controle remoto|modificador|porta gel|plataforma)\b/;

export const ESPECIES = ['Cases e bolsas', 'Softbox e dome', 'Colmeias e grids', 'Bandoors e parabólicos', 'Cabos e fontes', 'Lentes e spotlight', 'Garras e suportes', 'Outros'];
const ESP = [
  [0, /\b(case|cases|bolsa|bag|mala|carrinho)\b/], [2, /colmeia|snapgrid|\begg\b/], [1, /soft ?box|dome|chimera|octa|lantern|space ?light|snapbag|air ?tube|\bsaia|tecido|difusor|\bseda\b/],
  [3, /ban?r?n?doo?r|parabolico|reflector/], [4, /cabo|fonte|ballast|carregador|adaptador/], [5, /lente|spotlight|gobo|\biris\b/],
  [6, /garra|suporte|braco|\bbase\b|\bpino\b|yoke|tripe|algema|skid/],
];
export const especie = n => { const x = nz(n), r = ESP.find(e => e[1].test(x)); return ESPECIES[r ? r[0] : 7]; };

const MARCAS = [['Amaran', /\bamaran\b/], ['Aputure', /aputure|electro storm|infinibar|infinitmat|lightdome|lanterna \d/], ['ARRI', /\barri\b|skypanel|orbiter|arrimax/], ['Astera', /astera|\btitan\b|\bhelios\b/],
  ['Nanlux', /nanlux/], ['Nanlite', /nanlite|pavotube/], ['Godox', /godox/], ['Creamsource', /creamsource|vortex/], ['Prolycht', /prolycht/], ['Litepanels', /litepanels/], ['Kino Flo', /kino ?flo/],
  ['Rosco', /rosco|dmg dash/], ['Ratpac', /ratpac/], ['Dedolight', /dedolight/], ['EcoFlow', /ecoflow/], ['Honda', /\bhonda\b/]];
export const marca = n => { const x = nz(n); return MARCAS.find(m => m[1].test(x))?.[0] || ''; };

// chaves sugeridas pelo nome. peca = está no kit de alguém; kit = tem kit próprio
export function tiposPeloNome(n, { peca = false, kit = false } = {}) {
  const x = nz(n);
  if (ACESSORIO.test(x) || (peca && !kit && !/^lampada/.test(x))) return ['acessorio'];
  const t = REGRAS.filter(r => r[1].test(x)).map(r => r[0]);
  return t[0] == 'hmi' && t.includes('fresnel') ? ['hmi', 'fresnel'] : t.slice(0, 1);
}

// tudo que a tela precisa, de uma vez: Map nome → {tp, conf, pend, esp, marca, serve}
export function classificar(EQ, kitOf) {
  const usos = new Map(), chave = s => nz(s).replace(/[^a-z0-9]+/g, ' ').trim();
  for (const e of EQ) for (const [p] of kitOf(e.n) || []) if (p != e.n) { if (!usos.has(p)) usos.set(p, new Set()); usos.get(p).add(e.n); }
  const M = new Map();
  for (const e of EQ) {
    const conf = Array.isArray(e.tp) && e.tp.every(k => POR.has(k)), sug = tiposPeloNome(e.n, { peca: usos.has(e.n), kit: !!(kitOf(e.n) || []).length }).filter(k => POR.has(k));
    const tp = conf ? e.tp : sug, ac = tp[0] == 'acessorio', semTipo = !e.t || e.t == 'nan' || e.t == 'Sem tipo';
    // acessório que já estava sem tipo não precisa de conferência: nada diz o contrário
    M.set(e.n, { tp, conf, pend: !conf && !(ac && semTipo), esp: ac ? especie(e.n) : '', marca: marca(e.n), serve: usos.get(e.n) || new Set() });
  }
  // fora de kit, mas o nome cita o equipamento inteiro ("Chimera SKYPANEL S60-C") ou a marca e o modelo ("BARNDOOR PARA APUTURE CS15")
  const pr = EQ.filter(e => M.get(e.n).tp[0] != 'acessorio').map(e => ({ n: e.n, k: ' ' + chave(e.n) + ' ', m: M.get(e.n).marca, mod: chave(e.n).split(' ').filter(p => p.length > 2 && /[a-z]/.test(p) && /\d/.test(p) && !/^\d+(w|cm|m|x|kva)$/.test(p)) }));
  for (const [n, x] of M) if (x.tp[0] == 'acessorio') {
    const c = ' ' + chave(n) + ' ';
    pr.forEach(p => { if ((p.k.length > 7 && c.includes(p.k)) || (p.m && p.m == x.marca && p.mod.some(w => c.includes(' ' + w + ' ')))) x.serve.add(p.n); });
  }
  return M;
}
