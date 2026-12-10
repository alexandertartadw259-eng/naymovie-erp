import { nz } from './text.js';

export const docNo = o => (o.num === '' || o.num == null ? '000000' : String(o.num).padStart(6, '0')) + '/' + (o.rev || 'A');

export const TIPOS_FICHA = ['Focal', 'Painel', 'Tubular', 'Tapete LED', 'Fresnel', 'Maquinas', 'MOVIMENTO', 'Geradores'];

// Ficha técnica liga sozinha com tipo da lista ou spec preenchido; ft booleano sempre vale.
export function fichaLigada(e, spec) {
  if (typeof e.ft === 'boolean') return e.ft;
  if (TIPOS_FICHA.includes(e.t)) return true;
  return Object.values(spec || {}).some(v => v != null && String(v).trim() !== '');
}

// Chave para comparar nomes repetidos: sem espaços sobrando, espaços internos únicos, minúsculas.
export const nomeChave = s => String(s == null ? '' : s).trim().replace(/\s+/g, ' ').toLowerCase();

export const CATS = ['Iluminação', 'Modificadores de luz', 'Energia e cabos', 'Suportes e grip', 'Cases e transporte', 'Efeitos e máquinas', 'Outros'];

export function catOf(name, tipo) {
  const n = nz(name);
  if (/\b(case|mala|bolsa|maleta|acolchoado|caixa de transporte|protecao)\b/.test(n)) return 'Cases e transporte';
  if (/\b(cabo|multicabo|extensao|dmx|fonte|ballast|bateria|gerador|energia|plug|tomada|xlr|usb)\b/.test(n)) return 'Energia e cabos';
  if (/\b(maquina|fumaca|haze|neblina|vento)\b/.test(n)) return 'Efeitos e máquinas';
  if (/\b(suporte|tripe|garra|pedestal|boom|trilho|dolly|carrinho|braco|haste|abracadeira|yoke|base|mount|montagem|articulado|fixacao|manta)\b/.test(n)) return 'Suportes e grip';
  if (/\b(barndoor|bandoor|parabolico|difusor|softbox|chimera|grade|bandeira|lantern|dome|snoot|reflector|refletor|tela|rosco|gelatina|snapbag|lente|tampinha|colchao)\b/.test(n)) return 'Modificadores de luz';
  if (['Focal', 'Painel', 'Tubular', 'Tapete LED', 'Fresnel', 'MOVIMENTO', 'Geradores', 'Acessório'].includes(tipo)) return 'Iluminação';
  if (/\b(led|tube|pavotube|astera|aputure|amaran|godox|nanlux|nanlite|skypanel|arri|hmi|kino|litepanels|creamsource|vortex|infinibar|onnebar|dedolight|lampada|luminaria|storm|fresnel|kit)\b/.test(n)) return 'Iluminação';
  return 'Outros';
}
