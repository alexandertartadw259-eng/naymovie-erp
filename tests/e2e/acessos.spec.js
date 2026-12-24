import { test, expect } from '@playwright/test';
import { openAs, go, toast } from './helpers.js';

// Registro de acessos e liberação de acesso remoto no modo de teste (a função "acesso" é simulada no navegador).
// IP simulado: 203.0.113.10 = rede da empresa (cadastrada); 198.51.100.x = fora.

const card = (page, t) => page.locator('#v .card', { has: page.locator('h3', { hasText: t }) });
async function sair(page) {
  await page.getByRole('button', { name: 'Sair da conta' }).click();
  await expect(page.locator('#lg')).toBeVisible();
}

test('login mostra a linha da LGPD', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('#lg .lgpd')).toHaveText('Por segurança, registramos data, hora, endereço de rede e aparelho de cada acesso.');
});

test('Gestão vê a lista, filtra, libera alguém (sem aparecer para si mesma) e encerra', async ({ page }) => {
  const errors = await openAs(page, 'gestao');
  await expect(page.locator('#nav button[onclick=\'go("acs")\']')).toBeVisible();
  await go(page, 'acs');
  await expect(page.locator('#v h1')).toHaveText('Acessos');
  await expect(page.locator('#v .acsst')).toContainText('SÓ REGISTRANDO');
  await expect(page.locator('#v .acsst')).toContainText('203.0.113.10/32');
  await expect(page.locator('#v .acsst button', { hasText: 'Ligar o bloqueio' })).toHaveCount(0);   // só o admin liga
  const hist = page.locator('#acsH');
  await expect(hist.locator('.row', { hasText: 'Gestão Teste' }).first()).toContainText('ENTROU');
  await expect(card(page, 'Agora')).toContainText('Gestão Teste');

  // filtros: período, "Só falhas" e busca por IP
  await page.locator('#acsp').selectOption('tudo');
  await page.locator('#acsm').selectOption('falhas');
  await expect(hist.locator('.row')).toHaveCount(1);
  await expect(hist.locator('.row')).toContainText('FALHOU');
  await page.locator('#acsm').selectOption('tudo');
  await page.locator('#acsb').fill('198.51.100.23');
  await expect(hist.locator('.row')).toHaveCount(1);
  await expect(hist.locator('.row')).toContainText('Estoque Teste');
  await page.locator('#acsb').fill('');
  await expect(hist.locator('.row', { hasText: 'Locação Teste' }).first()).toBeVisible();

  // liberar: o próprio nome não aparece; padrão "até o fim do dia"; motivo obrigatório
  await page.getByRole('button', { name: 'Liberar acesso remoto' }).click();
  const dlg = page.locator('#dlg');
  await expect(dlg.locator('h2')).toHaveText('Liberar acesso remoto');
  await expect(dlg.locator('#lbq option', { hasText: 'Gestão Teste' })).toHaveCount(0);
  await expect(dlg.locator('#lbq option', { hasText: 'Diretoria Teste' })).toHaveCount(1);
  await expect(dlg.locator('input[name="lbp"][value="dia"]')).toBeChecked();
  await dlg.locator('#lbq').selectOption({ label: 'Locação Teste — Locação' });
  await dlg.getByRole('button', { name: 'Liberar acesso' }).click();
  await expect(toast(page)).toContainText('motivo');
  await dlg.locator('#lbm').fill('Reunião com cliente fora');
  await dlg.getByRole('button', { name: 'Liberar acesso' }).click();
  await expect(toast(page)).toContainText('Acesso remoto de Locação Teste liberado até hoje 23:59');
  await expect(card(page, 'Acessos remotos ativos').locator('.row', { hasText: 'Locação Teste' })).toContainText('até hoje 23:59');
  await expect(hist.locator('.row', { hasText: 'LIBEROU' }).first()).toContainText('Locação Teste');
  // aviso no chat da Gestão
  expect(await page.evaluate(() => M.some(m => m.ch === 'Gestão' && /ACESSO REMOTO LIBERADO: Gestão Teste liberou o acesso remoto de Locação Teste/.test(m.t)))).toBe(true);

  // permanente pede confirmação (passo 2)
  await page.getByRole('button', { name: 'Liberar acesso remoto' }).click();
  await dlg.locator('#lbq').selectOption({ label: 'Estoque Teste — Estoque' });
  await dlg.locator('label.exo', { hasText: 'Permanente' }).click();
  await dlg.locator('#lbm').fill('Equipe de set');
  await dlg.getByRole('button', { name: 'Liberar acesso' }).click();
  await expect(dlg.locator('h2')).toHaveText('Liberar para sempre?');
  await dlg.getByRole('button', { name: 'Liberar para sempre' }).click();
  await expect(card(page, 'Acessos remotos ativos').locator('.row', { hasText: 'Estoque Teste' })).toContainText('PERMANENTE');

  // encerrar
  await card(page, 'Acessos remotos ativos').locator('.row', { hasText: 'Locação Teste' }).getByRole('button', { name: 'Encerrar' }).click();
  await expect(dlg).toContainText('Encerrar o acesso remoto de Locação Teste agora?');
  await dlg.getByRole('button', { name: 'Encerrar agora' }).click();
  await expect(card(page, 'Acessos remotos ativos').locator('.row', { hasText: 'Locação Teste' })).toHaveCount(0);
  await expect(hist.locator('.row', { hasText: 'ENCERROU' }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('colaborador não vê Acessos; em Minha conta vê os próprios acessos e a própria liberação', async ({ page }) => {
  const errors = await openAs(page, 'diretoria');
  await go(page, 'acs');
  await page.getByRole('button', { name: 'Liberar acesso remoto' }).click();
  await page.locator('#lbq').selectOption({ label: 'Locação Teste — Locação' });
  await page.locator('label.exo', { hasText: '2 horas' }).click();
  await page.locator('#lbm').fill('Visita técnica');
  await page.locator('#dlg').getByRole('button', { name: 'Liberar acesso' }).click();
  await expect(toast(page)).toContainText('Locação Teste liberado');
  await sair(page);

  await openAs(page, 'locacao', { clean: false });
  await expect(page.locator('#nav button[onclick=\'go("acs")\']')).toHaveCount(0);
  await page.getByRole('button', { name: 'Minha conta' }).click();
  const dlg = page.locator('#dlg');
  await expect(dlg.locator('h2')).toHaveText('Minha conta');
  await expect(dlg).toContainText('Você tem acesso remoto até');
  await expect(dlg).toContainText('Liberado por Diretoria Teste');
  await expect(dlg.locator('.acsmeus .row', { hasText: 'ENTROU' }).first()).toBeVisible();
  // só os próprios: nada de outra pessoa
  await expect(dlg.locator('.acsmeus .row', { hasText: 'Estoque Teste' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('admin liga o bloqueio em 2 passos; quem está fora sem liberação vê "Fora da rede" e avisa a Gestão', async ({ page }) => {
  const errors = await openAs(page, 'admin');
  await go(page, 'acs');
  await page.getByRole('button', { name: 'Ligar o bloqueio…' }).click();
  const dlg = page.locator('#dlg');
  await expect(dlg).toContainText('Passo 1 de 2');
  await dlg.getByRole('button', { name: 'Continuar' }).click();
  await dlg.getByRole('button', { name: 'Ligar o bloqueio' }).click();
  await expect(page.locator('#v .acsst')).toContainText('BLOQUEIO LIGADO');
  await sair(page);

  await page.evaluate(() => localStorage.setItem('nm-acs-ip', '198.51.100.7'));
  await page.locator('#lg button[data-u="manutencao"]').click();
  await expect(page.locator('#lg h2')).toHaveText('Você está fora da rede da empresa');
  await expect(page.locator('#lg')).toContainText('198.51.100.7');
  await page.getByRole('button', { name: 'Avisar a Gestão que preciso de acesso' }).click();
  await expect(toast(page)).toContainText('Pedido enviado à Gestão');
  // volta para a rede da empresa: "Tentar de novo" entra
  await page.evaluate(() => localStorage.setItem('nm-acs-ip', '203.0.113.10'));
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.locator('#lg')).toBeHidden();
  await expect(page.locator('#v h1')).toBeVisible();
  expect(errors).toEqual([]);
});
