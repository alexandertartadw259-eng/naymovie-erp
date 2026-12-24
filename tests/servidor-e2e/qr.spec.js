import { test, expect } from '@playwright/test';
import { confirmaExclusao } from '../e2e/helpers.js';

// QR do equipamento: etiqueta com link, leitor com formato antigo e abertura pela câmera do celular.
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

// como admin: põe um equipamento por unidade, cria as unidades e dá série à primeira
async function criarUnidades(page) {
  await entrar(page, 'admin');
  const r = await page.evaluate(() => {
    const i = EQ.findIndex(e => e.q >= 1 && e.q <= 3 && !isMode(e.n) && !/'/.test(e.n));
    modeSet(i); unitGen(i);
    const L = S.units[EQ[i].n]; L[0].sn = 'sn-qr-abc'; save(); close_();
    return { i, n: EQ[i].n, id: L[0].id, sn: L[0].sn };
  });
  await sincronizado(page);
  return r;
}

test('etiqueta da unidade guarda o link', async ({ page }) => {
  const erros = await abrir(page);
  const u = await criarUnidades(page);
  await page.evaluate(id => qrDlg(id), u.id);
  await expect(d(page)).toContainText('#qr/u/' + u.id);
  expect(erros).toEqual([]);
});

test('equipamento por quantidade tem "QR do modelo"', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'admin');
  const i = await page.evaluate(() => EQ.findIndex(e => !isMode(e.n) && !/'/.test(e.n)));
  await page.evaluate(i => eqDlg(i), i);
  await d(page).getByRole('button', { name: 'QR do modelo' }).click();
  await expect(d(page)).toContainText('#qr/e/');
  const txt = await d(page).innerText();
  expect(txt).toMatch(/#qr\/e\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
  expect(erros).toEqual([]);
});

test('abrir link sem login', async ({ page }) => {
  const erros = await abrir(page);
  const u = await criarUnidades(page);
  await page.evaluate(() => logout());
  await expect(page.locator('#lg')).toBeVisible();
  await page.goto('/#qr/u/' + u.id);
  await expect(page.locator('#lg button[data-u="expedicao"]')).toBeVisible();
  await entrar(page, 'expedicao');
  await expect(d(page)).toContainText(u.n);
  expect(await page.evaluate(() => location.hash)).toBe('');
  expect(erros).toEqual([]);
});

test('formato antigo continua valendo', async ({ page }) => {
  const erros = await abrir(page);
  const u = await criarUnidades(page);
  await page.evaluate(id => scanGo(id), u.id);
  await expect(d(page)).toContainText(u.n);
  await page.evaluate(() => close_());
  await page.evaluate(sn => scanGo(sn.toUpperCase()), u.sn);
  await expect(d(page)).toContainText(u.n);
  expect(erros).toEqual([]);
});

test('etiqueta desconhecida', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'admin');
  await page.evaluate(() => abrirQR('lixo'));
  expect(await avisos(page)).toContain('Etiqueta não reconhecida');
  expect(erros).toEqual([]);
});

// ---------- veredito da separação (Task 5) ----------
const sql = (page, q, p = []) => page.evaluate(([q, p]) => globalThis.__pg.query(q, p).then(r => r.rows), [q, p]);
const C = '2027-03-10', D = '2027-03-12';

