import { test, expect } from '@playwright/test';
import { openAs } from './helpers.js';

// Ajustes pedidos na validação da etapa 2 (2026-12-02).

test('orçamento: lista de equipamentos abre por cima das observações', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await page.evaluate(() => window.orcNew());
  const inp = page.locator('.oepl').first();
  await inp.click();
  await inp.fill('a');
  const ops = page.locator('.el:not([hidden]) button');
  await expect(ops.first()).toBeVisible();
  // A parte de baixo da lista fica sobre o cartão de observações; quem recebe o clique tem de ser a lista.
  const list = page.locator('.el:not([hidden])');
  await list.scrollIntoViewIfNeeded();
  const box = await list.boundingBox();
  const hit = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.el'), [box.x + box.width / 2, box.y + box.height - 12]);
  expect(hit).toBe(true);
  expect(errors).toEqual([]);
});

const centered = async (page, sel) => {
  const b = await page.locator(sel).boundingBox();
  const v = page.viewportSize();
  expect(Math.abs(b.x + b.width / 2 - v.width / 2)).toBeLessThan(3);
  expect(Math.abs(b.y + b.height / 2 - v.height / 2)).toBeLessThan(3);
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.y).toBeGreaterThanOrEqual(0);
};

test('chat e ajuda: sem botões flutuantes; ícones do topo abrem janela no centro com fechar', async ({ page }) => {
  const errors = await openAs(page, 'locacao');
  await expect(page.locator('#fb')).toBeHidden();
  await expect(page.locator('#hb')).toBeHidden();

  await page.locator('#tbChat').click();
  await expect(page.locator('#fp')).toBeVisible();
  await page.waitForTimeout(300);
  await centered(page, '#fp');
  await page.getByRole('button', { name: 'Fechar chat' }).click();
  await expect(page.locator('#fp')).toBeHidden();

  await page.locator('#tbHelp').click();
  await expect(page.locator('#hpp')).toBeVisible();
  await page.waitForTimeout(300);
  await centered(page, '#hpp');
  await expect(page.locator('#hq')).toBeFocused();
  await page.locator('#hpp').getByRole('button', { name: 'Fechar ajuda' }).first().click();
  await expect(page.locator('#hpp')).toBeHidden();

  // Esc também fecha o chat; abrir um fecha o outro.
  await page.locator('#tbChat').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#fp')).toBeHidden();
  await page.locator('#tbHelp').click();
  await page.locator('#tbChat').click();
  await expect(page.locator('#hpp')).toBeHidden();
  await expect(page.locator('#fp')).toBeVisible();
  expect(errors).toEqual([]);
});

test('chat: quem recebe a mensagem é avisado com som e na tela', async ({ context }) => {
  await context.addInitScript(() => {
    window.__beeps = 0;
    class FakeAudio {
      constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; }
      resume() { return Promise.resolve(); }
      createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} }; }
      createOscillator() { return { frequency: { setValueAtTime() {} }, type: '', connect() {}, start() { window.__beeps++; }, stop() {} }; }
    }
    window.AudioContext = FakeAudio;
  });
  const rec = await context.newPage();
  const errors = await openAs(rec, 'locacao');
  await rec.locator('#v').click({ position: { x: 5, y: 5 } }); // gesto do usuário libera o som

  const snd = await context.newPage();
  await snd.goto('/');
  await snd.evaluate(() => localStorage.removeItem('nm-v2s')); // a outra aba guardou a sessão dela
  await snd.reload();
  await snd.locator('#lg button[data-u="compras"]').click();
  await expect(snd.locator('#lg')).toBeHidden();
  await snd.evaluate(() => { window.PCH = 'Locação'; window.fab(); window.fabT(1); });
  await snd.locator('#cmp').fill('Peça chegou');
  await snd.locator('#cmp').press('Enter');

  const ban = rec.locator('#ntf');
  await expect(ban).toBeVisible();
  await expect(ban).toContainText('Peça chegou');
  await expect(rec.locator('#tbChat .tbn')).toHaveText('1');
  await expect.poll(() => rec.evaluate(() => document.title)).toMatch(/^\(1\) /);
  expect(await rec.evaluate(() => window.__beeps)).toBeGreaterThan(0);

  // Quem enviou não é avisado da própria mensagem.
  await expect(snd.locator('#ntf')).toBeHidden();

  // Abrir o chat pelo aviso zera o contador.
  await ban.click();
  await expect(rec.locator('#fp')).toBeVisible();
  await expect(rec.locator('#tbChat .tbn')).toBeHidden();
  await expect.poll(() => rec.evaluate(() => document.title)).not.toMatch(/^\(/);
  expect(errors).toEqual([]);
});

