# Expedição em abas, acréscimos e trava após a saída: design

## Por quê

Na Naymovie, o cliente pede para **acrescentar ou retirar itens durante todo o projeto**, tanto na separação quanto na saída.

Hoje isso atrapalha a conferência, por quatro motivos:
- O item acrescentado entra no fim da lista, sem destaque, e a contagem de pendentes muda sem aviso.
- O item acrescentado não passa pela reserva nem pela checagem de estoque do período.
- O item que entra na conferência de saída pula a separação sem que nada mostre isso.
- Qualquer pessoa da Expedição pode editar ou cancelar a RM, mesmo com o equipamento já na rua.

Pedido do dono, com as palavras dele:
- Após a conferência de saída, **apenas a Gestão** pode editar e cancelar qualquer RM.
- Acrescentar itens na separação e na saída **sem atrapalhar o que já foi verificado e separado**, e sem atrapalhar a equipe na conferência.
- Na rua, é gerada uma **nova RM "N°/B" como complemento** da primeira.
- As etapas da RM se comportam como **abas**: Separação, Conferência de saída, Alugado, Retorno e Devolvido. Tudo organizado, minimalista, mantendo a fluidez e a objetividade.

## Decisões do dono

1. **A tela da RM na expedição tem abas, uma etapa por vez** (variante A do desenho, aprovada; a variante B, com colunas lado a lado, foi descartada).
   - As abas são: Separação · Conferência de saída · Alugado · Retorno · Devolvido.
   - Cada aba mostra a quantidade de itens. Um ponto vermelho aparece quando há item NOVO ou RETIRADO pendente.
2. **Cada item fica na aba da etapa em que está** e passa para a próxima quando é conferido. O que já foi conferido não se mistura com o que chegou depois.
3. **Acréscimo e retirada são diretos, sem pedido de aprovação** (a alternativa "pedido de alteração com aceite" foi descartada porque atrasa a equipe).
   - Item acrescentado: entra na aba Separação com a etiqueta **NOVO**, mostrando quem acrescentou e a hora.
   - Item retirado que já tinha sido separado: fica riscado na aba Separação como **RETIRADO**, com o botão **"Guardei na prateleira"**.
4. **A saída só é liberada quando a aba Separação estiver vazia.** Ou seja, não pode haver item a separar nem retirado a guardar.
5. **Depois da saída** (fases Em campo, Conferência de retorno e Encerrada), editar, cancelar, acrescentar ou retirar na RM é **só da Gestão**.
6. **Complemento na rua.** Na RM que já saiu aparece **"+ Criar complemento RM N°/B"**. Ele cria uma RM nova ligada à primeira.
7. **Sem estoque próprio no período, o acréscimo é recusado** e o sistema **recomenda pegar de parceiro (terceiro)**. A recomendação só vale com **aprovação da Locação**.
8. **Prévia da RM ao vivo, sem precisar entrar.** A linha da RM na lista da Expedição mostra, atualizando sozinha:
   - o estado das abas, por exemplo "Separação 2 (● 2 novos) · Saída 7 de 9 conferidos";
   - quem está dentro da RM agora, com setor e o que está fazendo, por exemplo "Ana (Expedição) conferindo a aba Saída";
   - a última alteração, com nome e tempo.
9. **Chats (o da RM e o geral):** mostram uma **bolinha verde de online** ao lado do nome e **"Fulano está digitando…"** enquanto a pessoa escreve.


## Chamadas minhas (o dono pode corrigir)

- **Quem acrescenta ou retira antes da saída:** Locação, Comercial, Expedição e Gestão, os mesmos setores que hoje criam reserva ou expedem.
- **O acréscimo e a retirada mudam a reserva junto.**
  - Ao acrescentar, o estoque do período é conferido como numa reserva nova, e o sistema recusa se não houver.
  - Ao retirar, o estoque é liberado.
  - Item retirado que ainda não tinha sido separado simplesmente sai da lista, com registro no histórico.
- **Item acrescentado durante a Conferência de saída também entra na aba Separação.** Ele precisa ser separado antes de ir para a saída, para não pular etapa.
- **Retirada de item já conferido na saída:** o item volta para a aba Separação como RETIRADO, para alguém guardar.
- **Kit:** os acessórios acompanham o equipamento principal na mesma aba, como hoje acontece com as linhas de kit.
- **A trava vale nas duas pontas,** na tela e no banco de dados, como na trava das Reservas Canceladas (0014). Quem não é Gestão recebe a mensagem: "RM já saiu: só a Gestão edita ou cancela."
- **A trava não impede o trabalho normal do retorno.** A Expedição continua registrando quem devolveu, conferindo o retorno e encerrando.
- **Numeração do complemento:** /B, depois /C, /D, sempre a próxima letra livre.
  - O complemento herda job, cliente e data de retorno da RM original, e a saída sugerida é hoje.
  - Ele segue o próprio fluxo completo: reserva com checagem de estoque, depois a expedição com as mesmas abas.
  - As duas RMs mostram o link uma para a outra.
  - Cada uma é conferida no retorno separadamente.
- **Histórico:** todo acréscimo, retirada, "guardei na prateleira" e complemento entra no histórico da RM e no do equipamento, com quem fez e a hora.

### Respostas à revisão de quem constrói (chamadas minhas)

