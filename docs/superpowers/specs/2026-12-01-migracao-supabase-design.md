# Naymovie ERP — Migração para Supabase + GitHub Pages (design)

Data: 01/12/2026 · Escopo: etapas 1 a 7 de `DECISOES_E_MIGRACAO_SUPABASE.md` (+ importação da etapa 8). Catálogo e agente ficam fora.

## 1. Intenção
Colocar o protótipo `expedicao-app.html` em uso real pela equipe (4–5 setores ao mesmo tempo, PC/celular/tablet), sem custo, com banco e login reais. O protótipo é a especificação: mesmo visual, mesmas telas, mesmas regras. Ninguém usa o protótipo hoje, então não há dados a migrar dele; o banco começa vazio e recebe a importação da planilha.

## 2. Objetivos, não-objetivos e anti-objetivos
**Objetivos**
- Login real (Supabase Auth), perfis por setor, administração de usuários só pelo admin.
- Dados em tabelas Postgres com RLS ligado em todas; tempo real entre aparelhos.
- Mesmas telas e regras do protótipo v11 (reserva, disponibilidade, expedição com retorno parcial, BO lembrete, faltas conhecidas, unidades a identificar, manutenção, compras com SLA e alertas, chat por setor, orçamentos/RM em PDF, calendário, relatório, backup).
- Publicação no GitHub Pages com deploy automático.
- Testes E2E (Playwright) em desktop e celular, um usuário por setor.

**Não-objetivos**
- Catálogo público, assistente de IA, e-mail, WhatsApp.
- Redesenho visual. Novas funções além do protótipo.
- Trazer dados do protótipo (ninguém o usa).

**Anti-objetivos (falha mesmo que "funcione")**
- Qualquer chave secreta, senha ou dado de cliente no repositório público ou no navegador.
- Um setor conseguir ler o chat de outro consultando o banco diretamente.
- Duas pessoas editando ao mesmo tempo e uma apagar o trabalho da outra.
- Estoque contando a mesma RM duas vezes, ou divergindo do motor `use()` do protótipo.
- Regras do protótipo mudarem sem querer durante a reorganização do código.

## 3. Restrições
- Supabase plano gratuito: 500 MB de banco, 1 GB de Storage, 2 projetos, pausa após 7 dias sem uso.
- GitHub Pages gratuito exige repositório público.
- No front só entram a URL do projeto e a chave pública (anon/publishable).
- Ambiente do dono: Windows, Node 26 e git instalados; sem `gh` nem CLI do Supabase (instalar quando necessário).

## 4. Abordagens consideradas
| | Abordagem | Troca | Decisão |
|---|---|---|---|
| A | JS puro dividido em arquivos, sem build | Mais fiel e rápido; bibliotecas (pdf-lib, jsQR, xlsx, qrcode) seguem vindo de CDN externo em tempo de uso | Descartada |
| **B** | **JS puro em módulos ES + Vite, deploy por GitHub Actions** | Bibliotecas fixadas por versão via npm e servidas pelo próprio site; build automatizado; prepara `/catalogo` como segunda entrada | **Escolhida pelo dono** |
| C | Reescrita em React + TypeScript | Padrão de mercado, mas reescrever ~485 KB de comportamento com alto risco de desvio | Descartada (contraria "não alterar o design") |

## 5. Decisões já tomadas (do dono)
Todas as regras da seção 4 de `DECISOES_E_MIGRACAO_SUPABASE.md` valem como estão: pré-reserva não desconta; reservado desconta; terceiro/parceiro e cancelados fora do estoque; expedição só nasce de reserva; só Expedição (ou Gestão/admin, registrado) inicia e avança; faixa de status da RM; retorno parcial; encerrar com ou sem pendências; BO lembrete; falta conhecida com "!"; unidades a identificar; chat por setor com intervenção da Gestão imposto por RLS; alertas de compra no máximo 1×/dia por chave, pulsante até "Visualizado".
Login: `maria` → `maria@naymovie.app`, confirmação de e-mail desligada, primeiro acesso troca senha, último admin protegido, criação de usuário por Edge Function.

