// Regras da tela Acessos e da liberação de acesso remoto (decisões D1–D11 do dono, 24/12/2026).
// Funções puras: as telas (legacy/app.js), o modo de teste (store/acessos.js) e os testes usam as mesmas.

export const QUEM_LIBERA = ['Gestão', 'Diretoria'];
// D4: Gestão e Diretoria (e o admin) liberam
export const podeLiberar = u => !!u && (!!u.admin || QUEM_LIBERA.includes(u.f));
// ninguém libera a si mesmo: o próprio nome não aparece na lista (só o admin pode)
export const alvosLiberacao = (pessoas, u) => (pessoas || []).filter(p => p && (p.id !== (u && u.id) || (u && u.admin)));

// D5: prazos do botão; o padrão é "até o fim do dia"
export const PRAZOS = [
  { id: '2h', t: '2 horas' },
  { id: 'dia', t: 'Até o fim do dia' },
  { id: '7d', t: '7 dias' },
  { id: 'data', t: 'Até a data' },
  { id: 'perm', t: 'Permanente' },
];
export const PRAZO_PADRAO = 'dia';
export const MOTIVO_MIN = 3, MOTIVO_MAX = 300;

const fimDoDia = d => { const x = new Date(d); x.setHours(23, 59, 0, 0); return x; };

// Data/hora final da liberação (null = permanente). Erro com mensagem para a tela quando falta algo.
export function ateDe(prazo, { agora = new Date(), data = '', hora = '' } = {}) {
  const t = agora.getTime();
  switch (prazo) {
    case '2h': return new Date(t + 2 * 3600e3);
    case 'dia': {
      const f = fimDoDia(agora);
      return f.getTime() > t ? f : new Date(t + 3600e3);       // 23:59 em ponto: dá 1 hora
    }
    case '7d': return new Date(t + 7 * 86400e3);
    case 'perm': return null;
    case 'data': {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(data || '')) throw new Error('Escolha a data');
      const [h, m] = /^\d{2}:\d{2}$/.test(hora || '') ? hora.split(':').map(Number) : [23, 59];
      const [a, me, d] = data.split('-').map(Number);
      const f = new Date(a, me - 1, d, h, m, 0, 0);
      if (isNaN(f) || f.getTime() <= t) throw new Error('Escolha uma data e hora no futuro');
      if (f.getTime() - t > 366 * 86400e3) throw new Error('Para mais de um ano, use Permanente');
      return f;
    }
    default: throw new Error('Escolha por quanto tempo');
  }
}

// confere a janela "Liberar acesso remoto" antes de mandar (o banco confere de novo)
export function conferirLiberacao({ alvo, prazo, motivo, data, hora }, u, agora = new Date()) {
  if (!podeLiberar(u)) return { erro: 'Só a Gestão ou a Diretoria liberam acesso remoto' };
  if (!alvo) return { erro: 'Escolha quem vai ter o acesso' };
  if (alvo === u.id && !u.admin) return { erro: 'Peça a outra pessoa da Gestão ou da Diretoria para liberar o seu acesso' };
  const m = String(motivo || '').trim();
  if (m.replace(/\s/g, '').length < MOTIVO_MIN) return { erro: 'Escreva o motivo da liberação' };
  if (m.length > MOTIVO_MAX) return { erro: 'Motivo longo demais (até 300 letras)' };
  let ate;
  try { ate = ateDe(prazo, { agora, data, hora }); } catch (e) { return { erro: e.message }; }
  return { ate, motivo: m, permanente: ate === null };
}

