# Buscar e conferir na expedição — design curto (2026-12-28)

**Pedido do dono:** na Expedição, um botão de pesquisa inteligente para achar equipamentos e conferir. Escolha do dono: **dentro da expedição, no quadro Conferência** (opção A), não na lista de expedições.

## Como fica
- Botão **Buscar e conferir** no cabeçalho do quadro Conferência, quando a fase permite conferir (separação, conferência de saída, conferência de retorno) e a pessoa pode conferir (`lnEdit(x) && canExp()`).
- Janela com campo de busca (foco automático). Busca inteligente (`buscar` do sistema: erro de digitação, nome pela metade) sobre as linhas **desta RM**: equipamentos e acessórios do kit; também por patrimônio e número de série da unidade.
- Cada resultado: nome, quantidade, situação (Pendente / Confirmado / Quantidade / Cancelado / Observação) e botão **Confirmar**; se já confirmado, **Desfazer**; linhas com outra situação ou retiradas mostram só **Abrir** (detalhe do item).
- **Enter** confirma o primeiro resultado pendente e limpa o campo (conferência rápida em sequência). A janela fica aberta e os resultados se atualizam.
- Confirmar usa as mesmas regras da conferência de hoje (`lnConf`): foto obrigatória em unidade rastreada, peças do kit, permissões.

## Abordagens
- (A) busca dentro da RM — **escolhida pelo dono**: momento certo e sem risco de RM errada.
- (B) busca na lista de expedições — rejeitada: risco de conferir na RM errada.
