import { test, expect, devices } from '@playwright/test';

// Campanha final: XSS armazenado, dados de borda, celular e acessibilidade básica.
// Roda contra o banco no navegador (vite --mode servidor). Cada teste afirma o comportamento CORRETO: teste falhando = defeito.

const sql = (page, q, p = []) => page.evaluate(([q, p]) => globalThis.__pg.query(q, p).then(r => r.rows), [q, p]);
const d = page => page.locator('#dlg');

async function abrir(page) {
  const erros = [];
  page.on('pageerror', e => erros.push(e.message));
  page.on('dialog', x => x.accept());
  await page.addInitScript(() => {
    // texto livre malicioso: a marca (tag) diz qual campo vazou
    globalThis.__P = tag => `${tag}<img src=x data-xss="${tag}" onerror="(window.__xss=window.__xss||[]).push('${tag}')">'"\`\${7*7}</script>`;
    // código/ID malicioso: fecha a string do onclick="fn('${id}')" e executa
    globalThis.__ID = tag => `Z${tag.replace(/\W/g, '')}');(window.__xss=window.__xss||[]).push('${tag}');//`;
  });
  await page.goto('/');
  await expect(page.locator('#lg button[data-u="admin"]')).toBeVisible({ timeout: 90000 });
  await page.evaluate(() => { const s = globalThis.say; globalThis.say = m => { (globalThis.__avisos ||= []).push(m); return s(m); }; });
  return erros;
}
async function entrar(page, login) {
  if (await page.locator('#lg').isHidden()) await page.evaluate(() => logout());
  await page.locator(`#lg button[data-u="${login}"]`).click();
  await expect(page.locator('#lg')).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.body.innerText.includes('Carregando dados') === false)).toBe(true);
}
async function sincronizado(page) {
  await page.waitForTimeout(900);
  await expect.poll(() => page.evaluate(() => !st.store.pendente()), { timeout: 15000 }).toBe(true);
}
const recusas = page => page.evaluate(() => (globalThis.__avisos || []).filter(m => /permiss|alterou|Não foi possível|Falha|inválido|recus/i.test(m)));

