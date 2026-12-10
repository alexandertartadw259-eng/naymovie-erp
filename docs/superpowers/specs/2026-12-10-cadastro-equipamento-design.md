# Cadastro de equipamento (etapa 1 de 3) — design curto

Aprovado pelo dono em 2026-12-10 ("pode seguir com a etapa 1").

## Por quê
O catálogo veio só da planilha: ninguém consegue criar equipamento nem corrigir nome, patrimônio, tipo ou quantidade pelo sistema.
Sem isso, o Estoque não consegue acertar as pendências (etapa 2) nem preparar a ligação acessório ↔ equipamento (etapa 3).
Além disso, a ficha técnica aparece em todo item, inclusive acessórios simples, e polui a tela.

## Sequência combinada
1. **Esta etapa:** criar e editar equipamento + botão liga/desliga da ficha técnica.
2. Acerto de estoque: área do Estoque (e da Gestão) com as pendências, como acessório com estoque menor que o kit pede, peça de kit sem equipamento e quantidades.
3. Acessórios andam junto com o principal em reserva, separação e locação, e o principal fica "devendo" o acessório que faltar.

## O que entra
- **Novo equipamento:** botão em Equipamentos com os campos nome, patrimônio, tipo, quantidade e "tem ficha técnica? sim/não".
- **Editar cadastro:** dentro do equipamento, muda nome, patrimônio, tipo e quantidade.
- **Troca de nome em todos os lugares, numa operação só no servidor.** O banco guarda o nome como texto em várias tabelas:
  - `reserva_itens.equipamento`
  - `exp_itens`
  - `exp_linhas`
  - `bos`
  - `faltas_conhecidas`
  - `manutencoes`
  - `indisponiveis`
  - `pedidos_compra`
  - `demanda_perdida`
  - `eventos`
  - `kit_itens.peca`, quando o renomeado é acessório de outro kit
  - as chaves por nome guardadas no app, como modo e ficha

  Ou tudo muda, ou nada muda.
- **Nome repetido** (sem diferenciar maiúsculas nem espaços) é recusado. O gatilho `tg_equip_nome` da 0011 já faz isso no banco.
- **Ficha técnica liga/desliga** por equipamento. Desligada, a ficha não aparece no equipamento.
  - O valor inicial vem ligado para quem já tem ficha (97 itens) e para os tipos Focal, Painel, Tubular, Tapete LED, Fresnel, Maquinas, MOVIMENTO e Geradores.
  - Os outros itens começam desligados.
  - 613 dos 731 itens estão sem tipo, por isso o botão é o que decide.
- **Quem pode:** Gestão, administradores e Estoque, conforme `pode_cadastrar()` da 0011. Os outros setores só veem.

## Fora desta etapa
- Apagar equipamento.
- Acerto de estoque.
- Desconto de acessórios.

## Anti-objetivos
- Renomear e deixar referências com o nome antigo (reserva, BO ou manutenção órfã).
- Outro setor conseguir mudar o cadastro.
- Esconder uma ficha que já tem conteúdo sem que dê para ligá-la de novo.

## Abordagem
Esta é a única abordagem sensata.
- **Criar e editar** usam o caminho normal do app: o store compara e grava a linha, e as políticas RLS e os gatilhos da 0011 protegem.
- **Renomear** é uma função no servidor (RPC, migration nova), porque precisa trocar o texto em muitas tabelas na mesma transação e conferir `pode_cadastrar()`.
- Fazer a troca pelo app, linha por linha, deixaria metade renomeada se a rede caísse.

## Fica para quem constrói
- Onde guardar o liga/desliga da ficha: uma coluna nova em `equipamentos` ou uma chave em `spec`.
- O desenho dos diálogos.
- Os testes: SQL da RPC, unidade e e2e.
