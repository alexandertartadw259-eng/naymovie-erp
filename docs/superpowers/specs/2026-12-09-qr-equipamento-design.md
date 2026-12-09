# QR Code do equipamento — veredito na expedição e ficha completa

Data: 2026-12-09 · Branch: etapa-7 · Status: aguardando aprovação do dono

## Por quê

O dono quer que o QR colado no equipamento seja o "raio-x" da peça:

1. **Na separação (expedição):** a equipe aponta a câmera para a peça e o app diz, de forma simples, se ela pode
   sair naquela RM ou não, e por quê. A decisão de liberar fica protegida: a equipe opera "com tranquilidade",
   sem precisar interpretar histórico.
2. **Fora da expedição:** o mesmo QR abre uma ficha organizada, minimalista e de visual limpo, com reservas,
   pré-reservas e orçamentos (passados e futuros), manutenções, ocorrências (BO) e itinerários.
3. **Quem vê o quê:** o dono escolhe quais setores veem cada parte da ficha.

Sucesso = separar uma RM escaneando as peças, sem ninguém liberar por engano uma peça em BO, em manutenção,
aguardando conferência ou presa em outra RM; e qualquer pessoa entender a situação de uma peça em segundos.

## Decisões do dono (conversa de 2026-12-09)

- **Dois tipos de etiqueta.**
  - *QR por unidade:* todos os refletores e os acessórios que o dono designar. É o rastreio "por unidade" que já
    existe na ficha do equipamento (`S.mode[n] = 'u'`); designar um acessório = ligar esse rastreio.
  - *QR coletivo (por modelo):* equipamentos de quantidade (não ligados, de fácil fabricação). Uma etiqueta por
    modelo.
- **Palavra final (opção A):** vermelho **trava** (a peça não entra na RM); só a **Gestão** (setor Gestão ou
  administrador) pode **forçar, escrevendo o motivo**. Amarelo entra com um toque de **"Confirmo"**, que fica
  registrado.
- **Tela do veredito: modelo C, "lista de checagens".** Faixa colorida no topo (verde/amarelo/vermelho) com
  nome, série e RM; embaixo, cada critério com ✓ / ! / ✕ e, no que não passou, uma linha de motivo; botão
  grande no rodapé ("Confirmo, separar" ou "Separar"). No vermelho o botão some; para a Gestão aparece
  "Forçar com motivo".
- **Ficha completa: modelo C, "resumo por assunto".** Topo com o selo da situação agora, o nome e onde está.
  Embaixo, um cartão de uma linha por assunto, com o número à direita e o último acontecimento; tocar abre a
  lista daquele assunto.
- **Quem vê o quê:** quadro "Ficha do QR" em Administração (linhas = partes da ficha, colunas = setores,
  caixinhas). Só administrador altera. Gestão sempre vê tudo. Marcação inicial aprovada:

  | Parte | Locação/Comercial | Expedição | Estoque | Manutenção | Compras | Diretoria | Financeiro |
  |---|---|---|---|---|---|---|---|
  | Situação agora | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
  | Reservas e pré-reservas | ✓ | ✓ | ✓ | | | ✓ | |
  | Orçamentos | ✓ | | | | | ✓ | ✓ |
  | Manutenções | | ✓ | ✓ | ✓ | ✓ | ✓ | |
  | Ocorrências (BO) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | |
  | Itinerários | ✓ | ✓ | ✓ | | | | |
  | Indicadores | ✓ | | ✓ | ✓ | | ✓ | ✓ |

  "Outro" começa sem nada além de "Situação agora". O veredito da expedição aparece sempre para quem está
  separando, independente do quadro (senão a trava não funciona).
- **Combinado e aceito:** o quadro controla **a ficha do QR**, não o sistema inteiro (as outras abas seguem as
  abas liberadas de cada pessoa e a RLS do banco).

## Objetivos, não-objetivos, anti-objetivos

- **Objetivos:** veredito confiável e imediato na separação; ficha limpa; quadro de visibilidade; etiquetas que
  qualquer câmera de celular abre.
- **Não-objetivos:** esconder dados no banco por setor (RLS por parte da ficha); leitor de código de barras;
  relatórios novos fora da ficha.
