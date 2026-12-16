# Orçamento por arquivo — desenho

Data: 2026-12-15 · Situação: aguardando aprovação do dono

## Por quê
As vendedoras recebem listas de equipamento (típico: app Cine PRO) e redigitam tudo. O sistema deve ler o pedido,
associar ao cadastro, mostrar o que está livre no período e gerar o orçamento. O dono pediu: aceitar todos os
formatos, com o sistema decidindo como ler conforme o arquivo.

## Objetivos
- Um só botão, "Importar pedido", em Orçamentos. A pessoa não escolhe o modo de leitura.
- Conferência obrigatória: nada é gravado antes de "Criar orçamento".
- O que uma pessoa associa fica memorizado para todos.

## Fora do escopo
- Preços. Leitura automática de datas escritas à mão. Caixa de e-mail ligada ao sistema.
- IA paga (ver Abordagens). Áudio. Arquivos .doc e .xls protegidos por senha.

## Como cada arquivo é lido
| Entrada | Leitura |
|---|---|
| Texto colado, .txt | direta |
| .xlsx, .xls, .csv, .ods | biblioteca xlsx (já no projeto); acha as colunas de quantidade e descrição |
| .docx | extração do texto |
| PDF com texto | extração do texto, remontando as linhas pela posição |
| PDF sem texto | cada página vira imagem e segue como foto |
| JPG, PNG, WEBP | OCR gratuito (tesseract.js, português), no próprio aparelho |
| Outro tipo | mensagem clara e o campo de colar texto |

A decisão usa o conteúdo (primeiros bytes), não só a extensão. Aceita mais de um arquivo no mesmo pedido (2 fotos = 1 lista).
As bibliotecas de PDF e OCR ficam no próprio site e só baixam quando usadas. O arquivo não sai do aparelho e não é guardado.

## Interpretação das linhas
- Item: quantidade + descrição: "2 - Tripé", "2x Tripé", "02 un Tripé", "Tripé (2)", "Tripé x2".
  Medidas não viram quantidade: "Pano Preto 3mx3m" sem número na frente fica sem quantidade.
- Cabeçalho Cine PRO: JOB → job; Diretor(a) de Fotografia → dirFoto; Gaffer → eletric; Chefe Maquinista → maquin.
  "---- Seção ----" vira título; "---- FIM ----" encerra; rodapé do app, Versão, Peso e Potência são ignorados.
- Linha que não se encaixa **nunca some**: vai para "Linhas não entendidas", onde a pessoa completa ou descarta.
- Em foto, a tela avisa "Confira com o papel" e mostra a foto ao lado da lista (embaixo, no celular).

## Associação com o cadastro (nesta ordem)
1. Apelido memorizado (nome sem acento, caixa nem pontuação) → verde.
2. Nome igual ao do cadastro → verde.
3. Parecido → amarelo, com até 3 sugestões; nunca associa sozinho.
4. Nada parecido → vermelho: Escolher na lista, Cadastrar (só quem pode cadastrar), Terceiro, Deixar de fora.

Em foto, o passo 1 também aceita até 2 letras trocadas em apelidos de 8 letras ou mais, e nesse caso fica amarelo.

## Estoque
- Datas de carregar e devolver são obrigatórias para ver o estoque e criar; sem elas a lista aparece sem quantidades livres.
- Livre = cálculo já existente (`use`), no período. Linhas do mesmo equipamento são somadas antes de comparar.
- Falta: fica amarelo com "livres N, faltam M"; opções: manter, reduzir para N ou passar a diferença para terceiro.

## Gravação
- "Criar orçamento": novo orçamento com cabeçalho, datas e itens (nome do cadastro; terceiros com o texto do pedido).
- "Criar orçamento + pré-reserva": também cria linhas PRÉ-RESERVA (PRÓPRIO ou TERCEIRO). Pré-reserva não desconta estoque.
- Linhas ainda vermelhas ou não entendidas bloqueiam a criação até serem resolvidas ou deixadas de fora.

## Banco
Tabela `pedido_apelidos` (apelido normalizado único, equipamento por id, quem, quando). Lê: todos os ativos.
Grava: `pode_operar()`. Apaga: Gestão. Apagar o equipamento apaga seus apelidos; renomear não quebra (usa o id).
Uma migração nova, que o dono roda no Supabase antes de publicar.

## Abordagens
1. **Leitura no aparelho + OCR gratuito (escolhida).** Sem custo, sem conta nova, o arquivo não sai do aparelho.
   Teste de 2026-12-15 nas 2 fotos reais: 23 de 24 itens lidos, alguns com letras trocadas; 1 linha perdida
   ("15 - Saco de Areia", em área inclinada e com sombra). 12 a 26 s por foto neste computador. Amostra pequena.
2. IA paga para tudo: lê melhor foto ruim; custa por pedido, exige conta e envia o documento do cliente a terceiros.
3. Só PDF e texto: mais simples, mas o exemplo real que o dono mandou é foto.
A IA pode entrar depois como reforço, só para fotos, sem mudar a tela, se o uso mostrar que faz falta.

## Testes
- Textos reais: a leitura OCR das 2 fotos e a versão limpa da mesma lista.
- Um exemplo de cada formato; PDF sem texto; arquivo vazio; tipo não aceito.
- Memória de apelido valendo para outra pessoa; soma de linhas repetidas; falta de estoque; nada gravado ao cancelar.
- Falta um PDF original do Cine PRO: pedir ao dono; até lá a leitura de PDF é provada com PDF gerado no teste.
