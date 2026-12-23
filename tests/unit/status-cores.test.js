import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { st } from '../../app/src/state.js';
import { rmStatEx, rmStat } from '../../app/src/domain/status.js';

test('cada status da RM tem a sua cor; vermelho só para o que pede atenção', () => {
  st.S = { ...(st.S || {}), ex: [], bo: [] };
  const x = (phase, o) => rmStatEx({ id: 'e1', phase, sp: '2020-01-01', rp: '2999-01-01', items: [], ...o });
  const k = '9|J|2999-01-01|2999-01-02';
  const L = [rmStat(k, 'PRÉ-RESERVA'), rmStat(k, 'RESERVADO'), x('SEPARACAO'), x('CONFERINDO_SAIDA'), x('EM_CAMPO'), x('CONFERINDO_RETORNO'),
    x('CONFERINDO_RETORNO', { rets: [{}] }), x('ENCERRADA'), rmStat(k, 'CANCELADO'), x('EM_CAMPO', { rp: '2020-01-02' })];
  expect(new Set(L.map(s => s.c)).size).toBe(L.length);
  expect(L.at(-1)).toMatchObject({ t: 'Alugado · atrasado', c: 'bad' });
  const css = readFileSync('app/src/styles.css', 'utf8');
  for (const s of L.filter(s => s.c.startsWith('s-'))) expect(css).toContain(`.${s.c}{--sc:`);
});
