// Plano de gravação das reservas: as telas guardam uma linha por equipamento (S.res); o banco guarda
// reservas (grupo: RM, job, vendedor, datas, status, motivo) e seus itens. Função pura.
import { reservaDe, itemLinha } from './adaptadores.js';

const uuid = () => globalThis.crypto.randomUUID();
const assin = it => JSON.stringify(reservaDe(it));
const linha = (it, rid) => JSON.stringify({ ...itemLinha(it), reserva_id: rid });

// ids únicos (uma cópia feita com JSON vira item novo); devolve os ids
export function idsUnicos(lista) {
  const vistos = new Set();
  for (const i of lista) { if (!i._id || vistos.has(i._id)) i._id = uuid(); vistos.add(i._id); }
  return vistos;
}

// antes: itens confirmados pelo servidor (cópias); depois: S.res atual; versoes: reserva_id → atualizado_em.
export function planoReservas(antes, depois, versoes) {
  const A = new Map(antes.map(i => [i._id, i]));
  const sigAntes = new Map();
  for (const i of antes) if (!sigAntes.has(i._rid)) sigAntes.set(i._rid, assin(i));

  const vistos = idsUnicos(depois);

  // grupos pela assinatura, na ordem em que aparecem
  const grupos = new Map();
  for (const i of depois) { const s = assin(i); if (!grupos.has(s)) grupos.set(s, []); grupos.get(s).push(i); }

  const tomados = new Set(), atribuir = new Map(), rid = new Map();
  for (const [s, itens] of grupos) {
    const freq = new Map();
    // só itens já gravados votam (uma cópia leva o _rid do original, mas não é dela)
    for (const i of itens) if (A.has(i._id) && sigAntes.has(i._rid) && !tomados.has(i._rid)) freq.set(i._rid, (freq.get(i._rid) || 0) + 1);
    const escolhido = [...freq].sort((a, b) => b[1] - a[1])[0]?.[0] || uuid();
    tomados.add(escolhido); rid.set(s, escolhido);
  }

  const plano = { reservas: [], itens: [], apagar_itens: [], apagar_reservas: [], bases: {} };
  const base = r => (versoes.has(r) ? versoes.get(r) : null);
  const exigir = r => { if (r && sigAntes.has(r) && versoes.has(r)) plano.bases[r] = versoes.get(r); };

  for (const [s, itens] of grupos) {
    const r = rid.get(s);
    if (!sigAntes.has(r) || sigAntes.get(r) !== s) plano.reservas.push({ id: r, base: sigAntes.has(r) ? base(r) : null, ...reservaDe(itens[0]) });
    for (const i of itens) {
      atribuir.set(i._id, r);
      const a = A.get(i._id);
      if (!a || linha(a, a._rid) !== linha(i, r)) {
        plano.itens.push({ ...itemLinha(i), reserva_id: r });
        if (a) exigir(a._rid);
        exigir(r);
      }
    }
  }
  for (const a of antes) if (!vistos.has(a._id)) { plano.apagar_itens.push(a._id); exigir(a._rid); }
  for (const r of sigAntes.keys()) if (!tomados.has(r)) { plano.apagar_reservas.push({ id: r, base: base(r) }); delete plano.bases[r]; }
  // reservas que já vão com base própria não precisam repetir em bases
  for (const r of plano.reservas) if (r.base) delete plano.bases[r.id];

  const vazio = !plano.reservas.length && !plano.itens.length && !plano.apagar_itens.length && !plano.apagar_reservas.length;
  return { plano, vazio, atribuir };
}
