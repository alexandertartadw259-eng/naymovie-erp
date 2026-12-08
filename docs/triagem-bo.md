# Triagem de BO com frentes de trabalho: como ligar e validar

Faça um passo de cada vez. Nenhuma chave secreta é usada aqui.

**O que mudou:** um BO novo não vai mais direto para a Manutenção. Ele fica **Em triagem** até a Gestão decidir, e o equipamento continua bloqueado. A Gestão vê a análise da RM, escreve um parecer e cria **frentes** (Manutenção, Compras, Reposição de peças, Análise com fornecedor, Garantia, Cobrar do cliente ou Outra), cada uma com um setor responsável. O BO só fecha quando todas as frentes terminam.

## 1. Rodar o comando novo no banco
1. No VS Code, abra `supabase/migrations/0010_triagem_bo.sql`, selecione tudo (Ctrl+A) e copie (Ctrl+C).
2. Abra https://supabase.com/dashboard/project/hqgidrhsddvkaqpkffgs/sql/new, cole e clique em **Run**.
3. Deve aparecer "Success. No rows returned". Pode rodar de novo sem problema.

## 2. Preparar dois navegadores
- **Chrome:** http://localhost:5173 com o seu usuário (admin, conta como Gestão).
- **Edge:** http://localhost:5173 com um usuário do setor **Manutenção**. Depois, no passo 6, troque para um usuário de **Compras**. Se não houver, crie em Administração → Novo usuário.
- Aperte **F5** nos dois.

## 3. Abrir um BO de teste
1. **Chrome:** Manutenção → aba **Ocorrências** → **Nova ocorrência**. Escolha um equipamento qualquer, RM "9907", descrição "TESTE TRIAGEM". Clique em **Abrir ocorrência**.
2. O BO aparece na aba **Em triagem**.
3. Manutenção → aba **Fila**: **não** apareceu nenhuma entrada nova. Esse é o comportamento novo.
4. No Chat da Gestão chegou o aviso "Novo BO para triagem".
5. Abra **Disponibilidade** para esse equipamento: deve haver **1 a menos** livre.

## 4. Parecer e análise
1. Abra o BO. Toque em **Análise da RM** (como o BO é manual, aparece "Sem RM ligada". Num BO aberto no retorno de uma RM, aqui aparecem itinerário, quem liberou, quem recebeu, conferências e fotos).
2. Escreva no **Parecer da Gestão**: "Teste de triagem" e clique fora da caixa. Aparece "Parecer salvo".

## 5. Frente de Manutenção
1. **Chrome:** no BO, **+ Nova frente** → tipo **Manutenção** (o setor já vem "Manutenção") → **Criar frente**.
2. A frente aparece como **Aberta**, e agora sim a entrada aparece na **Fila** da Manutenção.
3. **Edge (Manutenção):** na Fila, mude essa entrada para **Em reparo**. No Chrome, a frente vira **Em andamento** (F5 se a janela já estava aberta).
4. **Edge:** conclua a manutenção (preencha serviço e quem liberou). A frente vira **Concluída** sozinha e a Gestão recebe "Frente concluída".

## 6. Frente de Garantia (outro setor)
1. **Chrome:** no BO, **+ Nova frente** → tipo **Garantia** (setor "Compras") → observação "pedir garantia ao fornecedor" → **Criar frente**.
2. **Edge:** saia e entre com o usuário de **Compras**. No menu aparece **Minhas frentes**, com a Garantia.
3. Abra a frente, escreva uma anotação e toque em **Em andamento**. Anexe um **PDF** qualquer (até 5 MB) em "Anexos".
4. Compras **não** vê o botão "Cancelar frente" (só a Gestão cancela).
5. **Chrome:** abra essa frente e veja **Redistribuir**: dá para trocar o setor ou a pessoa (não precisa trocar agora). Só a Gestão vê essa opção.

## 7. Liberar e fechar
1. **Chrome:** no BO, toque em **Liberar equipamento**. Aparece "Liberado por …". Na Disponibilidade, o equipamento volta a ter a quantidade normal. O BO continua **Em andamento**.
2. Toque em **Fechar BO**: aparece "Há frentes em aberto" (a Garantia ainda está andando).
3. **Edge (Compras):** toque em **Concluída** na frente de Garantia.
4. **Chrome:** **Fechar BO**. Agora fecha e vai para a aba **Fechadas**.
5. Aperte **F5** nos dois: parecer, frentes, anotações, anexo e situação continuam iguais.

## 8. Limpar os dados de teste
No editor do Supabase (link do passo 1), cole e clique em **Run**:

```sql
select 'bo' as tabela, codigo as ref, status as detalhe from public.bos where descricao = 'TESTE TRIAGEM'
union all select 'frente', f.tipo, f.status from public.bo_frentes f join public.bos b on b.id = f.bo_id where b.descricao = 'TESTE TRIAGEM'
union all select 'manutencao', m.equipamento, m.status from public.manutencoes m join public.bos b on b.id = m.bo_id where b.descricao = 'TESTE TRIAGEM'
union all select 'anexo', a.caminho, a.contexto from public.fotos a where a.contexto = 'bf';
```

Mande para o Claude o que apareceu, e ele passa o comando de apagar (inclui os anexos no armazenamento).

## Se algo der errado
- "Há frentes em aberto": ainda existe frente Aberta, Em andamento ou com **Pedido recusado**. Conclua ou cancele (cancelar é só a Gestão).
- "Informe o motivo": nenhuma frente foi concluída. Escreva por que o BO pode ser fechado.
- "Esta frente é do setor …": só o setor responsável (ou a Gestão) mexe na frente.
- "Esta manutenção pertence a um BO. Cancele a frente no BO.": a manutenção foi criada por uma frente. Cancele a frente primeiro.
- "Arquivo maior que 5 MB": diminua o PDF antes de anexar.
- "Você não tem permissão para alterar isto.": o banco recusou. A tela volta ao que está no banco.
