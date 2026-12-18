# Acessórios saem junto com o equipamento — design

Aprovado pelo dono em 2026-12-18 (protótipo clicável). Continua as etapas 2 e 3 previstas em 2026-12-10-cadastro-equipamento-design.md.

## Por quê
O acessório aparece dentro do equipamento, mas não desconta do estoque. No cadastro, quase todos têm só a quantidade de um jogo.
Cada equipamento tem o seu jogo completo: a quantidade certa do acessório é a soma dos jogos de todos os equipamentos que o usam.

## Entregas
1. **Acertar (etapa 19):** aba Acessórios em Equipamentos, alertas e correção em lote.
2. **Procurar (etapa 20):** acessório não encontrado na conferência ou na contagem abre alerta. "Encontrei" é de toda a equipe; pedir compra é só de Estoque e Gestão.
3. **Sair junto (etapa 21):** Disponibilidade, Orçamento, Reserva e Expedição descontam os acessórios.

## Regras
- Precisa = soma, por equipamento que usa, de quantidade do equipamento × quantidade no kit. Peça repetida no kit soma; equipamento dentro do próprio kit não conta.
- Situações: `sem` (não está em Equipamentos), `acertar` (menos que o necessário e ninguém conferiu), `falta` (conferido e mesmo assim menor: falta de verdade), `ok`.
- A conferência vale para o necessário daquele momento (`ac.nec`). Se o necessário aumentar, volta para `acertar`.
- Conferência fica em `equipamentos.extra.ac` = `{nec, ts, by}`. Sem SQL.
- Avisos nunca bloqueiam reserva nem saída.
- Só Gestão, administradores e Estoque corrigem; os outros setores veem.
- Lote de até 50 por vez, com confirmação e Desfazer.
- Acessório só passa a descontar (etapa 21) quando a situação for `ok` ou `falta`.

## Anti-objetivos
- Ligar o desconto com o cadastro errado: tudo apareceria em falta.
- Registrar no estoque uma quantidade que ninguém aceitou.

## Etapa 20, como foi feito
- O alerta é a falta conhecida que já existia (`faltas_conhecidas`, `S.fk`). Sem SQL. As faltas abertas no retorno também entram na lista.
- A quantidade cadastrada não muda: o alerta aberto (em busca ou em compra) é que desconta do livre. Assim qualquer setor operacional marca "Encontrei" sem mexer no cadastro.
- A situação vem do pedido de compra ligado: recebido encerra o alerta; recusado ou apagado volta a procurar.
- Contagem menor: o cadastro guarda o jogo completo e a diferença fica em busca.
- A mesma peça do mesmo equipamento, já em busca, não abre segundo alerta.
- Fechar o BO do retorno não encerra alerta que já virou compra.
- O banco, ao travar vendas simultâneas, ainda não conhece o desconto dos alertas; a tela já mostra o livre menor.
