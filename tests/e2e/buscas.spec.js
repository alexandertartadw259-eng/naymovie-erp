import { test, expect } from '@playwright/test';
import { openAs, go } from './helpers.js';

// Busca de reservas com calendário e pesquisa avançada por tipo (spec docs/superpowers/specs/2026-12-18-buscas-design.md)
const bt = (p, n) => p.getByRole('button', { name: n, exact: true });
const aba = (page, n) => page.locator('#rst button').filter({ hasText: n });
const rms = async page => (await page.locator('#rl .row.c b').allTextContents()).map(t => t.match(/RM (\d+)/)[1]);
const sobra = page => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

const reservas = async page => {
  const erros = await openAs(page, 'admin');
  await page.evaluate(() => {
    const d = n => maisDiasT(n), r = (rm, s, job, eq, c, f) => ({ s, rm, job, v: 'Bia', eq, q: 2, c, d: f, o: 'PRÓPRIO', fn: '' });
    function maisDiasT(n) { const x = new Date(td() + 'T12:00:00'); x.setDate(x.getDate() + n); return isoD(x); }
    RES.length = 0;
    S.res = [r('901', 'PRÉ-RESERVA', 'Filme <b>Aurora', 'SKYPANEL S60-C', '2031-05-10', '2031-05-12'), r('902', 'RESERVADO', 'Clipe Horizonte', 'SKYPANEL S30-C', '2031-05-20', '2031-05-22'),
      r('903', 'RESERVADO', 'Curta Neblina', 'APUTURE LS 600D PRO', d(1), d(3)), r('904', 'ALUGADO', 'Novela Exemplo', 'VORTEX 8 650W RGBW CREAMSOURCE', d(-9), d(-2)),
      r('905', 'DEVOLVIDO', 'Rio de Janeiro', 'APUTURE LS 600D PRO', '2031-03-01', '2031-03-05')];
    go('res');
  });
  return erros;
};

test('escrever a data na busca filtra todas as abas e acende o calendário', async ({ page }) => {
  const erros = await reservas(page);
  await page.fill('#sq_res', 'skypanel maio 2031');
  await expect(page.locator('#rst')).toHaveText(/Pré-reservas \(1\)Reservadas \(1\)Alugadas \(0\)Devolvidas \(0\)Canceladas \(0\)/);
  expect(await rms(page)).toEqual(['902']); await expect(page.locator('#rl mark').first()).toHaveText('SKYPANEL');
  await expect(page.locator('.rsnav b')).toHaveText('maio de 2031'); await expect(page.locator('#rse')).toContainText('Fora em maio de 2031');
  await aba(page, 'Pré-reservas').click(); await expect(page.locator('#rl')).toContainText('Filme <b>Aurora');
  await expect(page.locator('#sq_res')).toHaveValue('skypanel maio 2031');
  await page.fill('#sq_res', 'sai amanhã'); await aba(page, 'Reservadas').click(); expect(await rms(page)).toEqual(['903']);
  await page.fill('#sq_res', 'rio de janeiro'); await expect(aba(page, 'Devolvidas')).toHaveText('Devolvidas (1)');   // nome de job, não o mês
  await expect(page.locator('#rl')).toContainText('Nada em Reservadas'); await page.locator('#rl').getByRole('button', { name: 'Devolvidas (1)' }).click();
  expect(await rms(page)).toEqual(['905']);
  await page.fill('#sq_res', 'horizonte'); await aba(page, 'Reservadas').click(); await page.locator('#rl .row.c').click();
  await expect(page.locator('#dlg')).toContainText('Clipe Horizonte');
  expect(erros).toEqual([]);
});

test('calendário: mês, semana e dia; atrasada conta como fora; qualquer data limpa', async ({ page }) => {
  const erros = await reservas(page);
  await bt(page, 'Hoje').click(); await bt(page, 'Dia').click(); await aba(page, 'Alugadas').click();
  expect(await rms(page)).toEqual(['904']);                         // devia ter voltado há dois dias: ainda está fora
  await bt(page, 'Volta').click(); await expect(page.locator('#rl')).toContainText('Nada em Alugadas');
  await bt(page, 'Qualquer data').click(); expect(await rms(page)).toEqual(['904']);
  // tocar num dia vale mais que a data escrita
  await aba(page, 'Reservadas').click(); await page.fill('#sq_res', 'skypanel maio 2031');
  await page.locator('.rsdd [data-rk="2031-05-21"]').click();
  await expect(page.locator('#sq_res')).toHaveValue('skypanel'); await expect(page.locator('#rse')).toContainText('qua, 21/05'); expect(await rms(page)).toEqual(['902']);
  await bt(page, 'Semana').click(); await expect(page.locator('#rse')).toContainText('19/05 a 25/05');
  await page.locator('.rsdd [data-rk="2031-05-13"]').click(); await expect(page.locator('#rl')).toContainText('Nada em Reservadas');
  // abrir uma reserva certa não fica presa na busca
  await page.evaluate(() => resAbrir(S.res.find(r => r.rm == '903'))); await expect(page.locator('#dlg')).toContainText('Curta Neblina');
  expect(erros).toEqual([]);
});

test('celular: calendário recolhido, sem passar da largura', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 }); await reservas(page);
  await expect(page.locator('.rscal')).toBeHidden(); await bt(page, 'Escolher no calendário').click(); await expect(page.locator('.rscal')).toBeVisible();
  expect(await sobra(page)).toBeLessThanOrEqual(0);
  await go(page, 'av'); await page.locator('#avfb').click(); await page.locator('.avft button', { hasText: 'Acessórios' }).click(); expect(await sobra(page)).toBeLessThanOrEqual(0);
  await go(page, 'eq'); await page.locator('#v .tabs button', { hasText: 'Tipos' }).click(); expect(await sobra(page)).toBeLessThanOrEqual(0);
});

