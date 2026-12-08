# Triagem de BO com frentes de trabalho — design

Data: 2026-12-08 · Branch: etapa-6 (antes da etapa 7) · Migração: `0010_triagem_bo.sql`

## Por que

Hoje, abrir um BO (falta, perda, avaria, pendência ao encerrar a RM) cria na hora uma entrada na Manutenção e avisa a Manutenção no chat (`openBO` em `app/src/legacy/app.js`). O dono quer o contrário: o BO **espera numa área de triagem** até a Gestão analisar o caso completo e decidir o que fazer. A decisão não é só "manda para a Manutenção": pode envolver compra, reposição de peça, fornecedor, garantia, cobrança do cliente — várias coisas ao mesmo tempo, cada uma com um setor responsável. O BO só termina quando tudo isso termina.

Sucesso, para o dono: a Gestão abre um BO e vê tudo o que aconteceu com aquela RM sem procurar; registra um parecer; distribui as frentes; cada setor vê e anda com a sua; ninguém fecha o BO com coisa pendente.

## Objetivos

1. BO novo nasce **em triagem**, sem criar manutenção. O equipamento continua bloqueado como hoje.
2. **Análise da RM** montada automaticamente dentro do BO.
3. **Parecer da Gestão** (texto livre, editável, com histórico).
4. **Frentes**: tarefas ligadas ao BO, com tipo, setor responsável, pessoa (opcional), situação, notas e anexos.
5. BO **só fecha** com todas as frentes concluídas (ou canceladas); só a Gestão fecha.
6. Cada setor vê as frentes dele, mesmo sem acesso à aba Manutenção.

## Fora do escopo (não-objetivos)

- Cálculo financeiro da cobrança (só registra valor e situação; nada de nota fiscal ou boleto).
- Prazos/SLA por frente e alertas de atraso (pode vir depois).
- Mudar o fluxo de conferência da expedição: os pontos que abrem BO continuam os mesmos (retorno com avaria/falta, encerrar RM com pendências, "Nova ocorrência" manual).

## Anti-objetivos (seria falha mesmo funcionando)

- Um BO fechado com frente ainda aberta.
- Dois setores mexendo em frentes do mesmo BO e um deles levando "Alguém alterou isto ao mesmo tempo".
- Um setor conseguir mudar frente de outro setor só porque a tela deixou (a regra tem que estar no banco).
- O equipamento ficar liberado para locação enquanto o BO está aberto.

## Abordagens consideradas

- **A — tabela própria `bo_frentes` (escolhida pelo dono).** Uma linha por frente, regras de acesso e gatilhos no banco. Setores trabalham em paralelo sem conflito; o banco garante quem pode mexer e conclui sozinho as frentes ligadas a manutenção/compra. Custo: migração maior.
- **B — frentes como lista dentro do BO (jsonb).** Mais rápido, mas o BO vira uma peça só (conflito entre setores) e a permissão por setor fica só na tela. Descartada.

## O que o dono decidiu

- Cada frente é uma **tarefa com responsável**; o BO **só fecha quando todas terminarem**.
- Tipos de frente: **Manutenção, Compras, Reposição de peças, Análise com fornecedor, Garantia, Cobrar do cliente, Outra** (texto livre).
- A análise inclui itinerário da RM, quem liberou, quem recebeu e os dados importantes.
- A triagem mora na sub-aba **Ocorrências** da Manutenção (já existe: Fila / Ocorrências / Indisponíveis).

## Propostas aceitas pelo dono (apresentadas e confirmadas)

- Só **Gestão/admin** (`sou_gestao()`) cria, cancela e redistribui frentes, edita o parecer e fecha o BO.
- Responsável = **setor** + pessoa opcional (perfil daquele setor). O setor recebe aviso no chat.
- Situação da frente: **Aberta → Em andamento → Concluída** (+ **Cancelada**, só Gestão). O setor responsável (ou a Gestão) muda a situação e escreve notas; tudo no histórico com data e nome.
- Frente **Manutenção** cria a entrada na Manutenção e conclui sozinha quando ela vira "Concluído".
- Frente **Compras** cria o pedido de compra e conclui sozinha quando ele chega em "Recebido".
- As demais concluem à mão.
- BO pode fechar **sem frentes** (ex.: item apareceu), com **motivo obrigatório**.
- **Cobrar do cliente**: setor padrão Financeiro, campo opcional de valor.
- Atalho **"Minhas frentes"** para todos os setores.
- **Liberar equipamento** (opção 1, escolhida pelo dono): a Gestão pode devolver o equipamento à locação com o BO ainda aberto (ex.: consertado, mas cobrança ou garantia pendentes). O BO continua até as frentes terminarem. Registra quem liberou e quando.

