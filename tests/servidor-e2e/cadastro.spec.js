import { test, expect } from '@playwright/test';

// Cadastro de equipamento: novo, editar cadastro (renomear em todo o sistema) e ficha técnica liga/desliga.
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
const recusas = page => page.evaluate(() => (globalThis.__avisos || []).filter(m => /permiss|alterou|Não foi possível|Falha|inválido/i.test(m)));
const btn = (page, name) => d(page).getByRole('button', { name, exact: true });
const idx = (page, n) => page.evaluate(n => EQ.findIndex(e => e.n == n), n);
// equipamentos do catálogo, por ordem de nome, sem aspas (vão para seletores e onclick)
const nomes = async (page, k, off = 0) => (await sql(page, `select nome from equipamentos where nome !~ '[''"]' order by nome limit $1 offset $2`, [k, off])).map(r => r.nome);

async function renomearPelaTela(page, velho, novo) {
  await page.evaluate(n => { go('eq'); eqDlg(EQ.findIndex(e => e.n == n)); }, velho);
  await btn(page, 'Editar cadastro').click();
  await d(page).locator('#cc_n').fill(novo);
  await btn(page, 'Salvar').click();
  await expect.poll(() => avisos(page), { timeout: 30000 }).toContain('Nome alterado');
  await expect(d(page).locator('h2')).toHaveText(novo);
}

test('Estoque cria equipamento novo e ele aparece na lista e no banco', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'estoque');
  await page.evaluate(() => go('eq'));
  await page.locator('#v').getByRole('button', { name: 'Novo equipamento' }).click();
  await d(page).locator('#cn_n').fill('  Refletor   Cadastro  Teste ');
  await d(page).locator('#cn_p').fill('PAT-901');
  await d(page).locator('#cn_t').selectOption('Focal');
  await d(page).locator('#cn_q').fill('3');
  await expect(d(page).locator('#cn_ft')).toBeChecked();
  await btn(page, 'Criar').click();
  await expect(d(page).locator('h2')).toHaveText('Refletor Cadastro Teste');
  await expect(d(page).locator('#sf_v')).toBeVisible();
  await sincronizado(page);
  await page.evaluate(() => close_());
  await page.locator('#sq_eq').fill('Refletor Cadastro Teste');
  await expect(page.locator('#eql')).toContainText('Refletor Cadastro Teste');
  await expect(page.locator('#eql')).toContainText('PAT-901');
  expect(await sql(page, `select nome, patrimonio, tipo, qtd, extra->>'ft' ft from equipamentos where nome = $1`, ['Refletor Cadastro Teste']))
    .toEqual([{ nome: 'Refletor Cadastro Teste', patrimonio: 'PAT-901', tipo: 'Focal', qtd: 3, ft: 'true' }]);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('nome repetido com outra caixa é recusado', async ({ page }) => {
  const erros = await abrir(page);
  const [velho] = await nomes(page, 1, 3);
  await entrar(page, 'estoque');
  const antes = await page.evaluate(() => EQ.length);
  await page.evaluate(() => { go('eq'); eqNovoDlg(); });
  await d(page).locator('#cn_n').fill('  ' + velho.toUpperCase().replace(/ /g, '   ') + ' ');
  await btn(page, 'Criar').click();
  expect(await avisos(page)).toContain('Já existe um equipamento chamado ' + velho);
  await expect(d(page).locator('#cn_n')).toBeVisible();
  expect(await page.evaluate(() => EQ.length)).toBe(antes);
  await sincronizado(page);
  expect(await sql(page, `select count(*)::int n from equipamentos where lower(nome) = lower($1)`, [velho])).toEqual([{ n: 1 }]);
  expect(erros).toEqual([]);
});