// como admin: um equipamento sem kit vira "por unidade", com todas as unidades e série em cada uma
async function prepUnidades(page) {
  await entrar(page, 'admin');
  const r = await page.evaluate(([a, b]) => {
    const i = EQ.findIndex(e => e.q >= 2 && e.q <= 4 && !isMode(e.n) && !kitOf(e.n) && !/'/.test(e.n) && use(e.n, a, b).free >= e.q);
    modeSet(i); unitGen(i);
    const L = S.units[EQ[i].n]; L.forEach((u, j) => { u.sn = 'SN-QR-' + j; }); save(); close_();
    return { n: EQ[i].n, ids: L.map(u => u.id), sns: L.map(u => u.sn) };
  }, [C, D]);
  await sincronizado(page);
  return r;
}
// equipamento por quantidade (com ou sem kit) com pelo menos `livre` livres no período
const modeloQ = (page, kit, livre) => page.evaluate(([kit, livre, a, b]) => {
  const e = EQ.find(e => !isMode(e.n) && !!kitOf(e.n) === kit && (!kit || kitOf(e.n).length >= 2) && !/'/.test(e.n) && e._id && use(e.n, a, b).free >= livre);
  return { n: e.n, id: e._id, kit: kit ? kitOf(e.n).length : 0 };
}, [kit, livre, C, D]);
// reserva gravada direto no banco (como outro aparelho)
const reservar = (page, rm, itens) => page.evaluate(async ([rm, itens, c, d]) => {
  const ins = async (tab, row) => {
    const cols = Object.keys(row).map(c => '"' + c + '"').join(', ');
    return (await __pg.query(`insert into public.${tab} (${cols}) select ${cols} from jsonb_populate_record(null::public.${tab}, $1::jsonb) returning to_jsonb(${tab}.*) j`, [JSON.stringify(row)])).rows[0].j;
  };
  const r = await ins('reservas', { rm, job: 'QR ' + rm, vendedor: 'Ana', carregamento: c, devolucao: d, status: 'RESERVADO' });
  for (const [eq, q] of itens) await ins('reserva_itens', { reserva_id: r.id, equipamento: eq, qtd: q, extra: {} });
}, [rm, itens, C, D]);
// entra como `login`, inicia a expedição da reserva e fica na tela da RM (SEPARACAO)
async function iniciarRM(page, login, rm) {
  await entrar(page, login);
  await expect.poll(() => page.evaluate(rm => RESA().some(r => r.rm == rm), rm)).toBe(true);
  await page.evaluate(rm => exFromRes(rk(RESA().find(r => r.rm == rm)), 's'), rm);
  await sincronizado(page);
  expect(await page.evaluate(() => view == 'exd' && EX(cx).phase)).toBe('SEPARACAO');
}
async function escanear(page, code) {
  await page.evaluate(() => scanDlg(1));
  await d(page).locator('#sc').fill(code);
  await d(page).getByRole('button', { name: 'Buscar' }).click();
  await expect(d(page).locator('.qrf')).toBeVisible();
}
const itemDb = (page, rm, eq) => sql(page, `select i.unidade_id, i.qtd, i.extra->>'sep' sep from exp_itens i join expedicoes e on e.id = i.expedicao_id where e.rm = $1 and i.equipamento = $2 order by i.ordem`, [rm, eq]);
const linhaDb = (page, rm, eq) => sql(page, `select l.status, l.obs from exp_linhas l join exp_itens i on i.id = l.exp_item_id join expedicoes e on e.id = i.expedicao_id where e.rm = $1 and i.equipamento = $2 and l.idx = 'm' and l.fase = 'p'`, [rm, eq]);
const separar = page => d(page).getByRole('button', { name: 'Separar', exact: true });

test('verde separa e confere', async ({ page }) => {
  const erros = await abrir(page);
  const u = await prepUnidades(page);
  await reservar(page, '9701', [[u.n, 1]]);
  await iniciarRM(page, 'expedicao', '9701');
  const A = await page.evaluate(() => EX(cx).items[0].unit);
  await escanear(page, '#qr/u/' + A);
  await expect(d(page).locator('.qrf')).toContainText('Pode sair');
  await expect(d(page).locator('.qrf')).toContainText(u.n);
  await expect(d(page).locator('.qrf')).toContainText('9701');
  await expect(d(page).locator('.qrk.wr, .qrk.bad')).toHaveCount(0);
  expect(await d(page).locator('.qrk.ok').count()).toBeGreaterThan(5);
  await separar(page).click();
  await expect(d(page).locator('#sv')).toBeVisible();
  await sincronizado(page);
  expect(await itemDb(page, '9701', u.n)).toEqual([{ unidade_id: A, qtd: 1, sep: null }]);
  expect(await linhaDb(page, '9701', u.n)).toEqual([{ status: 'conf', obs: null }]);
  expect(erros).toEqual([]);
});

test('troca a unidade escolhida automaticamente', async ({ page }) => {
  const erros = await abrir(page);
  const u = await prepUnidades(page);
  await reservar(page, '9702', [[u.n, 1]]);
  await iniciarRM(page, 'expedicao', '9702');
  const A = await page.evaluate(() => EX(cx).items[0].unit), B = u.ids.find(i => i != A);
  await escanear(page, B);
  await separar(page).click();
  await expect(d(page).locator('#sv')).toBeVisible();
  await sincronizado(page);
  expect(await itemDb(page, '9702', u.n)).toEqual([{ unidade_id: B, qtd: 1, sep: null }]);
  expect(await page.evaluate(A => busy(A) === undefined, A)).toBe(true);
  const sb = u.sns[u.ids.indexOf(B)];
  expect(await page.evaluate(A => findU(A).u.hist[0].txt, A)).toBe('Trocada na separação pela unidade ' + sb);
  expect(await linhaDb(page, '9702', u.n)).toEqual([{ status: 'conf', obs: null }]);
  expect(erros).toEqual([]);
});

test('amarelo pede Confirmo e anota', async ({ page }) => {
  const erros = await abrir(page);
  const u = await prepUnidades(page);
  await page.evaluate(n => { S.units[n].forEach(x => { x.st = 'leve'; }); save(); }, u.n);
  await sincronizado(page);
  await reservar(page, '9703', [[u.n, 1]]);
  await iniciarRM(page, 'expedicao', '9703');
  const A = await page.evaluate(() => EX(cx).items[0].unit);
  await escanear(page, A);
  await expect(d(page).locator('.qrf')).toContainText('Atenção');
  await expect(separar(page)).toHaveCount(0);
  await d(page).getByRole('button', { name: 'Confirmo, separar' }).click();
  await expect(d(page).locator('#sv')).toBeVisible();
  await sincronizado(page);
  expect(await linhaDb(page, '9703', u.n)).toEqual([{ status: 'conf', obs: 'separada com atenção: Avaria leve conhecida' }]);
  expect(erros).toEqual([]);
});

// como admin: abre um BO na segunda unidade (a primeira fica livre para a escolha automática)
async function boNaUnidade(page, u) {
  await page.evaluate(([n, id]) => { openBO({ eq: n, unit: id, desc: 'quebrou no teste' }); save(); }, [u.n, u.ids[1]]);
  await sincronizado(page);
}

test('vermelho trava para a Expedição', async ({ page }) => {
  const erros = await abrir(page);
  const u = await prepUnidades(page);
  await boNaUnidade(page, u);
  await reservar(page, '9704', [[u.n, 1]]);
  await iniciarRM(page, 'expedicao', '9704');
  const B = u.ids[1];
  await escanear(page, B);
  await expect(d(page).locator('.qrf')).toContainText('Não pode sair');
  await expect(d(page).locator('.qrk.bad')).toContainText('Ocorrência aberta');
  await expect(separar(page)).toHaveCount(0);
  await expect(d(page).getByRole('button', { name: 'Confirmo, separar' })).toHaveCount(0);
  await expect(d(page).getByRole('button', { name: 'Forçar com motivo' })).toHaveCount(0);
  // nem chamando a função direto (sem o botão) a peça entra
  await page.evaluate(([B, n]) => qrSeparar(B, n, 1, 'tentativa'), [B, u.n]);
  expect(await avisos(page)).toContain('Peça bloqueada: só a Gestão pode forçar');
  await d(page).getByRole('button', { name: 'Pedir liberação à Gestão' }).click();
  await sincronizado(page);
  expect(await page.evaluate(B => EX(cx).items.some(t => t.unit == B), B)).toBe(false);
  const m = await sql(page, `select texto from mensagens where setor_destino = 'Gestão' and texto like 'Pedido de liberação%'`);
  expect(m.length).toBe(1);
  expect(m[0].texto).toContain('RM 9704');
  expect(m[0].texto).toContain(u.n);
  expect(m[0].texto).toContain(B);
  expect(m[0].texto).toContain('Ocorrência aberta');
  expect(erros).toEqual([]);
});

test('Gestão força com motivo', async ({ page }) => {
  const erros = await abrir(page);
  const u = await prepUnidades(page);
  await boNaUnidade(page, u);
  await reservar(page, '9705', [[u.n, 1]]);
  await iniciarRM(page, 'gestao', '9705');
  const B = u.ids[1], nome = await page.evaluate(() => me());
  await escanear(page, B);
  await expect(d(page).locator('.qrf')).toContainText('Não pode sair');
  await expect(separar(page)).toHaveCount(0);
  await d(page).getByRole('button', { name: 'Forçar com motivo' }).click();
  expect(await avisos(page)).toContain('Escreva o motivo para forçar');
  expect(await page.evaluate(B => EX(cx).items.some(t => t.unit == B), B)).toBe(false);
  await d(page).locator('#qmot').fill('cliente aceitou');
  await d(page).getByRole('button', { name: 'Forçar com motivo' }).click();
  await expect(d(page).locator('#sv')).toBeVisible();
  await sincronizado(page);
  expect((await itemDb(page, '9705', u.n)).map(r => r.unidade_id)).toEqual([B]);
  const txt = 'Liberação forçada por ' + nome + ': cliente aceitou';
  expect(await page.evaluate(B => findU(B).u.hist.map(h => h.txt), B)).toContain(txt);
  expect(await sql(page, `select count(*)::int n from eventos where tipo = 'unidade' and ref_id = $1 and texto = $2`, [B, txt])).toEqual([{ n: 1 }]);
  expect(await linhaDb(page, '9705', u.n)).toEqual([{ status: 'conf', obs: txt }]);
  const m = await sql(page, `select texto from mensagens where setor_destino = 'Gestão' and texto like 'Liberação forçada por%'`);
  expect(m.length).toBe(1);
  expect(m[0].texto.startsWith(txt)).toBe(true);
  expect(m[0].texto).toContain('RM 9705');
  expect(m[0].texto).toContain('Ocorrência aberta');
  // a peça forçada (ainda vermelha) passa pela separação e pela saída
  await page.evaluate(() => close_());
  const fase = async () => (await sql(page, `select fase from expedicoes where rm = '9705'`))[0].fase;
  await page.locator('#v button[onclick="advance()"]').click();
  await sincronizado(page);
  expect(await fase()).toBe('CONFERINDO_SAIDA');
  // na saída a regra normal continua: peça rastreada precisa de foto (não volta ao veredito, já foi forçada)
  await page.evaluate(B => lnConf(EX(cx).items.find(t => t.unit == B).id, 'm'), B);
  expect(await avisos(page)).toContain('Unidade rastreada: tire ao menos 1 foto antes de confirmar');
  await expect(d(page).locator('.qrf')).toHaveCount(0);
  await page.evaluate(B => { close_(); const x = EX(cx), t = x.items.find(t => t.unit == B); P.push({ ex: x.id, item: t.id, kind: 'saida', d: '', by: me(), ts: Date.now() }); lnConf(t.id, 'm'); }, B);
  await sincronizado(page);
  expect(await sql(page, `select l.status from exp_linhas l join exp_itens i on i.id = l.exp_item_id where i.unidade_id = $1 and l.idx = 'm' and l.fase = 's'`, [B])).toEqual([{ status: 'conf' }]);
  await page.locator('#v button[onclick="advance()"]').click();
  await d(page).locator('#pn').fill('JOÃO RETIRA');
  await d(page).locator('#pd').fill('123');
  await d(page).locator('button', { hasText: 'Confirmar' }).click();
  await sincronizado(page);
  expect(await fase()).toBe('EM_CAMPO');
  expect(erros).toEqual([]);
});

test('acessórios um a um', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'expedicao');
  const k = await modeloQ(page, true, 1);
  await reservar(page, '9706', [[k.n, 1]]);
  await iniciarRM(page, 'expedicao', '9706');
  await escanear(page, '#qr/e/' + k.id);
  await expect(d(page).locator('.qrf')).toContainText('Pode sair');
  await separar(page).click();
  await expect(d(page).locator('.accp')).toBeVisible();
  await expect(d(page).locator('.accp')).toContainText('0 de ' + k.kit + ' decididos');
  await expect(d(page).getByRole('button', { name: 'Confirmar todos' })).toHaveCount(0);
  await d(page).locator('.accp .b-conf').first().click();
  await expect(d(page).locator('.accp')).toContainText('1 de ' + k.kit + ' decididos');
  await expect(d(page).getByRole('button', { name: 'Confirmar todos' })).toHaveCount(0);
  await d(page).getByRole('button', { name: 'Fechar' }).click();
  await expect(d(page).locator('#sv')).toBeVisible();
  await sincronizado(page);
  expect(await linhaDb(page, '9706', k.n)).toEqual([{ status: 'conf', obs: null }]);
  // fora do fluxo do QR, a lista continua com "Confirmar todos"
  await page.evaluate(() => { close_(); accDlg(EX(cx).items[0].id); });
  await expect(d(page).getByRole('button', { name: 'Confirmar todos' })).toBeVisible();
  expect(erros).toEqual([]);
});