// catálogo pequeno, com os tipos trocados como vieram da planilha
const catalogo = async (page, quem = 'admin') => {
  const erros = await openAs(page, quem);
  await page.evaluate(() => {
    const e = (n, q, t) => ({ n, q, p: '', t });
    EQ.splice(0, EQ.length, e('SKYPANEL S60-C', 12, 'Movimento'), e('HMI FRESNEL 18.000W ARRI', 1, 'Focal'), e('HMI PAR 18.000W ARRIMAX', 3, 'Fresnel'), e('FRESNEL LED L7 ARRI', 0, 'Geradores'),
      e('GERADOR HONDA 3KVA', 5, 'Tapete LED'), e('APUTURE LS 600D PRO', 5, 'Focal'), e('GARRA X', 12, 'Sem tipo'), e('CABO DO 600D', 5, 'Sem tipo'), e('ESTRANHO', 1, 'Sem tipo'));
    for (const k in DATA.kit) delete DATA.kit[k];
    S.kitx = { 'SKYPANEL S60-C': [['GARRA X', 1]], 'APUTURE LS 600D PRO': [['CABO DO 600D', 1]] }; S.res = []; RES.length = 0; S.ex = []; S.mt = []; S.ind = [];
  });
  return erros;
};
const nomes = async page => (await page.locator('#avl .avr .m b').allTextContents()).map(t => t.replace(/KIT$/, '').trim());
const tipo = (page, n) => page.locator('.avft button', { hasText: n }).click();

test('pesquisa avançada: tipos, marca, livres, acessório que serve e seleção', async ({ page }) => {
  const erros = await catalogo(page); await go(page, 'av');
  await page.locator('#avfb').click(); await tipo(page, 'HMIs');
  expect((await nomes(page)).sort()).toEqual(['HMI FRESNEL 18.000W ARRI', 'HMI PAR 18.000W ARRIMAX']);
  await tipo(page, 'Fresnéis'); expect(await nomes(page)).toHaveLength(3);                       // HMI fresnel aparece uma vez só
  await expect(page.locator('#avfb')).toHaveText('Pesquisa avançada (2)');
  await bt(page, 'Só o que está livre').click(); expect(await nomes(page)).toHaveLength(2);      // o L7 tem zero unidades
  await page.locator('#avl .avr', { hasText: 'ARRIMAX' }).locator('[data-ck]').check();
  await bt(page, 'Limpar filtros').first().click(); await expect(page.locator('#avbar')).toContainText('1 selecionado');   // o filtro não desmarca
  await tipo(page, 'Acessórios'); await page.selectOption('#avf_pa', 'SKYPANEL S60-C'); expect(await nomes(page)).toEqual(['GARRA X']);
  await bt(page, 'Cabos e fontes').click(); await expect(page.locator('#avl')).toContainText('Nada com esses filtros');
  await bt(page, 'Limpar filtros').first().click();
  await page.fill('#av_s', 'tapete'); await expect(page.locator('#avl')).not.toContainText('GERADOR');   // o tipo errado da planilha não conta
  await page.fill('#av_s', 'painel'); expect(await nomes(page)).toContain('SKYPANEL S60-C');
  await page.locator('.avft button', { hasText: 'Mais tipos' }).click(); await expect(page.locator('.avft')).toContainText('Energia');
  expect(erros).toEqual([]);
});

test('conferir tipos: aceitar, corrigir, desfazer e trocar à mão', async ({ page }) => {
  const erros = await catalogo(page); await go(page, 'eq');
  await page.locator('#v .tabs button', { hasText: 'Tipos (7)' }).click();                       // acessório sem tipo não entra
  const linha = n => page.locator('.tpr', { hasText: n }), t = n => page.evaluate(n => { const e = EQ.find(x => x.n == n); return [e.t, e.tp]; }, n);
  await expect(linha('ESTRANHO').locator('input')).toBeDisabled();
  await linha('GERADOR HONDA').locator('input').uncheck(); await linha('APUTURE LS').locator('select').selectOption('painel');
  await bt(page, 'Aceitar os marcados (5)').click();
  expect([await t('HMI FRESNEL 18.000W ARRI'), await t('APUTURE LS 600D PRO'), await t('GERADOR HONDA 3KVA')]).toEqual([['HMI', ['hmi', 'fresnel']], ['Painel', ['painel']], ['Tapete LED', undefined]]);
  await expect(page.locator('#tpl h3')).toHaveText('2 tipos para conferir');
  await bt(page, 'Desfazer').click(); expect(await t('HMI FRESNEL 18.000W ARRI')).toEqual(['Focal', undefined]);
  await expect(page.locator('#tpl h3')).toHaveText('7 tipos para conferir');
  await page.evaluate(() => eqCadDlg(EQ.findIndex(e => e.n == 'ESTRANHO'))); await page.selectOption('#cc_t', 'Focal'); await page.locator('#ccSalvar').click();
  expect(await t('ESTRANHO')).toEqual(['Focal', ['focal']]);
  await page.evaluate(() => { close_(); eqAba('mod'); }); await page.getByLabel('Filtrar por tipo').selectOption('focal');
  await expect(page.locator('#eql .row.c')).toHaveCount(2);
  expect(erros).toEqual([]);
});

test('quem não edita o cadastro não vê a conferência, mas pesquisa', async ({ page }) => {
  await catalogo(page); await page.evaluate(() => { U.admin = false; U.f = 'Comercial'; EQA = 'tp'; go('eq'); });
  await expect(page.locator('#v .tabs button', { hasText: 'Tipos' })).toHaveCount(0); await expect(page.locator('#eql')).toBeVisible();
});