test('Estoque renomeia e a reserva mostra o nome novo', async ({ page }) => {
  const erros = await abrir(page);
  const [velho] = await nomes(page, 1, 7), novo = velho + ' Renomeado';
  await page.evaluate(async eq => {
    const ins = async (tab, row) => {
      const cols = Object.keys(row).map(c => '"' + c + '"').join(', ');
      return (await __pg.query(`insert into public.${tab} (${cols}) select ${cols} from jsonb_populate_record(null::public.${tab}, $1::jsonb) returning to_jsonb(${tab}.*) j`, [JSON.stringify(row)])).rows[0].j;
    };
    const r = await ins('reservas', { rm: '9801', job: 'CAD 9801', vendedor: 'Ana', carregamento: '2027-03-10', devolucao: '2027-03-12', status: 'RESERVADO' });
    await ins('reserva_itens', { reserva_id: r.id, equipamento: eq, qtd: 1, extra: {} });
  }, velho);
  await entrar(page, 'estoque');
  await renomearPelaTela(page, velho, novo);
  // a troca fica no histórico do equipamento
  await expect(d(page)).toContainText(`Nome alterado de ${velho} para ${novo}`);
  expect(await sql(page, `select i.equipamento from reserva_itens i join reservas r on r.id = i.reserva_id where r.rm = '9801'`)).toEqual([{ equipamento: novo }]);
  expect(await sql(page, `select count(*)::int n from equipamentos where nome = $1`, [velho])).toEqual([{ n: 0 }]);
  await page.evaluate(() => { close_(); go('res'); });
  await page.locator('#sq_res').fill('CAD 9801');
  await page.locator('#v .row.c', { hasText: 'CAD 9801' }).first().click();
  await expect(d(page)).toContainText(novo);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('acessório renomeado aparece novo na lista do kit do principal', async ({ page }) => {
  const erros = await abrir(page);
  const [principal, acessorio] = await nomes(page, 2, 11), novo = acessorio + ' Novo';
  await entrar(page, 'admin');
  await page.evaluate(([p, a]) => { S.kitx[p] = [[a, 2]]; save(); }, [principal, acessorio]);
  await sincronizado(page);
  await entrar(page, 'estoque');
  await renomearPelaTela(page, acessorio, novo);
  await page.evaluate(p => kitDlg(EQ.findIndex(e => e.n == p)), principal);
  await expect(d(page).locator('#kdk .kdl .nm>b')).toHaveText([novo]);
  expect(await sql(page, `select k.peca from kit_itens k join equipamentos e on e.id = k.equipamento_id where e.nome = $1`, [principal])).toEqual([{ peca: novo }]);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

// outro aparelho (Estoque) troca o nome pela rpc; aqui chega o aviso do tempo real
async function renomearEmOutroAparelho(page, velho, novo) {
  await page.evaluate(async ([velho, novo]) => {
    const [{ id }] = (await __pg.query('select id from equipamentos where nome = $1', [velho])).rows;
    const { error } = await __cliente('estoque').rpc('renomear_equipamento', { eid: id, novo });
    if (error) throw new Error(error.message);
    await st.store.recarregar(['equipamentos', 'kit_itens', 'reservas', 'reserva_itens', 'eventos']);
  }, [velho, novo]);
}

test('reserva aberta quando outro aparelho renomeia passa ao nome novo e salva sem gravar o velho', async ({ page }) => {
  const erros = await abrir(page);
  const [velho] = await nomes(page, 1, 15), novo = velho + ' Trocado';
  await page.evaluate(async eq => {
    const [r] = (await __pg.query(`insert into reservas(rm, job, vendedor, carregamento, devolucao, status) values ('9802', 'CAD 9802', 'Ana', '2027-04-10', '2027-04-12', 'RESERVADO') returning id`)).rows;
    await __pg.query(`insert into reserva_itens(reserva_id, equipamento, qtd, extra) values ($1, $2, 1, '{}')`, [r.id, eq]);
  }, velho);
  await entrar(page, 'locacao');
  await page.evaluate(() => go('res'));
  await page.locator('#sq_res').fill('CAD 9802');
  await page.locator('#v .row.c', { hasText: 'CAD 9802' }).first().click();
  await btn(page, 'Editar reserva').click();
  await expect(d(page).locator('#rfSave')).toBeVisible();
  await expect(d(page).locator('.epl').first()).toHaveValue(velho);
  await renomearEmOutroAparelho(page, velho, novo);
  await expect.poll(() => page.evaluate(() => RN.l.map(x => x.eq))).toEqual([novo]);
  await expect(d(page).locator('.epl').first()).toHaveValue(novo);
  await d(page).getByLabel('Job / cliente').fill('CAD 9802 B');
  await d(page).locator('#rfSave').click();
  await expect(d(page)).toBeHidden();
  await sincronizado(page);
  expect(await sql(page, `select r.job, i.equipamento, i.equipamento_id is not null tem_id from reserva_itens i join reservas r on r.id = i.reserva_id where r.rm = '9802'`))
    .toEqual([{ job: 'CAD 9802 B', equipamento: novo, tem_id: true }]);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('kit aberto quando outro aparelho renomeia a peça passa ao nome novo e salva sem gravar o velho', async ({ page }) => {
  const erros = await abrir(page);
  const [principal, acessorio] = await nomes(page, 2, 19), novo = acessorio + ' Trocado';
  await entrar(page, 'admin');
  await page.evaluate(([p, a]) => { S.kitx[p] = [[a, 2]]; save(); }, [principal, acessorio]);
  await sincronizado(page);
  await page.evaluate(p => { go('eq'); kitDlg(EQ.findIndex(e => e.n == p)); }, principal);
  await expect(d(page).locator('#kdk .kdl .nm>b')).toHaveText([acessorio]);
  await renomearEmOutroAparelho(page, acessorio, novo);
  await expect(d(page).locator('#kdk .kdl .nm>b')).toHaveText([novo]);
  await expect(d(page).locator('.sub').first()).toContainText(principal);
  await d(page).getByRole('button', { name: 'Mais ' + novo, exact: true }).click();
  await btn(page, 'Salvar').click();
  await expect.poll(() => avisos(page)).toContain('Kit salvo');
  await sincronizado(page);
  expect(await sql(page, `select k.peca, k.qtd from kit_itens k join equipamentos e on e.id = k.equipamento_id where e.nome = $1`, [principal]))
    .toEqual([{ peca: novo, qtd: 3 }]);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('troca de nome recusada pelo banco avisa que os outros campos foram salvos', async ({ page }) => {
  const erros = await abrir(page);
  const [velho] = await nomes(page, 1, 23), ocupado = 'Nome Ocupado 9803';
  await entrar(page, 'estoque');
  // outro aparelho cria o nome depois que esta tela carregou: só o banco sabe que ele existe
  await page.evaluate(async n => {
    const { error } = await __cliente('estoque').from('equipamentos').insert({ nome: n, tipo: 'X', qtd: 1, extra: {} }).select();
    if (error) throw new Error(error.message);
  }, ocupado);
  await page.evaluate(n => { go('eq'); eqDlg(EQ.findIndex(e => e.n == n)); }, velho);
  await btn(page, 'Editar cadastro').click();
  await d(page).locator('#cc_n').fill(ocupado);
  await d(page).locator('#cc_p').fill('PAT-9803');
  await btn(page, 'Salvar').click();
  await expect.poll(() => avisos(page), { timeout: 30000 }).toContain(`Já existe um equipamento chamado ${ocupado}. Os outros campos foram salvos.`);
  await expect(d(page).locator('#cc_n')).toBeVisible();
  await sincronizado(page);
  expect(await sql(page, `select nome, patrimonio from equipamentos where nome = $1`, [velho])).toEqual([{ nome: velho, patrimonio: 'PAT-9803' }]);
  expect(erros).toEqual([]);
});

test('ficha desligada some do diálogo e volta ao ligar, sem perder os valores', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'estoque');
  const n = await page.evaluate(() => EQ.find(e => e.t == 'Focal' && typeof e.ft != 'boolean' && !/['"]/.test(e.n)).n);
  await page.evaluate(n => { go('eq'); eqDlg(EQ.findIndex(e => e.n == n)); }, n);
  await d(page).locator('#sf_v').fill('Bivolt');
  await btn(page, 'Salvar ficha').click();
  await page.evaluate(n => eqDlg(EQ.findIndex(e => e.n == n)), n);
  const sw = d(page).getByRole('switch');
  await expect(sw).toHaveText('Ficha técnica: ligada');
  await sw.click();
  await expect(d(page).getByRole('switch')).toHaveText('Ficha técnica: desligada');
  await expect(d(page).locator('#sf_v')).toHaveCount(0);
  await expect(btn(page, 'Salvar ficha')).toHaveCount(0);
  await sincronizado(page);
  expect(await sql(page, `select extra->>'ft' ft, spec->>'v' v from equipamentos where nome = $1`, [n])).toEqual([{ ft: 'false', v: 'Bivolt' }]);
  await d(page).getByRole('switch').click();
  await expect(d(page).getByRole('switch')).toHaveText('Ficha técnica: ligada');
  await expect(d(page).locator('#sf_v')).toHaveValue('Bivolt');
  await sincronizado(page);
  expect(await sql(page, `select extra->>'ft' ft from equipamentos where nome = $1`, [n])).toEqual([{ ft: 'true' }]);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('quantidade menor que as unidades cadastradas é recusada', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'admin');
  const u = await page.evaluate(() => {
    const i = EQ.findIndex(e => e.q >= 2 && e.q <= 4 && !isMode(e.n) && !/['"]/.test(e.n));
    modeSet(i); unitGen(i); close_();
    return { n: EQ[i].n, q: EQ[i].q };
  });
  await sincronizado(page);
  await entrar(page, 'estoque');
  await page.evaluate(n => { go('eq'); eqDlg(EQ.findIndex(e => e.n == n)); }, u.n);
  await btn(page, 'Editar cadastro').click();
  await expect(d(page).locator('#cc_q')).toHaveValue(String(u.q));
  await d(page).locator('#cc_q').fill(String(u.q - 1));
  await btn(page, 'Salvar').click();
  expect(await avisos(page)).toContain(`Este equipamento tem ${u.q} unidades cadastradas`);
  await expect(d(page).locator('#cc_q')).toBeVisible();
  await sincronizado(page);
  expect(await page.evaluate(n => EQ.find(e => e.n == n).q, u.n)).toBe(u.q);
  expect(await sql(page, `select qtd from equipamentos where nome = $1`, [u.n])).toEqual([{ qtd: u.q }]);
  expect(erros).toEqual([]);
});

test('Locação não vê Novo equipamento nem Editar cadastro', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'locacao');
  await page.evaluate(() => go('eq'));
  await expect(page.locator('#v h1')).toHaveText('Equipamentos');
  await expect(page.locator('#v').getByRole('button', { name: 'Novo equipamento' })).toHaveCount(0);
  await page.evaluate(() => eqDlg(0));
  await expect(d(page).locator('h2')).toBeVisible();
  await expect(btn(page, 'Editar cadastro')).toHaveCount(0);
  await expect(d(page).getByRole('switch')).toHaveCount(0);
  expect(erros).toEqual([]);
});

// Duplicar equipamento: copia nome (cópia), tipo, quantidade, ficha e, se marcado, o kit; não copia patrimônio.
async function prepararOrig(page, comKit) {
  const [orig, acessorio] = await nomes(page, 2, 7);
  await page.evaluate(([n, a, k]) => {
    const e = EQ.find(x => x.n == n); e.p = 'PAT-ORIG'; e.t = 'Focal'; e.q = 4; e.ft = true;
    S.spec[n] = { v: 'Bivolt' }; if (k) S.kitx[n] = [[a, 2]]; save();
  }, [orig, acessorio, comKit]);
  await sincronizado(page);
  await page.evaluate(n => { go('eq'); eqDlg(EQ.findIndex(e => e.n == n)); }, orig);
  return { orig, acessorio };
}

test('Estoque duplica equipamento com ficha e kit e a cópia chega ao banco', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'estoque');
  const { orig, acessorio } = await prepararOrig(page, true);
  await btn(page, 'Duplicar').click();
  await expect(d(page).locator('h2')).toHaveText('Duplicar equipamento');
  await expect(d(page).locator('#cn_n')).toHaveValue(orig + ' (cópia)');
  await expect(d(page).locator('#cn_p')).toHaveValue('');
  await expect(d(page).locator('#cn_t')).toHaveValue('Focal');
  await expect(d(page).locator('#cn_q')).toHaveValue('4');
  await expect(d(page).locator('#cn_ft')).toBeChecked();
  await expect(d(page).locator('#cn_kit')).toBeChecked();
  await expect(d(page).getByText('Copiar acessórios do kit (1)')).toBeVisible();
  await btn(page, 'Criar').click();
  await expect(d(page).locator('h2')).toContainText(orig + ' (cópia)');
  await expect(d(page).locator('#sf_v')).toHaveValue('Bivolt');
  await sincronizado(page);
  const nome = orig + ' (cópia)';
  expect(await sql(page, `select patrimonio, tipo, qtd, extra->>'ft' ft, spec->>'v' v from equipamentos where nome = $1`, [nome]))
    .toEqual([{ patrimonio: '', tipo: 'Focal', qtd: 4, ft: 'true', v: 'Bivolt' }]);
  expect(await sql(page, `select k.peca, k.qtd from kit_itens k join equipamentos e on e.id = k.equipamento_id where e.nome = $1`, [nome]))
    .toEqual([{ peca: acessorio, qtd: 2 }]);
  expect(await sql(page, `select patrimonio from equipamentos where nome = $1`, [orig])).toEqual([{ patrimonio: 'PAT-ORIG' }]);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('duplicar sem copiar o kit', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'estoque');
  const { orig } = await prepararOrig(page, true);
  await btn(page, 'Duplicar').click();
  await d(page).locator('#cn_kit').uncheck();
  await btn(page, 'Criar').click();
  await expect(d(page).locator('h2')).toHaveText(orig + ' (cópia)');
  await sincronizado(page);
  expect(await sql(page, `select count(*)::int n from equipamentos where nome = $1`, [orig + ' (cópia)'])).toEqual([{ n: 1 }]);
  expect(await sql(page, `select count(*)::int n from kit_itens k join equipamentos e on e.id = k.equipamento_id where e.nome = $1`, [orig + ' (cópia)'])).toEqual([{ n: 0 }]);
  expect(await recusas(page)).toEqual([]);
  expect(erros).toEqual([]);
});

test('equipamento sem kit não oferece copiar acessórios', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'estoque');
  await prepararOrig(page, false);
  await btn(page, 'Duplicar').click();
  await expect(d(page).locator('#cn_kit')).toHaveCount(0);
  expect(erros).toEqual([]);
});

test('nome da cópia repetido é recusado', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'estoque');
  const { orig } = await prepararOrig(page, false);
  await btn(page, 'Duplicar').click();
  await d(page).locator('#cn_n').fill(orig.toUpperCase());
  await btn(page, 'Criar').click();
  expect(await avisos(page)).toContain('Já existe um equipamento chamado ' + orig);
  await expect(d(page).locator('h2')).toHaveText('Duplicar equipamento');
  expect(await page.evaluate(n => EQ.filter(e => e.n.toLowerCase().startsWith(n.toLowerCase())).length, orig)).toBe(1);
  expect(erros).toEqual([]);
});

test('Locação não vê Duplicar', async ({ page }) => {
  const erros = await abrir(page);
  await entrar(page, 'locacao');
  await page.evaluate(() => { go('eq'); eqDlg(0); });
  await expect(d(page).locator('h2')).toBeVisible();
  await expect(btn(page, 'Duplicar')).toHaveCount(0);
  await page.evaluate(() => eqDupDlg(0));
  await expect(d(page).locator('#cn_n')).toHaveCount(0);
  expect(erros).toEqual([]);
});
