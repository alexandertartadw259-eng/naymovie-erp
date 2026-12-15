# Conflitos em Equipamentos — desenho curto (2026-12-15)

## Por quê
O dono trocou RMs para DEVOLVIDO e o equipamento parecia "continuar na rua". A análise da planilha (base da produção)
mostrou que os dados herdados têm conflitos que o sistema não aponta: reserva acima do estoque, ALUGADO com devolução
vencida (o sistema já conta como livre), RESERVADO com saída passada, nomes fora do cadastro. A Gestão precisa ver
tudo isso num lugar só, organizado, para corrigir pelo Editar reserva.

## Metas / não-metas
- Meta: aba **Conflitos** dentro de Equipamentos, calculada na hora com os dados atuais, agrupada por gravidade.
- Meta: ponto vermelho no modelo com conflito crítico ou de atenção, na lista de Equipamentos.
- Não-meta (fase 2): botões de correção rápida. Aqui só mostra; tocar abre a reserva ou a ficha.
- Anti-meta: deixar a tela de Equipamentos lenta (731 modelos × ~1100 reservas).

## Abordagens
1. **Cálculo no aparelho, função pura em `domain/conflitos.js`** (escolhida): usa RESA(), S.ex, manutenção e
   indisponíveis já carregados; testável em vitest como livre-ate; nada de migração.
2. View/SQL no banco: exigiria migração e outra fonte de verdade diferente do `use()` que o app usa — divergiria.
3. Relatório estático gerado por script: não acompanha as correções do dia.

## Regras (só reservas que não estão CANCELADO/DEVOLVIDO; "hoje" = td())
| Tipo | Nível | Regra |
|---|---|---|
| Reservado acima do estoque | Crítico | Para o modelo (origem própria), em hoje ou em cada data de início de reserva futura até +120 dias, `use(n,dia,dia).free < 0`. Mostra o pior dia, o excesso e as RMs. Cadastro com 0 unidades entra aqui. |
| Devolução vencida | Crítico | Reserva ALUGADO com devolução < hoje (sem expedição ativa) ou expedição EM_CAMPO/CONFERINDO_RETORNO com retorno previsto < hoje. Uma linha por RM. Texto: o sistema já conta como livre. |
| Saída não registrada | Atenção | Reserva RESERVADO com carregamento < hoje e sem expedição que já saiu. Uma linha por RM. |
| Fora do cadastro | Atenção | Linha própria cujo equipamento não existe no cadastro (não desconta estoque). |
| Período suspeito | Aviso | Data vazia, devolução antes do carregamento, ou mais de 120 dias. Uma linha por RM. |
| Pré-reserva estoura | Aviso | No início da pré-reserva, hoje cabe, mas com as pré-reservas o livre fica < 0. |
| Linha duplicada | Aviso | Mesma RM/job/datas e mesmo equipamento duas vezes. |

## Tela
- Equipamentos ganha abas **Modelos** | **Conflitos (N)** (N = críticos + atenção).
- Conflitos: filtros Todos / Críticos / Atenção / Avisos; seções por tipo com contagem; cada linha mostra
  equipamento ou RM, job, datas e o motivo em uma frase; tocar abre a reserva (RM) ou a ficha (modelo).
- Sem conflitos: "Nenhum conflito encontrado."
- Lista de modelos: chip vermelho "!" ao lado da disponibilidade quando o modelo tem conflito crítico/atenção;
  a ficha do equipamento mostra uma linha "Conflito: …".
- Quem vê: todos que já veem Equipamentos (só leitura).

## Decisões do construtor
- Desempenho: sobre-reserva só testa os dias em que algo começa (o máximo de ocupação está em hoje ou num início).
- Agrupar por RM nos tipos de reserva para a lista não repetir 15 linhas da mesma RM.

## Revisão aprovada (2026-12-15, mesmo dia): resolver com um clique, por equipamento e busca
O dono pediu ver cada equipamento em conflito, resolver com um clique e busca inteligente. Aprovado:
- Alternância **Por tipo | Por equipamento** (por equipamento: cada modelo com todos os conflitos dele; conflitos de RM
  entram em cada modelo da RM).
- **Busca inteligente** com o `buscar()` do app (aceita erro de digitação e parte do nome) sobre equipamento, RM e job.
- Botões (só Gestão/admin; os outros setores só veem):
  | Conflito | Botão | Efeito |
  |---|---|---|
  | Devolução vencida | Marcar devolvido | todas as linhas da RM (mesma chave rk) → DEVOLVIDO |
  | Saída não registrada | Marcar alugado | todas as linhas da RM → ALUGADO |
  | Fora do cadastro | Trocar para "<nome>" | troca o equipamento da linha pelo nome mais próximo do cadastro (1º do `buscar`); sem sugestão: Abrir reserva |
  | Linha duplicada | Juntar | apaga a linha repetida (fica uma) |
  | Acima do estoque / Período / Pré-reserva | Abrir reserva | abre a reserva (decisão do dono) |
- Depois de cada clique: aviso com **Desfazer** por 10 segundos (volta S.res/S.rx ao que eram e salva).
- Linhas que ainda estão só na planilha local (modo sem nuvem) são copiadas para S.res com a chave em S.rx, como o Editar já faz.