- **Aba de cada item.** A aba vem das marcas do próprio item, não da fase da RM:
  - sem marca p: Separação;
  - com p e sem s: Conferência de saída;
  - depois de confirmada a saída: Alugado;
  - na Conferência de retorno, sem marca r: Retorno;
  - com marca r: Devolvido, incluindo faltante ou ocorrência, mostrados com etiqueta.

  A aba Separação grava a marca p e a aba Saída grava a marca s, seja qual for a fase da RM. Os usos atuais de `phk` passam a receber a etapa da aba.
- **Fase da RM.** A fase continua só andando para frente.
  - Ela passa para Conferência de saída quando a aba Separação fica vazia pela primeira vez.
  - Um acréscimo depois disso não volta a fase. O item entra na aba Separação e bloqueia **"Confirmar saída"** até ser separado.
  - A contagem de pendências mostra as duas abas.
- **"Saída só com a Separação vazia"** é regra da tela. O banco não verifica.
- **"RM que já saiu," para a trava no banco:** a expedição ligada está em Em campo, Conferência de retorno ou Encerrada, ou a reserva está ALUGADO ou DEVOLVIDO.
  - Para quem não é Gestão, ficam bloqueados:
    - alterar ou apagar a reserva, menos a passagem ALUGADO → DEVOLVIDO;
    - acrescentar, apagar ou mudar a quantidade de itens da reserva ou da expedição;
    - mudar RM, job, cliente ou datas da expedição;
    - cancelar.
  - Continuam liberados: avançar a fase, a conferência de retorno (marcas r), os registros de retorno e as ocorrências.
- **Estoque na retirada.** O estoque é liberado só no **"Guardei na prateleira"**, quando o equipamento volta mesmo para o lugar. A unidade com QR também é solta nesse momento. Item retirado antes de ser separado libera o estoque na hora.
- **Permissões.**
  - Acrescentar e retirar: quem já pode fazer reserva (Locação, Comercial e Gestão) e quem pode expedir (Expedição).
  - "Guardei na prateleira": Expedição e Gestão, porque é um ato físico no depósito.
  - Usar as funções de permissão que já existem.
- **Complemento.**
  - Quem pode criar: quem pode fazer reserva.
  - O vínculo vem do próprio número: "13614/B" é complemento de "13614". Nenhuma coluna nova.
  - Cancelar ou reabrir a RM original não mexe no complemento. A tela da original avisa que existe complemento.
- **Dados que já existem:**
  - Itens atuais não são tratados como NOVO.
  - RMs que já estão em campo quando a 0015 rodar entram direto na trava.
- **Recomendação de parceiro (decisão 7):**
  - Se quem acrescenta é da Locação, do Comercial ou da Gestão, ele mesmo aprova na hora, escolhendo o parceiro. O item entra na reserva com origem terceiro.
  - Se quem acrescenta é da Expedição, o item fica como **"Aguardando Locação: pegar de parceiro"**. Ele aparece em destaque na RM e na prévia, mas não entra na aba Separação.
  - A Locação aprova (escolhendo o parceiro) ou recusa. Nos dois casos, quem fez e a hora ficam no histórico.
  - Item de parceiro não desconta do nosso estoque.
- **Prévia e "digitando" usam a presença que já existe** (`app/src/store/presenca.js`, canal de presença do Supabase), sem tabela nova.
  - O foco passa a incluir a RM e a aba em que a pessoa está.
  - "Digitando" é um sinal passageiro que some sozinho após alguns segundos sem tecla.
  - Quem pode ver a prévia: todos que veem a lista da Expedição.
  - A "última alteração" vem do histórico da RM.
- **Ponto vermelho:** só antes da saída, nas abas Separação e Saída.
- **Tela:** escrever a tela da RM por abas em uma função nova, em vez de empilhar mais camadas em `itemsCard`.

## Objetivos

- Quem confere vê só o que falta na sua etapa, e os itens novos ficam óbvios.
- Nenhuma conferência já feita é desfeita ou embaralhada por um acréscimo.
- Estoque e reserva ficam sempre iguais ao que realmente sai.
- RM na rua não muda sem a Gestão.
- Gestão e Expedição sabem o que acontece em cada RM, e quem está mexendo, sem precisar abrir.
- No chat, todos sabem quem está online e quando alguém está respondendo.

## Fora do escopo

- Pedido de alteração com aprovação.
- Juntar o retorno da RM original e do complemento numa conferência só (pode vir depois).
- Mudar a lógica de retorno, faltantes e ocorrências além de mostrar os itens nas abas.
- Orçamento por arquivo.

## O que seria um fracasso, mesmo funcionando

- A equipe precisar de mais toques para conferir do que hoje.
- Um item acrescentado sair sem passar pela separação.
- Um item retirado sumir sem ninguém guardar.
- A Expedição ficar impedida de fazer o retorno por causa da trava.

## Restrições

- Trabalhar sobre a conferência por linhas que já existe: marcas por fase p (separação), s (saída) e r (retorno), com os estados confirmado, alterar quantidade, cancelado e observação. A fase da RM continua andando só para frente (0009).
- A nova regra no banco é uma migração nova (0015); 0001 a 0014 não podem ser editadas. O dono roda a migração no Supabase antes da publicação.
- Precisa funcionar no celular, que é onde a equipe confere.
- O desenho aprovado está em `.superpowers/brainstorm/1562-1797002724/content/abas-rm.html`.

## O que fica para quem constrói

- Como derivar a aba de cada item a partir das marcas p, s e r existentes.
- Como guardar "acrescentado por, hora" e "retirado, guardado por" na linha.
- Onde guardar o vínculo entre a RM original e o complemento.
- O formato exato da regra no banco, desde que cumpra a trava e não bloqueie o retorno.
