# Vendas simultâneas — plano

> Executado inline (superpowers:executing-plans), TDD em cada tarefa, branch etapa-5.

**Spec:** docs/superpowers/specs/2026-12-03-vendas-simultaneas-design.md

## Restrições globais
- Nada de dado de teste no Supabase de produção; SQL testado no PGlite, store no cliente falso.
- Só URL + chave publicável no navegador. O dono cola o SQL no editor.
- app.js: padrão `const _x=x;x=function(){...}`; depois de novos nomes globais, `node scripts/legacy-names.mjs`.
- Textos em português simples.

## Foco de revisão
1. Edição de reserva antiga já estourada (status RESERVADO→ALUGADO pelo syncRes) não pode ser recusada.
2. Depois de uma recusa, salvar de novo precisa realmente enviar (recusados limpos pela releitura).
3. Mesma pessoa em duas abas não gera alerta.
4. Presença sem rede/sem permissão não quebra o app (só não mostra ninguém).
5. Alerta fechado não volta para a mesma pessoa+item até mudar.

### Tarefa 1: banco — trava de estoque e política da presença
- Create `supabase/migrations/0008_vendas_simultaneas.sql`; Test `tests/sql/trava-estoque.test.js`.
- Testes: recusa quando passa do estoque (mensagem `estoque: Só há 1 de Refletor X no período`, detail/hint);
  aceita até o limite; PRÉ-RESERVA não trava; manutenção aberta e indisponível descontam; status
  RESERVADO→ALUGADO sem aumento numa reserva já estourada passa; período que não cruza passa;
  política `presenca_*` criada quando existe `realtime.messages`; rodar 2× sem erro.

### Tarefa 2: store — recusa `estoque`
- Modify `app/src/store/index.js`: `classificar` reconhece `estoque:` (antes de conflito) → Recusa
  com `texto`, `eq` (details), `livre` (+hint); `ciclo` avisa o texto e devolve as recusas;
  `descarregar()` devolve as recusas do envio que disparou.
- Fake: `rpc aplicar_reservas` respeita `fake.falhar({tabela:'rpc:aplicar_reservas'})`.
- Testes em `tests/unit/store-sync.test.js`.

### Tarefa 3: presença
- Create `app/src/store/presenca.js`: `cruzar(meus, outros, livre)`, `criarPresenca({transporte, eu})`,
  `transporteLocal(nome, opts)`, `transporteSupabase(client, topico)`.
- Testes `tests/unit/presenca.test.js` (fakes de BroadcastChannel/canal e relógio).

### Tarefa 4: formulário da reserva com trava
- app.js: `RN.trav`, `rlvTxt(j)`/`resLiv()`, salvar recusado com item travado, conferência local marca
  travado, DB4: só fecha após confirmação, recusa `estoque` relê e reabre com a trava; `aplicar4`
  permitido com o formulário aberto (atualiza os livres).
- E2E `tests/e2e/trava-estoque.spec.js`.

### Tarefa 5: online + alertas
- main.js cria `st.presenca`; app.js: foco (formulário/Disponibilidade/orçamento), barra "Online",
  alerta `#presAl`, marca na linha do formulário; entra no start, sai no logout.
- E2E `tests/e2e/presenca.spec.js` com duas páginas no mesmo contexto.

### Tarefa 6: guia do dono
- `docs/vendas-simultaneas.md`: rodar 0008, testar com Chrome + Edge, o que esperar.