## Desenho

### Banco (`supabase/migrations/0010_triagem_bo.sql`)

**`bos`** (alterações)
- `status`: passa a aceitar só `'Aberto'` e `'Fechado'`. Os antigos (`Em manutenção`, `Reparado`, `Conferido`) são convertidos para `Aberto` antes de trocar o CHECK (hoje não há BOs no banco, mas a migração deve ser segura se houver).
- novas colunas: `parecer text`, `motivo_fechamento text`, `fechado_em timestamptz`, `fechado_por uuid`, `liberado_em timestamptz`, `liberado_por uuid`.
- Na tela: "Em triagem" = aberto sem frente ativa; "Em andamento" = aberto com ≥1 frente ativa (situação efetiva fora de Concluída/Cancelada). Não guardado (evita o gatilho da frente mexer na versão do BO).
- Gatilho `tg_bo_regras` (before update):
  - mudar `parecer`, `motivo_fechamento` ou `status` → exige `sou_gestao()` (exceto `auth.uid() is null`, servidor);
  - `status` → `'Fechado'` exige: nenhuma frente com situação efetiva (`frente_status`) fora de `Concluída`/`Cancelada`; se nenhuma está `Concluída`, `motivo_fechamento` não vazio; preenche `fechado_em/fechado_por`;
  - reabrir (`Fechado` → `Aberto`) só Gestão; limpa `fechado_*`.
  - `liberado_em` só muda por Gestão; o gatilho preenche `liberado_por`. Fechar o BO sem liberação prévia preenche `liberado_em` também (fechar = liberar, como hoje).

**Estoque (bloqueio enquanto o BO está aberto)** — hoje o bloqueio vem da entrada automática em `manutencoes`; sem ela, o BO em triagem precisa bloquear sozinho:
- Regra: indisponível = manutenções não concluídas **sem** `bo_id` + manutenções não concluídas **com** `bo_id` cujo BO já foi liberado ou fechado (raro; segurança) + **BOs abertos, não liberados e não lembrete** (`qtd`) + unidades em quarentena + indisponíveis. Manutenção ligada a BO aberto não liberado não conta de novo (o BO já conta).
- Aplicar a mesma regra em dois lugares: `app/src/domain/stock.js` (cálculo `man`) e a função `aplicar_reservas` (recriada em 0010 a partir da versão de 0008, trocando só a soma de manutenções).
- Unidade serializada: continua `estado 'bo'` enquanto o BO está aberto e não liberado; liberar ou fechar → `'ok'` + evento na unidade + aviso "Liberado: <equipamento>" para Locação.
- BO lembrete (`lembrete = true`, acessório faltando) não bloqueia, como hoje.
  - Outros campos (descrição, patrimônio, peças devolvidas) continuam editáveis por qualquer ativo, como hoje.

**`bo_frentes`** (nova)
```
id uuid pk default gen_random_uuid()
bo_id uuid not null references bos(id) on delete cascade
tipo text not null check (tipo in ('Manutenção','Compras','Reposição de peças','Análise com fornecedor','Garantia','Cobrar do cliente','Outra'))
titulo text            -- obrigatório quando tipo = 'Outra'; resumo curto nos demais
setor text not null    -- mesmos valores do CHECK de perfis.setor
pessoa uuid references perfis(id) on delete set null
status text not null default 'Aberta' check (status in ('Aberta','Em andamento','Concluída','Cancelada'))
valor numeric(12,2)    -- só para 'Cobrar do cliente'
manutencao_id uuid references manutencoes(id) on delete set null
pedido_id uuid references pedidos_compra(id) on delete set null
criado_em, criado_por, atualizado_em   -- carimbo padrão (tg_carimbo / tg_atualizado_em)
```
- Versionada (entra em `VERSIONADAS` do store), uma linha por frente → setores diferentes não conflitam.
- RLS: ler = `ativo()`; inserir/apagar = `sou_gestao()`; alterar = `sou_gestao() or setor = meu_setor()`.
- Gatilho `tg_frente_regras` (before insert/update):
  - quem não é Gestão só pode mudar `status` (não para `Cancelada`) — tipo, setor, pessoa, valor, vínculos ficam travados;
  - `pessoa`, se informada, tem que ser perfil ativo do `setor`;
  - não altera frente de BO `Fechado`;
  - `titulo` obrigatório para `Outra`.