// Segunda aba no mesmo navegador, entrando com outro perfil.
async function otherTab(context, login) {
  const p = await context.newPage();
  await p.goto('/');
  await p.evaluate(() => localStorage.removeItem('nm-v2s'));
  await p.reload();
  await p.locator(`#lg button[data-u="${login}"]`).click();
  await expect(p.locator('#lg')).toBeHidden();
  return p;
}
const sendTo = async (p, setor, texto) => {
  await p.evaluate(s => { window.PCH = s; window.fab(); window.fabT(1); }, setor);
  await p.locator('#cmp').fill(texto);
  await p.locator('#cmp').press('Enter');
};

test('chat: faixa de aviso centralizada e dentro da tela', async ({ page }) => {
  await openAs(page, 'locacao');
  await page.evaluate(() => window.ntfShow({ by: 'Fulano', f: 'Compras', t: 'Texto bem comprido para ocupar a faixa inteira do aviso de mensagem' }, 1));
  await page.waitForTimeout(400);
  const b = await page.locator('#ntf').boundingBox();
  const w = page.viewportSize().width;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(w);
  expect(Math.abs(b.x + b.width / 2 - w / 2)).toBeLessThan(3);
});

test('chat: contador vermelho com número branco', async ({ page }) => {
  await openAs(page, 'locacao');
  const c = await page.evaluate(() => { const t = document.querySelector('#tbChat .tbn'); t.hidden = false; t.textContent = '3'; return getComputedStyle(t).color; });
  expect(c).toBe('rgb(255, 255, 255)');
});

test('chat: gestão também é avisada e o ícone do topo abre o Chat', async ({ context }) => {
  const g = await context.newPage();
  await openAs(g, 'gestao');
  await expect(g.locator('#tbChat')).toBeVisible();
  const l = await otherTab(context, 'locacao');
  await sendTo(l, 'Gestão', 'Preciso de aprovação');
  await expect(g.locator('#ntf')).toContainText('Preciso de aprovação');
  await expect(g.locator('#tbChat .tbn')).toHaveText('1');
  await g.locator('#ntf').click();
  await expect(g.locator('#fp')).toBeVisible();
  await expect(g.locator('#fp .ml')).toContainText('Preciso de aprovação');
  await expect(g.locator('#tbChat .tbn')).toBeHidden();
});

