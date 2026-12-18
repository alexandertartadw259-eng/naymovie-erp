# Montar kits com busca

Aprovado pela prévia em 2026-12-18. Pedido: cadastrar kits mais rápido e com segurança; avisar quando a peça já está no kit e mostrar a quantidade total antes de adicionar.

## O problema
"Acessórios e kit" tinha campos de texto livre. Resultado nos dados: 47 de 104 equipamentos principais sem kit, 12 peças com nome que não existe em Equipamentos e 3 kits com peça repetida.

## Como funciona
- Busca em Equipamentos. `2 garra` = 2 por unidade; `20 x 20` e `600` são texto. Ordem: o que serve no equipamento, outros acessórios, o resto.
- Antes de adicionar: total (sem o que está em busca ou compra), uso nos outros kits, sobra, necessidade e falta. Falta nunca impede.
- Peça que já está no kit: avisa, não soma. A pessoa escolhe aumentar ou deixar.
- Sugestões: acessórios cujo nome cita o equipamento. Copiar de outro kit: as peças próprias do outro vêm desmarcadas.
- Peça nova entra em Equipamentos na hora; se o nome já existe, usa a existente.
- Nome fora do cadastro, peça repetida ou o próprio equipamento precisam ser corrigidos antes de salvar.
- Fechar sem salvar guarda a montagem. Se o kit mudou em outro aparelho, mostra a diferença e pede para salvar de novo.
- Equipamentos → Acessórios → "Equipamentos sem kit", com "Não usa acessórios" (`equipamentos.extra.sk`).
- Só Estoque e Gestão mudam (na tela; a regra do banco para `kit_itens` é mais larga).

## RMs que já usam o kit
A conferência guarda as marcas pela posição da peça. Ao salvar (`domain/kits.js`, `fixaKits`):
- já saiu ou encerrou: o item fica com cópia do jogo que saiu (`equipamentos.extra.kv`, porque o banco não deixa o Estoque gravar em RMs);
- antes da saída, com peça conferida: posições ficam, peça nova entra no fim, peça tirada continua naquela RM;
- antes da saída, sem nada conferido: segue o kit novo.

`kitOf(nome, item)` devolve o jogo da RM quando ele existe.

Sem SQL.