- **Anti-objetivos (seria fracasso mesmo "funcionando"):** tela poluída, com histórico demais na separação; um
  vermelho que a equipe consegue contornar sem a Gestão; um veredito verde para peça que não pode sair; etiquetas
  já impressas deixando de funcionar.

## Abordagens consideradas

1. **Dentro do app, QR guardando um link — escolhida pelo dono.** A etiqueta guarda um endereço do site com o
   código (ex.: `…/naymovie-erp/#qr/u/NM-0412`). A câmera normal do celular abre o app direto na ficha; o leitor
   da expedição reconhece o mesmo conteúdo. A análise é calculada no aparelho com os dados que o app já carrega
   (rápido, tolera internet fraca).
2. QR guardando só o código (como hoje): mais simples, mas exige abrir o app e tocar em "Escanear"; a câmera
   normal não abre nada.
3. Análise no servidor (o banco monta a ficha filtrada): esconde de verdade, mas é muito mais trabalho, mais lento
   no celular e vai além do combinado.

## Como funciona

### Conteúdo da etiqueta

- Unidade: `<origem do site><caminho>#qr/u/<id da unidade>` (o id da unidade já é o que o QR atual guarda).
- Modelo: `<origem do site><caminho>#qr/e/<id do equipamento>` (uuid de `equipamentos.id`, que nunca muda,
  mesmo se o nome for trocado).
- O leitor aceita também o **formato antigo** (só o id da unidade, ou o número de série): etiquetas já impressas
  continuam valendo.
- Impressão: o diálogo de QR que já existe passa a gerar o link. Para equipamento por quantidade, a ficha do
  equipamento ganha o botão "QR do modelo" (mesmo diálogo de impressão).

### Abrir pela câmera do celular

- O app lê `#qr/...` ao iniciar e quando o endereço muda. Sem login, mostra o login e, ao entrar, abre a ficha.
- Código não encontrado (peça excluída, etiqueta de outro sistema): mensagem clara "Etiqueta não reconhecida".

### Veredito na expedição (modelo C)

Disponível dentro de uma RM em separação (botão "Escanear QR" que já existe, para quem pode expedir).

**Unidade — critérios, em ordem:**

| Critério | ✕ vermelho | ! amarelo |
|---|---|---|
| Ocorrência (BO) | BO aberto e não liberado nesta unidade | BO aberto, mas já liberado pela Gestão |
| Manutenção | manutenção aberta nesta unidade | concluída há 7 dias ou menos ("voltou da manutenção") |
| Conferência | aguardando conferência (quarentena) | — |
| Avaria | — | avaria leve conhecida |
| Outra RM | já está em outra RM em andamento | — |
| Período | o modelo não tem quantidade livre no período desta RM (descontando a própria RM) | — |
| Pertence a esta RM | — | o modelo não está na lista desta RM (vai entrar como item extra) |

Resultado: qualquer ✕ = vermelho; senão qualquer ! = amarelo; senão verde. Os critérios que passaram aparecem
com ✓ (lista curta, uma linha cada).

**Modelo (QR coletivo):** faixa e critérios de quantidade: "Livres no período desta RM: N", "Nesta RM:
separados X de Y", BO/manutenção abertos do modelo (informativo). Campo de quantidade (padrão 1). Vermelho se a
quantidade pedida passa do livre no período.

**Ações:**

- Verde: "Separar".
- Amarelo: "Confirmo, separar" e o registro "separada com atenção: <motivos>".
- Vermelho: sem botão de separar. Gestão/admin vê "Forçar com motivo" (campo obrigatório). O forçar fica no
  histórico da unidade e no histórico geral ("Liberação forçada por <nome>: <motivo>") e manda um aviso no chat
  da Gestão, para ficar visível a todos da Gestão.
- "Separar" de uma unidade: preenche a unidade no item desta RM do mesmo equipamento que ainda está sem unidade;
  se não houver, adiciona um item extra. "Separar" do modelo: soma a quantidade ao item desta RM do mesmo
  equipamento; se não houver, adiciona um item extra.
