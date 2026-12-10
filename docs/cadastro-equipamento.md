# Cadastro de equipamento: como ligar e validar

Faça um passo de cada vez. Nenhuma chave secreta é usada aqui.

**O que mudou:** quem é da **Gestão** ou do **Estoque** agora pode criar um equipamento novo, editar o cadastro (nome, patrimônio, tipo e quantidade) e ligar ou desligar a **ficha técnica** de cada equipamento. Quando o nome muda, o nome novo vale em todo o sistema: reservas, RMs, BOs, kits e histórico.

## 1. Rodar o comando novo no banco
1. No VS Code, abra `supabase/migrations/0013_renomear.sql`, selecione tudo (Ctrl+A) e copie (Ctrl+C).
2. Abra https://supabase.com/dashboard/project/hqgidrhsddvkaqpkffgs/sql/new, cole e clique em **Run**.
3. Deve aparecer "Success. No rows returned". Pode rodar de novo sem problema.

## 2. Conferir que o comando entrou
1. No mesmo editor, apague o que está lá, cole a linha abaixo e clique em **Run**:

```sql
select proname from pg_proc where proname = 'renomear_equipamento';
```

2. Deve aparecer **1 linha** com `renomear_equipamento`. Se vier vazio, o passo 1 não foi feito: volte e rode de novo.

## 3. Preparar o aparelho
- Abra https://alexandertartadw259-eng.github.io/naymovie-erp/ e entre com o seu usuário (admin) ou um usuário da **Gestão** ou do **Estoque**.
- Aperte **F5** (no celular, puxe a tela para baixo) para carregar a versão nova.

## 4. Criar um equipamento
1. Abra **Equipamentos**. No topo da tela está o botão **Novo equipamento**.
2. Clique nele e preencha: Nome "TESTE EQUIPAMENTO 1", Patrimônio "T-001", Tipo "Focal", Quantidade 2.
3. Repare que a caixa **Tem ficha técnica** já veio marcada, porque o tipo "Focal" costuma ter ficha. Deixe marcada e clique em **Criar**.
4. Aparece "Equipamento criado" e a ficha do equipamento abre.
5. Tente criar de novo com o nome "teste equipamento 1" (letras minúsculas) ou com espaço sobrando. Deve aparecer "Já existe um equipamento chamado TESTE EQUIPAMENTO 1".

## 5. Trocar o nome
1. Na ficha do equipamento criado, clique em **Editar cadastro**.
2. Troque o nome para "TESTE EQUIPAMENTO 2" e clique em **Salvar**.
3. Aparece "Renomeando…" e depois "Nome alterado". A ficha abre com o nome novo.
4. Se o equipamento já estivesse numa reserva, a reserva também mostra o nome novo. O histórico do equipamento continua com tudo o que já tinha.
5. Aperte **F5**. O nome novo continua.
6. Em **Editar cadastro**, troque também patrimônio, tipo ou quantidade e salve. Aparece "Cadastro salvo".

## 6. Ligar e desligar a ficha técnica
1. Na ficha do equipamento, clique em **Ficha técnica: ligada**. O botão passa para **Ficha técnica: desligada** e os campos da ficha somem.
2. Clique de novo. Volta para **ligada** e os campos reaparecem com o que já estava preenchido. Desligar **não apaga** nada.
3. Aperte **F5**. O botão continua como você deixou.

## 7. Quem não é da Gestão ou do Estoque não mexe
1. Entre num navegador com um usuário de outro setor (por exemplo, Locação).
2. Abra **Equipamentos**: não aparece **Novo equipamento**, e na ficha não aparecem **Editar cadastro** nem **Ficha técnica: ligada/desligada**.

> O banco também recusa, mesmo que alguém tente trocar o nome por fora do sistema.

## 8. Limpar os dados de teste
No editor do Supabase (link do passo 1), primeiro **veja** o que existe:

```sql
select nome, tipo, qtd from public.equipamentos where nome ilike 'TESTE EQUIPAMENTO%';
```

Apagar equipamento ainda não existe no sistema. Mande para o Claude o que apareceu, e ele passa o comando de apagar.

## Se algo der errado
- "Já existe um equipamento chamado …": o nome repete outro, mesmo com maiúsculas ou espaços diferentes. Escolha outro nome.
- "Informe a quantidade: um número inteiro, zero ou mais": corrija a quantidade.
- "Este equipamento tem N unidades cadastradas": em item controlado por unidade, a quantidade não pode ficar menor que as unidades que já existem.
- "Renomear só com o banco conectado": o campo Nome fica travado quando o sistema está sem a nuvem. Conecte e tente de novo.
- "Não foi possível renomear agora. Confira a conexão e tente de novo.": a internet caiu. Nada foi trocado pela metade; tente de novo.
- Os botões não aparecem: o seu setor não é Gestão nem Estoque.
