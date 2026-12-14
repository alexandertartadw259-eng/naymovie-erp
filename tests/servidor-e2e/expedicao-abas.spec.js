import { test, expect } from '@playwright/test';

// Expedição em abas: cada item fica na aba da sua etapa (Separação, Conferência de saída, Alugado, Retorno, Devolvido).
const sql = (page, q, p = []) => page.evaluate(([q, p]) => globalThis.__pg.query(q, p).then(r => r.rows), [q, p]);
test.use({ actionTimeout: 15000 });

async function abrir(page) {
  const erros = [];
  page.on('pageerror', e => erros.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') erros.push('console: ' + m.text()); });
  page.on('dialog', x => x.accept());
  await page.goto('/');
  await expect(page.locator('#lg button[data-u="admin"]')).toBeVisible({ timeout: 90000 });
  await page.evaluate(() => { const s = globalThis.say; globalThis.say = m => { (globalThis.__avisos ||= []).push(m); return s(m); }; });
  return erros;
}
async function entrar(page, login) {
  if (await page.locator('#lg').isHidden()) await page.evaluate(() => logout());
  await page.locator(`#lg button[data-u="${login}"]`).click();
  await expect(page.locator('#lg')).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.body.innerText.includes('Carregando dados') === false && !!globalThis.U)).toBe(true);
}
async function sincronizado(page) {
  await page.waitForTimeout(900);
  await expect.poll(() => page.evaluate(() => !st.store.pendente()), { timeout: 15000 }).toBe(true);
}
const avisos = page => page.evaluate(() => globalThis.__avisos || []);
const recusas = page => page.evaluate(() => (globalThis.__avisos || []).filter(m => /permiss|alterou|Não foi possível|Falha|inválido|Só há/i.test(m)));

// Grava no banco (como outro aparelho) os equipamentos e uma reserva com um de cada; entra como Expedição e abre a RM.
async function rmEmSeparacao(page, rm, eqs) {
  await page.evaluate(async ({ rm, eqs }) => {
    const ins = async (tab, row) => {
      const cols = Object.keys(row).map(c => '"' + c + '"').join(', ');
      return (await __pg.query(`insert into public.${tab} (${cols}) select ${cols} from jsonb_populate_record(null::public.${tab}, $1::jsonb) returning to_jsonb(${tab}.*) j`, [JSON.stringify(row)])).rows[0].j;
    };
    for (const n of eqs) await ins('equipamentos', { nome: n, tipo: 'Teste', qtd: 3 });
    const r = await ins('reservas', { rm, job: 'ABAS ' + rm, vendedor: 'Ana', carregamento: '2031-06-10', devolucao: '2031-06-12', status: 'RESERVADO' });
    for (const n of eqs.slice(0, 2)) await ins('reserva_itens', { reserva_id: r.id, equipamento: n, qtd: 1, extra: {} });
  }, { rm, eqs });
  await entrar(page, 'expedicao');
  await expect.poll(() => page.evaluate(rm => RESA().some(r => r.rm == rm), rm)).toBe(true);
  await page.evaluate(rm => exFromRes(rk(RESA().find(r => r.rm == rm)), 's'), rm);
  await sincronizado(page);
  expect(await page.evaluate(() => view == 'exd' && EX(cx).phase)).toBe('SEPARACAO');
  await page.locator('#v button', { hasText: 'Mostrar itens' }).first().click();
}
const abas = page => page.locator('#v .tabs.abas button');
const contagens = page => abas(page).evaluateAll(bs => bs.map(b => b.childNodes[0].textContent + ' ' + b.querySelector('b').textContent));
const aba = (page, nome) => abas(page).filter({ hasText: nome });
const linha = (page, eq) => page.locator('#v .li:not(.sub)', { hasText: eq });
const fase = page => page.evaluate(() => EX(cx).phase);
const acrescentar = (page, eq) => page.evaluate(eq => {
  const x = EX(cx); x.items.push({ id: Date.now(), eq, qty: 1, es: '', er: '', os_o: '', or_o: '', add: { por: 'Ana', em: Date.now() } }); save(); render();
}, eq);

