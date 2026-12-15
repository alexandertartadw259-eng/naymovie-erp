# Orçamento por arquivo — Plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Importar um pedido (texto, planilha, Word, PDF, foto), conferir contra o cadastro e o estoque e criar o orçamento.

**Architecture:** `domain/pedido.js` (puro) interpreta texto e associa ao cadastro. `lib/leitor.js` transforma arquivo em texto, com import() preguiçoso das bibliotecas. A tela fica em `legacy/app.js` e só grava no fim.

**Tech Stack:** Vite, vitest, Playwright, xlsx (já existe), pdfjs-dist, tesseract.js, mammoth.

**Spec:** docs/superpowers/specs/2026-12-15-orcamento-por-arquivo-design.md

## Global Constraints
- Nada é gravado antes de "Criar orçamento". O arquivo não sai do aparelho e não é guardado.
- Nenhuma linha some: o que não encaixa vai para `duvidas`.
- Parecido nunca associa sozinho. Textos da tela em português simples. Todo texto vindo do arquivo passa por `esc`/`jsv`.
- Bibliotecas, worker e idioma do OCR servidos pelo próprio site (base './'), baixados só no uso.
- Todo nome de topo novo em app.js entra em `__N`.

## Review Focus
- Medida sem quantidade ("Pano Preto 3mx3m", "1/2m") não vira quantidade → Task 1.
- Texto do arquivo com `<` aparece como texto → Task 4.
- Mesmo equipamento em duas linhas soma antes de comparar o estoque → Task 4.
- Fechar ou trocar de tela durante o OCR não abre a conferência depois → Task 4.
- Arquivo vazio ou tipo não aceito dá mensagem, não tela travada → Task 3.

### Task 1: Interpretar o texto
**Files:** Create `app/src/domain/pedido.js`; Test `tests/unit/pedido.test.js`
**Produces:** `lerPedido(texto) → {cab:{job,dirFoto,eletric,maquin}, itens:[{q,d,sec}], duvidas:[{txt,sec}]}`
- [ ] Testes: lista limpa do Cine PRO (24 itens, 4 campos do cabeçalho, 0 dúvidas); texto OCR real das fotos (23 itens; a linha do saco de areia em `duvidas`); formatos "2 - X", "2x X", "02 un X", "X (2)", "X x2"; medidas; nada depois de FIM; duas listas coladas continuam sendo lidas.
- [ ] Ver falhar, implementar, ver passar, commit.

### Task 2: Associar ao cadastro e memória de apelidos
**Files:** Modify `app/src/domain/pedido.js`, `app/src/store/index.js`; Create `supabase/migrations/0016_apelidos.sql`; Test `tests/unit/pedido.test.js` e teste de banco no padrão dos existentes (pglite)
**Produces:** `chaveApelido(nome) → string`; `associar(d, {EQ, apelidos, foto}) → {cor:'ok'|'duv'|'nao', eq, sug:[nome]}`; `S.ape = [{chave, eq}]` (eq = nome do modelo)
- [ ] Testes: apelido memorizado → ok; nome igual → ok; parecido → duv com até 3; nada → nao; foto com até 2 letras trocadas (8+ letras) → duv; banco: pode_operar grava, outro setor não, só Gestão apaga, apagar equipamento apaga apelidos.
- [ ] Ver falhar, implementar, ver passar, commit.

### Task 3: Ler os arquivos
**Files:** Create `app/src/lib/leitor.js`; Modify `package.json`, `app/vite.config.js` se preciso; Test `tests/unit/leitor.test.js`, `tests/e2e/leitor.spec.js`
**Produces:** `tipoArquivo(bytes, nome) → 'pdf'|'planilha'|'docx'|'imagem'|'texto'|''`; `lerArquivos(files, aviso) → Promise<{texto, foto:boolean, imagens:[blobUrl]}>`; erro com `.message` pronto para a tela.
- [ ] Testes: tipo pelos bytes mesmo com extensão trocada; planilha com colunas Qtd/Descrição em qualquer ordem; um arquivo de cada formato no navegador; PDF sem texto vai para OCR; vazio e tipo não aceito dão mensagem.
- [ ] Ver falhar, implementar, ver passar; `vite build` e abrir o build com OCR funcionando; commit.

### Task 4: Tela de conferência e gravação
**Files:** Modify `app/src/legacy/app.js`, `app/src/styles.css`; Test `tests/e2e/pedido.spec.js`
**Consumes:** tudo acima, `use(n,a,b).free`, `orcBlank`, `orcOpen`.
- [ ] Testes: colar texto → semáforo → criar orçamento com cabeçalho e itens; + pré-reserva cria linhas PRÉ-RESERVA; escolher memoriza e o próximo pedido vem verde; terceiro; deixar de fora; falta de estoque somando linhas; sem datas não cria; vermelho ou dúvida bloqueia; cancelar não grava; `<` como texto; Cadastrar só para quem pode; celular sem rolagem lateral; fechar durante a leitura.
- [ ] Ver falhar, implementar, ver passar, ajuda (HELP) e commit.

### Final
- [ ] `npx vitest run`, `npx playwright test`, `npx playwright test -c playwright.servidor.config.js`, `vite build`; revisão; dono roda a 0016; publicar.
