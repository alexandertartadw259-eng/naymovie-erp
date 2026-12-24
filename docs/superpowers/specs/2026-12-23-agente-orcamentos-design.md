# Agente que confere orçamentos — design (aprovado pelo dono em 2026-12-23)

## Por quê
Hoje a equipe da Locação repassa pedidos de orçamento à Gestão pelo WhatsApp pessoal, e a Gestão devolve orientações e recomendações.
O dono quer que um agente faça a conferência sozinho e que ele aprove antes de qualquer orientação chegar à equipe.
A prévia aprovada está em https://claude.ai/artifact/Q3eKDCs1s17VDSaA9WCqtt (3 telas).

## Metas
- A equipe aperta **Enviar para análise** no orçamento, com um recado opcional. O orçamento fica **Em análise**.
- O agente monta um parecer:
  - **Falta**: com quem está e um substituto do mesmo tipo que esteja livre;
  - **Esquecido**: o que costuma sair junto e não está no pedido;
  - **Atenção**: acessório do kit em falta, item fora do cadastro, pedido de desconto ou preço;
  - **Livre**.
- O agente escreve a **orientação** no jeito da Gestão.
- A Gestão edita o texto e aperta **Aprovar e devolver** (ou **Pedir nova análise**). Uma fila com as análises que esperam fica no topo de Orçamentos, e há um aviso no chat da Gestão.
- A equipe vê a orientação no orçamento, recebe um aviso no chat da Locação e aplica os ajustes sugeridos com um toque.

## Fora do escopo / proibido
- **O agente nunca decide preço nem desconto.** Isso fica sempre como `[SUA DECISÃO]`.
- Nada chega à equipe sem a aprovação da Gestão.
- Não há integração com WhatsApp.
- Não há SQL novo: tudo fica em `orcamentos.dados.an`, pelo adaptador.

## Abordagens consideradas
1. **IA faz tudo** (lê o orçamento e o estoque inteiro e decide). Descartada: é cara, pode errar a conta de disponibilidade e é difícil de testar.
2. **Regras fazem a conferência, a IA só escreve o texto (escolhida).** Os fatos (falta, livre, substitutos, esquecidos) saem do mesmo código da Disponibilidade, que é testável. A IA (Claude Opus 5.5, por uma Edge Function com a chave guardada no servidor) só transforma os fatos em orientação no estilo da Gestão. Sem a chave, ou se a IA falhar, entra um texto-modelo feito pelas regras e o recurso continua funcionando.
3. **Só regras, sem IA.** Descartada: o dono pediu um texto no jeito dele.

## Como (decisões do construtor)
- `app/src/domain/analise.js`, puro, com dependências injetadas:
  - `analisar(pedido, deps)` → `{ resumo, achados[], ajustes[] }`;
  - `textoModelo(res, recado)` → orientação padrão.
- Edge Function `analisar-orcamento`:
  - exige um usuário logado e ativo;
  - recebe os fatos, o recado e exemplos de estilo (as últimas orientações aprovadas e, se houver, o segredo `ORIENTACAO_EXEMPLOS`);
  - devolve `{ texto }`;
  - o segredo `ANTHROPIC_API_KEY` só existe no servidor.
- O estado fica em `o.an`:
  - `st`: `esp` (esperando a Gestão) | `ok` (aprovado);
  - `rec`, `por`, `ts`, `res`, `txt`, `ia` (se o texto veio da IA);
  - `aprov`: `{ por, ts, txt }`;
  - `apl`: ajustes já aplicados.
- Avisos usam o `postSys` dos canais Gestão e Locação.
- Aplicar um ajuste mexe em `o.items`: trocar parte da quantidade por um substituto, ou incluir o item esquecido.