- **Separar também confere** (decisão do dono): a linha do equipamento nesta RM fica marcada na conferência da fase
  atual (separação) como conferida; se veio de um amarelo, a linha leva a observação "separada com atenção:
  <motivos>".
- **Acessórios um a um** (decisão do dono): se o equipamento tem kit, logo depois de separar abre a lista de
  acessórios daquele item, a mesma da expedição (✓ conferido, ± quantidade, ✕ cancelado com motivo, 💬
  observação, 📷 foto), **sem o botão "Confirmar todos"**: cada acessório é confirmado individualmente. O topo
  mostra "N de M decididos". Fechar com acessórios pendentes é permitido, mas eles continuam pendentes na RM (como
  hoje) e a câmera só volta depois de fechar a lista.
- Sem kit, a câmera volta direto para a próxima peça.

### Ficha completa (modelo C)

Topo: selo da situação agora (mesmas regras do veredito, sem a parte "desta RM"), nome, série/patrimônio e onde
está (no depósito, na RM X, na manutenção, em BO). Cartões, só os liberados para o setor de quem escaneou:

| Cartão | Conteúdo da lista ao tocar |
|---|---|
| Próximas reservas | reservas e pré-reservas futuras do modelo |
| Reservas passadas | RMs em que a peça saiu (unidade) ou reservas passadas do modelo |
| Orçamentos | orçamentos que citam o modelo, futuros e passados |
| Manutenções | manutenções da unidade (ou do modelo), com serviço e quem liberou |
| Ocorrências (BO) | BOs da unidade (ou do modelo), abertos e fechados |
| Itinerários | saídas e retornos das RMs em que a peça esteve: local, datas, quem retirou/devolveu |
| Indicadores | saídas no ano, % do tempo alugado no ano, dias parado em manutenção |

Cada cartão: título, último acontecimento em uma linha e o número à direita (cor: neutro; amarelo para
manutenções; vermelho para BO aberto).

### Quadro "Ficha do QR" (Administração)

Tabela de caixinhas com as 7 partes × setores (Locação, Comercial, Expedição, Estoque, Manutenção, Compras,
Diretoria, Financeiro, Outro). Gestão não aparece como coluna (vê tudo). Só administrador salva. Guardado no banco,
na tabela `empresa` (coluna nova `qr_ver`, jsonb), que já só o administrador altera. Sem configuração salva, vale a
marcação inicial acima.

### Banco

Migração `0012_qr.sql`: `alter table empresa add column if not exists qr_ver jsonb`. Nada mais: a análise usa os
dados já carregados; os registros de confirmação e de forçar usam o histórico e o chat que já existem.

## O que fica para quem constrói (decisões minhas, que o dono pode corrigir)

- **Reservas são por modelo, não por peça.** O sistema não sabe com antecedência qual unidade vai em cada reserva.
  Na ficha da unidade, "Próximas reservas" mostra as do modelo, com o rótulo "do modelo"; "Reservas passadas"
  mostra as RMs em que aquela peça de fato saiu (pela expedição).
- **Orçamentos citam o equipamento pelo nome escrito no item.** A ficha conta os orçamentos cujo item tem
  exatamente o nome do equipamento.
- **"Voltou da manutenção" = manutenção concluída há 7 dias ou menos.**
- **Indicadores:** contados no ano corrente.
- **Escanear dentro da expedição** fica para quem já pode expedir (Expedição, Gestão, admin), como hoje. Escanear
  fora da expedição: qualquer pessoa logada, com a ficha filtrada pelo quadro.
- **Vermelho com a Gestão longe do depósito:** quem está separando vê "Pedir liberação à Gestão", que manda no
  chat da Gestão a peça, a RM e o motivo do vermelho. A Gestão força pelo próprio aparelho, na tela da RM (ou
  escaneando), sem precisar estar no depósito.
- **Lógica em módulo próprio e testado:** `app/src/domain/qr.js` (funções puras: ler o conteúdo da etiqueta,
  veredito da unidade e do modelo, montar a ficha, aplicar o quadro). As telas ficam no app atual, no mesmo
  estilo (cores e componentes) do resto.