## 6. Arquitetura

### 6.1 Repositório
```
/app/                    código do ERP (entrada Vite)
  index.html             só o "esqueleto" (sem DATA embutido)
  src/
    main.js              inicialização, roteamento por view
    supabase.js          cliente (URL + chave pública via import.meta.env)
    store.js             cache em memória + carga inicial + Realtime
    domain/              regras puras: use(), urg(), poSla(), rmStat(), fz(), catOf()...
    views/               uma por aba (dash, cal, av, orc, res, exp, eq, mt, po, rep, chat, adm)
    ui/                  dlg, toast, epAttach, harmonize, ajuda (HELP), acessibilidade
    pdf/rm.js, pdf/bo.js geradores (pdf-lib via npm), logos como assets
    styles.css           CSS do protótipo (v8 consolidado)
/supabase/migrations/*.sql   tabelas, funções, RLS, Storage
/supabase/functions/admin-users/   Edge Function de usuários
/scripts/import/         conversão da planilha → seed (saída gitignored)
/tests/e2e/              Playwright
/.github/workflows/deploy.yml
```
As camadas de override do protótipo (v4…v11 reatribuindo `use`, `exList`, `render`…) são consolidadas numa versão final única de cada função. As regras de domínio ficam em funções puras testáveis com Vitest.

### 6.2 Fluxo de dados
- Na entrada: carrega as tabelas operacionais para memória (volume pequeno: ~730 equipamentos, ~1.000 linhas de reserva) e assina Realtime. As telas continuam lendo do cache como o protótipo lê de `S`, então `use()` e o restante do domínio mudam pouco.
- Gravações: cada ação grava só a linha afetada (insert/update), não o estado inteiro. Concorrência: coluna `atualizado_em` e update condicional; em conflito, recarrega a linha e avisa ("alguém alterou isto, confira").
- Transições críticas (avançar fase da expedição, registrar retorno, encerrar RM, avançar etapa de compra, marcar alerta visto) viram funções SQL (`rpc`) atômicas que validam setor e estado no servidor.
- `claude.use('db')` e `claude.use('downloads')` do protótipo saem: banco → Supabase; download → Blob + `<a download>` do navegador.

### 6.3 Modelo de dados (Postgres)
Identificadores `uuid` (exceto unidades, que mantêm o código curto do QR `NM…`). Toda tabela tem `criado_em`, `criado_por`, `atualizado_em`.