// Planta dados maliciosos como funcionários de vários setores, direto pela API (como outro navegador, sem passar pela tela).
async function plantarXSS(page) {
  return page.evaluate(async () => {
    const P = __P, ID = __ID, out = [];
    // 'servidor': grava direto no banco (reservas só mudam pela função aplicar_reservas, que confere estoque e datas)
    const ins = async (login, tab, row) => {
      if (login === 'servidor') {
        const cols = Object.keys(row).map(c => '"' + c + '"').join(', ');
        return (await __pg.query(`insert into public.${tab} (${cols}) select ${cols} from jsonb_populate_record(null::public.${tab}, $1::jsonb) returning to_jsonb(${tab}.*) j`, [JSON.stringify(row)])).rows[0].j;
      }
      const { data, error } = await __cliente(login).from(tab).insert(row).select();
      if (error) throw new Error(login + ' ' + tab + ': ' + error.message);
      return data[0];
    };
    const hoje = new Date().toISOString().slice(0, 10), dia = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
    // nome de pessoa vem do cadastro de usuários (Administração)
    await __pg.query(`update perfis set nome = $1 where login = 'locacao'`, [P('perfil.nome')]);
    const eqNome = (await __pg.query(`select nome from equipamentos order by nome limit 1`)).rows[0].nome;
    const eq = await ins('estoque', 'equipamentos', { nome: P('eq.nome'), tipo: P('eq.tipo'), patrimonio: P('eq.pat'), qtd: 3, spec: { [P('spec.k')]: P('spec.v') }, extra: {} });
    await ins('estoque', 'kit_itens', { equipamento_id: eq.id, peca: P('kit.peca'), qtd: 1, ordem: 0 });
    await ins('estoque', 'unidades', { id: ID('un.id'), equipamento_id: eq.id, serie: P('un.serie'), estado: 'quar', extra: {} });
    const res = await ins('servidor', 'reservas', { rm: P('res.rm'), job: P('res.job'), vendedor: P('res.vend'), carregamento: dia(1), devolucao: dia(3), status: 'RESERVADO' });
    await ins('servidor', 'reserva_itens', { reserva_id: res.id, equipamento: eqNome, qtd: 1, fornecedor: P('ri.forn'), origem: 'TERCEIRO', extra: {} });
    await ins('servidor', 'reserva_itens', { reserva_id: res.id, equipamento: P('eq.nome'), qtd: 1, extra: {} });
    const it = { trechos: [{ k: P('it.k'), ts: Date.now(), by: P('it.by') }], local: P('it.local'), end: P('it.end'), contato: P('it.contato'), mot: P('it.mot') };
    const ex = await ins('expedicao', 'expedicoes', { codigo: ID('ex.cod'), rm: ID('ex.rm'), job: P('ex.job'), cliente: P('ex.cli'), saida_prevista: hoje, retorno_previsto: dia(2),
      fase: 'CONFERINDO_SAIDA', retirou_nome: P('ex.retnome'), retirou_doc: P('ex.retdoc'), itinerario: it, extra: {} });
    // o código do item é interpolado SEM aspas nos onclick (lnObsGo(${tid},...)): basta uma expressão
    const ei = await ins('expedicao', 'exp_itens', { expedicao_id: ex.id, codigo: `0||(window.__xss=(window.__xss||[]).concat('ei.cod'))`, equipamento: eqNome, qtd: 2, obs_saida: P('ei.obs'), estado_saida: P('ei.es'), extra: {} });
    await ins('expedicao', 'exp_linhas', { exp_item_id: ei.id, idx: 'm', fase: 's', status: 'obs', obs: P('ln.obs'), motivo: P('ln.mot'), extra: {} });
    await ins('expedicao', 'retornos', { expedicao_id: ex.id, codigo: ID('ret.cod'), trouxe: P('ret.trouxe'), recebeu: P('ret.recebeu'), extra: {} });
    const bo = await ins('gestao', 'bos', { codigo: 'BOXSS1', equipamento: eqNome, rm: P('bo.rm'), patrimonio: P('bo.pat'), descricao: P('bo.desc'), parecer: P('bo.parecer'), extra: {} });
    await ins('gestao', 'bo_frentes', { bo_id: bo.id, tipo: 'Outra', titulo: P('fr.titulo'), setor: 'Compras', extra: { obs: P('fr.obs') } });
    const bo2 = await ins('expedicao', 'bos', { codigo: 'BOXSS2', equipamento: eqNome, descricao: P('bo2.desc'), extra: {} });
    await __pg.query(`update bos set status = 'Fechado', motivo_fechamento = $1, fechado_em = now() where id = $2`, [P('bo.motivo'), bo2.id]);
    await ins('expedicao', 'faltas_conhecidas', { codigo: ID('fk.cod'), equipamento: eqNome, idx: '0', peca: P('fk.peca'), rm: P('fk.rm'), extra: {} });
    await ins('manutencao', 'manutencoes', { equipamento: eqNome, rm: P('mt.rm'), patrimonio: P('mt.pat'), ocorrido: P('mt.obs'), servico: P('mt.serv'), entregou: P('mt.entregou'), recebeu: P('mt.recebeu'), liberou: P('mt.liberou'), extra: {} });
    await ins('estoque', 'indisponiveis', { equipamento: eqNome, motivo: P('ind.motivo'), local: P('ind.local'), extra: {} });
    await ins('compras', 'pedidos_compra', { codigo: ID('po.cod'), equipamento: eqNome, peca: P('po.peca'), descricao: P('po.desc'), motivo_espera: P('po.mot'), valor: P('po.val'), parecer: P('po.parecer'), visto: P('po.visto'), extra: {} });
    await ins('locacao', 'orcamentos', { numero: 9, dados: { id: ID('orc.id'), cli: P('orc.cli'), job: P('orc.job'), obs: P('orc.obs'), produtor: P('orc.prod'), cliEnd: P('orc.end'), by: P('orc.by'), ts: Date.now() }, itens: [{ q: 1, d: P('orc.item') }] });
    await ins('locacao', 'demanda_perdida', { equipamento: eqNome, qtd: 1, motivo: P('dem.mot'), job: P('dem.job'), inicio: hoje, fim: dia(1), extra: {} });
    await ins('locacao', 'mensagens', { setor_origem: 'Locação', setor_destino: 'Gestão', texto: P('msg.txt'), autor: '00000000-0000-4000-8000-000000000003' });
    await ins('expedicao', 'mensagens', { setor_origem: 'Expedição', rm: ID('ex.rm'), texto: P('msg.rm.txt'), autor: '00000000-0000-4000-8000-000000000004' });
    await ins('locacao', 'eventos', { tipo: 'geral', equipamento: eqNome, texto: P('ev.txt'), autor_nome: P('ev.autor'), autor: '00000000-0000-4000-8000-000000000003' });
    await ins('manutencao', 'eventos', { tipo: 'bo', ref_id: bo.id, equipamento: eqNome, texto: 'BO', dados: { ts: Date.now(), st: P('evbo.st'), by: P('evbo.by'), t: P('evbo.t') }, autor: '00000000-0000-4000-8000-000000000006' });
    await ins('expedicao', 'fotos', { contexto: 'bo', ref_id: 'BOXSS1', tipo: 'bo', caminho: `bo/x"><img src=x data-xss="foto.path" onerror="(window.__xss=window.__xss||[]).push('foto.path')">.jpg`, por_nome: P('foto.por') });
    return out;
  });
}