const dois = n => String(n).padStart(2, '0');
const hhmm = d => dois(d.getHours()) + ':' + dois(d.getMinutes());
const ddmm = d => dois(d.getDate()) + '/' + dois(d.getMonth() + 1);
const mesmoDia = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
// "até hoje 18:00", "até amanhã 09:00", "até 31/12 23:59" ou "permanente"
export function prazoTxt(ate, agora = new Date()) {
  if (ate == null || ate === '') return 'permanente';
  const d = new Date(ate);
  if (mesmoDia(d, agora)) return 'até hoje ' + hhmm(d);
  if (mesmoDia(d, new Date(agora.getTime() + 86400e3))) return 'até amanhã ' + hhmm(d);
  return 'até ' + ddmm(d) + ' ' + hhmm(d);
}
export const quandoTxt = (em, agora = new Date()) => { const d = new Date(em); return (mesmoDia(d, agora) ? 'hoje' : ddmm(d)) + ' ' + hhmm(d); };
export function haTxt(em, agora = new Date()) {
  const min = Math.max(0, Math.round((agora - new Date(em)) / 60e3));
  if (min < 1) return 'agora';
  if (min < 60) return 'há ' + min + ' min';
  const h = Math.round(min / 60);
  return 'há ' + h + (h === 1 ? ' hora' : ' horas');
}

// ---------- filtros do histórico ----------
export const PERIODOS = [['hoje', 'Hoje'], ['7d', '7 dias'], ['30d', '30 dias'], ['tudo', '12 meses']];
export const MOSTRAR = [['tudo', 'Tudo'], ['falhas', 'Só falhas'], ['barrados', 'Só barrados'], ['fora', 'Só fora da rede']];
export const PAGINA = 50;
export function desdeDe(periodo, agora = new Date()) {
  const d = new Date(agora);
  if (periodo === 'hoje') { d.setHours(0, 0, 0, 0); return d; }
  if (periodo === '7d') return new Date(agora.getTime() - 7 * 86400e3);
  if (periodo === '30d') return new Date(agora.getTime() - 30 * 86400e3);
  return null;
}
const EVENTOS_FORA = ['entrou', 'barrado', 'mudou_rede', 'falhou', 'pediu'];
// mesma regra da função historico_acessos() do banco (o modo de teste filtra aqui)
export function filtrar(linhas, { busca = '', periodo = 'hoje', mostrar = 'tudo', lim = PAGINA } = {}, agora = new Date()) {
  const desde = desdeDe(periodo, agora), b = String(busca || '').trim().toLowerCase();
  return (linhas || [])
    .filter(a => !desde || new Date(a.em) >= desde)
    .filter(a => mostrar === 'falhas' ? a.evento === 'falhou'
      : mostrar === 'barrados' ? a.evento === 'barrado'
      : mostrar === 'fora' ? a.dentro_rede === false && EVENTOS_FORA.includes(a.evento) : true)
    .filter(a => !b || [a.nome, a.login, a.detalhe].some(x => String(x || '').toLowerCase().includes(b)) || String(a.ip || '').startsWith(b))
    .sort((x, y) => new Date(y.em) - new Date(x.em) || (y.id || 0) - (x.id || 0))
    .slice(0, lim);
}

// ---------- como cada evento aparece (o ícone fica sempre ao lado do texto, nunca só a cor) ----------
const EV = {
  entrou: ['ENTROU', '✔', 'ok'], saiu: ['SAIU', '⏏', 'n'], falhou: ['FALHOU', '✖', 'bad'], barrado: ['BARRADO', '⛔', 'bad'],
  mudou_rede: ['MUDOU DE REDE', '↔', 'wr'], sessao_parou: ['SESSÃO PAROU', '⏸', 'n'], pediu: ['PEDIU ACESSO', '✋', 'wr'],
  liberou: ['LIBEROU', '🔓', ''], revogou: ['ENCERROU', '🔒', 'n'], rede_cadastrada: ['REDE CADASTRADA', '🏢', ''],
  rede_removida: ['REDE REMOVIDA', '🏢', 'n'], trava: ['TRAVA', '🛡', 'wr'],
};
// verde = entrou na empresa; azul = remoto liberado; vermelho = falhou/barrado; cinza = saiu/sessão parou
export function eventoInfo(a) {
  const [t, ic, cor0] = EV[a.evento] || [String(a.evento || '').toUpperCase(), '•', 'n'];
  let cor = cor0;
  if (a.evento === 'entrou' && a.regra === 'liberacao') cor = '';
  if (a.evento === 'entrou' && a.regra === 'fora') cor = 'wr';
  return { t, ic, cor };
}
export function ondeTxt(a) {
  if (a.dentro_rede === true) return 'Na empresa';
  if (a.regra === 'liberacao') return 'Remoto liberado';
  if (a.regra === 'isento') return 'Fora (admin)';
  if (a.dentro_rede === false) return 'Fora da rede';
  return '';
}

