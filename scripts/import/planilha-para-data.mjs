// Lê a planilha do dono (.xlsx) e gera scripts/import/out/data.json no mesmo formato que o protótipo usava (DATA).
// Depois: node scripts/import/make-seed.mjs → out/seed.sql. Tudo em out/ fica fora do Git (dados de clientes).
// Uso: node scripts/import/planilha-para-data.mjs "planilha/arquivo.xlsx"
// Abas lidas: EQUIPAMENTOS, RESERVAS, COMPOSICAO_KITS, FICHA TECNICA, BOLETIM DE OCORRENCIA,
// EQUIPAMENTOS INDISPONÍVEIS, MASTER_RESPONSAVEIS, CHECKLIST_*. A aba ACESSOS (senhas) nunca é lida.
import * as XLSX from 'xlsx';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const txt = v => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim());
const vazio = v => { const t = txt(v); return !t || t === '#N/A' || t === 'nan'; };
const num = v => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };

// Data da planilha: número serial do Excel (dias desde 1899-12-30) ou texto dd/mm/aaaa ou aaaa-mm-dd.
export function dataISO(v) {
  if (v == null || v === '') return '';
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const s = txt(v);
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return '';
}

// A planilha tem 'RETIRANDO HOJE': já desconta do estoque como RESERVADO.
const STATUS = { 'ALUGADO': 'ALUGADO', 'DEVOLVIDO': 'DEVOLVIDO', 'PRÉ-RESERVA': 'PRÉ-RESERVA', 'PRE-RESERVA': 'PRÉ-RESERVA', 'RESERVADO': 'RESERVADO', 'RETIRANDO HOJE': 'RESERVADO' };
const SETOR = f => {
  const s = txt(f).toLowerCase();
  if (/manuten/.test(s)) return 'Manutenção';
  if (/expedi/.test(s)) return 'Expedição';
  if (/vend|comerc/.test(s)) return 'Locação';
  if (/compra/.test(s)) return 'Compras';
  if (/financ/.test(s)) return 'Financeiro';
  if (/gerente|gestor|diret|qualidade|supervisor/.test(s)) return 'Gestão';
  return 'Outro';
};

