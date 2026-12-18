# Pesquisa por tipo e busca de reservas com calendário

Data: 2026-12-18. Aprovado pelo dono a partir da simulação clicável.

## Por quê

- Na Disponibilidade, achar "todos os HMIs livres" exigia saber os nomes. A coluna de tipo não servia: na planilha ela está
  desalinhada (gerador como "Tapete LED") e 613 de 731 itens estão sem tipo.
- Em Reservas, a busca só olhava a aba aberta, não entendia data e misturava resultado certo com parecido.

## Tipo do equipamento (`domain/tipos.js`)

- O tipo é reconhecido pelo nome, na hora, sem gravar nada. Medido no catálogo real: todos reconhecidos, 120 para conferir.
- Um equipamento pode ter dois tipos (HMI fresnel).
- Peça de kit, ou nome que começa como acessório ("CABO AC…"), é acessório. Lâmpada avulsa e quem tem kit próprio não são.
- `e.tp` (gravado em `equipamentos.extra`, sem SQL) guarda o que uma pessoa conferiu e vale mais que o nome. Aceitar também
  corrige `e.t`, usando os nomes que as outras regras já conhecem (ficha técnica, categorias, parecidos).
- Tipo escrito à mão no cadastro já conta como conferido. Lista vazia = tipo livre.
- Só entra em "Tipos (n)" o que precisa de gente: acessório que já estava sem tipo não entra. Só Gestão e Estoque conferem.

## Pesquisa avançada (Disponibilidade)

- Tipos (vários ao mesmo tempo), marca, "só o que está livre" na quantidade e no período da tela. Com Acessórios, também a
  espécie e "serve em" (kits; fora de kit, o nome que cita o equipamento ou a marca e o modelo).
- Junta com o texto, com a busca em massa e com o pedido importado. Filtrar não desmarca o que já foi selecionado.

## Busca de reservas (`domain/buscas.js`)

- Uma conta só (`resAcha`) alimenta lista, números das abas e calendário, então eles nunca discordam.
- Calendário por mês, semana (segunda a domingo) ou dia, e o que acontece: está fora, sai ou volta. Alugada vencida ainda
  está fora.
- Data escrita no texto vira período: meses, dd/mm, hoje, amanhã, semana que vem. Sem ano, vale o mais perto de hoje.
  Tocar no calendário vale mais que a data escrita, que sai do texto.
- Se a busca inteira é parte do nome de um job ou cliente ("Rio de Janeiro"), é nome, não data.
- Resultado só parecido (erro de digitação) aparece apenas quando nada combina de verdade em nenhuma aba.
- Aba vazia diz em quais abas a busca achou.

## Fora deste trabalho

Busca por data em Expedição e Orçamentos.