test('chat: ao sair, o aviso e o contador do usuário anterior somem', async ({ context }) => {
  const r = await context.newPage();
  await openAs(r, 'locacao');
  const s = await otherTab(context, 'compras');
  await sendTo(s, 'Locação', 'oi');
  await expect(r.locator('#ntf')).toBeVisible();
  await r.evaluate(() => window.logout());
  await expect(r.locator('#ntf')).toBeHidden();
  expect(await r.evaluate(() => document.title)).not.toMatch(/^\(/);
});

test('chat: marca de não lida fica no nome de quem enviou até abrir a conversa', async ({ context }) => {
  const r = await context.newPage();
  await openAs(r, 'locacao');
  const s = await otherTab(context, 'compras');
  await sendTo(s, 'Locação', 'primeira');
  await sendTo(s, 'Locação', 'segunda');
  await expect(r.locator('#tbChat .tbn')).toHaveText('2');

  // Abre pelo ícone do topo (não pela faixa): a conversa com Compras aparece marcada.
  await r.locator('#tbChat').click();
  const compras = r.locator('#fp .cv', { hasText: 'Compras' });
  const estoque = r.locator('#fp .cv', { hasText: 'Estoque' });
  await expect(compras.locator('.cvn')).toHaveText('2');
  await expect(compras).toHaveClass(/nw/);
  await expect(estoque.locator('.cvn')).toHaveCount(0);

  await compras.click();
  await expect(r.locator('#fp .ml')).toContainText('segunda');
  await expect(r.locator('#fp .cv', { hasText: 'Compras' }).locator('.cvn')).toHaveCount(0);
  await expect(r.locator('#tbChat .tbn')).toBeHidden();

  // Lida continua lida depois de recarregar.
  await r.reload();
  await expect(r.locator('#tbChat .tbn')).toBeHidden();
});

// Brilho (0 = preto, 255 = branco) da cor de fundo de um elemento.
const brilho = (page, sel) => page.evaluate(s => {
  const [r, g, b] = getComputedStyle(document.querySelector(s)).backgroundColor.match(/\d+/g).map(Number);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}, sel);

test('chat e ajuda: cor invertida em relação ao tema da tela', async ({ page }) => {
  await openAs(page, 'locacao');
  for (const tema of ['light', 'dark']) {
    await page.evaluate(t => { document.documentElement.dataset.theme = t; }, tema);
    await page.waitForTimeout(500); // o fundo muda de cor com transição
    const fundo = await brilho(page, 'body');
    await page.locator('#tbChat').click();
    const chat = await brilho(page, '#fp');
    await page.locator('#tbHelp').click();
    const ajuda = await brilho(page, '#hpp');
    await page.locator('#hpp').getByRole('button', { name: 'Fechar ajuda' }).first().click();
    if (tema === 'light') { expect(chat).toBeLessThan(80); expect(ajuda).toBeLessThan(80); expect(fundo).toBeGreaterThan(200); }
    else { expect(chat).toBeGreaterThan(200); expect(ajuda).toBeGreaterThan(200); expect(fundo).toBeLessThan(40); }
  }
});

const arrasta = async (page, handle, dx, dy) => {
  const h = await page.locator(handle).boundingBox();
  const x = h.x + 40, y = h.y + h.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 });
  await page.mouse.move(x + dx, y + dy, { steps: 4 });
  await page.mouse.up();
};

test('chat e ajuda: dá para arrastar a janela e ela volta no mesmo lugar', async ({ page }) => {
  await openAs(page, 'locacao');
  for (const [abre, janela, alca, fecha] of [['#tbChat', '#fp', '#fp .pph', 'Fechar chat'], ['#tbHelp', '#hpp', '#hpp .hh', 'Fechar ajuda']]) {
    await page.locator(abre).click();
    await page.waitForTimeout(300);
    const a = await page.locator(janela).boundingBox();
    await arrasta(page, alca, -250, -120);
    const b = await page.locator(janela).boundingBox();
    expect(Math.round(b.x - a.x)).toBe(-250);
    expect(Math.round(b.y - a.y)).toBe(-120);
    await page.locator(janela).getByRole('button', { name: fecha }).first().click();
    await page.locator(abre).click();
    await page.waitForTimeout(300);
    const c = await page.locator(janela).boundingBox();
    expect(Math.round(c.x)).toBe(Math.round(b.x));
    expect(Math.round(c.y)).toBe(Math.round(b.y));
    // Não sai da tela mesmo arrastando muito.
    await arrasta(page, alca, -3000, -3000);
    const d = await page.locator(janela).boundingBox();
    expect(d.x).toBeGreaterThanOrEqual(0);
    expect(d.y).toBeGreaterThanOrEqual(0);
    await page.locator(janela).getByRole('button', { name: fecha }).first().click();
  }
});

// Abre uma expedição nova (cria a reserva antes) como admin.
async function abrirExpedicao(page) {
  await openAs(page, 'admin');
  await page.evaluate(() => {
    resDlg();
    Object.assign(RN, { rm: '99002', job: 'Job Itinerário', c: '2027-03-10', d: '2027-03-12', s: 'RESERVADO', l: [{ eq: 'SKYPANEL S60-C', q: 1, o: 'PRÓPRIO', fn: '' }] });
    resSave();
  });
  await page.evaluate(() => go('exp'));
  await page.getByRole('button', { name: 'Nova expedição' }).click();
  await page.locator('#exdl .row', { hasText: 'Job Itinerário' }).click();
  await expect(page.locator('#v h1')).toHaveText('RM 99002');
}
const itin = page => page.locator('#v .card.itc');