// Procura HTML injetado e manipuladores inline com dado injetado (ou quebrados) no DOM atual.
const varrer = page => page.evaluate(() => {
  const r = { tags: [], injetados: [], quebrados: [], xss: [...(window.__xss || [])] };
  document.querySelectorAll('[data-xss]').forEach(e => r.tags.push(e.getAttribute('data-xss')));
  for (const el of document.querySelectorAll('*')) for (const a of el.attributes) {
    if (!/^on/i.test(a.name)) continue;
    // dado malicioso só é perigoso fora de aspas: dentro de um texto JS bem fechado ("..."), é só texto
    const foraDeAspas = a.value.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
    if (/__xss/.test(foraDeAspas)) r.injetados.push(a.name + '=' + a.value.slice(0, 140));
    else try { new Function('event', a.value); } catch (e) { r.quebrados.push(a.name + '=' + a.value.slice(0, 140)); }
  }
  return r;
});
async function percorrer(page, acoes) {
  const ach = {};
  for (const a of acoes) {
    await page.evaluate(() => { window.__xss = undefined; try { close_(); } catch (e) {} });
    const e = await page.evaluate(a => { try { (0, eval)(a); return null; } catch (e) { return e.message; } }, a);
    await page.waitForTimeout(250);
    const r = await varrer(page);
    const k = [...new Set([...r.tags, ...r.xss])];
    if (e || k.length || r.injetados.length || r.quebrados.length) ach[a] = { erro: e, executou_ou_injetou: k, handlers: [...new Set([...r.injetados, ...r.quebrados])] };
  }
  return ach;
}
const ACOES_GESTAO = views => views.map(v => `go('${v}')`).concat([
  `go('eq');eqDlg(EQ.findIndex(e=>e.n.startsWith('eq.nome')))`, `avDlg(EQ.findIndex(e=>e.n.startsWith('eq.nome')))`, `kitDlg(EQ.findIndex(e=>e.n.startsWith('eq.nome')))`,
  `quarDlg()`, `unitDlg(Object.values(S.units).flat().find(u=>String(u.id).startsWith('Zun')).id)`,
  `openEx(S.ex.find(x=>String(x.id).startsWith('Zex')).id)`, `itemDlg(EX(cx).items[0].id)`, `exEdit()`, `lnObs(EX(cx).items[0].id,'m')`,
  `go('bo');boDlg('BOXSS1')`, `EXT='f';go('bo');boDlg('BOXSS2')`, `frDlg('BOXSS1', S.bo.find(b=>b.id=='BOXSS1').fr[0]._id)`,
  `go('po');poDet(S.po.find(p=>String(p.id).startsWith('Zpo')).id)`, `go('mt');mtEdit(S.mt.find(m=>String(m.obs).startsWith('mt.obs')).id)`,
  `go('res');resOpen(RGL.findIndex(G=>String(G.job).startsWith('res.job')))`,
  `orcOpen(S.orc.find(o=>String(o.cli).startsWith('orc.cli')).id)`, `CHN='Locação';go('chat')`, `CHN='RM '+S.ex.find(x=>String(x.id).startsWith('Zex')).rm;go('chat')`,
  `go('cal')`, `go('rep')`, `go('dash')`,
]);