test('abas aparecem com contagem', async ({ page }) => {
  const erros = await abrir(page);
  await rmEmSeparacao(page, '9801', ['Abas Spot A1', 'Abas Spot B1']);
  expect(await contagens(page)).toEqual(['Separação 2', 'Conferência de saída 0', 'Alugado 0', 'Retorno 0', 'Devolvido 0']);
  await expect(aba(page, 'Separação')).toHaveClass(/on/);
  await expect(linha(page, 'Abas Spot A1')).toBeVisible();
  await expect(linha(page, 'Abas Spot B1')).toBeVisible();
  await expect(page.locator('#v .tabs.abas .dot')).toHaveCount(0);
  // outra aba: vazia
  await aba(page, 'Alugado').click();
  await expect(aba(page, 'Alugado')).toHaveClass(/on/);
  await expect(page.locator('#v .li')).toHaveCount(0);
  await expect(page.locator('#v')).toContainText('Nenhum item nesta aba.');
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('confirmar item na Separação move para Conferência de saída', async ({ page }) => {
  const erros = await abrir(page);
  await rmEmSeparacao(page, '9802', ['Abas Spot A2', 'Abas Spot B2']);
  await linha(page, 'Abas Spot A2').locator('.b-conf').click();
  expect(await contagens(page)).toEqual(['Separação 1', 'Conferência de saída 1', 'Alugado 0', 'Retorno 0', 'Devolvido 0']);
  expect(await fase(page)).toBe('SEPARACAO');
  await expect(linha(page, 'Abas Spot A2')).toHaveCount(0);
  await aba(page, 'Conferência de saída').click();
  await expect(linha(page, 'Abas Spot A2')).toBeVisible();
  await expect(linha(page, 'Abas Spot B2')).toHaveCount(0);
  // na aba Saída a linha grava a marca s, mesmo com a RM ainda na Separação
  await linha(page, 'Abas Spot A2').locator('.b-conf').click();
  const marcas = await page.evaluate(() => EX(cx).items.map(t => [t.eq, Object.keys(t.cf || {}).sort().join('')]).sort((a, b) => a[0].localeCompare(b[0])));
  expect(marcas).toEqual([['Abas Spot A2', 'ps'], ['Abas Spot B2', '']]);
  await sincronizado(page);
  expect(await sql(page, `select l.fase, l.status from exp_linhas l join exp_itens i on i.id = l.exp_item_id join expedicoes e on e.id = i.expedicao_id where e.rm = '9802' and i.equipamento = 'Abas Spot A2' order by l.fase`))
    .toEqual([{ fase: 'p', status: 'conf' }, { fase: 's', status: 'conf' }]);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('separação vazia muda a fase para Conferência de saída', async ({ page }) => {
  const erros = await abrir(page);
  await rmEmSeparacao(page, '9803', ['Abas Spot A3', 'Abas Spot B3']);
  await page.locator('#v button', { hasText: 'Confirmar todos os pendentes' }).first().click();
  await expect.poll(() => fase(page)).toBe('CONFERINDO_SAIDA');
  expect(await page.evaluate(() => EX(cx).log.map(l => l.t))).toContain('Separação conferida · Fase: Conferência de saída');
  expect(await contagens(page)).toEqual(['Separação 0', 'Conferência de saída 2', 'Alugado 0', 'Retorno 0', 'Devolvido 0']);
  await expect(aba(page, 'Conferência de saída')).toHaveClass(/on/);
  await expect(page.locator('#v button', { hasText: 'Confirmar saída' })).toBeVisible();
  await sincronizado(page);
  expect(await sql(page, `select fase from expedicoes where rm = '9803'`)).toEqual([{ fase: 'CONFERINDO_SAIDA' }]);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('acréscimo na saída volta para Separação', async ({ page }) => {
  const erros = await abrir(page);
  await rmEmSeparacao(page, '9804', ['Abas Spot A4', 'Abas Spot B4', 'Abas Spot C4']);
  await page.locator('#v button', { hasText: 'Confirmar todos os pendentes' }).first().click();
  await expect.poll(() => fase(page)).toBe('CONFERINDO_SAIDA');
  await page.locator('#v button', { hasText: 'Confirmar todos os pendentes' }).first().click();   // saída dos dois
  await acrescentar(page, 'Abas Spot C4');
  expect(await contagens(page)).toEqual(['Separação 1', 'Conferência de saída 2', 'Alugado 0', 'Retorno 0', 'Devolvido 0']);
  await expect(aba(page, 'Separação').locator('.dot')).toHaveCount(1);
  await aba(page, 'Separação').click();
  const novo = linha(page, 'Abas Spot C4');
  await expect(novo).toBeVisible();
  await expect(novo.locator('.chip', { hasText: 'NOVO' })).toBeVisible();
  const hora = await page.evaluate(() => new Date(EX(cx).items.at(-1).add.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
  await expect(novo).toContainText('acrescentado por Ana · ' + hora);
  await page.evaluate(() => { globalThis.__avisos = []; });
  await page.locator('#v button', { hasText: 'Confirmar saída' }).click();
  await expect.poll(() => avisos(page)).toContain('Separe ou guarde os itens da aba Separação antes de confirmar a saída');
  await expect(page.locator('#dlg')).toBeHidden();
  expect(await fase(page)).toBe('CONFERINDO_SAIDA');
  expect(await page.evaluate(() => saidaBloqueio(EX(cx)))).toBe('Separe ou guarde os itens da aba Separação antes de confirmar a saída');
  expect(erros).toEqual([]);
});

test('conferido não muda quando um item é acrescentado', async ({ page }) => {
  const erros = await abrir(page);
  await rmEmSeparacao(page, '9805', ['Abas Spot A5', 'Abas Spot B5', 'Abas Spot C5']);
  await page.locator('#v button', { hasText: 'Confirmar todos os pendentes' }).first().click();
  await expect.poll(() => fase(page)).toBe('CONFERINDO_SAIDA');
  await linha(page, 'Abas Spot A5').locator('.b-conf').click();             // saída de um só
  const antes = await page.evaluate(() => JSON.stringify(EX(cx).items.map(t => [t.eq, t.cf.s || null, t.es])));
  await acrescentar(page, 'Abas Spot C5');
  expect(await page.evaluate(() => saidaBloqueio(EX(cx)))).toBe('Separe ou guarde os itens da aba Separação antes de confirmar a saída');
  await aba(page, 'Separação').click();
  await linha(page, 'Abas Spot C5').locator('.b-conf').click();             // separa o acrescentado
  expect(await fase(page)).toBe('CONFERINDO_SAIDA');
  expect(await contagens(page)).toEqual(['Separação 0', 'Conferência de saída 3', 'Alugado 0', 'Retorno 0', 'Devolvido 0']);
  const depois = await page.evaluate(() => EX(cx).items.map(t => [t.eq, t.cf.s || null, t.es]));
  expect(JSON.stringify(depois.slice(0, 2))).toBe(antes);
  expect(depois[2][0]).toBe('Abas Spot C5');
  expect(depois[2][1]).toBeNull();                                          // o acrescentado ainda vai ser conferido na saída
  expect(await page.evaluate(() => EX(cx).items.at(-1).cf.p.st)).toBe('conf');
  expect(await page.evaluate(() => saidaBloqueio(EX(cx)))).toBeNull();
  await sincronizado(page);
  expect(await sql(page, `select i.equipamento eq, l.status from exp_linhas l join exp_itens i on i.id = l.exp_item_id join expedicoes e on e.id = i.expedicao_id where e.rm = '9805' and l.fase = 's' order by i.equipamento`))
    .toEqual([{ eq: 'Abas Spot A5', status: 'conf' }]);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});