test('modelo: conta separados e só o excedente vira quantidade', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'expedicao');
  const k = await modeloQ(page, false, 5);
  await reservar(page, '9707', [[k.n, 4]]);
  await iniciarRM(page, 'expedicao', '9707');
  await escanear(page, '#qr/e/' + k.id);
  await expect(d(page).locator('.qrv')).toContainText('Nesta RM: separados 0 de 4');
  await d(page).locator('#qq').fill('3');
  await separar(page).click();
  await expect(d(page).locator('#sv')).toBeVisible();
  await sincronizado(page);
  expect(await itemDb(page, '9707', k.n)).toEqual([{ unidade_id: null, qtd: 4, sep: '3' }]);
  expect(await linhaDb(page, '9707', k.n)).toEqual([]);
  await d(page).locator('#sc').fill('#qr/e/' + k.id);
  await d(page).getByRole('button', { name: 'Buscar' }).click();
  await expect(d(page).locator('.qrv')).toContainText('Nesta RM: separados 3 de 4');
  await d(page).locator('#qq').fill('2');
  await separar(page).click();
  await expect(d(page).locator('#sv')).toBeVisible();
  await sincronizado(page);
  expect(await itemDb(page, '9707', k.n)).toEqual([{ unidade_id: null, qtd: 5, sep: '5' }]);
  expect(await linhaDb(page, '9707', k.n)).toEqual([{ status: 'conf', obs: null }]);
  expect(erros).toEqual([]);
});

