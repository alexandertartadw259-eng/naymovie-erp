# Etapa 6 — Expedição, BO, faltas, checklists e fotos no Supabase: como ligar e validar

Faça um passo de cada vez. Nenhuma chave secreta é usada aqui.

## 1. Rodar o comando novo no banco
1. No VS Code, abra `supabase/migrations/0009_expedicao.sql`, selecione tudo (Ctrl+A) e copie (Ctrl+C).
2. Abra https://supabase.com/dashboard/project/hqgidrhsddvkaqpkffgs/sql/new, cole e clique em **Run**.
3. Deve aparecer "Success. No rows returned". Pode rodar de novo sem problema.

## 2. Preparar dois aparelhos
- **Chrome:** http://localhost:5173 com o seu usuário (admin).
- **Edge:** http://localhost:5173 com um usuário do setor **Expedição**. Se não houver, crie em Administração → Novo usuário.
- Aperte **F5** nos dois e deixe-os lado a lado.
- (Opcional, para as fotos) o celular na mesma rede, abrindo o endereço que o Claude informar.

## 3. Criar a RM de teste
1. **Chrome:** Reservas → **Nova reserva**. Job "TESTE ETAPA 6", RM 9906, datas de hoje até amanhã, 2 ou 3 equipamentos (um deles com acessórios, se possível). Salve como **RESERVADO**.
2. **Edge (Expedição):** Expedição → **Nova expedição** → escolha a RM 9906. A expedição abre na **Conferência de separação**.
3. **Chrome:** abra a Expedição. A RM 9906 aparece sozinha, sem F5.

## 4. Conferir ao mesmo tempo nos dois aparelhos
1. Abra a RM 9906 nos dois.
2. **Edge:** confirme (✓) o primeiro item. **Chrome:** ao mesmo tempo, confirme outro item.
3. Em poucos segundos as duas marcações aparecem nos dois aparelhos. **Não** deve aparecer "Alguém alterou isto ao mesmo tempo".
4. Confira todas as linhas e avance para **Conferência de saída** no Edge. No Chrome, a fase muda sozinha.

> Se os dois aparelhos tentarem **avançar a fase** no mesmo instante, um deles recebe "Alguém alterou isto ao mesmo tempo" e a tela volta para a fase certa. Isso é esperado.

## 5. Foto
1. No celular (ou no PC), dentro da RM 9906, toque no 📷 de um item com unidade e tire uma foto de saída.
2. Deve aparecer "Foto salva". No outro aparelho a foto aparece no item, sem F5.

## 6. Saída, retorno parcial e encerramento
1. **Edge:** termine a conferência de saída, informe quem está retirando → a RM fica **Alugado**.
2. Avance para **Conferência de retorno**. Marque um acessório como faltando (quantidade menor) e registre o **retorno parcial**.
3. **Chrome:** em Manutenção / Ocorrências aparece o **BO lembrete** do acessório; em Faltas conhecidas, a peça faltando.
4. **Edge:** registre o retorno final e **encerre** a RM.
5. Aperte **F5** nos dois. Fase, conferências, retornos, histórico da RM, foto e BO continuam iguais.

## 7. Quem não é da Expedição não mexe
1. Entre no Edge com um usuário de **Locação**.
2. Abra a RM 9906: dá para ver tudo, mas os botões de avançar não funcionam ("Só o setor Expedição (ou a Gestão)…").

> O banco também recusa, mesmo que alguém tente gravar por fora do sistema. Isso é conferido pelos testes automáticos.

## 8. Checklist
1. **Chrome:** Checklists → marque 2 itens do Diário.
2. **Edge:** abra Checklists. Os 2 itens aparecem marcados (F5 se a tela já estava aberta).

## 9. Limpar os dados de teste
No editor do Supabase (link do passo 1), primeiro **veja** o que existe:

```sql
select codigo, rm, job, fase from public.expedicoes;
select codigo, equipamento, status from public.bos;
select codigo, peca from public.faltas_conhecidas;
select ref_id, tipo, caminho from public.fotos;
select id from public.checklist_marcas;
select rm, job, status from public.reservas where job = 'TESTE ETAPA 6';
```

Como a equipe ainda não usa o sistema, tudo isso é teste. Mande para o Claude o que apareceu, e ele passa o comando de apagar. As fotos também ficam no armazenamento: https://supabase.com/dashboard/project/hqgidrhsddvkaqpkffgs/storage/buckets/fotos

## Depois desta etapa
Nada mais fica só no computador. A única exceção é o **backup trimestral gerado e ainda não confirmado**: ele fica no aparelho que baixou os arquivos, até alguém concluir o arquivamento ali mesmo.

O registro de arquivamentos só pode ser gravado por um **admin** (regra da etapa 2).

## Se algo der errado
- "Falha ao enviar foto": a foto não foi salva. Confira a internet e tire de novo.
- "Não foi possível carregar as fotos": a internet caiu na entrada. Recarregue a página.
- "Alguém alterou isto ao mesmo tempo. Os dados foram atualizados — confira.": outra pessoa mudou a mesma RM (a fase) ou o mesmo BO antes. Confira e refaça, se preciso.
- "Você não tem permissão para alterar isto.": o seu setor não pode mexer na expedição. A tela volta ao que está no banco.
- "Algumas fotos não baixaram: backup incompleto.": o backup não vale; gere de novo com internet boa antes de concluir o arquivamento.
