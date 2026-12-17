# Importar pedido dentro da Disponibilidade (aprovado pelo dono em 2026-12-17, com protótipo clicável)

**Por quê:** a vendedora quer responder ao cliente vendo o pedido dele contra o estoque do período, e testar outra data, antes de criar o orçamento.

**Como fica**
1. Botão "Importar pedido" ao lado da busca (arquivo, foto ou texto colado; substitui "Colar lista"). Lista só com nomes, sem quantidade, também vale.
2. Job, cliente e datas se preenchem; cada linha do pedido aparece ao lado do equipamento do cadastro com livres/total no período.
3. Faltou: Reduzir, a diferença com terceiro, ou "Ver parecidos livres" (mesmo tipo, nome parecido, livres nas datas). Não reconhecido: escolher, procurar, cadastrar, terceiro, serviço ou deixar de fora.
4. Mudar a data recalcula tudo. Pendência não trava a consulta, só o "Gerar orçamento".
5. A busca continua servindo para acrescentar outros equipamentos ao mesmo orçamento.

**Abordagens:** (A, escolhida) o mesmo pedido em memória (`PI`) dos Orçamentos, com `em:'av'`, e só o desenho da linha é próprio: leitor, associação e memória de nomes são os mesmos. (B) jogar o pedido na lista de marcados (`AVS`): perde o texto do cliente, terceiro e serviço. (C) uma segunda importação separada: duas regras para manter.

**Regras:** um pedido aberto por vez; abrir outro pergunta antes. O orçamento guarda em `terc` o que vem de terceiro, e a pré-reserva respeita. Sem SQL. Importar pedido dos Orçamentos não muda.