test('conferência manual de peça bloqueada também exige a Gestão', async ({ page }) => {
  const erros = await abrir(page);
  const u = await prepUnidades(page);
  await reservar(page, '9708', [[u.n, 1]]);
  await iniciarRM(page, 'expedicao', '9708');
  const A = await page.evaluate(() => EX(cx).items[0].unit);
  // a peça escolhida na criação da RM ganha um BO depois
  await page.evaluate(([n, A]) => { openBO({ eq: n, unit: A, desc: 'quebrou depois' }); save(); close_(); }, [u.n, A]);
  await sincronizado(page);
  await page.evaluate(() => { globalThis.__avisos = []; openEx(S.ex.find(x => x.rm == '9708').id); });
  await page.evaluate(A => lnConf(EX(cx).items.find(t => t.unit == A).id, 'm'), A);
  await sincronizado(page);
  const av = await avisos(page);
  expect(av.some(m => m.startsWith('Peça bloqueada: Ocorrência aberta. Só a Gestão libera'))).toBe(true);
  expect(await page.evaluate(() => !!(EX(cx).items[0].cf || {}).p)).toBe(false);
  expect(await linhaDb(page, '9708', u.n)).toEqual([]);
  // a Gestão cai no veredito, com o forçar com motivo
  await entrar(page, 'gestao');
  await page.evaluate(() => openEx(S.ex.find(x => x.rm == '9708').id));
  await page.evaluate(A => lnConf(EX(cx).items.find(t => t.unit == A).id, 'm'), A);
  await expect(d(page).locator('.qrf.bad')).toBeVisible();
  await expect(d(page).getByRole('button', { name: 'Forçar com motivo' })).toBeVisible();
  expect(await linhaDb(page, '9708', u.n)).toEqual([]);
  expect(erros).toEqual([]);
});

