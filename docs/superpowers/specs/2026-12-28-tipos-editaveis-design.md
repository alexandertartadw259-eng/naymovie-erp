# Tipos de equipamento editáveis — design curto (2026-12-28)

**Pedido do dono:** poder adicionar e excluir os tipos pré-definidos de equipamento (hoje 13 fixos no código, `app/src/domain/tipos.js` TIPOS_EQ), em dois lugares: aba **Tipos** (conferência) e **Modelos → equipamento → Editar cadastro** (campo Tipo). Motivo (leitura nossa): a lista fixa não cobre/separa como a equipe usa.

## Decisões do dono
- Mesma lista nos dois lugares; mudança vale para todos e aparece no filtro, na Pesquisa avançada, no seletor da conferência e no cadastro.
- **Excluir tipo com equipamentos: não deixa** — avisa "N equipamentos ainda são X, troque o tipo deles antes".
- Proposta aceita: só Gestão, Diretoria e admin adicionam/excluem; quem só edita cadastro (Estoque) escolhe da lista.

## Decisões nossas (aceitas na proposta)
- **Acessório** não pode ser excluído (kits, faltas e estoque de acessórios dependem dele).
- Tipo novo não tem reconhecimento pelo nome: é escolhido à mão.
- Campo Tipo do cadastro (novo e editar) vira lista de escolha + "+ Novo tipo…" + link "Gerenciar tipos" (estes dois só para Gestão/Diretoria/admin). Tipo antigo fora da lista continua aparecendo no equipamento até alguém trocar.
- Janela "Gerenciar tipos": lista com contagem de equipamentos, Excluir (bloqueado se contagem > 0 ou Acessório), campo Novo tipo + Adicionar. Nome repetido (sem acento/caixa) é recusado.
- Histórico: "Tipo criado: X" / "Tipo excluído: X".

## Abordagens
1. **Tabela própria `tipos_equipamento`** (migração 0019; 0018 é dos acessos) com RLS: todos leem, Gestão/Diretoria/admin criam e apagam; gatilho no banco recusa apagar Acessório ou tipo em uso. Sementes = 13 atuais. **Escolhida**: permissão certa no banco e conferência de uso no servidor.
2. Coluna jsonb em `empresa`: rejeitada — só admin altera `empresa`, e a lista inteira seria regravada por qualquer edição (corrida entre duas pessoas).
3. Guardar só no navegador: rejeitada — não valeria para todos.

## Sem o SQL rodado
O app usa a lista embutida de hoje (sem quebrar) e esconde Adicionar/Excluir.
