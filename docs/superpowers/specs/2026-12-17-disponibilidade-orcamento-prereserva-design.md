# Da Disponibilidade ao orçamento e à pré-reserva, um clique cada (aprovado pelo dono em 2026-12-17)

**Por quê:** a vendedora confere vários equipamentos para o mesmo job e hoje digita tudo de novo no orçamento e na reserva.

**Como fica**
1. Disponibilidade: caixa de marcar em cada linha, com quantidade própria. A busca aceita vários nomes separados por vírgula; "Colar lista" aceita um por linha, com quantidade. Os marcados continuam ao mudar a busca; uma barra mostra quantos são e quantos faltam.
2. "Gerar orçamento": exige job e datas; abre o orçamento com itens, job e datas. Falta de estoque avisa, não bloqueia.
3. No orçamento (qualquer um): cartão "Pré-reserva" com período, faltas e um botão. Não duplica; mudou o orçamento, o botão vira "Atualizar pré-reserva"; reserva já firme (RESERVADO, ALUGADO, DEVOLVIDO) não é alterada por aqui.

**Não-metas:** pré-reserva segurar estoque (continua sem descontar); preços.

**Abordagens:** (A, escolhida) a linha da reserva guarda de qual orçamento veio (`orc`, em `extra`): sobrevive a mudança de job, data e número, sem SQL novo. (B) achar pela chave RM+job+datas: perde a ligação na primeira mudança. (C) coluna nova no banco: exigiria SQL sem ganho.

**Regras:** nova revisão continua ligada à mesma pré-reserva; duplicar não. Item fora do cadastro entra como terceiro. Já existe outra reserva do mesmo job nas mesmas datas: avisa e não cria.