test('confirmar em lote deixa pendente a peça bloqueada', async ({ page }) => {
  const erros = await abrir(page);
  const u = await prepUnidades(page);
  await reservar(page, '9709', [[u.n, 2]]);
  await iniciarRM(page, 'expedicao', '9709');
  const [A, B] = await page.evaluate(() => EX(cx).items.map(t => t.unit));
  await page.evaluate(([n, B]) => { openBO({ eq: n, unit: B, desc: 'quebrou depois' }); save(); close_(); }, [u.n, B]);
  await sincronizado(page);
  await page.evaluate(() => { globalThis.__avisos = []; openEx(S.ex.find(x => x.rm == '9709').id); EXI[EX(cx).id] = true; render(); });
  await page.locator('#v button', { hasText: 'Confirmar todos os pendentes' }).click();
  await sincronizado(page);
  expect((await avisos(page)).some(m => m.startsWith('1 peça(s) bloqueada(s) ficaram pendentes: só a Gestão libera'))).toBe(true);
  const L = await sql(page, `select i.unidade_id, l.status from exp_linhas l join exp_itens i on i.id = l.exp_item_id join expedicoes e on e.id = i.expedicao_id where e.rm = '9709' and l.idx = 'm' and l.fase = 'p'`);
  expect(L).toEqual([{ unidade_id: A, status: 'conf' }]);
  // a Gestão também não passa pelo lote
  await entrar(page, 'gestao');
  await page.evaluate(() => { globalThis.__avisos = []; openEx(S.ex.find(x => x.rm == '9709').id); confPend(); });
  await sincronizado(page);
  expect((await avisos(page)).some(m => m.startsWith('1 peça(s) bloqueada(s)'))).toBe(true);
  expect((await sql(page, `select count(*)::int n from exp_linhas l join exp_itens i on i.id = l.exp_item_id where i.unidade_id = $1 and l.idx = 'm'`, [B]))[0].n).toBe(0);
  expect(erros).toEqual([]);
});

test('RM não avança com peça bloqueada sem liberação da Gestão', async ({ page }) => {
  const erros = await abrir(page);
  const u = await prepUnidades(page);
  await reservar(page, '9710', [[u.n, 1]]);
  await iniciarRM(page, 'expedicao', '9710');
  const A = await page.evaluate(() => EX(cx).items[0].unit);
  await page.evaluate(([n, A]) => { openBO({ eq: n, unit: A, desc: 'quebrou depois' }); save(); close_(); }, [u.n, A]);
  await sincronizado(page);
  await page.evaluate(() => { openEx(S.ex.find(x => x.rm == '9710').id); lnObs(EX(cx).items[0].id, 'm'); });
  await d(page).locator('#lo').fill('ver depois');
  await d(page).getByRole('button', { name: 'Salvar' }).click();
  await sincronizado(page);
  expect(await linhaDb(page, '9710', u.n)).toEqual([{ status: 'obs', obs: 'ver depois' }]);
  await page.evaluate(() => { globalThis.__avisos = []; });
  await page.locator('#v button[onclick="advance()"]').click();
  await sincronizado(page);
  expect((await avisos(page)).some(m => m.startsWith('1 peça(s) bloqueada(s) na RM'))).toBe(true);
  const fase = async () => (await sql(page, `select fase from expedicoes where rm = '9710'`))[0].fase;
  expect(await fase()).toBe('SEPARACAO');
  // cancelada, a linha deixa avançar (cancelar é exclusão: só a Gestão/Diretoria; a Expedição só pede)
  await page.evaluate(() => lnCanc(EX(cx).items[0].id, 'm'));
  await expect(page.locator('#dlg h2')).toHaveText('Pedir exclusão');
  await page.locator('#dlg button', { hasText: 'Voltar' }).click();
  await entrar(page, 'gestao');
  await page.evaluate(() => { openEx(S.ex.find(x => x.rm == '9710').id); lnCanc(EX(cx).items[0].id, 'm'); });
  await confirmaExclusao(page, { motivo: 'Faltante' });   // cancelar é exclusão (2026-12-23)
  await sincronizado(page);
  await page.locator('#v button[onclick="advance()"]').click();
  await sincronizado(page);
  expect(await fase()).toBe('CONFERINDO_SAIDA');
  expect(erros).toEqual([]);
});

