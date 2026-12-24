import { test, expect } from '@playwright/test';
import { confirmaExclusao } from '../e2e/helpers.js';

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
async function rmEmSeparacao(page, rm, eqs, qtd = 3) {
  await page.evaluate(async ({ rm, eqs, qtd }) => {
    const ins = async (tab, row) => {
      const cols = Object.keys(row).map(c => '"' + c + '"').join(', ');
      return (await __pg.query(`insert into public.${tab} (${cols}) select ${cols} from jsonb_populate_record(null::public.${tab}, $1::jsonb) returning to_jsonb(${tab}.*) j`, [JSON.stringify(row)])).rows[0].j;
    };
    for (const n of eqs) await ins('equipamentos', { nome: n, tipo: 'Teste', qtd });
    const r = await ins('reservas', { rm, job: 'ABAS ' + rm, vendedor: 'Ana', carregamento: '2031-06-10', devolucao: '2031-06-12', status: 'RESERVADO' });
    for (const n of eqs.slice(0, 2)) await ins('reserva_itens', { reserva_id: r.id, equipamento: n, qtd: 1, extra: {} });
  }, { rm, eqs, qtd });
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

// ---- acrescentar, retirar, guardar e parceiro ----
const acrPreencher = async (page, eq, q) => { await page.locator('#acr_eq').fill(eq); await page.locator('#acr_q').fill(String(q)); };
const reservaItem = (page, rm, eq) => sql(page, `select ri.qtd, ri.origem, ri.fornecedor from reserva_itens ri join reservas r on r.id = ri.reserva_id where r.rm = '${rm}' and ri.equipamento = '${eq}' order by ri.origem`);
const livre = (page, eq) => page.evaluate(eq => { const x = EX(cx); return use(eq, x.sp, x.rp).free; }, eq);
const abrirRM = (page, rm) => page.evaluate(rm => { openEx(S.ex.find(e => e.rm == rm).id); }, rm);
// tirar item antes da saída é só da Gestão/Diretoria (2026-12-23): troca para a Gestão e abre a RM com os itens
async function comoGestao(page, rm) {
  await sincronizado(page);
  await entrar(page, 'gestao');
  await expect.poll(() => page.evaluate(rm => S.ex.some(e => e.rm == rm), rm)).toBe(true);
  await abrirRM(page, rm);
  await page.evaluate(() => { EXI[cx] = true; render(); });
}
const retirarLinha = async (page, eq) => { await linha(page, eq).locator('button.exb', { hasText: 'Excluir' }).click(); await confirmaExclusao(page, {}); };

test('acrescentar com estoque entra NOVO e soma na reserva', async ({ page }) => {
  const erros = await abrir(page);
  await rmEmSeparacao(page, '9806', ['Abas Spot A6', 'Abas Spot B6', 'Abas Spot C6']);
  await page.locator('#v button', { hasText: '+ Adicionar item' }).click();
  await acrPreencher(page, 'Abas Spot B6', 2);
  await page.locator('#dlg button', { hasText: 'Acrescentar' }).click();
  await expect(page.locator('#dlg')).toBeHidden();
  const it = (await page.evaluate(() => EX(cx).items.map(t => [t.eq, t.qty, !!t.add]))).sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1]);
  expect(it).toEqual([['Abas Spot A6', 1, false], ['Abas Spot B6', 1, false], ['Abas Spot B6', 2, true]]);
  expect(await contagens(page)).toEqual(['Separação 3', 'Conferência de saída 0', 'Alugado 0', 'Retorno 0', 'Devolvido 0']);
  await expect(linha(page, 'Abas Spot B6').locator('.chip', { hasText: 'NOVO' })).toHaveCount(1);
  await sincronizado(page);
  expect(await reservaItem(page, '9806', 'Abas Spot B6')).toEqual([{ qtd: 3, origem: 'PRÓPRIO', fornecedor: null }]);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('acrescentar sem estoque recusa e locação pega de parceiro', async ({ page }) => {
  const erros = await abrir(page);
  await rmEmSeparacao(page, '9807', ['Abas Spot A7', 'Abas Spot B7'], 1);
  await page.evaluate(() => acrDlg());
  await acrPreencher(page, 'Abas Spot A7', 1);
  await page.locator('#dlg button', { hasText: 'Acrescentar' }).click();
  await expect(page.locator('#dlg')).toContainText('Sem estoque próprio de ');
  await expect(page.locator('#dlg')).toContainText('Recomendar parceiro');
  expect(await page.evaluate(() => EX(cx).items.length)).toBe(2);
  await page.locator('#dlg button', { hasText: 'Voltar' }).click();
  await sincronizado(page);
  await entrar(page, 'locacao');
  await abrirRM(page, '9807');
  await page.evaluate(() => acrDlg());
  await acrPreencher(page, 'Abas Spot A7', 1);
  await page.locator('#dlg button', { hasText: 'Acrescentar' }).click();
  await expect(page.locator('#dlg')).toContainText('Pegar de parceiro');
  await page.locator('#acr_fn').fill('Parceiro Luz');
  await page.locator('#dlg button', { hasText: 'Pegar de parceiro' }).click();
  expect(await page.evaluate(() => EX(cx).items.length)).toBe(2);   // parceiro não cria item na expedição
  await sincronizado(page);
  expect(await reservaItem(page, '9807', 'Abas Spot A7')).toEqual([
    { qtd: 1, origem: 'PARCEIRO', fornecedor: 'Parceiro Luz' }, { qtd: 1, origem: 'PRÓPRIO', fornecedor: null }]);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('expedição recomenda parceiro e locação aprova', async ({ page }) => {
  const erros = await abrir(page);
  await rmEmSeparacao(page, '9808', ['Abas Spot A8', 'Abas Spot B8'], 1);
  await page.evaluate(() => acrDlg());
  await acrPreencher(page, 'Abas Spot A8', 1);
  await page.locator('#dlg button', { hasText: 'Acrescentar' }).click();
  await page.locator('#dlg button', { hasText: 'Recomendar parceiro' }).click();
  expect(await page.evaluate(() => EX(cx).pend.map(p => [p.eq, p.q]))).toEqual([['Abas Spot A8', 1]]);
  await expect(page.locator('#v')).toContainText('Aguardando Locação: pegar de parceiro');
  await expect(page.locator('#v button', { hasText: 'Aprovar parceiro' })).toHaveCount(0);   // a Expedição não aprova
  expect(await page.evaluate(() => saidaBloqueio({ ...EX(cx), phase: 'CONFERINDO_SAIDA' }))).toBe('Há item aguardando a Locação: aprove ou recuse antes da saída');
  await sincronizado(page);
  await entrar(page, 'locacao');
  await abrirRM(page, '9808');
  await expect(page.locator('#v')).toContainText('Aguardando Locação: pegar de parceiro');
  await page.locator('#v button', { hasText: 'Aprovar parceiro' }).click();
  await page.locator('#pa_fn').fill('Parceiro Sol');
  await page.locator('#dlg button', { hasText: 'Aprovar parceiro' }).click();
  expect(await page.evaluate(() => EX(cx).pend.length)).toBe(0);
  await sincronizado(page);
  expect(await reservaItem(page, '9808', 'Abas Spot A8')).toEqual([
    { qtd: 1, origem: 'PARCEIRO', fornecedor: 'Parceiro Sol' }, { qtd: 1, origem: 'PRÓPRIO', fornecedor: null }]);
  expect(await page.evaluate(() => EX(cx).log.map(l => l.t).filter(t => /parceiro/i.test(t)).length)).toBeGreaterThanOrEqual(2);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('recusar pedido de parceiro tira o pendente', async ({ page }) => {
  const erros = await abrir(page);
  await rmEmSeparacao(page, '9809', ['Abas Spot A9', 'Abas Spot B9'], 1);
  await page.evaluate(() => { EX(cx).pend = [{ eq: 'Abas Spot A9', q: 1, por: 'Ana', em: Date.now() }]; save(); });
  await sincronizado(page);
  await entrar(page, 'locacao');
  await abrirRM(page, '9809');
  await page.locator('#v button', { hasText: 'Recusar' }).click();
  expect(await page.evaluate(() => EX(cx).pend.length)).toBe(0);
  expect(await page.evaluate(() => EX(cx).log.at(-1).t)).toContain('Abas Spot A9');
  expect(erros).toEqual([]);
});

test('retirar antes de separar some e libera', async ({ page }) => {
  const erros = await abrir(page);
  await rmEmSeparacao(page, '9810', ['Abas Spot A10', 'Abas Spot B10', 'Abas Spot C10']);
  await page.evaluate(() => acrDlg());
  await acrPreencher(page, 'Abas Spot C10', 1);
  await page.locator('#dlg button', { hasText: 'Acrescentar' }).click();
  const antes = await livre(page, 'Abas Spot C10');
  expect(await page.evaluate(() => EX(cx).items.length)).toBe(3);
  await comoGestao(page, '9810');
  await expect(linha(page, 'Abas Spot C10').locator('button', { hasText: 'Retirar' })).toHaveCount(0);
  await retirarLinha(page, 'Abas Spot C10');
  expect(await page.evaluate(() => EX(cx).items.map(t => t.eq).sort())).toEqual(['Abas Spot A10', 'Abas Spot B10']);
  expect(await livre(page, 'Abas Spot C10')).toBe(antes + 1);
  await sincronizado(page);
  expect(await reservaItem(page, '9810', 'Abas Spot C10')).toEqual([]);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('retirado só libera no guardei', async ({ page }) => {
  const erros = await abrir(page);
  await rmEmSeparacao(page, '9811', ['Abas Spot A11', 'Abas Spot B11']);
  await linha(page, 'Abas Spot A11').locator('.b-conf').click();   // separado
  const antes = await livre(page, 'Abas Spot A11');
  await comoGestao(page, '9811');
  await aba(page, 'Conferência de saída').click();
  await retirarLinha(page, 'Abas Spot A11');
  const t = await page.evaluate(() => EX(cx).items.find(i => i.eq == 'Abas Spot A11').ret);
  expect(t).toMatchObject({ por: expect.any(String), em: expect.any(Number) });
  expect(await livre(page, 'Abas Spot A11')).toBe(antes);           // ainda ocupa
  await aba(page, 'Separação').click();
  await expect(linha(page, 'Abas Spot A11').locator('.chip', { hasText: 'RETIRADO' })).toBeVisible();
  await linha(page, 'Abas Spot A11').locator('button', { hasText: 'Guardei na prateleira' }).click();
  expect(await livre(page, 'Abas Spot A11')).toBe(antes + 1);
  expect(await page.evaluate(() => EX(cx).items.map(i => i.eq))).toEqual(['Abas Spot B11']);
  expect(await page.evaluate(() => EX(cx).log.map(l => l.t))).toContain('Guardado na prateleira: Abas Spot A11 ×1 · autorizado pela Gestão');   // feito pela Gestão
  await sincronizado(page);
  expect(await reservaItem(page, '9811', 'Abas Spot A11')).toEqual([]);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('saída bloqueada com pedido pendente', async ({ page }) => {
  const erros = await abrir(page);
  await rmEmSeparacao(page, '9812', ['Abas Spot A12', 'Abas Spot B12']);
  await page.locator('#v button', { hasText: 'Confirmar todos os pendentes' }).first().click();
  await expect.poll(() => fase(page)).toBe('CONFERINDO_SAIDA');
  await page.evaluate(() => acrDlg());
  await acrPreencher(page, 'Abas Spot A12', 3);
  await page.locator('#dlg button', { hasText: 'Acrescentar' }).click();
  await page.locator('#dlg button', { hasText: 'Recomendar parceiro' }).click();
  await page.evaluate(() => { globalThis.__avisos = []; });
  await page.locator('#v button', { hasText: 'Confirmar saída' }).click();
  await expect.poll(() => avisos(page)).toContain('Há item aguardando a Locação: aprove ou recuse antes da saída');
  expect(await fase(page)).toBe('CONFERINDO_SAIDA');
  expect(erros).toEqual([]);
});

// ---- trava depois da saída e complemento N°/B ----
const TRAVA = 'RM já saiu: só a Gestão edita ou cancela.';
const pessoaOk = async (page, nome) => {
  await page.locator('#dlg #pn').fill(nome);
  await page.locator('#dlg #pd').fill('123');
  await page.locator('#dlg button', { hasText: 'Confirmar' }).click();
};
// separa, confere e libera a saída como Expedição; deixa a RM em EM_CAMPO
async function rmSaiu(page, rm, eqs) {
  await rmEmSeparacao(page, rm, eqs);
  await page.locator('#v button', { hasText: 'Confirmar todos os pendentes' }).first().click();
  await expect.poll(() => fase(page)).toBe('CONFERINDO_SAIDA');
  await page.locator('#v button', { hasText: 'Confirmar todos os pendentes' }).first().click();
  await page.locator('#v button[onclick="advance()"]').click();
  await pessoaOk(page, 'JOÃO RETIRA');
  await expect.poll(() => fase(page)).toBe('EM_CAMPO');
  await sincronizado(page);
}

test('depois da saída, expedição não vê Editar e Cancelar', async ({ page }) => {
  const erros = await abrir(page);
  await rmSaiu(page, '9820', ['Abas Spot A20', 'Abas Spot B20']);
  await expect(page.locator('#v button[onclick="exEdit()"]')).toHaveCount(0);
  await expect(page.locator('#v button[onclick="exCanc()"]')).toHaveCount(0);
  await expect(page.locator('#v button', { hasText: '+ Adicionar item' })).toHaveCount(0);
  await expect(page.locator('#v button', { hasText: 'Retirar' })).toHaveCount(0);
  await expect(page.locator('#v button[onclick="advance()"]')).toBeVisible();   // o retorno continua
  await entrar(page, 'gestao');
  await abrirRM(page, '9820');
  await expect(page.locator('#v button[onclick="exEdit()"]')).toHaveCount(1);
  await expect(page.locator('#v button[onclick="exCanc()"]')).toHaveCount(1);
  expect(erros).toEqual([]);
});

test('exEdit direto mostra a mensagem da trava', async ({ page }) => {
  const erros = await abrir(page);
  await rmSaiu(page, '9821', ['Abas Spot A21', 'Abas Spot B21']);
  for (const f of ['exEdit()', 'exCanc()', 'acrDlg()', `retirar(EX(cx).items[0].id)`]) {
    await page.evaluate(() => { globalThis.__avisos = []; });
    await page.evaluate(f => eval(f), f);
    await expect.poll(() => avisos(page)).toContain(TRAVA);
    await expect(page.locator('#dlg')).toBeHidden();
  }
  expect(await page.evaluate(() => EX(cx).items.length)).toBe(2);
  // reserva ALUGADO: editar direto também recusa
  await page.evaluate(() => { globalThis.__avisos = []; });
  await page.evaluate(() => { const k = rk(RESA().find(r => r.rm == '9821')); RF = 'a'; RGL = resGroups(); resEditar(RGL.findIndex(g => g.k == k)); });
  await expect.poll(() => avisos(page)).toContain(TRAVA);
  await expect(page.locator('#dlg')).toBeHidden();
  expect(erros).toEqual([]);
});

test('gestão edita RM que já saiu', async ({ page }) => {
  const erros = await abrir(page);
  await rmSaiu(page, '9822', ['Abas Spot A22', 'Abas Spot B22']);
  await entrar(page, 'gestao');
  await abrirRM(page, '9822');
  await page.locator('#v button[onclick="exEdit()"]').click();
  await page.locator('#ej').fill('ABAS EDITADA 9822');
  await page.locator('#dlg button', { hasText: 'Salvar alterações' }).click();
  await sincronizado(page);
  expect(await sql(page, `select job from expedicoes where rm = '9822'`)).toEqual([{ job: 'ABAS EDITADA 9822' }]);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('retorno passa pela trava', async ({ page }) => {
  const erros = await abrir(page);
  await rmSaiu(page, '9823', ['Abas Spot A23', 'Abas Spot B23']);
  await page.locator('#v button[onclick="advance()"]').click();
  await pessoaOk(page, 'MARIA DEVOLVE');
  await expect.poll(() => fase(page)).toBe('CONFERINDO_RETORNO');
  await page.locator('#v button', { hasText: 'Confirmar todos os pendentes' }).first().click();
  await sincronizado(page);
  // na data da devolução: finaliza com tudo conferido. O relógio vai para o dia da devolução
  // (mudar a data da RM depois da saída é recusado pelo banco: só a Gestão edita).
  { const rp = await page.evaluate(() => EX(cx).rp); await page.clock.setFixedTime(new Date(rp + 'T12:00:00')); }
  await page.evaluate(() => exClose());
  await page.locator('#dlg button', { hasText: /Encerrar/ }).last().click();
  await sincronizado(page);
  expect(await sql(page, `select fase from expedicoes where rm = '9823'`)).toEqual([{ fase: 'ENCERRADA' }]);
  expect(await recusas(page)).toEqual([]);
  expect(await avisos(page)).not.toContain(TRAVA);
  expect(erros).toEqual([]);
});

test('locação cria complemento 13614/B e depois /C', async ({ page }) => {
  const erros = await abrir(page);
  await rmSaiu(page, '13614', ['Abas Spot A24', 'Abas Spot B24']);
  await entrar(page, 'locacao');
  await abrirRM(page, '13614');
  expect(await page.evaluate(() => compLetra('13614'))).toBe('B');
  for (const l of ['B', 'C']) {
    await page.locator('#v button', { hasText: `+ Criar complemento RM 13614/${l}` }).click();
    await expect(page.locator('#dlg')).toBeVisible();
    expect(await page.evaluate(() => [RN.rm, RN.job, RN.s])).toEqual([`13614/${l}`, 'ABAS 13614', 'RESERVADO']);
    await page.evaluate(() => { RN.l[0].eq = 'Abas Spot A24'; resR(); });
    await page.locator('#dlg button', { hasText: 'Salvar reserva' }).click();
    await expect(page.locator('#dlg')).toBeHidden();
    await sincronizado(page);
  }
  expect(await sql(page, `select rm from reservas where rm like '13614/%' order by rm`)).toEqual([{ rm: '13614/B' }, { rm: '13614/C' }]);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('links entre RM e complemento', async ({ page }) => {
  const erros = await abrir(page);
  await rmSaiu(page, '9825', ['Abas Spot A25', 'Abas Spot B25']);
  await page.evaluate(() => { const x = EX(cx); S.ex.push({ ...JSON.parse(JSON.stringify(x)), id: 'cmp9825', rm: '9825/B', phase: 'SEPARACAO', items: [] }); render(); });
  await expect(page.locator('#v')).toContainText('Complementos: RM 9825/B');
  await page.locator('#v a', { hasText: 'RM 9825/B' }).click();
  expect(await page.evaluate(() => EX(cx).rm)).toBe('9825/B');
  await expect(page.locator('#v')).toContainText('Complemento de RM 9825');
  await page.locator('#v a', { hasText: 'RM 9825' }).first().click();
  expect(await page.evaluate(() => EX(cx).rm)).toBe('9825');
  expect(erros).toEqual([]);
});

// ---- revisão final: caminhos antigos de acrescentar, trava das reservas, pedido por chave e XSS ----
// o diálogo antigo de "Adicionar item" (equipamento por quantidade) e o botão Adicionar
const adicionarAntigo = (page, eq, q) => page.evaluate(([eq, q]) => {
  dlg(`<h2>Adicionar item</h2><select id="ie"><option value="${esc(eq)}">${esc(eq)}</option></select><div id="iu"></div><div id="iqw"><input id="iq" type="number" value="${q}"></div>`);
  itemSave();
}, [eq, q]);

test('Adicionar item e QR na Conferência de saída entram NOVO na Separação, com a reserva', async ({ page }) => {
  const erros = await abrir(page);
  await rmEmSeparacao(page, '9830', ['Abas Spot A30', 'Abas Spot B30', 'Abas Spot C30', 'Abas Spot D30']);
  await expect(page.locator('#v button', { hasText: /^Adicionar item$/ })).toHaveCount(1);   // antes da conferência: monta a lista
  await page.locator('#v button', { hasText: 'Confirmar todos os pendentes' }).first().click();
  await expect.poll(() => fase(page)).toBe('CONFERINDO_SAIDA');
  await expect(page.locator('#v button', { hasText: /^Adicionar item$/ })).toHaveCount(0);   // depois: só o "+ Adicionar item"
  await adicionarAntigo(page, 'Abas Spot C30', 2);
  // separação por QR de um modelo que não está na RM
  await page.evaluate(() => qrSeparar(null, 'Abas Spot D30', 1, null));
  await page.evaluate(() => { stopCam(); close_(); });
  const its = await page.evaluate(() => EX(cx).items.filter(t => t.add).map(t => [t.eq, t.qty, typeof t.add.em]).sort());
  expect(its).toEqual([['Abas Spot C30', 2, 'number'], ['Abas Spot D30', 1, 'number']]);
  expect(await contagens(page)).toEqual(['Separação 2', 'Conferência de saída 2', 'Alugado 0', 'Retorno 0', 'Devolvido 0']);
  await aba(page, 'Separação').click();
  await expect(linha(page, 'Abas Spot C30').locator('.chip', { hasText: 'NOVO' })).toBeVisible();
  await expect(linha(page, 'Abas Spot D30').locator('.chip', { hasText: 'NOVO' })).toBeVisible();
  expect(await page.evaluate(() => saidaBloqueio(EX(cx)))).toBe('Separe ou guarde os itens da aba Separação antes de confirmar a saída');
  expect(await page.evaluate(() => EX(cx).log.map(l => l.t))).toEqual(expect.arrayContaining(['Item acrescentado: Abas Spot C30 ×2', 'Item acrescentado: Abas Spot D30 ×1']));
  await sincronizado(page);
  expect(await reservaItem(page, '9830', 'Abas Spot C30')).toEqual([{ qtd: 2, origem: 'PRÓPRIO', fornecedor: null }]);
  expect(await reservaItem(page, '9830', 'Abas Spot D30')).toEqual([{ qtd: 1, origem: 'PRÓPRIO', fornecedor: null }]);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('Adicionar item antes da conferência: dentro da reserva não é NOVO; além dela é NOVO e soma', async ({ page }) => {
  const erros = await abrir(page);
  await rmEmSeparacao(page, '9831', ['Abas Spot A31', 'Abas Spot B31', 'Abas Spot C31']);
  // como se a unidade tivesse faltado ao iniciar: o item A sai da lista e volta pelo Adicionar item
  // (tirar linha da expedição é só da Gestão desde a 0017; acrescentar continua livre)
  await comoGestao(page, '9831');
  await page.evaluate(() => { const x = EX(cx); x.items = x.items.filter(t => t.eq != 'Abas Spot A31'); save(); render(); });
  await adicionarAntigo(page, 'Abas Spot A31', 1);
  await adicionarAntigo(page, 'Abas Spot C31', 1);
  const its = await page.evaluate(() => EX(cx).items.map(t => [t.eq, !!t.add]).sort());
  expect(its).toEqual([['Abas Spot A31', false], ['Abas Spot B31', false], ['Abas Spot C31', true]]);
  await sincronizado(page);
  expect(await reservaItem(page, '9831', 'Abas Spot A31')).toEqual([{ qtd: 1, origem: 'PRÓPRIO', fornecedor: null }]);
  expect(await reservaItem(page, '9831', 'Abas Spot C31')).toEqual([{ qtd: 1, origem: 'PRÓPRIO', fornecedor: null }]);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('Adicionar item sem estoque cai no caminho do parceiro', async ({ page }) => {
  const erros = await abrir(page);
  await rmEmSeparacao(page, '9832', ['Abas Spot A32', 'Abas Spot B32'], 1);
  await page.locator('#v button', { hasText: 'Confirmar todos os pendentes' }).first().click();
  await expect.poll(() => fase(page)).toBe('CONFERINDO_SAIDA');
  await adicionarAntigo(page, 'Abas Spot A32', 1);
  await expect(page.locator('#dlg')).toContainText('Sem estoque próprio de ');
  await expect(page.locator('#dlg')).toContainText('Recomendar parceiro');
  expect(await page.evaluate(() => EX(cx).items.length)).toBe(2);
  expect(erros).toEqual([]);
});

test('retirar item com marca s (sem p) fica RETIRADO e Separação vazia anda a fase', async ({ page }) => {
  const erros = await abrir(page);
  await rmEmSeparacao(page, '9833', ['Abas Spot A33', 'Abas Spot B33']);
  // item antigo: marca s sem p (como a saída antiga gravava)
  await comoGestao(page, '9833');
  await page.evaluate(() => { const t = EX(cx).items.find(i => i.eq == 'Abas Spot A33'); t.cf = { s: { st: 'conf', by: 'X', ts: Date.now() } }; save(); render(); });
  await page.evaluate(() => retirar(EX(cx).items.find(i => i.eq == 'Abas Spot A33').id));
  await confirmaExclusao(page, {});
  expect(await page.evaluate(() => typeof EX(cx).items.find(i => i.eq == 'Abas Spot A33').ret)).toBe('object');
  await aba(page, 'Separação').click();
  await expect(linha(page, 'Abas Spot A33').locator('.chip', { hasText: 'RETIRADO' })).toBeVisible();
  await linha(page, 'Abas Spot B33').locator('.b-conf').click();
  expect(await fase(page)).toBe('SEPARACAO');                                  // o retirado ainda está na Separação
  await linha(page, 'Abas Spot A33').locator('button', { hasText: 'Guardei na prateleira' }).click();
  await expect.poll(() => fase(page)).toBe('CONFERINDO_SAIDA');               // Separação vazia: a fase anda
  // retirar o último pendente (sem marca) também anda a fase
  await rmEmSeparacao(page, '9834', ['Abas Spot A34', 'Abas Spot B34']);
  await linha(page, 'Abas Spot A34').locator('.b-conf').click();
  await comoGestao(page, '9834');
  await retirarLinha(page, 'Abas Spot B34');
  await expect.poll(() => fase(page)).toBe('CONFERINDO_SAIDA');
  // a exclusão feita pela Gestão andou a fase, então o registro leva "autorizado pela Gestão"
  expect(await page.evaluate(() => EX(cx).log.map(l => l.t))).toContain('Separação conferida · Fase: Conferência de saída · autorizado pela Gestão');
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('pedido de parceiro: quantidade não vira HTML e aprovar acha o pedido pela chave', async ({ page }) => {
  const erros = await abrir(page);
  await rmEmSeparacao(page, '9835', ['Abas Spot A35', 'Abas Spot B35'], 1);
  await page.evaluate(() => {
    globalThis.__xss = 0;
    EX(cx).pend = [{ eq: 'Abas Spot A35', q: '<img src=x onerror="__xss++">', por: '<b id=xp>Ana</b>', em: 1 }, { eq: 'Abas Spot B35', q: 1, por: 'Bia', em: 2 }];
    save();
  });
  await sincronizado(page);
  await entrar(page, 'locacao');
  await abrirRM(page, '9835');
  await expect(page.locator('#v')).toContainText('Aguardando Locação: pegar de parceiro');
  await expect(page.locator('#v img[src="x"]')).toHaveCount(0);
  await expect(page.locator('#v #xp')).toHaveCount(0);
  // abre a aprovação do segundo; antes de tocar, o primeiro some (outro aparelho resolveu)
  await page.locator('#v button', { hasText: 'Aprovar parceiro' }).nth(1).click();
  await expect(page.locator('#dlg')).toContainText('Abas Spot B35');
  await page.evaluate(() => { EX(cx).pend.shift(); });
  await page.locator('#pa_fn').fill('Parceiro Lua');
  await page.locator('#dlg button', { hasText: 'Aprovar parceiro' }).click();
  expect(await page.evaluate(() => EX(cx).pend)).toEqual([]);
  expect(await page.evaluate(() => EX(cx).log.at(-1).t)).toContain('Abas Spot B35');
  expect(await page.evaluate(() => globalThis.__xss)).toBe(0);
  // chave que não existe mais: avisa e não mexe
  await page.evaluate(() => { globalThis.__avisos = []; parcRecusar('1|Abas Spot A35'); });
  await expect.poll(() => avisos(page)).toContain('Esse pedido já foi resolvido: a tela foi atualizada');
  expect(erros).toEqual([]);
});

test('reserva que já saiu: Editar e Cancelar da lista antiga só para a Gestão', async ({ page }) => {
  const erros = await abrir(page);
  await rmSaiu(page, '9836', ['Abas Spot A36', 'Abas Spot B36']);
  await entrar(page, 'locacao');
  const k = await page.evaluate(() => rk(RESA().find(r => r.rm == '9836')));
  for (const f of ['resEdit', 'resCancG', 'resCancGG']) {
    await page.evaluate(() => { globalThis.__avisos = []; close_(); });
    await page.evaluate(([f, k]) => globalThis[f](k), [f, k]);
    await expect.poll(() => avisos(page)).toContain(TRAVA);
    await expect(page.locator('#dlg')).toBeHidden();
  }
  expect(await page.evaluate(() => RESA().filter(r => r.rm == '9836').map(r => r.s))).toEqual(['ALUGADO', 'ALUGADO']);
  await entrar(page, 'gestao');
  await page.evaluate(k => resCancG(k), k);
  await expect(page.locator('#dlg')).toContainText('Cancelar reserva');
  expect(erros).toEqual([]);
});

test('complemento: RM /A da planilha não é complemento e criar complemento entra no histórico da original', async ({ page }) => {
  const erros = await abrir(page);
  await rmSaiu(page, '9837', ['Abas Spot A37', 'Abas Spot B37']);
  await page.evaluate(() => { const x = EX(cx); S.ex.push({ id: 'pla9837', rm: '9837/A', job: x.job, cli: x.cli, sp: x.sp, rp: x.rp, phase: 'SEPARACAO', items: [], log: [], rets: [] }); render(); });
  await expect(page.locator('#v')).not.toContainText('Complementos: RM 9837/A');
  await page.evaluate(() => openEx('pla9837'));
  await expect(page.locator('#v')).not.toContainText('Complemento de RM 9837');
  await page.evaluate(() => { S.ex = S.ex.filter(x => x.id != 'pla9837'); save(); });
  await sincronizado(page);
  await entrar(page, 'locacao');
  await abrirRM(page, '9837');
  await page.locator('#v button', { hasText: '+ Criar complemento RM 9837/B' }).click();
  await page.evaluate(() => { RN.l[0].eq = 'Abas Spot A37'; resR(); });
  await page.locator('#dlg button', { hasText: 'Salvar reserva' }).click();
  await expect(page.locator('#dlg')).toBeHidden();
  await sincronizado(page);
  expect(await page.evaluate(() => S.ex.find(x => x.rm == '9837').log.map(l => l.t).some(t => t.startsWith('Complemento criado: RM 9837/B')))).toBe(true);
  expect(await page.evaluate(() => S.ev.some(e => e.eq == 'RM 9837' && e.txt == 'Complemento RM 9837/B criado'))).toBe(true);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

// Pedido de 2026-12-16: foto tirada e cores marcadas numa fase continuam gravadas e à vista até depois do fechamento.
test('foto da separação e cores acompanham a RM até encerrada, também depois de recarregar', async ({ page }) => {
  const erros = await abrir(page);
  await rmEmSeparacao(page, '9861', ['Abas Spot A61', 'Abas Spot B61']);
  const linha = page.locator('#v .lg', { hasText: 'Abas Spot A61' });
  const abre = async () => { const b = page.locator('#v button', { hasText: 'Mostrar itens' }); if (await b.count()) await b.first().click(); };
  const veFoto = async n => {
    await expect(linha.locator('.phl img')).toHaveCount(n);
    await expect.poll(() => linha.locator('.phl img').first().evaluate(i => { i.loading = 'eager'; return i.naturalWidth > 0; })).toBe(true);
  };
  const tira = async () => {
    await linha.locator('.b-foto').click();
    const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 40; c.getContext('2d').fillRect(0, 0, 40, 40); return c.toDataURL('image/png').split(',')[1]; });
    await page.locator('#dlg input[type=file]').setInputFiles({ name: 'f.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await expect.poll(async () => (await avisos(page)).filter(m => m == 'Foto salva').length).toBeGreaterThan(0);
    await page.evaluate(() => { __avisos.length = 0; close_(); });
  };
  const pend = () => page.locator('#v button', { hasText: 'Confirmar todos os pendentes' }).first().click();
  const anda = () => page.locator('#v button[onclick="advance()"]').click();

  await tira();
  await veFoto(1);
  await pend();
  await expect.poll(() => fase(page)).toBe('CONFERINDO_SAIDA');
  await veFoto(1);
  await expect(linha.locator('.tri')).toHaveText([/Separação/]);
  await pend(); await anda(); await pessoaOk(page, 'JOÃO RETIRA');
  await expect.poll(() => fase(page)).toBe('EM_CAMPO');
  await veFoto(1);
  await anda(); await pessoaOk(page, 'MARIA DEVOLVE');
  await expect.poll(() => fase(page)).toBe('CONFERINDO_RETORNO');
  await abre(); await veFoto(1);
  await expect(linha.locator('.tri')).toHaveText([/Separação/, /Saída/]);
  await tira();
  await pend(); await sincronizado(page);
  // na data da devolução: finaliza com tudo conferido. O relógio vai para o dia da devolução
  // (mudar a data da RM depois da saída é recusado pelo banco: só a Gestão edita).
  { const rp = await page.evaluate(() => EX(cx).rp); await page.clock.setFixedTime(new Date(rp + 'T12:00:00')); }
  await page.evaluate(() => exClose());
  await page.locator('#dlg button', { hasText: /Encerrar/ }).last().click();
  await sincronizado(page);
  expect(await sql(page, `select fase from expedicoes where rm = '9861'`)).toEqual([{ fase: 'ENCERRADA' }]);

  // sai e entra de novo: tudo vem do servidor
  await page.evaluate(() => logout());
  await entrar(page, 'expedicao');
  await expect.poll(() => page.evaluate(() => S.ex.some(x => x.rm == '9861'))).toBe(true);
  await page.evaluate(() => openEx(S.ex.find(x => x.rm == '9861').id));
  await abre(); await veFoto(2);
  await expect(linha.locator('.tri')).toHaveText([/Separação/, /Saída/, /Retorno/]);
  await expect(linha.locator('.tri.conf')).toHaveCount(3);
  expect(erros).toEqual([]);
});

test('foto que chega enquanto outra janela está aberta não troca a janela', async ({ page }) => {
  await abrir(page);
  await rmEmSeparacao(page, '9862', ['Abas Spot A62', 'Abas Spot B62']);
  await page.evaluate(() => { itemDlg(EX(cx).items[0].id); close_(); lnObs(EX(cx).items[0].id, 'm'); });
  await page.locator('#lo').fill('meio escrito');
  await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 20; await st.fotos.add({ ex: cx, item: EX(cx).items[0].id, kind: 'saida', d: c.toDataURL('image/jpeg') }); });
  await expect(page.locator('#v .phl img')).toHaveCount(1);
  await expect(page.locator('#lo')).toHaveValue('meio escrito');
});