// ============================================================ 1. XSS armazenado ============================================================
test.describe('XSS armazenado (dado de outro funcionário aberto pela Gestão)', () => {
  let page, erros;
  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    erros = await abrir(page);
    await plantarXSS(page);
    await entrar(page, 'gestao');
  });
  test.afterAll(async () => { await page.close(); });
  test.beforeEach(async () => { await page.evaluate(() => { window.__xss = undefined; try { close_(); } catch (e) {} }); });

  test('tipo de equipamento com <img onerror> não executa script ao abrir Equipamentos', async () => {
    await page.evaluate(() => go('eq'));
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    expect(await page.locator('#v [data-xss]').count()).toBe(0);
  });

  test('clicar no pedido de compra cujo código veio malicioso não executa código (Compras)', async () => {
    await page.evaluate(() => go('po'));
    await page.locator('#v [onclick^="poDet("]').first().click();
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test('clicar na expedição cujo código veio malicioso não executa código (Expedição)', async () => {
    await page.evaluate(() => go('exp'));
    await page.locator('#v [onclick^="openEx("][onclick*="Zex"]').first().click();
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test('clicar no orçamento cujo id (orcamentos.dados.id) veio malicioso não executa código', async () => {
    await page.evaluate(() => go('orc'));
    await page.locator('#v [onclick^="orcOpen("][onclick*="Zorc"]').first().click();
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test('clicar na unidade cujo código (QR) veio malicioso não executa código (Aguardando conferência)', async () => {
    await page.evaluate(() => quarDlg());
    await d(page).locator('[onclick^="unitDlg("][onclick*="Zun"]').first().click();
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test('botão Enviar do chat da expedição com RM malicioso não executa código', async () => {
    await page.evaluate(() => openEx(S.ex.find(x => String(x.id).startsWith('Zex')).id));
    // desde 2026-12-22 o chat da expedição abre pelo botão Chat no topo, num pop-up
    await page.locator('#v #exbt').getByRole('button', { name: /Chat/ }).click();
    await d(page).locator('button[onclick^="send("][onclick*="RM "]').first().click();
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test('salvar observação de item da expedição cujo código veio malicioso não executa código', async () => {
    await page.evaluate(() => { openEx(S.ex.find(x => String(x.id).startsWith('Zex')).id); lnObs(EX(cx).items[0].id, 'm'); });
    await d(page).locator('[onclick^="lnObsGo("]').click();
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test('abrir a reserva cujo RM/job têm aspas não executa script (faixa "Iniciar expedição")', async () => {
    await page.evaluate(() => { go('res'); resOpen(RGL.findIndex(G => String(G.job).startsWith('res.job'))); });
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    expect(await d(page).locator('[onerror]').count()).toBe(0);
  });

  test('caminho de foto (fotos.caminho) malicioso no BO não executa script', async () => {
    await page.evaluate(() => { go('bo'); boDlg('BOXSS1'); });
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test('nenhuma tela ou janela da Gestão executa script, mostra HTML injetado ou põe dado cru em onclick', async () => {
    const views = await page.evaluate(() => Object.keys(V));
    const ach = await percorrer(page, ACOES_GESTAO(views));
    expect(ach).toEqual({});
    expect(erros).toEqual([]);
  });

  test('Minhas frentes (Compras) e chat da Locação com dados maliciosos', async () => {
    await entrar(page, 'compras');
    const a1 = await percorrer(page, [`go('fr')`, `go('fr');frDlg('BOXSS1', S.bo.find(b=>b.id=='BOXSS1').fr[0]._id)`, `go('po')`]);
    await entrar(page, 'locacao');
    const a2 = await percorrer(page, [`go('dash')`, `CHN='Gestão';go('chat')`, `chatShow()`, `go('res')`, `go('orc')`]);
    await entrar(page, 'gestao');
    expect({ ...a1, ...a2 }).toEqual({});
  });
});

// ============================================================ 2. Dados de borda ============================================================
const LONGO = ('REFLETOR LED ÁGUA-FRIA 5" D\'ÁVILA 🎬 ' + 'X'.repeat(10) + ' ').repeat(8).slice(0, 300).trim();
async function plantarBordas(page) {
  return page.evaluate(async LONGO => {
    // 'servidor': grava direto no banco (reservas só mudam pela função aplicar_reservas, que confere estoque e datas)
    const ins = async (login, tab, row) => {
      if (login === 'servidor') {
        const cols = Object.keys(row).map(c => '"' + c + '"').join(', ');
        return (await __pg.query(`insert into public.${tab} (${cols}) select ${cols} from jsonb_populate_record(null::public.${tab}, $1::jsonb) returning to_jsonb(${tab}.*) j`, [JSON.stringify(row)])).rows[0].j;
      }
      const { data, error } = await __cliente(login).from(tab).insert(row).select();
      if (error) throw new Error(login + ' ' + tab + ': ' + error.message);
      return data[0];
    };
    const base = (await __pg.query(`select nome from equipamentos order by nome limit 1`)).rows[0].nome;
    await ins('estoque', 'equipamentos', { nome: LONGO, tipo: 'Iluminação', qtd: 2, extra: {} });
    await ins('estoque', 'equipamentos', { nome: 'ZERO EM ESTOQUE ✨', tipo: 'Iluminação', qtd: 0, extra: {} });
    await ins('servidor', 'equipamentos', { nome: base.toLowerCase() + '  ', tipo: 'Iluminação', qtd: 1, extra: {} });
    const mk = async (job, c, dv, itens) => {
      const r = await ins('servidor', 'reservas', { rm: String(Math.floor(Math.random() * 1e6)), job, vendedor: 'Ana', carregamento: c, devolucao: dv, status: 'RESERVADO' });
      for (const [eq, q] of itens) await ins('servidor', 'reserva_itens', { reserva_id: r.id, equipamento: eq, qtd: q, extra: {} });
      return r;
    };
    await mk('SEM ITENS', '2026-12-10', '2026-12-12', []);
    await mk('DATAS INVERTIDAS', '2026-12-20', '2026-12-10', [[base, 1]]);
    await mk('PASSADO E FUTURO DISTANTES', '1900-01-01', '2999-12-31', [[base, 1]]);
    await mk('QUANTIDADE ENORME', '2026-12-09', '2026-12-11', [[base, 2147483647]]);
    await mk(LONGO, '2026-12-09', '2026-12-11', [[LONGO, 1]]);
    await mk('ZERADO', '2026-12-09', '2026-12-11', [['ZERO EM ESTOQUE ✨', 1]]);
    await ins('locacao', 'demanda_perdida', { equipamento: base, qtd: -5, motivo: 'negativo', job: 'X', extra: {} });
    await ins('estoque', 'indisponiveis', { equipamento: LONGO, motivo: 'https://exemplo.com/' + 'a'.repeat(120), extra: {} });
    await ins('manutencao', 'manutencoes', { equipamento: LONGO, ocorrido: LONGO, extra: {} });
    const ex = await ins('expedicao', 'expedicoes', { codigo: '880001', rm: '880001', job: LONGO, cliente: LONGO, saida_prevista: '2026-12-08', retorno_previsto: '2026-12-10', fase: 'CONFERINDO_SAIDA', extra: {} });
    await ins('expedicao', 'exp_itens', { expedicao_id: ex.id, codigo: '880002', equipamento: LONGO, qtd: 1, extra: {} });
    await ins('expedicao', 'expedicoes', { codigo: '880003', rm: '880003', job: 'EXPEDIÇÃO SEM ITENS', saida_prevista: '2026-12-08', retorno_previsto: '2026-12-10', fase: 'SEPARACAO', extra: {} });
    const bo = await ins('gestao', 'bos', { codigo: 'BOLONGO', equipamento: LONGO, rm: '880001', descricao: LONGO + ' ' + 'https://exemplo.com/' + 'b'.repeat(120), extra: {} });
    await ins('gestao', 'bo_frentes', { bo_id: bo.id, tipo: 'Compras', titulo: LONGO, setor: 'Compras', extra: {} });
    await ins('compras', 'pedidos_compra', { codigo: 'PO-LONGO', equipamento: LONGO, peca: LONGO, qtd: 2147483647, extra: {} });
    await ins('locacao', 'mensagens', { setor_origem: 'Locação', setor_destino: 'Gestão', texto: 'https://exemplo.com/' + 'c'.repeat(300), autor: '00000000-0000-4000-8000-000000000003' });
    return base;
  }, LONGO);
}
const transborda = page => page.evaluate(() => {
  const W = innerWidth, sw = document.documentElement.scrollWidth;
  if (sw <= W + 1) return null;
  const largos = [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > W + 1 && !e.closest('[style*="overflow"],.tw,table'); })
    .slice(-3).map(e => e.tagName + '.' + e.className + ' →' + Math.round(e.getBoundingClientRect().right) + ' ' + (e.innerText || '').slice(0, 30));
  return { scrollWidth: sw, innerWidth: W, largos };
});

test.describe('Dados de borda', () => {
  test('telas e janelas aguentam nome de 300 caracteres, emoji, qtd 0/enorme/negativa, datas invertidas e distantes, reserva/expedição sem itens', async ({ page }) => {
    const erros = await abrir(page);
    await plantarBordas(page);
    await entrar(page, 'gestao');
    const views = await page.evaluate(() => Object.keys(V));
    const acoes = views.map(v => `go('${v}')`).concat([
      `avDlg(EQ.findIndex(e=>e.n.length>=290))`, `eqDlg(EQ.findIndex(e=>e.n.length>=290))`, `avDlg(EQ.findIndex(e=>e.q===0))`, `eqDlg(EQ.findIndex(e=>e.q===0))`,
      `openEx('880001')`, `openEx('880003')`, `go('bo');boDlg('BOLONGO')`, `go('po');poDet('PO-LONGO')`, `go('res');RGL.forEach((g,i)=>resOpen(i))`,
      `AV={n:EQ[0].n,a:'2026-12-09',b:'2026-12-11',q:1,s:''};go('av')`,
    ]);
    const problemas = {}, largura = {};
    for (const a of acoes) {
      const antes = erros.length;
      const e = await page.evaluate(a => { try { close_(); } catch (e) {} try { (0, eval)(a); return null; } catch (e) { return e.message; } }, a);
      await page.waitForTimeout(200);
      const t = await transborda(page);
      if (e || erros.length > antes) problemas[a] = { erro: e, pageerror: erros.slice(antes) };
      if (t) largura[a] = t;
    }
    expect.soft(problemas, 'erro de script com dados de borda').toEqual({});
    expect.soft(largura, 'página com rolagem horizontal (desktop 1280px) com texto longo').toEqual({});
  });

  test('BO aberto pela tela com acentos, aspas, emoji e 300 caracteres é gravado sem "dado inválido"', async ({ page }) => {
    const erros = await abrir(page);
    await entrar(page, 'expedicao');
    await page.evaluate(() => { go('bo'); boNew(0, ''); });
    const txt = 'Lâmpada 5" queimada — cliente D\'Ávila disse `ok` 🎬 ' + 'ç'.repeat(240);
    await d(page).locator('#br').fill('7781 (D\'Ávila)');
    await d(page).locator('#bdsc').fill(txt);
    await d(page).locator('button', { hasText: 'Abrir ocorrência' }).click();
    await sincronizado(page);
    expect(await recusas(page)).toEqual([]);
    expect(await sql(page, `select rm, descricao from bos`)).toEqual([{ rm: '7781 (D\'Ávila)', descricao: txt }]);
    // e abrir/gerar tudo que usa esse RM e esse texto não quebra
    await entrar(page, 'gestao');
    await page.evaluate(() => { go('bo'); boDlg(S.bo[0].id); });
    const r = await varrer(page);
    expect(r.quebrados).toEqual([]);
    expect(erros).toEqual([]);
  });

  test('nomes de equipamento que só diferem por maiúsculas/espaços não viram cadastros duplicados', async ({ page }) => {
    await abrir(page);
    const r = await page.evaluate(async () => {
      const base = (await __pg.query(`select nome from equipamentos order by nome limit 1`)).rows[0].nome;
      const { error } = await __cliente('estoque').from('equipamentos').insert({ nome: ' ' + base.toLowerCase() + ' ', tipo: 'X', qtd: 1, extra: {} }).select();
      return { base, aceitou: !error };
    });
    expect(r.aceitou, `o banco aceitou " ${r.base.toLowerCase()} " como equipamento novo ao lado de "${r.base}"`).toBe(false);
  });
});

// ============================================================ 3. Celular ============================================================
for (const [nomeDev, dev] of [['Pixel 7', devices['Pixel 7']], ['iPhone 13', devices['iPhone 13']]]) {
  test.describe(`Celular · ${nomeDev}`, () => {
    test.use({ viewport: dev.viewport, userAgent: dev.userAgent, deviceScaleFactor: dev.deviceScaleFactor, isMobile: dev.isMobile, hasTouch: dev.hasTouch });

    test('telas principais sem rolagem horizontal, janelas cabem e botões primários tocáveis', async ({ page }) => {
      const erros = await abrir(page);
      await plantarBordas(page);
      // dados de borda deixam BO com frente para Compras e expedição em conferência
      const problemas = {};
      const conferir = async (rotulo, login, acao, botao) => {
        const antes = erros.length;
        if (login) await entrar(page, login);
        await page.evaluate(a => { try { close_(); } catch (e) {} (0, eval)(a); }, acao);
        await page.waitForTimeout(300);
        const p = {};
        const t = await transborda(page);
        if (t) p.transborda = t;
        const dlgAberto = await page.evaluate(() => $('#dlg').open);
        if (dlgAberto) {
          const g = await page.evaluate(() => {
            const r = $('#dlg').getBoundingClientRect(), s = getComputedStyle($('#dlg'));
            const cabe = r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1;
            const rola = $('#dlg').scrollHeight <= $('#dlg').clientHeight + 1 || /auto|scroll/.test(s.overflowY) || [...$('#dlg').querySelectorAll('*')].some(e => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight);
            return { cabe, rola, r: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] };
          });
          if (!g.cabe || !g.rola) p.janela = g;
        }
        if (botao) {
          const b = page.locator(botao).first();
          if (!(await b.count())) p.botao = 'não encontrado: ' + botao;
          else {
            await b.scrollIntoViewIfNeeded();
            const ok = await b.evaluate(el => {
              const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
              if (r.width < 24 || r.height < 24) return 'pequeno ' + Math.round(r.width) + 'x' + Math.round(r.height);
              if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) return 'fora da tela';
              const top = document.elementFromPoint(x, y);
              return top && (top === el || el.contains(top)) ? true : 'coberto por ' + (top ? top.tagName + '#' + top.id + '.' + top.className : 'nada');
            });
            if (ok !== true) p.botao = botao + ': ' + ok;
          }
        }
        if (erros.length > antes) p.pageerror = erros.slice(antes);
        if (Object.keys(p).length) problemas[rotulo] = p;
      };
      await conferir('painel', 'gestao', `go('dash')`);
      await conferir('disponibilidade', null, `go('av')`);
      await conferir('reservas', null, `go('res')`);
      await conferir('reserva (janela)', null, `go('res');resOpen(RGL.findIndex(g=>g.job.length>=290))`, '#dlg .btn.p, #dlg .act .btn');
      await conferir('expedição', null, `go('exp')`);
      await conferir('expedição: conferência', null, `openEx('880001')`);
      await conferir('manutenção', null, `go('mt')`);
      await conferir('BO (janela)', null, `go('bo');boDlg('BOLONGO')`, '#dlg #frNova');
      await conferir('Nova ocorrência (janela)', null, `go('bo');boNew(0,'')`, '#dlg button.btn.p');
      await conferir('Minhas frentes', 'compras', `go('fr')`);
      await conferir('Minhas frentes (janela)', null, `go('fr');frDlg('BOLONGO', S.bo.find(b=>b.id=='BOLONGO').fr[0]._id)`, '#dlg button.btn.p');
      await conferir('chat (popup)', 'locacao', `chatShow()`, '#fp button.btn.p');
      await conferir('chat (tela)', null, `go('chat')`);
      await conferir('menu', null, `document.body.classList.add('open')`);
      expect(problemas).toEqual({});
    });
  });
}

// ============================================================ 4. Acessibilidade básica ============================================================
const semNome = page => page.evaluate(() => {
  const nome = e => {
    const lb = e.getAttribute('aria-labelledby');
    return (e.getAttribute('aria-label') || (lb && lb.split(' ').map(i => document.getElementById(i)?.innerText || '').join(' ')) || e.getAttribute('title') || e.textContent || e.value || '').trim();
  };
  const vis = e => !!(e.offsetParent || e.getClientRects().length) && getComputedStyle(e).visibility !== 'hidden' && !e.closest('details:not([open]) > :not(summary)') && !e.closest('[hidden],[aria-hidden=true]');
  return {
    botoes: [...document.querySelectorAll('button,[role=button],a[href],[onclick]:not(div):not(span):not(li):not(tr)')].filter(e => vis(e) && !nome(e)).map(e => e.outerHTML.slice(0, 110)),
    campos: [...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(e => vis(e) && !(e.labels && e.labels.length) && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') && !e.title).map(e => e.outerHTML.slice(0, 110)),
    imagens: [...document.querySelectorAll('img')].filter(e => vis(e) && !e.hasAttribute('alt')).map(e => e.outerHTML.slice(0, 110)),
    clicaveisSemTeclado: [...document.querySelectorAll('div[onclick],span[onclick],li[onclick]')].filter(e => vis(e) && e.tabIndex < 0 && !e.querySelector('button,a,input,select')).length,
  };
});
// contraste do texto visível contra o fundo efetivo (só cores sólidas); só falhas óbvias (< 3:1)
const contrasteRuim = page => page.evaluate(() => {
  const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => { const f = c => (c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const fundo = el => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c[3] === undefined || c[3] > 0.9)) return c; if (getComputedStyle(e).backgroundImage !== 'none') return null; } return [255, 255, 255]; };
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const vistos = new Set();
  while (w.nextNode()) {
    const el = w.currentNode.parentElement;
    if (!el || vistos.has(el) || !w.currentNode.textContent.trim()) continue;
    vistos.add(el);
    if (!(el.offsetParent || el.getClientRects().length)) continue;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || +s.opacity < 0.5 || el.closest('[aria-hidden=true],[disabled]')) continue;
    const bg = fundo(el), fg = rgb(s.color);
    if (!bg || (fg[3] !== undefined && fg[3] < 0.9)) continue;
    const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x), ratio = (a + 0.05) / (b + 0.05);
    if (ratio < 3) out.push(`${ratio.toFixed(2)} "${w.currentNode.textContent.trim().slice(0, 30)}" ${s.color} em rgb(${bg.slice(0, 3)})`);
  }
  return out.slice(0, 15);
});

test.describe('Acessibilidade básica', () => {
  test('tela de login: botões com nome, foco visível e alcançável pelo teclado', async ({ page }) => {
    await abrir(page);
    expect(await semNome(page)).toEqual({ botoes: [], campos: [], imagens: [], clicaveisSemTeclado: 0 });
    let achou = null;
    for (let i = 0; i < 15 && !achou; i++) {
      await page.keyboard.press('Tab');
      achou = await page.evaluate(() => { const a = document.activeElement; return a && a.closest('#lg') && a.matches('button[data-u]') ? a.dataset.u : null; });
    }
    expect(achou, 'Tab não chega aos botões de login').not.toBeNull();
    const foco = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return { o: s.outlineStyle, w: s.outlineWidth, sh: s.boxShadow }; });
    expect(foco.o !== 'none' && parseFloat(foco.w) > 0 || foco.sh !== 'none', JSON.stringify(foco)).toBe(true);
    await page.keyboard.press('Enter');
    await expect(page.locator('#lg')).toBeHidden();
  });

  test('menu principal alcançável e acionável pelo teclado, com foco visível', async ({ page }) => {
    await abrir(page);
    await plantarBordas(page);
    await entrar(page, 'gestao');
    // Tab alcança o menu e Enter troca de tela
    let nb = null;
    for (let i = 0; i < 40 && !nb; i++) {
      await page.keyboard.press('Tab');
      nb = await page.evaluate(() => { const a = document.activeElement; return a && a.matches('#nav .nb') && !a.classList.contains('on') ? a.getAttribute('onclick') : null; });
    }
    expect(nb, 'Tab não chega a um item do menu').not.toBeNull();
    const foco = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
    expect(foco).not.toBe('none');
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => view)).toBe(/go\(["'](\w+)["']\)/.exec(nb)[1]);

  });

  for (const [nome, chave] of [['botões e campos têm nome acessível', 'nomes'], ['janelas têm título ligado (aria-labelledby)', 'janela'], ['texto sem contraste obviamente ruim (< 3:1)', 'contraste']]) {
    test(`telas principais: ${nome}`, async ({ page }) => {
      await abrir(page);
      await plantarBordas(page);
      await entrar(page, 'gestao');
      const falhas = {};
      for (const a of [`go('dash')`, `go('av')`, `go('res')`, `go('exp')`, `openEx('880001')`, `go('eq')`, `go('mt')`, `go('po')`, `go('bo')`, `go('chat')`, `go('adm')`,
        `go('bo');boDlg('BOLONGO')`, `go('bo');boNew(0,'')`, `go('eq');eqDlg(0)`, `go('av');avDlg(0)`, `go('res');resOpen(0)`]) {
        await page.evaluate(a => { try { close_(); } catch (e) {} (0, eval)(a); }, a);
        await page.waitForTimeout(250);
        const p = {};
        if (chave == 'nomes') { const r = await semNome(page); for (const k of ['botoes', 'campos', 'imagens']) if (r[k].length) p[k] = [...new Set(r[k])].slice(0, 4); }
        if (chave == 'janela') {
          const dl = await page.evaluate(() => $('#dlg').open ? { h: !!$('#dlg').querySelector('h1,h2,h3'), lab: !!$('#dlg').getAttribute('aria-labelledby') || !!$('#dlg').getAttribute('aria-label') } : null);
          if (dl && (!dl.h || !dl.lab)) p.janela = dl;
        }
        if (chave == 'contraste') { const c = await contrasteRuim(page); if (c.length) p.contraste = [...new Set(c)]; }
        if (Object.keys(p).length) falhas[a] = p;
      }
      expect(falhas).toEqual({});
    });
  }
});