// ---------- fix round 4: a Gestão força na saída, e o forçar vale só para o que ela viu ----------
const linhaFase = (page, rm, uid, fase) => sql(page, `select l.status, l.obs, l.extra->'lib' lib from exp_linhas l join exp_itens i on i.id = l.exp_item_id join expedicoes e on e.id = i.expedicao_id where e.rm = $1 and i.unidade_id = $2 and l.idx = 'm' and l.fase = $3`, [rm, uid, fase]);
const faseDe = async (page, rm) => (await sql(page, `select fase from expedicoes where rm = $1`, [rm]))[0].fase;
const abrirRM = (page, rm) => page.evaluate(rm => { globalThis.__avisos = []; close_(); openEx(S.ex.find(x => x.rm == rm).id); }, rm);
const fotoSaida = (page, uid) => page.evaluate(uid => { const x = EX(cx), t = x.items.find(t => t.unit == uid); P.push({ ex: x.id, item: t.id, kind: 'saida', d: '', by: me(), ts: Date.now() }); }, uid);
const boEm = async (page, n, uid, desc) => { await page.evaluate(([n, uid, desc]) => { openBO({ eq: n, unit: uid, desc }); save(); close_(); }, [n, uid, desc]); await sincronizado(page); };
async function forcar(page, uid, motivo) {
  await escanear(page, uid);
  await expect(d(page).locator('.qrf')).toContainText('Não pode sair');
  await d(page).locator('#qmot').fill(motivo);
  await d(page).getByRole('button', { name: 'Forçar com motivo' }).click();
  await expect(d(page).locator('#sv')).toBeVisible();
  await sincronizado(page);
}
async function saida(page) {
  await page.locator('#v button[onclick="advance()"]').click();
  await d(page).locator('#pn').fill('JOÃO RETIRA');
  await d(page).locator('#pd').fill('123');
  await d(page).locator('button', { hasText: 'Confirmar' }).click();
  await sincronizado(page);
}

test('Gestão força na saída a peça conferida verde que ficou vermelha', async ({ page }) => {
  const erros = await abrir(page);
  const u = await prepUnidades(page);
  await reservar(page, '9711', [[u.n, 1]]);
  await iniciarRM(page, 'expedicao', '9711');
  const A = await page.evaluate(() => EX(cx).items[0].unit);
  await escanear(page, A);
  await separar(page).click();
  await expect(d(page).locator('#sv')).toBeVisible();
  await sincronizado(page);
  expect(await linhaFase(page, '9711', A, 'p')).toEqual([{ status: 'conf', obs: null, lib: null }]);
  await page.evaluate(() => close_());
  await page.locator('#v button[onclick="advance()"]').click();
  await sincronizado(page);
  expect(await faseDe(page, '9711')).toBe('CONFERINDO_SAIDA');
  await boEm(page, u.n, A, 'quebrou na saída');
  await entrar(page, 'gestao');
  const nome = await page.evaluate(() => me());
  await abrirRM(page, '9711');
  await fotoSaida(page, A);
  await forcar(page, A, 'cliente aceitou');
  expect(await avisos(page)).not.toContain('Já separada nesta RM');
  const txt = 'Liberação forçada por ' + nome + ': cliente aceitou';
  const s = await linhaFase(page, '9711', A, 's');
  expect(s.map(r => [r.status, r.obs])).toEqual([['conf', txt]]);
  expect(s[0].lib.bo.length).toBeGreaterThan(0);
  await page.evaluate(() => close_());
  await saida(page);
  expect(await faseDe(page, '9711')).toBe('EM_CAMPO');
  expect(erros).toEqual([]);
});