export function lerPlanilha(wb) {
  const aba = nome => {
    const n = wb.SheetNames.find(x => txt(x).toUpperCase() === nome.toUpperCase());
    return n ? XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, blankrows: false, defval: null }) : null;
  };
  const exigir = nome => { const r = aba(nome); if (!r) throw new Error(`Aba "${nome}" não encontrada na planilha`); return r; };
  const col = (cab, ...nomes) => {
    const C = cab.map(c => txt(c).toUpperCase());
    for (const n of nomes) { const i = C.indexOf(n.toUpperCase()); if (i >= 0) return i; }
    throw new Error(`Coluna "${nomes[0]}" não encontrada`);
  };
  const avisos = [];

  // ---- equipamentos: só linhas com ESTOQUE TOTAL preenchido (as outras são itens soltos de kit)
  const E = exigir('EQUIPAMENTOS'), eC = E[0];
  const iN = col(eC, 'EQUIPAMENTOS'), iP = col(eC, 'PATRIMÔNIO', 'PATRIMONIO'), iQ = col(eC, 'ESTOQUE TOTAL'), iT = col(eC, 'TIPO');
  const eq = [];
  for (const r of E.slice(1)) {
    if (vazio(r[iN]) || r[iQ] == null || r[iQ] === '') continue;
    const q = num(r[iQ]);
    if (q == null || q < 0) { avisos.push(`Equipamento "${txt(r[iN])}" com estoque inválido (${txt(r[iQ])}) — ignorado`); continue; }
    eq.push({ n: txt(r[iN]), p: vazio(r[iP]) ? '' : txt(r[iP]), t: vazio(r[iT]) ? 'nan' : txt(r[iT]), q: Math.round(q) });
  }
  const nomes = new Set(eq.map(e => e.n));

  // ---- reservas e cancelamentos
  const R = exigir('RESERVAS'), rC = R[0];
  const rS = col(rC, 'STATUS'), rRM = col(rC, 'RM'), rJ = col(rC, 'JOB / CLIENTE', 'JOB/CLIENTE'), rV = col(rC, 'VENDEDOR'), rE = col(rC, 'EQUIPAMENTOS'),
    rQP = col(rC, 'QTD. PREVISTA'), rQC = col(rC, 'QTD. CONFIRMADA'), rI = col(rC, 'DATA DE CARREGAMENTO'), rF = col(rC, 'DATA DE DEVOLUÇÃO');
  const res = [], canc = [];
  for (const r of R.slice(1)) {
    if (vazio(r[rE])) continue;
    const s = txt(r[rS]).toUpperCase(), nome = txt(r[rE]);
    const ini = dataISO(r[rI]), fim = dataISO(r[rF]);
    if (s === 'CANCELADO') { canc.push([nome, ini]); continue; }
    const st = STATUS[s];
    if (!st) { avisos.push(`Reserva RM ${txt(r[rRM])} com status desconhecido "${txt(r[rS])}" — ignorada`); continue; }
    const q = num(r[rQC]) ?? num(r[rQP]) ?? 1;
    res.push([st, txt(r[rRM]), txt(r[rJ]), txt(r[rV]), nome, Math.max(1, Math.round(q)), ini, fim]);
  }

  // ---- kits: linhas com KIT PRINCIPAL; kit sem equipamento com o mesmo nome vai para "sem vínculo"
  const K = aba('COMPOSICAO_KITS') || [[]], kC = K[0] || [];
  const kit = {}, unm = {};
  if (K.length > 1) {
    const kK = col(kC, 'KIT PRINCIPAL'), kS = col(kC, 'SUB-ITEM'), kQ = col(kC, 'QTD PADRÃO', 'QTD PADRAO');
    for (const r of K.slice(1)) {
      if (vazio(r[kK]) || vazio(r[kS])) continue;
      const k = txt(r[kK]), alvo = nomes.has(k) ? kit : unm;
      (alvo[k] ||= []).push([txt(r[kS]), Math.max(1, Math.round(num(r[kQ]) ?? 1))]);
    }
  }

  // ---- ficha técnica
  const F = aba('FICHA TECNICA'), spec = {};
  if (F && F.length > 1) {
    const fC = F[0], fN = col(fC, 'EQUIPAMENTO');
    const campos = { v: ['VOLTAGEM'], m: ['MODOS DE COR'], w: ['POTÊNCIA (W)', 'POTENCIA (W)'], t: ['TEMPERATURA DE COR'], c: ['CONECTIVIDADE'], ip: ['CLASSIFICAÇÃO IP', 'CLASSIFICACAO IP'], kg: ['PESO KG'] };
    const idx = Object.fromEntries(Object.entries(campos).map(([k, ns]) => { try { return [k, col(fC, ...ns)]; } catch (e) { return [k, -1]; } }));
    for (const r of F.slice(1)) {
      if (vazio(r[fN])) continue;
      const o = {};
      for (const [k, i] of Object.entries(idx)) if (i >= 0 && !vazio(r[i])) o[k] = txt(r[i]);
      spec[txt(r[fN])] = o;
    }
  }

  // ---- boletim de ocorrência: histórico (bo) e o que ainda está aberto vira manutenção (mt)
  const B = aba('BOLETIM DE OCORRENCIA'), bo = [], mt = [];
  if (B && B.length > 1) {
    const bC = B[0], bN = col(bC, 'EQUIPAMENTOS'), bQ = col(bC, 'QTD. PREVISTA'), bOE = col(bC, 'OBSERVAÇÕES DA ENTRADA'), bOR = col(bC, 'OBSERVAÇÕES DO REPARO'),
      bRM = col(bC, 'RM'), bEnt = col(bC, 'DATA DE ENTRADA'), bSai = col(bC, 'DATA DE SAÍDA'), bOk = col(bC, 'SERVIÇO CONCLUÍDO');
    let id = 2000;
    for (const r of B.slice(1)) {
      if (vazio(r[bN])) continue;
      const item = { eq: txt(r[bN]), ent: dataISO(r[bEnt]), sai: dataISO(r[bSai]), obsE: txt(r[bOE]), obsR: txt(r[bOR]) };
      bo.push(item);
      const fechado = item.sai || /liberado/i.test(txt(r[bOk]));
      if (fechado) continue;
      const st = /aguardando p/i.test(item.obsR + ' ' + item.obsE) ? 'Aguardando peça' : 'Em reparo';
      mt.push({ id: id++, eq: item.eq, qty: Math.max(1, Math.round(num(r[bQ]) ?? 1)), obs: item.obsE || item.obsR, st, ent: item.ent, rm: vazio(r[bRM]) ? '' : txt(r[bRM]) });
    }
  }

  // ---- indisponíveis
  const I = aba('EQUIPAMENTOS INDISPONÍVEIS'), ind = [];
  if (I && I.length > 1) {
    const iC = I[0], xN = col(iC, 'EQUIPAMENTOS'), xQ = col(iC, 'QTD. PREVISTA'), xM = col(iC, 'OBSERVAÇÕES DA ENTRADA'), xL = col(iC, 'OBSERVAÇÕES'), xD = col(iC, 'DATA DE ENTRADA'), xS = col(iC, 'DATA DE SAÍDA');
    for (const r of I.slice(1)) {
      if (vazio(r[xN]) || dataISO(r[xS])) continue;
      ind.push({ eq: txt(r[xN]), q: Math.max(1, Math.round(num(r[xQ]) ?? 1)), motivo: txt(r[xM]), local: txt(r[xL]), ent: dataISO(r[xD]) });
    }
  }

  // ---- pessoas (sugestão para criar os logins) e checklists
  const P = aba('MASTER_RESPONSAVEIS'), ppl = [];
  if (P && P.length > 1) {
    const pC = P[0], pN = col(pC, 'NOME'), pF = col(pC, 'FUNCAO', 'FUNÇÃO'), pA = col(pC, 'ATIVO');
    for (const r of P.slice(1)) if (!vazio(r[pN]) && !/^n/i.test(txt(r[pA]))) ppl.push({ n: txt(r[pN]), f: SETOR(r[pF]), funcao: txt(r[pF]) });
  }
  const chk = {};
  for (const [k, n] of [['Diário', 'CHECKLIST_DIARIO'], ['Semanal', 'CHECKLIST_SEMANAL'], ['Mensal', 'CHECKLIST_MENSAL']]) {
    const C = aba(n);
    if (C) chk[k] = C.map(r => txt(r[0]).replace(/^□\s*/, '')).filter(Boolean);
  }

  // conferências
  const semCatalogo = [...new Set(res.map(r => r[4]).filter(n => !nomes.has(n)))];
  if (semCatalogo.length) avisos.push(`${semCatalogo.length} nome(s) de equipamento nas reservas não existem na aba EQUIPAMENTOS (entram sem vínculo): ${semCatalogo.slice(0, 10).join('; ')}${semCatalogo.length > 10 ? '…' : ''}`);

  return { D: { eq, ppl, ex: [], mt, res, bo, ind, spec, chk, kit, canc, unm }, avisos };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const src = process.argv[2];
  if (!src) { console.error('Uso: node scripts/import/planilha-para-data.mjs "planilha/arquivo.xlsx"'); process.exit(1); }
  const out = resolve(dirname(fileURLToPath(import.meta.url)), 'out');
  const { D, avisos } = lerPlanilha(XLSX.read(readFileSync(src)));
  mkdirSync(out, { recursive: true });
  writeFileSync(resolve(out, 'data.json'), JSON.stringify(D));
  const c = s => D.res.filter(r => r[0] === s).length;
  console.log(`data.json: ${D.eq.length} equipamentos · ${D.res.length} linhas de reserva (ALUGADO ${c('ALUGADO')}, RESERVADO ${c('RESERVADO')}, PRÉ-RESERVA ${c('PRÉ-RESERVA')}, DEVOLVIDO ${c('DEVOLVIDO')}) · ${D.canc.length} cancelamentos · ${Object.keys(D.kit).length} kits (+${Object.keys(D.unm).length} sem vínculo) · ${Object.keys(D.spec).length} fichas · ${D.mt.length} manutenções abertas · ${D.ind.length} indisponíveis · ${D.ppl.length} pessoas`);
  for (const a of avisos) console.log('AVISO: ' + a);
}