- Notas e mudanças de situação: tabela `eventos` (`tipo='bo_frente'`, `ref_id = frente.id`, `autor_nome`, `texto`), como o resto do histórico. Parecer: evento `tipo='bo'` com o texto novo.

**Criação pelo caminho normal de gravação (revisado no plano; substitui a RPC):** a Gestão cria a frente no aparelho; a frente de Manutenção cria junto a entrada em `S.mt` (com `bo_id`), a de Compras cria o pedido em `S.po`. O store envia `manutencoes` e `pedidos_compra` antes de `bo_frentes` (chave estrangeira). Funciona sem internet, como o resto. O gatilho `tg_frente_regras` confere que `manutencao_id`/`pedido_id` apontam para linhas do mesmo equipamento (e, na manutenção, `bo_id` = o BO da frente). Avisos de chat saem do app (`postSys`), como todos os outros.

**Situação efetiva (revisado no plano; substitui os gatilhos de conclusão):** frente ligada não guarda a situação; ela é lida do vínculo, no app e no banco, pela mesma regra:
- `status = 'Cancelada'` → Cancelada;
- com `manutencao_id`: `Entrada` → Aberta; `Em reparo`/`Aguardando peça` → Em andamento; `Concluído` → Concluída;
- com `pedido_id`: `Solicitado` → Aberta; `Recebido` → Concluída; `Recusado` → **Pedido recusado** (conta como ativa: a Gestão cancela a frente ou abre outra); demais etapas → Em andamento;
- sem vínculo: a coluna `status`.
Função SQL `frente_status(f bo_frentes) returns text` (usada por `tg_bo_regras`) e função JS `statusFrente(f, S)` (domínio). Assim não há gatilho mexendo na versão da frente enquanto alguém a edita (sem "Alguém alterou isto ao mesmo tempo"). Ao concluir uma manutenção ou receber um pedido ligado a frente, o app avisa a Gestão.

**Storage**: bucket `fotos` passa a aceitar `application/pdf` e limite de 5 MB (documentos: NF, laudo, orçamento de fornecedor). `fotos.contexto` ganha `'bf'` (anexo de frente; `ref_id` = id da frente). Anexo do BO em si continua `contexto 'bo'`.

**Realtime**: `bo_frentes` entra na publicação, como as tabelas da etapa 6.

### App

**`openBO` / `remBO`** (`app/src/legacy/app.js`): deixam de criar `S.mt`; o aviso vai para **Gestão** ("Novo BO para triagem: …"). Locação continua recebendo "Equipamento bloqueado" (só `openBO`; `remBO`, de acessório, não bloqueia — mantém).

**Acoplamento antigo a remover**: `boSet` (cadeia Aberto→Em manutenção→Reparado→Conferido→Fechado e `BS`), o pedaço de `mtSet`/linha ~697 que muda o BO quando a manutenção muda, a trava "Esta manutenção pertence a uma ocorrência" em `mtCanc` (passa a valer para manutenção com frente ativa), e as marcações de resolução Restaurado/Passou por manutenção/Recuperado (`boRes`) — substituídas pelas frentes. `boTxt`/`boPdf` passam a listar parecer e frentes.

