import { test, expect } from '@playwright/test';

// Roteiro docs/triagem-bo.md no app inteiro, contra o banco no navegador (RLS e gatilhos de verdade).
const EQ = 'SKYPANEL S60-C';
const sql = (page, q, p = []) => page.evaluate(([q, p]) => globalThis.__pg.query(q, p).then(r => r.rows), [q, p]);
const d = page => page.locator('#dlg');

async function entrar(page, login) {
  if (await page.locator('#lg').isHidden()) await page.evaluate(() => logout());
  await page.locator(`#lg button[data-u="${login}"]`).click();
  await expect(page.locator('#lg')).toBeHidden();
  await expect.poll(() => page.evaluate(() => (S.mt || []).length + (S.bo || []).length >= 0 && document.body.innerText.includes('Carregando dados') === false)).toBe(true);
}
const recusas = page => page.evaluate(() => (globalThis.__avisos || []).filter(m => /permiss|alterou|Não foi possível|Falha|inválido|Há frentes|motivo/i.test(m)));
async function sincronizado(page) {
  await page.waitForTimeout(900);
  await expect.poll(() => page.evaluate(() => !st.store.pendente()), { timeout: 15000 }).toBe(true);
}

test('triagem completa com Gestão, Manutenção e Compras', async ({ page }) => {
  const erros = [], avisos = [];
  page.on('pageerror', e => erros.push(e.message));
  page.on('console', m => { if (m.type() === 'error') erros.push(m.text()); });
  page.on('dialog', x => x.accept());
  await page.goto('/');
  await expect(page.locator('#lg button[data-u="admin"]')).toBeVisible({ timeout: 90000 });
  await page.evaluate(() => { const s = globalThis.say; globalThis.say = m => { (globalThis.__avisos ||= []).push(m); return s(m); }; });

  // 3. BO pela tela de Nova ocorrência
  await entrar(page, 'admin');
  const idx = await page.evaluate(n => EQ.findIndex(e => e.n == n), EQ);
  await page.evaluate(i => boNew(i, ''), idx);
  await d(page).locator('#br').fill('9907');
  await d(page).locator('#bdsc').fill('TESTE TRIAGEM');
  await d(page).locator('button', { hasText: 'Abrir ocorrência' }).click();
  await sincronizado(page);
  expect(await sql(page, `select status, rm, descricao from bos`)).toEqual([{ status: 'Aberto', rm: '9907', descricao: 'TESTE TRIAGEM' }]);
  const bid = await page.evaluate(() => S.bo[0].id);

  // 4–5. parecer e frente de Manutenção
  await page.evaluate(id => { go('bo'); boDlg(id); }, bid);
  await d(page).locator('#boPar').fill('Teste de triagem');
  await d(page).locator('#boPar').blur();
  await d(page).locator('#frNova').click();
  await d(page).locator('#frT').selectOption('Manutenção');
  await d(page).locator('button', { hasText: 'Criar frente' }).click();
  await page.locator('body').press('Escape');
  await sincronizado(page);
  expect(await sql(page, `select b.parecer, f.tipo, m.status from bos b join bo_frentes f on f.bo_id = b.id join manutencoes m on m.id = f.manutencao_id`))
    .toEqual([{ parecer: 'Teste de triagem', tipo: 'Manutenção', status: 'Entrada' }]);

  // Manutenção: Em reparo pela Fila e concluir
  await entrar(page, 'manutencao');
  await page.evaluate(() => go('mt'));
  await page.locator('#v .row', { hasText: 'TESTE TRIAGEM' }).click();      // a linha abre o pop-up; a situação fica nele (2026-12-28)
  const sel = d(page).locator('#mtv_st');
  await expect(sel).toBeVisible();
  await sel.selectOption('Em reparo');
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect((await sql(page, `select m.status from manutencoes m join bo_frentes f on f.manutencao_id = m.id`))[0].status).toBe('Em reparo');
  expect(erros).toEqual([]);
});

