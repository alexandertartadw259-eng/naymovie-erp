import { test, expect } from '@playwright/test';

// Reservas canceladas: aba Canceladas, leitura para quem não é Gestão e Reabrir (só a Gestão).
const sql = (page, q, p = []) => page.evaluate(([q, p]) => globalThis.__pg.query(q, p).then(r => r.rows), [q, p]);
const d = page => page.locator('#dlg');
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
const btn = (page, name) => d(page).getByRole('button', { name, exact: true });

// Grava direto no banco (como o servidor, sem usuário): equipamento próprio e reservas com itens.
async function semear(page, { eq, qtd, reservas }) {
  await page.evaluate(async ({ eq, qtd, reservas }) => {
    const ins = async (tab, row) => {
      const cols = Object.keys(row).map(c => '"' + c + '"').join(', ');
      return (await __pg.query(`insert into public.${tab} (${cols}) select ${cols} from jsonb_populate_record(null::public.${tab}, $1::jsonb) returning to_jsonb(${tab}.*) j`, [JSON.stringify(row)])).rows[0].j;
    };
    await ins('equipamentos', { nome: eq, tipo: 'Teste', qtd });
    for (const x of reservas) {
      const { q, ...r } = x;
      const g = await ins('reservas', { vendedor: 'Ana', carregamento: '2031-05-10', devolucao: '2031-05-12', ...r });
      await ins('reserva_itens', { reserva_id: g.id, equipamento: eq, qtd: q, extra: {} });
    }
  }, { eq, qtd, reservas });
}
const statusNoBanco = (page, job) => sql(page, `select status, motivo_cancel from reservas where job = $1`, [job]);

async function abrirNaAba(page, aba, job) {
  await page.evaluate(() => { close_(); go('res'); });
  await page.locator('#v .tabs').getByRole('button', { name: aba, exact: true }).click();
  await page.locator('#sq_res').fill(job);
  return page.locator('#rl .row.c', { hasText: job });
}

