# Conferência de retorno nova (2026-12-22)

Pedido do dono, aprovado na prévia 7 ("pode programar, regra do kit nas três conferências").

## O que muda

1. **Kit trava o Confirmado** nas três conferências (separação, saída, retorno): o equipamento só fica Confirmado quando todos os acessórios estiverem decididos. O botão aparece apagado (`aria-disabled`); o toque mostra "Confira os acessórios antes de confirmar (x de y)".
2. **Quantidade de volta à da RM desliga o alerta**: a linha vira Confirmado. No equipamento com kit ainda sem decisão, a linha fica só pendente.
3. **Quantidade só muda até a conferência de saída.** No retorno não existe "Alterar quantidade".
4. **No retorno, cada linha tem**: Confirmado, Devolução parcial, Registrar B.O. e foto. Saem Cancelado (e "Cancelado pelo cliente"), Observações e "Não encontrei".
5. **Devolução parcial**: pergunta quantos voltaram agora e o que houve com o resto.
   - "Ainda está com o cliente": a parte que voltou é registrada e a linha volta a esperar o resto (`t.rv[idx]`), na aba Retorno.
   - "Não vai voltar (faltou)": abre ocorrência, como antes. No equipamento é um BO de falta; no acessório é um lembrete com alerta de procura.
6. **Antes do prazo** (hoje < data de retorno): com o item e o kit conferidos, aparece "Registrar devolução deste item" (pede quem trouxe e quem recebeu). Um item por vez.
7. **Na data ou depois** (atraso segue a mesma regra): confere tudo e usa Finalizar retorno.
8. **Finalizar** só funciona sem pendência: nada a conferir, nada com o cliente e, antes do prazo, tudo registrado. Ocorrências abertas não seguram. O "Encerrar com pendências" saiu.
9. **Registrar B.O.** fica no lugar de Observações, no retorno. São dois passos:
   - Passo 1: quantas peças, tipo (Avaria, Peça faltando ou Outro), descrição e foto.
   - Passo 2: resumo e "Confirmar e avisar".

   O B.O. entra em Ocorrências como Em triagem. A Gestão recebe o aviso de triagem e a Manutenção recebe "B.O. na devolução". O B.O. não decide a linha: a peça ainda recebe Confirmado ou Devolução parcial.
10. **Aba Devolvido** no retorno: só com o equipamento e todo o kit decididos e nada com o cliente. Antes do prazo, só depois de registrado (`abaDoItem(x, t, kit, hoje)`).

## Abordagens

- **Escolhida**: um bloco novo no fim de `app.js`, com envoltórios (o mesmo padrão do resto do legado). A Devolução parcial reaproveita o estado `qtd`, com o campo `parc` ('cli' ou 'falta'). Assim o progresso, a gravação no banco (status `qtd`; o resto vai em `extra`) e o registro do retorno continuam funcionando sem um estado novo.
- Descartada: um estado novo `parc`. Ele exigiria mudar a contagem do progresso, o adaptador do banco e a restrição de status.
- Descartada: reescrever `lnRow`. Há 8 camadas de envoltório que dependem do HTML dela.

## Decisões minhas (informadas ao dono)

- O escaneamento por QR na separação continua confirmando o equipamento (é a conferência física); em seguida abre os acessórios um a um. O item só avança de aba com o kit decidido.
- Desfazer um Cancelado com Confirmado continua permitido (com o equipamento cancelado, os acessórios ficam escondidos e não haveria como decidi-los).
- O botão geral "Registrar retorno" saiu da tela. A função `exRetDlg` continua existindo para os testes do servidor.