**Diálogo do BO** (`boDlg`), de cima para baixo:
1. Cabeçalho: equipamento, código, RM, série/patrimônio, chip "Em triagem"/"Em andamento"/"Fechado".
2. **Análise da RM** (recolhida por padrão), montada de `S.ex` pela `exid` do BO (ou pela RM):
   - itinerário (`x.it`), cliente, datas previstas;
   - **quem liberou**: `ret_by`/`ret_doc` (retirou) e quem confirmou a conferência de saída daquele item (linha `s`, `por`/`em`);
   - **quem recebeu**: retornos (`trouxe`, `recebeu`, data, antes do prazo) e a linha `r` do item;
   - linhas de conferência p/s/r do item (status, motivo, qtd, obs);
   - fotos de saída e retorno do item;
   - `resumoAnalises` da RM (mesmo texto do PDF).
   - Sem RM/expedição (BO manual): mostra "Sem RM ligada".
3. Descrição, patrimônio, fotos e anexos do BO, peças devolvidas (como hoje).
4. **Parecer da Gestão**: texto; Gestão edita, demais leem.
5. **Frentes**: lista (tipo · setor/pessoa · situação · última nota). Tocar abre a frente: notas, anexos (`'bf'`), botões de situação para quem pode; link "Abrir manutenção"/"Abrir pedido" quando ligada. Gestão vê "+ Nova frente" (tipo, setor — padrão por tipo —, pessoa, título/observação; Compras pede peça/qtd/urgência; Cobrar pede valor).
6. Histórico (BO + frentes, mais novo primeiro).
7. Ações: "Liberar equipamento" (Gestão; some depois de liberado e mostra "Liberado por X em data"), "Fechar BO" (Gestão; desabilitado com frente ativa; pede motivo se não houver frente concluída), PDF, copiar resumo.

Setor padrão por tipo (chamada do Claude): Manutenção→Manutenção, Compras→Compras, Reposição de peças→Estoque, Análise com fornecedor→Compras, Garantia→Compras, Cobrar do cliente→Financeiro, Outra→Gestão. A Gestão pode trocar.

**Lista de Ocorrências**: abas **Em triagem / Em andamento / Fechadas**; cada linha mostra nº de frentes ativas.

**Minhas frentes**: nova entrada de navegação `fr` visível a todo perfil ativo (não depende de `abas`), listando frentes ativas do meu setor (Gestão: todas, filtrável por setor), agrupadas por situação. Tocar abre o diálogo do BO na frente. Aviso de chat traz o mesmo atalho.

**Painel**: KPI "Ocorrências abertas" passa a mostrar também "em triagem".

**Store**: `adaptadores-exp.js` converte `bo_frentes` ⇄ `b.fr = [{_id, tipo, titulo, setor, pessoa, st, valor, mt, po, hist}]`; criação e mudanças pelo diff normal (`bo_frentes` enviada depois de `manutencoes` e `pedidos_compra`). Recusa do banco usa as mensagens já existentes (permissão/conflito).

**Ajuda (`hp`)**: atualizar a entrada "Ocorrências (BO digital)".

## Testes

- SQL (padrão das etapas anteriores): RLS e gatilhos — setor alheio não altera; não-Gestão não cria/cancela/fecha; fechar com frente ativa recusa; fechar sem frente exige motivo; conclusão automática por manutenção/compra; recusa reabre frente; pessoa de outro setor recusada.
- SQL: `aplicar_reservas` recusa reserva quando BO aberto não liberado consome o estoque; aceita depois de liberar; sem dupla contagem com manutenção da frente.
- Vitest: adaptador ida/volta; montagem da análise da RM; regra "Em triagem/Em andamento"; `stock.js` com BO aberto/liberado/lembrete e manutenção ligada.
- E2E: BO aberto no retorno não cria manutenção; Gestão cria frente Manutenção → aparece na Fila → concluir na Manutenção conclui a frente; Compras vê em "Minhas frentes"; fechar BO.

## Validação com o dono

Guia `docs/triagem-bo.md` (rodar 0010; BO de teste; frentes em dois navegadores com setores diferentes; fechar; limpar).

## Chamadas do Claude (conferir)

- Setor padrão por tipo de frente (acima).
- Pedido recusado → frente fica "Pedido recusado" (ativa) até a Gestão cancelar ou abrir outra.
- Anexos aceitam PDF até 5 MB.
- Criar frente funciona sem internet (caminho normal de gravação).
- Fechar BO também libera o equipamento.

## Deixado para quem constrói

Nomes internos, layout fino seguindo o estilo atual, texto exato dos avisos, ordem de commits.