test('reserva cancelada aparece na aba Canceladas com o motivo', async ({ page }) => {
  const erros = await abrir(page);
  await semear(page, { eq: 'Canc Refletor A', qtd: 2, reservas: [
    { rm: '9901', job: 'CANC 9901', status: 'CANCELADO', motivo_cancel: 'Cliente desistiu', q: 1 },
    { rm: '9902', job: 'CANC 9902', status: 'RESERVADO', q: 1 }] });
  await entrar(page, 'locacao');
  const linha = await abrirNaAba(page, 'Canceladas', 'CANC');
  await expect(linha).toHaveCount(1);
  await expect(linha).toContainText('CANC 9901');
  await expect(linha.locator('.chip.bad', { hasText: 'CANCELADO' })).toBeVisible();
  await expect(linha).toContainText('Motivo: Cliente desistiu');
  // a cancelada não aparece na aba das ativas
  const ativas = await abrirNaAba(page, 'Alugadas / reservadas', 'CANC');
  await expect(ativas).toHaveCount(1);
  await expect(ativas).toContainText('CANC 9902');
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('Locação abre a cancelada e não vê Editar nem Reabrir', async ({ page }) => {
  const erros = await abrir(page);
  await semear(page, { eq: 'Canc Refletor B', qtd: 2, reservas: [
    { rm: '9911', job: 'CANC 9911', status: 'CANCELADO', motivo_cancel: 'Preço', q: 1 }] });
  await entrar(page, 'locacao');
  await (await abrirNaAba(page, 'Canceladas', 'CANC 9911')).click();
  await expect(d(page)).toContainText('Reserva cancelada: só a Gestão edita ou reabre.');
  await expect(d(page)).toContainText('Preço');
  for (const n of ['Editar', 'Editar reserva', 'Reabrir']) await expect(btn(page, n)).toHaveCount(0);
  await expect(btn(page, 'Fechar')).toBeVisible();
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('Locação forçando mudança na cancelada: o banco recusa e a tela volta ao dado do banco', async ({ page }) => {
  const erros = await abrir(page);
  await semear(page, { eq: 'Canc Refletor C', qtd: 2, reservas: [
    { rm: '9921', job: 'CANC 9921', status: 'CANCELADO', motivo_cancel: 'Preço', q: 1 }] });
  await entrar(page, 'locacao');
  await page.evaluate(() => { S.res.filter(r => r.job == 'CANC 9921').forEach(r => { r.s = 'RESERVADO'; delete r.mot; }); save(); });
  await expect.poll(() => avisos(page), { timeout: 30000 }).toContain('Você não tem permissão para alterar isto.');
  await expect.poll(() => page.evaluate(() => S.res.filter(r => r.job == 'CANC 9921').map(r => r.s + '/' + r.mot)), { timeout: 30000 })
    .toEqual(['CANCELADO/Preço']);
  expect(await statusNoBanco(page, 'CANC 9921')).toEqual([{ status: 'CANCELADO', motivo_cancel: 'Preço' }]);
  expect(erros).toEqual([]);
});

test('Gestão reabre como Reservado e a reserva volta para Alugadas/reservadas e no banco', async ({ page }) => {
  const erros = await abrir(page);
  await semear(page, { eq: 'Canc Refletor D', qtd: 2, reservas: [
    { rm: '9931', job: 'CANC 9931', status: 'CANCELADO', motivo_cancel: 'Cliente desistiu', q: 2 }] });
  await entrar(page, 'gestao');
  await (await abrirNaAba(page, 'Canceladas', 'CANC 9931')).click();
  await expect(d(page)).toContainText('Cliente desistiu');
  await expect(btn(page, 'Editar')).toBeVisible();
  await btn(page, 'Reabrir').click();
  const sel = d(page).getByLabel('Reabrir como');
  expect(await sel.locator('option').allTextContents()).toEqual(['Pré-reserva', 'Reservado']);
  await sel.selectOption({ label: 'Reservado' });
  await btn(page, 'Reabrir').click();
  await expect.poll(() => avisos(page)).toContain('Reserva reaberta');
  await expect(d(page)).not.toBeVisible();
  await sincronizado(page);
  expect(await statusNoBanco(page, 'CANC 9931')).toEqual([{ status: 'RESERVADO', motivo_cancel: null }]);
  expect(await sql(page, `select count(*)::int n from eventos where equipamento = 'Reservas' and texto = 'Reserva reaberta como RESERVADO'`)).toEqual([{ n: 1 }]);
  await expect(await abrirNaAba(page, 'Canceladas', 'CANC 9931')).toHaveCount(0);
  const ativa = await abrirNaAba(page, 'Alugadas / reservadas', 'CANC 9931');
  await expect(ativa).toHaveCount(1);
  await expect(ativa).toContainText('RESERVADO');
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('Gestão reabre como Pré-reserva', async ({ page }) => {
  const erros = await abrir(page);
  await semear(page, { eq: 'Canc Refletor E', qtd: 1, reservas: [
    { rm: '9941', job: 'CANC 9941', status: 'RESERVADO', q: 1 },
    { rm: '9942', job: 'CANC 9942', status: 'CANCELADO', motivo_cancel: 'Outro', q: 1 }] });
  await entrar(page, 'gestao');
  await (await abrirNaAba(page, 'Canceladas', 'CANC 9942')).click();
  await btn(page, 'Reabrir').click();
  await d(page).getByLabel('Reabrir como').selectOption({ label: 'Pré-reserva' });
  await btn(page, 'Reabrir').click();
  await expect.poll(() => avisos(page)).toContain('Reserva reaberta');
  await sincronizado(page);
  expect(await statusNoBanco(page, 'CANC 9942')).toEqual([{ status: 'PRÉ-RESERVA', motivo_cancel: null }]);
  await expect(await abrirNaAba(page, 'Pré-reservas', 'CANC 9942')).toHaveCount(1);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('reabrir como Reservado sem estoque é recusado', async ({ page }) => {
  const erros = await abrir(page);
  await semear(page, { eq: 'Canc Refletor F', qtd: 2, reservas: [
    { rm: '9951', job: 'CANC 9951', status: 'RESERVADO', q: 2 },
    { rm: '9952', job: 'CANC 9952', status: 'CANCELADO', motivo_cancel: 'Preço', q: 1 }] });
  await entrar(page, 'gestao');
  await (await abrirNaAba(page, 'Canceladas', 'CANC 9952')).click();
  await btn(page, 'Reabrir').click();
  await d(page).getByLabel('Reabrir como').selectOption({ label: 'Reservado' });
  await btn(page, 'Reabrir').click();
  await expect.poll(() => avisos(page)).toContain('Só há 0 de Canc Refletor F no período');
  expect(await avisos(page)).not.toContain('Reserva reaberta');
  expect(await page.evaluate(() => S.res.filter(r => r.job == 'CANC 9952').map(r => r.s))).toEqual(['CANCELADO']);
  await sincronizado(page);
  expect(await statusNoBanco(page, 'CANC 9952')).toEqual([{ status: 'CANCELADO', motivo_cancel: 'Preço' }]);
  // o banco também recusa, mesmo que a tela deixe passar
  await page.evaluate(() => { close_(); S.res.filter(r => r.job == 'CANC 9952').forEach(r => { r.s = 'RESERVADO'; delete r.mot; }); save(); });
  await expect.poll(() => page.evaluate(() => (globalThis.__avisos || []).filter(m => m == 'Só há 0 de Canc Refletor F no período').length), { timeout: 30000 }).toBe(2);
  await expect.poll(() => page.evaluate(() => S.res.filter(r => r.job == 'CANC 9952').map(r => r.s)), { timeout: 30000 }).toEqual(['CANCELADO']);
  expect(await statusNoBanco(page, 'CANC 9952')).toEqual([{ status: 'CANCELADO', motivo_cancel: 'Preço' }]);
  expect(erros).toEqual([]);
});

test('Locação ainda cancela uma reserva ativa pelo formulário', async ({ page }) => {
  const erros = await abrir(page);
  await semear(page, { eq: 'Canc Refletor G', qtd: 2, reservas: [
    { rm: '9961', job: 'CANC 9961', status: 'RESERVADO', q: 1 }] });
  await entrar(page, 'locacao');
  await (await abrirNaAba(page, 'Alugadas / reservadas', 'CANC 9961')).click();
  await btn(page, 'Editar reserva').click();
  await d(page).locator('select').filter({ has: page.locator('option', { hasText: 'CANCELADO' }) }).selectOption('CANCELADO');
  await btn(page, 'Salvar alterações').click();
  await d(page).locator('#cm4').selectOption('Cliente desistiu');
  await btn(page, 'Cancelar reserva').click();
  await expect.poll(() => avisos(page), { timeout: 30000 }).toContain('Reserva atualizada');
  await sincronizado(page);
  expect(await statusNoBanco(page, 'CANC 9961')).toEqual([{ status: 'CANCELADO', motivo_cancel: 'Cliente desistiu' }]);
  await expect(await abrirNaAba(page, 'Canceladas', 'CANC 9961')).toHaveCount(1);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});
