import { test, expect } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { openAs, go } from './helpers.js';

// RM no modelo atual da empresa (2026-12-23): lista em ordem alfabética, observações em blocos com
// "ACOMPANHA OS EQUIPAMENTOS", termo de remessa à parte (expedição, depois da saída) e leitura da RM no importador.

const ITEM = 'SKYPANEL S60-C';

// gera a RM (ou o termo) no navegador e devolve os bytes
const gerar = (page, o, termo = false) => page.evaluate(async ({ o, termo }) => {
  await lib(PDFL);
  const b = await rmPdf(Object.assign(orcBlank(), o), termo);
  let s = ''; b.forEach(c => { s += String.fromCharCode(c); }); return btoa(s);
}, { o, termo });
// lê um PDF pelo importador do sistema
const ler = (page, b64) => page.evaluate(async b64 => {
  const { lerArquivos } = await import('/src/ui/leitor.js'), { lerPedido } = await import('/src/domain/pedido.js');
  const r = await lerArquivos([new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'rm.pdf')]);
  const p = lerPedido(r.texto, { hoje: '2027-01-01' });
  return { cab: p.cab, datas: p.datas, itens: p.itens.map(i => i.q + ' ' + i.d), duvidas: p.duvidas.map(d => d.txt), acomp: p.acomp, obs: p.obs };
}, b64);

test('RM em PDF no modelo novo: ordem alfabética, Acompanha, sem termo; o importador lê de volta', async ({ page }) => {
  const erros = await openAs(page, 'admin');
  // muitos itens fora de ordem (com repetição) para passar de uma página e quebrar o quadro das observações
  const muitos = Array.from({ length: 46 }, (_, i) => ({ q: i + 1, d: 'ITEM TESTE ' + String(46 - i).padStart(2, '0') }));
  const o = {
    num: 4242, rev: 'A', cli: 'PRODUTORA EXEMPLO LTDA', cliTel: '21 90000-0000', job: 'COMERCIAL TESTE',
    ini: '2027-02-10', fim: '2027-02-12', car: '2027-02-08', dev: '2027-02-13',
    obs: 'TRANSPORTE POR CONTA DO CLIENTE', acomp: '01 KIT DE DEMONSTRAÇÃO\n20 SOFTBOX TESTE',
    items: [{ q: 2, d: 'TRIPE TESTE' }, { q: 3, d: 'ADAPTADOR TESTE' }, ...muitos, { q: 1, d: 'tripe teste' }],
  };
  const b64 = await gerar(page, o);
  const doc = await PDFDocument.load(Buffer.from(b64, 'base64'));
  expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);

  const r = await ler(page, b64);
  expect(r.cab).toMatchObject({ num: '4242', rev: 'A', cli: 'PRODUTORA EXEMPLO LTDA', cliTel: '21 90000-0000', job: 'COMERCIAL TESTE' });
  expect(r.datas).toMatchObject({ a: '2027-02-08', b: '2027-02-13', pa: '2027-02-10', pb: '2027-02-12' });
  // ordem alfabética e nomes iguais somados (2 + 1 TRIPE TESTE)
  expect(r.itens[0]).toBe('3 ADAPTADOR TESTE');
  expect(r.itens[1]).toBe('46 ITEM TESTE 01');
  expect(r.itens.at(-1)).toBe('3 TRIPE TESTE');
  expect(r.itens).toHaveLength(48);
  expect(r.acomp).toEqual(['01 KIT DE DEMONSTRAÇÃO', '20 SOFTBOX TESTE']);
  expect(r.obs).toEqual(['TRANSPORTE POR CONTA DO CLIENTE']);
  expect(r.duvidas).toEqual([]);

  // o termo sai sozinho, numa página
  const t = await PDFDocument.load(Buffer.from(await gerar(page, o, true), 'base64'));
  expect(t.getPageCount()).toBe(1);
  expect(erros).toEqual([]);
});

test('RM colada no Importar pedido vira orçamento com número, período, datas e Acompanha', async ({ page }) => {
  const erros = await openAs(page, 'locacao');
  await go(page, 'orc');
  await page.getByRole('button', { name: 'Importar pedido' }).click();
  await page.fill('#pd_txt', [
    'Remessa de Equipamentos em Locação', '009871/B', '23/12/2026', '16:07:59', 'Pág. 1',
    'Cliente: PRODUTORA EXEMPLO', 'LTDA', 'Telefone: 21 90000-0000', 'Filme: COMERCIAL TESTE', 'Dir Prod.:', 'Produtor: <>', 'Telefone:', 'Resp Res.:',
    'Período da Locação: 10/03/2027 a 12/03/2027', 'Equipamentos', 'Qtde. Descrição do Equipamento',
    `2 ${ITEM}`,
    'Os equipamentos encontram-se segurados dentro de nossa sede, somente serão liberados mediante',
    'Observações:', 'CARREGAMENTO: 09/03/27', 'DEVOLUÇÃO: 13/03/27', 'ACOMPANHA OS EQUIPAMENTOS:', '01 KIT DE DEMONSTRAÇÃO',
    'Retirada: ____/____/________, ______ hs', 'Declaro ter retirado todo o equipamento acima descrito,',
  ].join('\n'));
  await page.getByRole('button', { name: 'Ler pedido' }).click();
  await expect(page.locator('.pdl').first()).toBeVisible();
  await expect(page.locator('#pd_rm')).toContainText('009871/B');
  await expect(page.locator('#pd_acomp')).toContainText('01 KIT DE DEMONSTRAÇÃO');
  await expect(page.locator('.pdd')).toHaveCount(0);                      // nada para resolver: cláusulas e assinaturas não viram dúvida
  await page.getByRole('button', { name: 'Criar orçamento', exact: true }).click();
  await expect(page.locator('h1')).toContainText('RM');
  const o = await page.evaluate(() => S.orc[0]);
  expect(o).toMatchObject({
    num: 9871, rev: 'B', cli: 'PRODUTORA EXEMPLO LTDA', cliTel: '21 90000-0000', job: 'COMERCIAL TESTE',
    ini: '2027-03-10', fim: '2027-03-12', car: '2027-03-09', dev: '2027-03-13', acomp: '01 KIT DE DEMONSTRAÇÃO', items: [{ q: 2, d: ITEM }],
  });
  expect(erros).toEqual([]);
});

test('Termo de remessa só aparece na expedição depois da conferência de saída', async ({ page }) => {
  await openAs(page, 'admin');
  const fase = async ph => {
    await page.evaluate(ph => {
      let x = S.ex.find(e => e.rm == '9872');
      if (!x) { x = { id: 'EXP-TERMO', rm: '9872', job: 'JOB TERMO', cli: 'CLIENTE TESTE', sp: '2027-04-01', rp: '2027-04-03', phase: ph, items: [], log: [], rets: [] }; S.ex.push(x); }
      x.phase = ph; openEx(x.id);
    }, ph);
    return page.locator('#v button', { hasText: 'Termo de remessa' }).count();
  };
  expect(await fase('SEPARACAO')).toBe(0);
  expect(await fase('CONFERINDO_SAIDA')).toBe(0);
  expect(await fase('EM_CAMPO')).toBe(1);
  expect(await fase('CONFERINDO_RETORNO')).toBe(0);
  expect(await fase('ENCERRADA')).toBe(0);
  // direto pela função, fora da fase, recusa
  await fase('SEPARACAO');
  await page.evaluate(() => termoEx());
  await expect(page.locator('#toast')).toContainText('depois de concluída a conferência de saída');
});