| Tabela | Conteúdo principal | Origem no protótipo |
|---|---|---|
| `perfis` | id = auth.users.id, login, nome, setor, admin, ativo, must_change, abas text[] (null = todas) | USERS |
| `empresa` | linha única: razão social, endereço, CNPJ, IE, cidade, rodapé | S.co |
| `equipamentos` | nome (único), patrimônio, tipo, qtd, modo ('q'/'u'), spec jsonb, imagem (path Storage) | DATA.eq, spec, S.mode |
| `kit_itens` | equipamento_id, peça, qtd, ordem | DATA.kit + S.kitx |
| `kits_sem_vinculo` | nome da planilha, peças jsonb, vinculado_a | DATA.unm + S.kmap |
| `unidades` | código NM…, equipamento_id, série, estado (ok/leve/quar), desde | S.units |
| `reservas` | rm, job, vendedor, carregamento, devolucao, status, motivo_cancel | agrupamento rk() |
| `reserva_itens` | reserva_id, equipamento (nome ou id), qtd, origem (PRÓPRIO/TERCEIRO/PARCEIRO), fornecedor | RES + S.res |
| `expedicoes` | reserva_id (único enquanto ativa), rm, job, cliente, saída/retorno previstos, fase, quem retirou/devolveu + doc, itinerario jsonb | S.ex |
| `exp_itens` | expedicao_id, equipamento, qtd, unidade_id, estado saída/retorno, obs, qtd_retornada, flags | x.items |
| `exp_linhas` | exp_item_id, idx ('m' ou índice do acessório), fase ('s'/'r'), status, motivo, qtd_prevista, qtd, obs, retorno_id | t.cf / t.ac |
| `retornos` | expedicao_id, quem trouxe, quem recebeu, antes_do_prazo, final, linhas jsonb (resumo) | x.rets |
| `bos` | equipamento, unidade_id, patrimônio, rm, expedicao_id, qtd, descrição, status, lembrete, peças_devolvidas, resolução jsonb | S.bo |
| `faltas_conhecidas` | equipamento, idx, peça, qtd, rm, aberta, recuperada_em | S.fk |
| `manutencoes` | equipamento, unidade_id, patrimônio, qtd, rm, bo_id, status, datas (entrada/reparo/conclusão), entregou/recebeu/liberou, ocorrido, serviço | S.mt |
| `indisponiveis` | equipamento, qtd, motivo, local, desde, unidade/patrimônio | S.ind |
| `pedidos_compra` | equipamento, peça, qtd, urgência, descrição, etapa, motivo espera, valor, visto (etapa), visto_por, parecer, alerta_dia | S.po |
| `demanda_perdida` | equipamento, qtd, motivo, job, período | S.dem + DATA.canc |
| `orcamentos` | número, revisão, todos os campos da RM, itens jsonb, listar acessórios | S.orc |
| `mensagens` | setor_origem, setor_destino, par (nulo ou "A\|B" para intervenção), rm (chat da expedição), texto, autor, sistema, chave_unica (UNIQUE, nula permitida) | ops2-chat |
| `fotos` | contexto (exp/bo/po), ref_id, item_id, tipo (saída/retorno/bo/po), path no Storage | ops2-photos |
| `eventos` | auditoria: equipamento/RM, texto, autor, setor, ts; usado na rastreabilidade e no histórico de etapas | S.ev, hist[] |
| `arquivamentos` | quem autorizou, quando, arquivo, RMs jsonb | S.arch, lastBackup |

Histórico de etapas (BO, compra, manutenção, unidade, log da RM) vai para `eventos` com `tipo` e `ref_id`, em vez de arrays dentro da linha.

### 6.4 Segurança (RLS)
Funções auxiliares `SECURITY DEFINER`: `meu_setor()`, `sou_admin()`, `sou_gestao()` (admin ou setor Gestão), `ativo()`.
- Base: só perfil ativo lê ou grava. Sem linha em `perfis` (cadastro por conta própria) = nada.
- `perfis`: cada um lê a lista básica (nome/setor, para seletores); só admin altera, via Edge Function.
- `mensagens`: SELECT se `sou_gestao()` ou `setor_origem = meu_setor()` ou `setor_destino = meu_setor()` ou `par` contém meu setor; mensagens de RM legíveis por todos os ativos. INSERT só com `setor_origem = meu_setor()` (Gestão pode inserir com `par`). Mensagens do sistema são inseridas por função com `chave_unica`; o UNIQUE garante 1 por dia por setor mesmo com vários aparelhos abertos.
- `expedicoes`/`exp_*`/`retornos`: leitura por todos os ativos; escrita apenas via `rpc` que exige setor Expedição ou `sou_gestao()` e registra "autorizado pela Gestão".
- `pedidos_compra`: avanço de etapa via `rpc` com a regra de quem pode (Compras, Diretoria, Estoque) do protótipo.
- `empresa`, `arquivamentos`, `kits_sem_vinculo`: escrita só admin.
- Storage: buckets privados `fotos` e `equipamentos`; leitura por URL assinada para ativos.
- As abas liberadas por usuário controlam a interface; o banco impõe as regras acima (setor), não a lista de abas. *(chamada do Claude)*

### 6.5 Edge Function `admin-users`
Ações: criar (login → e-mail fictício, senha inicial, must_change), editar (nome, login, setor, admin, abas, ativo), redefinir senha, excluir. Verifica que quem chama é admin ativo; recusa excluir ou rebaixar o último admin. A chave secreta fica só como secret da função.

### 6.6 Fotos
Compressão no cliente (720 px, JPEG 0,6 ≈ 60–100 KB, como o protótipo). 1 GB comporta ~10 mil fotos; o arquivamento trimestral do protótipo apaga as fotos das RMs arquivadas depois do backup.

