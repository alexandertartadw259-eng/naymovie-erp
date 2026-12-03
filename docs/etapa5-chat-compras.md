# Etapa 5 — Chat e Compras no Supabase: como ligar e validar

Faça um passo de cada vez. Nenhuma chave secreta é usada aqui.

## 1. Rodar o comando novo no banco
1. No VS Code, abra `supabase/migrations/0007_chat_compras.sql`, selecione tudo (Ctrl+A) e copie (Ctrl+C).
2. Abra https://supabase.com/dashboard/project/hqgidrhsddvkaqpkffgs/sql/new, cole e clique em **Run**.
3. Deve aparecer "Success. No rows returned". Pode rodar de novo sem problema.

## 2. Preparar dois navegadores
- **Chrome:** o sistema aberto com o seu usuário (admin, que conversa como **Gestão**).
- **Edge:** http://localhost:5173 com **outro usuário**, de outro setor (por exemplo, Compras). Se não houver, crie em Administração → Novo usuário.
- Aperte **F5** nos dois e deixe-os lado a lado.

## 3. Validar o chat
1. **Edge (Compras):** abra o Chat pelo ícone do topo, escolha a conversa com **Gestão** e mande "teste etapa 5".
2. **Chrome:** em poucos segundos, sem F5, aparece o aviso de mensagem nova e a mensagem chega.
3. **Chrome:** responda. A resposta chega sozinha no Edge.
4. **Gestão intervindo:** no Chrome, vá em Chat → **Conversas**, escolha uma conversa entre dois setores e escreva. Quem está nos setores da conversa recebe.
5. **Recarregar:** aperte F5 nos dois. As mensagens continuam lá.

> Um setor não consegue ler a conversa de outro: isso é garantido pelo próprio banco e conferido pelos testes automáticos.

## 4. Validar compras
1. **Chrome:** Compras → **Novo pedido** → escolha um equipamento, peça "TESTE ETAPA 5", quantidade 1 → **Criar pedido**.
2. **Edge:** em poucos segundos o pedido aparece na lista de Compras, sem F5. O setor Compras também recebe o aviso "Novo pedido" no chat (aba Avisos).
3. **Edge (Compras):** abra o pedido → **Avançar para Em análise**. No Chrome, a etapa muda sozinha.
4. Recarregue (F5). O pedido e o histórico de etapas continuam lá.

> Cada etapa só pode ser avançada pelo setor certo (Compras, Diretoria…). O banco recusa os outros, mesmo que alguém tente por fora do sistema. O alerta de atraso sai no máximo uma vez por dia, mesmo com vários aparelhos abertos. As duas coisas são conferidas pelos testes automáticos.

## 5. Limpar os dados de teste
No editor do Supabase (link do passo 1), primeiro **veja** o que existe:

```sql
select codigo, peca, etapa from public.pedidos_compra;
select count(*) as mensagens from public.mensagens;
```

Como a equipe ainda não usa o sistema, tudo isso é teste. Mande para o Claude o que apareceu, e ele passa o comando de apagar.

## O que ainda fica só no computador
Expedição, ocorrências (BO), faltas conhecidas, checklists e **todas as fotos** (inclusive as fotos de pedidos de compra) continuam salvos só no aparelho até a etapa 6.

## Se algo der errado
- "Falha ao enviar — verifique a internet": a mensagem não foi enviada e o texto voltou para o campo. Confira a internet e envie de novo.
- "Não foi possível carregar o chat": a internet caiu na entrada. Recarregue a página.
- "Você não tem permissão para alterar isto.": a etapa do pedido é de outro setor. A tela volta ao que está no banco.