test('o forçar não cobre vermelho novo: a Gestão força de novo', async ({ page }) => {
  const erros = await abrir(page);
  const u = await prepUnidades(page);
  await boNaUnidade(page, u);
  const m = await modeloQ(page, false, 1);
  // um segundo item (por quantidade) fica pendente na Separação: a fase não anda sozinha e o avanço é o da peça bloqueada
  await reservar(page, '9712', [[u.n, 1], [m.n, 1]]);
  await iniciarRM(page, 'gestao', '9712');
  const B = u.ids[1];
  const outro = () => page.evaluate(n => EX(cx).items.find(t => t.eq == n).id, m.n);
  await forcar(page, B, 'cliente aceitou');
  const p1 = await linhaFase(page, '9712', B, 'p');
  expect(p1[0].status).toBe('conf');
  expect(p1[0].lib).toMatchObject({ uid: B, conf: false, outraRM: null, mt: [], ind: [] });
  expect(p1[0].lib.bo.length).toBeGreaterThan(0);
  expect(await faseDe(page, '9712')).toBe('SEPARACAO');
  // BO#2 ainda na separação: a Expedição não avança
  await boEm(page, u.n, B, 'quebrou de novo');
  await entrar(page, 'expedicao');
  await abrirRM(page, '9712');
  await page.locator('#v button[onclick="advance()"]').click();
  await sincronizado(page);
  expect((await avisos(page)).some(m => m.startsWith('1 peça(s) bloqueada(s) na RM'))).toBe(true);
  expect(await faseDe(page, '9712')).toBe('SEPARACAO');
  // o outro item separado: a Separação fica vazia, mas a peça bloqueada (já na aba da saída) não deixa a fase andar
  await page.evaluate(id => lnConf(id, 'm'), await outro());
  await sincronizado(page);
  expect(await faseDe(page, '9712')).toBe('SEPARACAO');
  // a Gestão força de novo (agora vendo os dois BOs) e a RM avança
  await entrar(page, 'gestao');
  await abrirRM(page, '9712');
  await forcar(page, B, 'cliente aceitou os dois');
  expect(await avisos(page)).not.toContain('Já separada nesta RM');
  await page.evaluate(() => close_());
  await sincronizado(page);
  expect(await faseDe(page, '9712')).toBe('CONFERINDO_SAIDA');   // a Separação ficou vazia e sem peça bloqueada
  // BO#3 na saída: o ✓ e o avanço da Expedição são recusados
  await boEm(page, u.n, B, 'quebrou na saída');
  await entrar(page, 'expedicao');
  await abrirRM(page, '9712');
  await page.evaluate(id => lnConf(id, 'm'), await outro());
  await fotoSaida(page, B);
  await page.evaluate(B => lnConf(EX(cx).items.find(t => t.unit == B).id, 'm'), B);
  await sincronizado(page);
  expect((await avisos(page)).some(m => m.startsWith('Peça bloqueada: Ocorrência aberta'))).toBe(true);
  expect(await linhaFase(page, '9712', B, 's')).toEqual([]);
  await page.evaluate(() => { globalThis.__avisos = []; close_(); });
  await page.locator('#v button[onclick="advance()"]').click();
  await sincronizado(page);
  expect((await avisos(page)).some(m => m.startsWith('1 peça(s) bloqueada(s) na RM'))).toBe(true);
  expect(await faseDe(page, '9712')).toBe('CONFERINDO_SAIDA');
  // a Gestão força na saída e a RM sai
  await entrar(page, 'gestao');
  await abrirRM(page, '9712');
  await fotoSaida(page, B);
  await forcar(page, B, 'cliente aceitou mesmo assim');
  expect((await linhaFase(page, '9712', B, 's'))[0].status).toBe('conf');
  await page.evaluate(() => close_());
  await saida(page);
  expect(await faseDe(page, '9712')).toBe('EM_CAMPO');
  expect(erros).toEqual([]);
});

// ---------- revisão final ----------
test('saída: duas unidades extras do mesmo modelo viram dois itens', async ({ page }) => {
  const erros = await abrir(page);
  const u = await prepUnidades(page);
  const k = await modeloQ(page, false, 1);
  await reservar(page, '9713', [[k.n, 1]]);
  await iniciarRM(page, 'expedicao', '9713');
  await page.evaluate(() => confPend());
  await sincronizado(page);
  await page.locator('#v button[onclick="advance()"]').click();
  await sincronizado(page);
  expect(await faseDe(page, '9713')).toBe('CONFERINDO_SAIDA');
  const [A, B] = u.ids;
  // A entra como extra (fora da lista: amarelo); B, já com o modelo na lista, não pode tomar o lugar de A
  await escanear(page, A);
  await expect(d(page).locator('.qrf')).toContainText('Atenção');
  await d(page).getByRole('button', { name: 'Confirmo, separar' }).click();
  await sincronizado(page);
  await escanear(page, B);
  await expect(d(page).locator('.qrf.bad')).toHaveCount(0);
  await d(page).locator('.qrgo').click();
  await sincronizado(page);
  expect((await itemDb(page, '9713', u.n)).map(r => r.unidade_id)).toEqual([A, B]);
  expect(await page.evaluate(() => EX(cx).items.filter(t => t.unit).map(t => t.unit))).toEqual([A, B]);
  expect(erros).toEqual([]);
});