### 6.7 Publicação
GitHub Actions: `npm ci` → `vite build` → publica no Pages. URL e chave pública como variáveis do repositório (são públicas por natureza, mas ficam fora do código).

## 7. Importação inicial (etapa 8 antecipada como seed)
Fonte: os dados já extraídos da planilha que estão embutidos no protótipo (`DATA`), convertidos por script local para `seed.sql` (gitignored), executado no SQL Editor. Importa: equipamentos, specs, kits, kits sem vínculo, reservas (agrupadas por RM/job/datas), indisponíveis, manutenções e BOs abertos, cancelamentos (para demanda). Não importa: aba ACESSOS, expedições de exemplo (`DATA.ex`), checklists (removidos no v4b). Pessoas (`DATA.ppl`) viram uma lista de sugestão para o admin criar usuários.
**Decidido pelo dono (01/12):** começar com a base do protótipo; antes da equipe começar a usar, o dono envia a planilha atualizada e o seed é refeito a partir dela (o script de importação precisa ler o `.xlsx` além do `DATA`).

**Ambiente de testes (decidido pelo dono):** segundo projeto Supabase gratuito, só para os testes E2E, criado pelo dono na etapa 7. Nenhum dado falso no projeto de produção.

## 8. Plano por etapa (cada uma termina com validação do dono)
1. **Estrutura** — repo git, Vite, divisão do protótipo em módulos, overrides consolidados, DATA fora do código; app roda local com dados de teste em memória. *Valida:* abre igual ao protótipo.
2. **Banco** — migrations (tabelas, funções, RLS, buckets) + seed. *Valida:* teste SQL mostrando que um setor não lê chat alheio e que anônimo não lê nada.
3. **Login** — Auth, perfis, troca de senha no primeiro acesso, Administração, Edge Function. *Valida:* dono cria usuários e entra com cada setor.
4. **Dados** — store Supabase no lugar de localStorage/`claude.use`; equipamentos, disponibilidade, reservas, calendário, orçamentos/PDF, manutenção, indisponíveis. *Valida:* reserva + disponibilidade + PDF RM.
5. **Chat e compras** — mensagens por setor com Realtime, intervenção da Gestão, alertas 1×/dia, banner pulsante, "Visualizado" com parecer. *Valida:* duas pessoas em aparelhos diferentes.
6. **Expedição** — fluxo a partir da reserva, conferência por linha, fotos no Storage, retorno parcial, encerramento com pendências, BO lembrete, faltas, unidades a identificar, QR. *Valida:* uma RM completa ida e volta.
7. **Testes e publicação** — Vitest no domínio, Playwright (desktop + celular, um usuário por setor), deploy no Pages. *Valida:* equipe acessa pelo link.

**Campanha final de testes (pedido do dono, 01/12):** ao terminar o app, antes de liberar para a equipe, rodar uma bateria completa para achar falhas, bugs e brechas que atrapalhem o fluxo:
- Funcional: todos os fluxos de ponta a ponta, com um usuário por setor (reserva → expedição → retorno parcial → encerramento com pendências → BO → manutenção → compra).
- Segurança: tentar ler e gravar direto na API com a chave pública, sem login, com login de outro setor e com usuário sem perfil (chat, expedição, compras, usuários, fotos).
- Concorrência: duas sessões editando a mesma reserva, expedição e pedido; alertas com vários aparelhos abertos (sem mensagens duplicadas).
- Dispositivos: celular e tablet (Chromium e WebKit), toque, câmera/QR, download de PDF e Excel.
- Rede: lenta e com queda no meio de uma gravação; projeto Supabase pausado.
- Dados limite: textos longos, acentos, campos vazios, datas invertidas, quantidades zero ou negativas, RM com muitos itens (PDF multipágina).
- Acessibilidade: teclado, leitor de tela, contraste, zoom.
- Relatório para o dono com cada falha encontrada, gravidade e correção.

## 9. Deixado ao construtor
Nomes exatos de colunas e índices, organização interna dos módulos, estratégia de re-render (manter o `render()` por view do protótipo), mensagens de erro, detalhes do workflow do Actions.
