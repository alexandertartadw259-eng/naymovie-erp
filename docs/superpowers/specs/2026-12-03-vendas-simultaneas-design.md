# Vendas simultâneas: quem está online, alerta de mesmo item e trava de estoque — design

## Por quê
Duas vendedoras podem orçar/reservar o mesmo equipamento ao mesmo tempo. Hoje as duas veem "livre",
as duas salvam, e o estoque fica negativo (ou uma perde a reserva sem entender). O dono quer:
1. cada vendedora ver quem está online;
2. um alerta pequeno e chamativo quando outra pessoa online está olhando o mesmo item — sem atrapalhar;
3. quem **salvar primeiro como RESERVADO** garante; na outra, o item fica **travado** até mudar a
   quantidade, tirar o item ou cancelar.

## Metas / não-metas
- Meta: a trava é garantida pelo banco (duas gravações no mesmo segundo nunca passam juntas).
- Meta: o alerta não bloqueia nada, não rouba o foco e pode ser fechado.
- Não-meta: travar no momento da pesquisa (o dono escolheu travar só ao salvar como RESERVADO).
- Não-meta: PRÉ-RESERVA continua sem descontar estoque e sem trava.
- Anti-meta: uma correção antiga (planilha já estourada) bloquear edições que não aumentam o uso.

## Abordagens consideradas
- **A (escolhida)** trava no banco ao salvar + presença em tempo real só para avisar.
- B: "reservar" o item no momento da pesquisa (trava otimista com tempo) — prende estoque de quem só está olhando; o dono recusou.
- C: só conferir no aparelho (já existe) — não resolve o empate de duas gravações simultâneas.

## Como funciona
**Banco (0008):** `aplicar_reservas` passa a conferir o estoque depois de gravar e antes de terminar.
Para cada reserva RESERVADO/ALUGADO tocada e cada equipamento próprio dela **cujo uso aumentou**
(item novo, mais quantidade, outras datas ou status que antes não segurava), tranca o equipamento
(`pg_advisory_xact_lock`, em ordem alfabética) e calcula como o app: quantidade − reservas
RESERVADO/ALUGADO que cruzam o período − manutenções abertas − unidades em quarentena − indisponíveis.
Se ficar negativo, recusa: `estoque: Só há N de X no período` (detail = X, hint = N).
A segunda gravação espera a primeira terminar e já enxerga o que ela gravou.

**Store:** nova recusa `estoque` com o texto do banco; `descarregar()` devolve as recusas do envio.

**Formulário da reserva:** salvar só fecha depois que o banco confirma. Recusado por estoque, o
formulário continua aberto, os dados são relidos e o item aparece **🔒 Travado — só há N livres:
diminua a quantidade, tire o item ou salve como PRÉ-RESERVA**. Salvar fica recusado enquanto houver
item travado. A mesma marca aparece quando a conferência do próprio aparelho já percebe a falta.
Com o formulário aberto, as mudanças de outros aparelhos atualizam os "livres" na hora.

**Presença:** canal de presença do Supabase (privado, só usuários ativos — política em
`realtime.messages`); no modo local/teste, `BroadcastChannel` entre abas. Cada aba publica
{nome, setor, o que está olhando: itens do formulário de reserva, item aberto na Disponibilidade,
itens do orçamento aberto, com quantidade e período}.
- Topo: "● Online: Ana (você), Bia" com as pessoas de Locação, Comercial e Gestão.
- Alerta laranja pulsante no canto (fecha no ✕): "Bia também está olhando SKYPANEL · 2 un · 10/12–12/12".
  Se as duas juntas pedem mais do que há livre, fica vermelho: "Juntas pedem 5, há 3 livres — quem
  salvar primeiro como RESERVADO garante".
- No formulário, a linha do item mostra "👀 Bia também (2 un)".
- A própria pessoa em duas abas não gera alerta.

## Deixado para quem constrói
Tempo de pulso/validade da presença local, texto exato dos rótulos, posição do alerta no celular.