test('itinerário: começa recolhido; expandir e recolher ficam gravados', async ({ page }) => {
  await abrirExpedicao(page);
  await expect(itin(page).locator('.itl')).toHaveCount(0);          // fechado por padrão (2026-12-03)
  await itin(page).getByRole('button', { name: 'Expandir' }).click();
  await expect(itin(page).locator('.itl')).toBeVisible();
  await page.reload();
  await page.waitForFunction(() => { try { return !!(S && S.ex && S.ex.length); } catch (e) { return false; } });
  await page.evaluate(() => { cx = S.ex.find(e => e.rm == '99002').id; view = 'exd'; render(); });
  await expect(itin(page).locator('.itl')).toBeVisible();
  await itin(page).getByRole('button', { name: 'Recolher' }).click();
  await expect(itin(page).locator('.itl')).toBeHidden();
  await expect(itin(page).getByRole('button', { name: 'Expandir' })).toHaveAttribute('aria-expanded', 'false');
  await expect(itin(page).locator('.its')).toContainText('Nosso transporte');
  await page.reload();
  await page.waitForFunction(() => { try { return !!(S && S.ex && S.ex.length); } catch (e) { return false; } });
  await page.evaluate(() => { cx = S.ex.find(e => e.rm == '99002').id; view = 'exd'; render(); });
  await expect(itin(page).locator('.itl')).toBeHidden();
  await itin(page).getByRole('button', { name: 'Expandir' }).click();
  await expect(itin(page).locator('.itl')).toBeVisible();
});

test('itinerário: transporte do cliente dispensa o rastreamento detalhado', async ({ page }) => {
  await abrirExpedicao(page);
  await itin(page).getByRole('button', { name: 'Expandir' }).click();
  const nosso = itin(page).getByRole('radio', { name: 'Nosso transporte' });
  const cli = itin(page).getByRole('radio', { name: 'Transporte do cliente' });
  await expect(nosso).toBeChecked();
  await cli.check();
  await expect(itin(page).locator('.itl')).toHaveCount(0);
  await expect(itin(page).getByRole('button', { name: 'Marcar agora' })).toHaveCount(0);
  await expect(itin(page)).toContainText('retira e devolve');
  await expect(itin(page).getByLabel('Motorista')).toHaveCount(0);
  await expect(itin(page).getByLabel('Quem retira', { exact: true })).toBeVisible();
  const salvo = await page.evaluate(() => S.ex.find(e => e.rm == '99002').it.tr);
  expect(salvo).toBe('cliente');
  // Na lista de expedições aparece a etiqueta.
  await page.evaluate(() => go('exp'));
  await expect(page.locator('#v .row', { hasText: 'Job Itinerário' })).toContainText('Transporte do cliente');
  // Voltar para nosso transporte traz os trechos de volta.
  await page.locator('#v .row', { hasText: 'Job Itinerário' }).click();
  await itin(page).getByRole('radio', { name: 'Nosso transporte' }).check();
  await expect(itin(page).getByRole('button', { name: 'Marcar agora' })).toBeVisible();
});

test('ajuda: a busca acha os temas de reserva cancelada, trava e QR', async ({ page }) => {
  const errors = await openAs(page, 'locacao');
  await page.locator('#tbHelp').click();
  for (const [pergunta, titulo] of [
    ['cancelar reserva motivo', 'Reservas: abrir, editar e cancelar'],
    ['forçar QR', 'Rastreio por unidade e etiquetas QR'],
    ['reserva travado só há livre', 'Nova reserva com vários equipamentos'],
    ['não consigo apagar', 'Não consigo alterar ou apagar algo'],
  ]) {
    await page.locator('#hq').fill(pergunta);
    await page.keyboard.press('Enter');
    await expect(page.locator('#hlog .bot > b').last()).toHaveText(titulo);
  }
  expect(errors).toEqual([]);
});
