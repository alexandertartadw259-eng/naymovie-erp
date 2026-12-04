# Vendas simultâneas: quem está online, alerta de mesmo item e trava de estoque

Faça um passo de cada vez. Nenhuma chave secreta é usada aqui.

## O que muda
- **Online:** no topo aparece "● Online: Você, Bia…", só com as pessoas de Locação, Comercial e Gestão.
  No celular aparece só o número; toque e segure para ver os nomes.
- **Alerta:** quando outra pessoa online abre o **mesmo equipamento**, aparece um aviso pequeno no
  canto da tela, com a bolinha piscando. Ele vale para o formulário de reserva, a janela do item na
  Disponibilidade e o orçamento aberto.
  - **Laranja:** "Bia também está olhando SKYPANEL · 2 un · 10/12–12/12".
  - **Vermelho:** as duas juntas pedem mais do que há livre. Quem salvar primeiro como RESERVADO garante.
  - O aviso não bloqueia nada. Dá para fechar no ✕.
- **Trava:** quem salvar primeiro como **RESERVADO** fica com o equipamento. Se a outra pessoa
  tentar salvar e não houver mais estoque:
  - o formulário dela continua aberto;
  - o item aparece **🔒 Travado — só há N livre(s)**;
  - ela só consegue salvar quando diminuir a quantidade, tirar o item ou mudar o status para PRÉ-RESERVA.
  - Quem garante isso é o próprio banco: duas pessoas salvando no mesmo segundo nunca passam juntas.
- PRÉ-RESERVA continua sem descontar do estoque.

## 1. Rodar o comando novo no banco
> Se você ainda não rodou o da etapa 5 (`0007_chat_compras.sql`), rode ele primeiro, do mesmo jeito.

1. No VS Code, abra `supabase/migrations/0008_vendas_simultaneas.sql`.
2. Selecione tudo (Ctrl+A) e copie (Ctrl+C).
3. Abra https://supabase.com/dashboard/project/hqgidrhsddvkaqpkffgs/sql/new.
4. Cole e clique em **Run**.
5. Deve aparecer "Success. No rows returned". Pode rodar de novo sem problema.

## 2. Preparar dois navegadores
- **Chrome:** o sistema aberto com o seu usuário.
- **Edge:** http://localhost:5173 com **outro usuário de Locação ou Comercial**. Se não houver, crie em
  Administração → Novo usuário.
- Aperte **F5** nos dois e deixe os dois lado a lado.

## 3. Ver quem está online
No topo dos dois aparece "Online:" com os dois nomes. Se aparecer só "você", aguarde uns segundos e aperte F5.

## 4. Ver o alerta
1. **Chrome:** Reservas → **Nova reserva**. Job "TESTE TRAVA 1", datas de um dia futuro. Escolha um
   equipamento com **pouca quantidade** (de preferência 1 unidade). Não salve ainda.
2. **Edge:** Reservas → **Nova reserva**. Job "TESTE TRAVA 2", **as mesmas datas** e **o mesmo equipamento**.
3. Em poucos segundos, os dois veem o aviso no canto da tela. Ele aparece também embaixo do item, no formulário.

## 5. Ver a trava
1. **Chrome:** clique em **Salvar reserva**. Ela fecha normalmente.
2. **Edge:** clique em **Salvar reserva**. Aparece "Só há 0 de … no período". O formulário continua
   aberto e o item fica **🔒 Travado**.
3. **Edge:** mude o Status para **PRÉ-RESERVA** e salve. Agora fecha.

## 6. Limpar os dados de teste
Em Reservas, cancele as reservas "TESTE TRAVA 1" e "TESTE TRAVA 2". Ou, no editor do Supabase
(link do passo 1), primeiro **veja** o que existe:

```sql
select id, job, status from public.reservas where job like 'TESTE TRAVA%';
```

Mande para o Claude o que apareceu, e ele passa o comando de apagar.

## O que ainda fica só no computador
Expedição, ocorrências (BO), faltas conhecidas, checklists e todas as fotos continuam salvos só no
aparelho até a etapa 6. Por isso o banco ainda não enxerga uma expedição que não veio de uma reserva.
Nesse caso, quem confere é o próprio aparelho, como antes.

## Se algo der errado
- **Não aparece ninguém online:** confira se o passo 1 foi rodado. Depois aperte F5 nos dois navegadores.
- **"Só há N de … no período"** ao salvar: outra pessoa reservou antes. Siga o que o item travado pede.
