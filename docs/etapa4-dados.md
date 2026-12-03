# Etapa 4 — Dados no Supabase: como ligar e validar

Faça um passo de cada vez. Nenhuma chave secreta é usada aqui.

## 1. Rodar o comando novo no banco
1. Abra o SQL Editor: https://supabase.com/dashboard/project/hqgidrhsddvkaqpkffgs/sql/new
2. Cole todo o conteúdo do arquivo `supabase/migrations/0006_dados.sql`.
3. Clique em **Run**. Deve aparecer **Success. No rows returned**.

## 2. Abrir o app
`npm run dev` (o Claude inicia para você) → abra http://localhost:5173 → entre com o seu login (`alexander`).
Na primeira entrada aparece "Carregando dados…" por alguns segundos.

## 3. Validar (use um nome fácil de achar, ex.: job **TESTE ETAPA 4**)
1. **Reserva:** Reservas → nova reserva com job `TESTE ETAPA 4`, datas de amanhã, 1 equipamento → Salvar.
2. **Disponibilidade:** Disponibilidade → o mesmo equipamento nas mesmas datas → a quantidade livre diminuiu 1.
3. **Limite:** edite a reserva e peça mais unidades do que existem → aparece "Só há N de … no período" e nada é salvo.
4. **PDF da RM:** abra a reserva → gerar RM → baixar o PDF → confira os dados da empresa no rodapé.
5. **Outro aparelho:** abra o app numa janela anônima (ou no celular) e entre com outro usuário → a reserva de teste aparece. Mude algo numa janela e veja a outra se atualizar sozinha em poucos segundos.
6. **Recarregar:** aperte F5 → tudo continua lá (agora está no banco, não só no computador).

## 4. Limpar
Exclua a reserva de teste e a RM de teste. Antes de a equipe começar a usar, o banco é recarregado a partir da planilha atualizada que você vai enviar.

## O que ainda fica só no computador
Expedição, ocorrências (BO), compras, chat e checklists continuam salvos só no aparelho até as etapas 5 e 6.

## Se algo der errado
- "Não foi possível carregar os dados" → confira a internet e se o passo 1 foi feito.
- "Falha ao salvar — tentando de novo" no Painel → sem internet; o app tenta de novo sozinho a cada 15 s. Não feche a aba até voltar a "Sincronizado".
- "Alguém alterou isto ao mesmo tempo…" → outra pessoa gravou a mesma coisa antes; os dados na tela já foram atualizados, confira e refaça se preciso.