test('unidade indisponível é vermelha para a Expedição; a Gestão força', async ({ page }) => {
  const erros = await abrir(page);
  const u = await prepUnidades(page);
  const B = u.ids[1];
  await page.evaluate(([n, B]) => { S.ind.unshift({ eq: n, q: 1, motivo: 'teste qr', local: '', ent: td(), unit: B }); save(); }, [u.n, B]);
  await sincronizado(page);
  await reservar(page, '9714', [[u.n, 1]]);
  await iniciarRM(page, 'expedicao', '9714');
  expect(await page.evaluate(() => EX(cx).items[0].unit)).not.toBe(B);
  await escanear(page, B);
  await expect(d(page).locator('.qrf')).toContainText('Não pode sair');
  await expect(d(page).locator('.qrk.bad')).toContainText('Marcada como indisponível');
  await expect(separar(page)).toHaveCount(0);
  await page.evaluate(([B, n]) => qrSeparar(B, n, 1, 'tentativa'), [B, u.n]);
  expect(await avisos(page)).toContain('Peça bloqueada: só a Gestão pode forçar');
  expect(await page.evaluate(B => EX(cx).items.some(t => t.unit == B), B)).toBe(false);
  // a Gestão força: o forçar guarda o registro de indisponível que viu, e a RM avança
  await entrar(page, 'gestao');
  await abrirRM(page, '9714');
  await forcar(page, B, 'cliente aceitou');
  const p = await linhaFase(page, '9714', B, 'p');
  expect(p[0].lib.uid).toBe(B);
  expect(p[0].lib.ind.length).toBeGreaterThan(0);
  await page.evaluate(() => close_());
  await page.locator('#v button[onclick="advance()"]').click();
  await sincronizado(page);
  expect(await faseDe(page, '9714')).toBe('CONFERINDO_SAIDA');
  expect(erros).toEqual([]);
});

test('✓ manual em peça amarela anota os motivos', async ({ page }) => {
  const erros = await abrir(page);
  const u = await prepUnidades(page);
  await page.evaluate(n => { S.units[n].forEach(x => { x.st = 'leve'; }); save(); }, u.n);
  await sincronizado(page);
  await reservar(page, '9715', [[u.n, 1]]);
  await iniciarRM(page, 'expedicao', '9715');
  await page.evaluate(() => lnConf(EX(cx).items[0].id, 'm'));
  await sincronizado(page);
  expect(await linhaDb(page, '9715', u.n)).toEqual([{ status: 'conf', obs: 'separada com atenção: Avaria leve conhecida' }]);
  expect(erros).toEqual([]);
});

// ---------- ficha por assunto e quadro "Ficha do QR" (Task 6) ----------
const titulos = page => d(page).locator('.qrc .qrct').allInnerTexts();

test('ficha por setor', async ({ page }) => {
  const erros = await abrir(page);
  const u = await criarUnidades(page);
  const ver = async login => { await entrar(page, login); await page.evaluate(id => { close_(); scanGo(id); }, u.id); await expect(d(page)).toContainText(u.n); return titulos(page); };
  expect(await ver('compras')).toEqual(['Manutenções', 'Ocorrências (B.O.)']);
  expect(await ver('expedicao')).toEqual(['Próximas reservas', 'Reservas passadas', 'Manutenções', 'Ocorrências (B.O.)', 'Itinerários']);
  expect(await ver('gestao')).toEqual(['Próximas reservas', 'Reservas passadas', 'Orçamentos', 'Manutenções', 'Ocorrências (B.O.)', 'Itinerários', 'Indicadores']);
  await expect(d(page).locator('.chip')).toBeVisible();
  expect(erros).toEqual([]);
});

test('tocar no cartão abre a lista', async ({ page }) => {
  const erros = await abrir(page);
  const u = await criarUnidades(page);
  await page.evaluate(([n, id]) => { openBO({ eq: n, unit: id, desc: 'quebrou na ficha' }); save(); }, [u.n, u.id]);
  await sincronizado(page);
  await entrar(page, 'gestao');
  await page.evaluate(id => { close_(); scanGo(id); }, u.id);
  const bo = d(page).locator('.qrc.bad');
  await expect(bo).toHaveCount(1);
  await expect(bo).toContainText('Ocorrências (B.O.)');
  await expect(bo.locator('.qrcn')).toHaveText('1');
  await bo.click();
  await expect(d(page)).toContainText('quebrou na ficha');
  await d(page).getByRole('button', { name: 'Voltar' }).click();
  await expect(d(page).locator('.qrc.bad')).toHaveCount(1);
  expect(erros).toEqual([]);
});

test('quadro só para admin', async ({ page }) => {
  const erros = await abrir(page);
  const u = await criarUnidades(page);
  await page.evaluate(() => go('adm'));
  const q = page.locator('.card', { has: page.locator('h3', { hasText: 'Ficha do QR' }) });
  await expect(q).toHaveCount(1);
  await expect(q.locator('input[type=checkbox]')).toHaveCount(7 * 9);
  await q.locator('input[data-s="Expedição"][data-p="bo"]').uncheck();
  await sincronizado(page);
  const r = await sql(page, `select qr_ver from empresa`);
  expect(r[0].qr_ver['Expedição']).toBeDefined();
  expect(r[0].qr_ver['Expedição']).not.toContain('bo');
  expect(r[0].qr_ver['Expedição']).toContain('res');
  await entrar(page, 'expedicao');
  await page.evaluate(id => { close_(); scanGo(id); }, u.id);
  expect(await titulos(page)).not.toContain('Ocorrências (B.O.)');
  await entrar(page, 'gestao');
  await page.evaluate(() => { close_(); go('adm'); });
  await expect(page.locator('h3', { hasText: 'Ficha do QR' })).toHaveCount(0);
  expect(erros).toEqual([]);
});
