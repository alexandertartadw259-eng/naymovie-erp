# Reservas canceladas — design curto (aprovado pelo dono em 2026-12-11)

## Por quê
Hoje uma reserva cancelada some de todas as abas de Reservas: o dado fica guardado, mas ninguém consegue ver nem analisar. O dono quer uma aba própria para elas, onde todos podem consultar e só a Gestão pode mexer.

## O que muda
- **Aba "Canceladas"** em Reservas, junto de Alugadas/reservadas, Pré-reservas e Devolvidas. Ela recebe toda reserva com status CANCELADO, inclusive as que vieram da planilha. Cada linha mostra o motivo.
- **Todos os setores** abrem e analisam a reserva (dados, equipamentos, datas, motivo e histórico), só para leitura.
- **Só a Gestão** (e o admin) vê os botões **Editar** e **Reabrir**:
  - Reabrir pergunta para qual status a reserva volta, **Pré-reserva** ou **Reservado** (decisão do Claude: o status anterior não é guardado).
  - Em Reservado, o estoque do período é conferido como em qualquer reserva. Sem estoque, avisa e não reabre.
  - O histórico registra "Reserva reaberta".
- Cancelar não muda: quem pode cancelar hoje continua podendo.
- **No banco (migração 0014):** quem não é Gestão não altera nem apaga reserva cancelada, nem os itens dela.
  - Ficam liberadas as atualizações que não mudam nada além de `atualizado_em`, porque `aplicar_reservas` e `renomear_equipamento` renovam a versão das reservas.
  - Fica liberada a troca de nome de equipamento (marca `naymovie.renomeando` junto com `pode_cadastrar()`).
  - O servidor (`auth.uid()` nulo) passa.

## Abordagens
1. **Trigger em `reservas` e `reserva_itens` (escolhida).** É pequena e cobre qualquer caminho de escrita.
2. Reescrever `aplicar_reservas`. Descartada: é uma função grande e crítica, e o trigger já cobre tudo.
3. Só esconder os botões no app. Descartada: o dono pediu poder exclusivo da Gestão, e o banco precisa garantir isso.

## Fora do escopo
- Prazo para reabrir.
- Guardar o status anterior.
- Mudar quem pode cancelar.