// Como no teste do dono: a Manutenção já está com o app aberto quando a Gestão (outro navegador) cria a frente.
test('Manutenção com o app já aberto recebe a frente nova e o Em reparo é salvo', async ({ page }) => {
  const erros = [];
  page.on('pageerror', e => erros.push(e.message));
  page.on('dialog', x => x.accept());
  await page.goto('/');
  await expect(page.locator('#lg button[data-u="admin"]')).toBeVisible({ timeout: 90000 });
  await page.evaluate(() => { const s = globalThis.say; globalThis.say = m => { (globalThis.__avisos ||= []).push(m); return s(m); }; });
  await entrar(page, 'admin');
  await page.evaluate(n => openBO({ eq: n, qty: 1, rm: '010203', desc: 'Faltante · RM 010203' }), EQ);
  await page.evaluate(() => save());
  await sincronizado(page);
  await entrar(page, 'manutencao');
  await page.evaluate(() => go('mt'));

  // "Chrome" da Gestão: outro store, outro usuário, mesmo banco
  await page.evaluate(async () => {
    const { criarStore } = await import('/src/store/index.js');
    const g = criarStore({ client: __cliente('admin'), esperaMs: 5 });
    const C = await g.carregar();
    const b = C.S.bo[0], ts = Date.now(), mid = crypto.randomUUID();
    b.parecer = 'Mandar para bancada';
    C.S.mt.unshift({ id: ts + 7, _id: mid, eq: b.eq, qty: 1, obs: b.desc, st: 'Entrada', ent: '2026-12-08', rm: b.rm, bo: b.id, by_in: 'Admin Teste', rec: '', hist: [{ ts, st: 'Entrada', by: 'Admin Teste' }] });
    b.fr = [{ _id: crypto.randomUUID(), tipo: 'Manutenção', setor: 'Manutenção', st: 'Aberta', ts, mt: mid, hist: [{ ts, by: 'Admin Teste', t: 'Frente criada: Reparo do equipamento.' }] }];
    g.salvar(C.S, C.DATA.eq);
    const r = await g.descarregar();
    g.parar();
    if (r.length) throw new Error('Gestão recusada: ' + r.map(x => x.tipo).join(','));
  });
  // tempo real chegando na Manutenção
  await page.evaluate(() => st.store.ressincronizar());
  await expect.poll(() => page.evaluate(() => S.mt.filter(m => m.bo).length), { timeout: 15000 }).toBe(1);
  const mtId = await page.evaluate(() => S.mt.find(m => m.bo).id);
  await page.evaluate(id => mtVer(id), mtId);                       // as ações ficam no pop-up do equipamento (2026-12-28)
  await expect(d(page).locator('#mtv_st')).toBeVisible();
  await page.evaluate(() => close_());

  // anotação na frente pela Minhas frentes (como o PATRICK às 12:49)
  await page.evaluate(() => go('fr'));
  await page.locator('#v .frl').first().click();
  await d(page).locator('#frN').fill('Em analise. Será concluído hoje.');
  await d(page).locator('#frN').blur();
  await page.locator('body').press('Escape');
  await sincronizado(page);

  await page.evaluate(() => go('mt'));
  await page.evaluate(id => mtVer(id), mtId);
  await d(page).locator('#mtv_st').selectOption('Em reparo');
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect((await sql(page, `select m.status from manutencoes m join bo_frentes f on f.manutencao_id = m.id`))[0].status).toBe('Em reparo');

  // concluir pela janela Editar (serviço e quem liberou)
  await page.evaluate(id => mtEdit(id), mtId);
  await d(page).locator('#mst').selectOption('Concluído');
  await d(page).locator('#ms2').fill('Troca do cabo');
  await d(page).locator('#mpl').fill('PATRICK');
  await d(page).locator('button', { hasText: 'Salvar alterações' }).click();
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect(await sql(page, `select m.status, public.frente_status(f) fs from manutencoes m join bo_frentes f on f.manutencao_id = m.id`)).toEqual([{ status: 'Concluído', fs: 'Concluída' }]);
  await expect.poll(() => sql(page, `select count(*)::int n from mensagens where setor_destino = 'Gestão' and texto like 'Frente concluída%'`).then(r => r[0].n)).toBe(1);

  // 6. Garantia: Gestão cria, Compras anda, anexa PDF
  await entrar(page, 'admin');
  const bid = await page.evaluate(() => S.bo[0].id);
  await page.evaluate(id => { go('bo'); boDlg(id); }, bid);
  await d(page).locator('#frNova').click();
  await d(page).locator('#frT').selectOption('Garantia');
  await d(page).locator('#frO').fill('pedir garantia ao fornecedor');
  await d(page).locator('button', { hasText: 'Criar frente' }).click();
  await page.locator('body').press('Escape');
  await sincronizado(page);
  await entrar(page, 'compras');
  await page.evaluate(() => go('fr'));
  await page.locator('#v .frl', { hasText: 'Garantia' }).first().click();
  await expect(d(page).locator('button', { hasText: 'Cancelar frente' })).toHaveCount(0);
  await d(page).locator('#frN').fill('Encaminhado. Aguardando retorno do fornecedor.');
  await d(page).locator('button', { hasText: 'Em andamento' }).click();
  await d(page).locator('input[type=file]').setInputFiles({ name: 'nota.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 %%EOF') });
  await expect(d(page).locator('.ph .btn', { hasText: 'PDF' })).toBeVisible();
  await page.locator('body').press('Escape');
  await sincronizado(page);
  expect(await recusas(page)).toEqual([]);
  expect(await sql(page, `select f.status, (select count(*)::int from fotos where contexto = 'bf') pdfs, (select count(*)::int from storage.objects where name like 'bf/%') arquivos from bo_frentes f where tipo = 'Garantia'`))
    .toEqual([{ status: 'Em andamento', pdfs: 1, arquivos: 1 }]);

  // 7. liberar, tentar fechar, Compras conclui, fechar
  await entrar(page, 'admin');
  await page.evaluate(id => { go('bo'); boDlg(id); }, bid);
  await d(page).locator('button', { hasText: 'Liberar equipamento' }).click();
  await expect(d(page)).toContainText('Liberado por');
  await d(page).locator('button', { hasText: 'Fechar B.O.' }).click();
  await expect(page.locator('#toast')).toContainText('Há frentes em aberto');
  await page.locator('body').press('Escape');
  await sincronizado(page);
  expect((await sql(page, `select liberado_em is not null lib from bos`))[0].lib).toBe(true);
  await entrar(page, 'compras');
  await page.evaluate(() => go('fr'));
  await page.locator('#v .frl', { hasText: 'Garantia' }).first().click();
  await d(page).locator('button', { hasText: 'Concluída' }).click();
  await page.locator('body').press('Escape');
  await sincronizado(page);
  await entrar(page, 'admin');
  await page.evaluate(id => { go('bo'); boDlg(id); }, bid);
  await d(page).locator('button', { hasText: 'Fechar B.O.' }).click();
  await sincronizado(page);
  expect(await sql(page, `select status, liberado_em is not null lib, fechado_em is not null fech from bos`)).toEqual([{ status: 'Fechado', lib: true, fech: true }]);
  // depois de recarregar os dados (F5), a tela mostra o mesmo
  await entrar(page, 'admin');
  expect(await page.evaluate(id => { const b = S.bo.find(x => x.id == id); return [b.st, !!b.lib, b.fr.length, b.parecer]; }, bid)).toEqual(['Fechado', true, 2, 'Mandar para bancada']);
  expect(erros).toEqual([]);
});