// ---------- IPv4 numa faixa (o modo de teste; no servidor quem decide é o banco, com o tipo cidr) ----------
export function ipNaFaixa(ip, faixa) {
  const n = s => s.split('.').reduce((a, x) => a * 256 + (+x), 0);
  const [rede, bits = '32'] = String(faixa || '').split('/');
  if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(ip || '') || !/^(\d{1,3}\.){3}\d{1,3}$/.test(rede)) return String(ip || '') !== '' && ip === rede;
  const blk = 2 ** (32 - Math.min(32, Math.max(0, +bits)));
  return Math.floor(n(ip) / blk) === Math.floor(n(rede) / blk);
}

// ---------- user-agent resumido (mesma regra da Edge Function "acesso") ----------
export function resumirUA(ua) {
  const s = String(ua || '');
  const v = re => { const m = s.match(re); return m ? m[1] : ''; };
  let sistema = 'Outro';
  if (/iPhone/.test(s)) sistema = 'iPhone';
  else if (/iPad/.test(s)) sistema = 'iPad';
  else if (/Android/.test(s)) sistema = ('Android ' + v(/Android (\d+)/)).trim();
  else if (/Windows NT 10/.test(s)) sistema = 'Windows 10/11';
  else if (/Windows NT 6\.3/.test(s)) sistema = 'Windows 8.1';
  else if (/Windows NT 6\.1/.test(s)) sistema = 'Windows 7';
  else if (/Windows/.test(s)) sistema = 'Windows';
  else if (/CrOS/.test(s)) sistema = 'ChromeOS';
  else if (/Mac OS X|Macintosh/.test(s)) sistema = 'macOS';
  else if (/Linux/.test(s)) sistema = 'Linux';
  let navegador = 'Outro';
  if (/Edg(e|A|iOS)?\//.test(s)) navegador = ('Edge ' + v(/Edg(?:e|A|iOS)?\/(\d+)/)).trim();
  else if (/OPR\/|Opera/.test(s)) navegador = ('Opera ' + v(/OPR\/(\d+)/)).trim();
  else if (/SamsungBrowser\//.test(s)) navegador = ('Samsung Internet ' + v(/SamsungBrowser\/(\d+)/)).trim();
  else if (/Firefox\/|FxiOS\//.test(s)) navegador = ('Firefox ' + v(/(?:Firefox|FxiOS)\/(\d+)/)).trim();
  else if (/CriOS\//.test(s)) navegador = ('Chrome ' + v(/CriOS\/(\d+)/)).trim();
  else if (/Chrome\//.test(s)) navegador = ('Chrome ' + v(/Chrome\/(\d+)/)).trim();
  else if (/Safari\//.test(s)) navegador = ('Safari ' + v(/Version\/(\d+)/)).trim();
  const aparelho = /iPad|Tablet/.test(s) || (/Android/.test(s) && !/Mobile/.test(s)) ? 'Tablet'
    : /Mobile|iPhone|Android/.test(s) ? 'Celular' : (s ? 'Computador' : 'Outro');
  return { aparelho, navegador, sistema };
}
export const uaTxt = r => [r.aparelho, r.navegador, r.sistema].filter(x => x && x !== 'Outro').join(' · ') || 'aparelho desconhecido';
