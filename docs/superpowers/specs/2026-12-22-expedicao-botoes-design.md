# Expedição: Itinerário, Histórico e Chat viram botões (2026-12-22)

**Pedido do dono:** na tela da expedição ficam visíveis só o status (aviso da fase e etapas) e a parte da
expedição (conferência e itens). Itinerário, Histórico e Chat viram botões juntos no topo, antes do status;
cada botão abre um pop-up. Aprovado pela prévia https://claude.ai/artifact/AK44FbznZ96Uig8cz4QWfy,
com um ajuste: o "Marcar agora" fica ao lado do botão Itinerário.

## Como fica
- Barra `#exbt` logo abaixo do cabeçalho da RM, antes do aviso da fase:
  - **Itinerário** com o resumo (ex.: "Nosso transporte · Saiu do depósito (1/5)"); ao lado, **Marcar agora**
    quando é nosso transporte e falta trecho.
  - **Histórico** com "N registros · último HH:MM" (ou "Sem registros").
  - **Chat** com "N mensagens" e bolinha de mensagens novas de outras pessoas, lidas por aparelho.
- Pop-ups usam o `#dlg` de sempre:
  - Itinerário: o cartão aberto de hoje (transporte, 5 trechos, desfazer, dados da entrega), sem Expandir/Recolher.
  - Histórico: a lista completa da RM, com o detalhe por item de cada retorno.
  - Chat: o chat da RM, com online e digitando.
- Some da página: cartão do itinerário, Histórico da RM e Chat desta expedição. Ocorrências da RM (BOs)
  continuam visíveis, porque são pendência da fase.

## Abordagens
1. **Escolhida:** um último envoltório de `V.exd` que, enquanto desenha a tela, faz `itCard` e `histHtml`
   devolverem vazio e o chat da RM devolver uma marca que depois é retirada; a barra entra antes do aviso.
   Não mexe nos envoltórios antigos (o de itens ainda acha o cartão do chat como âncora).
2. Recortar o HTML pronto procurando cada cartão: frágil, porque os textos mudam (presença, horas).
3. Reescrever `V.exd` do zero: arriscado, há uns 15 envoltórios encadeados.

## Regras
- Pop-up do itinerário ou do histórico aberto: quando algo redesenha a tela (marcar trecho, trocar
  transporte, sincronizar), o pop-up é redesenhado também. O do chat se atualiza sozinho (`ml()`).
- Qualquer outro `dlg()` ou fechar a janela encerra o modo pop-up.
- Chat aberto marca como lido; mensagem nova com o chat fechado atualiza a bolinha sem redesenhar a tela.
