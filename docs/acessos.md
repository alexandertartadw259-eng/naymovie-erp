# Registro de acessos e acesso remoto: passo a passo para o dono

O sistema passa a anotar cada acesso: quem entrou, quando, de qual endereço de rede (IP) e com qual aparelho.
**Começa só registrando: ninguém é barrado.** O bloqueio de quem está fora da rede da empresa já vem pronto, mas
fica desligado até você tocar em **Ligar o bloqueio…** (em Acessos).

São 3 passos no Supabase, mais o comunicado à equipe. Faça na ordem.

---

## Passo 1: rodar o SQL 0018

1. Entre em https://supabase.com/dashboard e abra o projeto da Naymovie.
2. No menu da esquerda, clique em **SQL Editor**.
3. Clique em **+ New query** (ou **New SQL snippet**).
4. Abra o arquivo `supabase/migrations/0018_acessos.sql`, copie **tudo** e cole na área de texto.
5. Clique em **Run** (canto de baixo, à direita) ou aperte Ctrl+Enter.
6. Deve aparecer **Success. No rows returned**. Se rodar de novo por engano, não tem problema: o SQL foi feito para isso.

Limpeza automática (12 meses): a função "acesso" do passo 2 já apaga o que tiver mais de 12 meses. Se quiser uma
limpeza diária garantida, ligue o agendador: **Database** › **Extensions** › procure **pg_cron** › ligue a chave ›
depois rode o arquivo 0018 de novo no SQL Editor (ele agenda a limpeza sozinho).

## Passo 2: criar a função "acesso"

É ela que lê o endereço de rede de quem entra. O navegador não consegue fazer isso de forma confiável.

1. No menu da esquerda, clique em **Edge Functions**.
2. Clique em **Deploy a new function** e escolha **Via Editor**.
3. No nome da função, escreva exatamente: `acesso`
4. Apague o código de exemplo. Abra o arquivo `supabase/functions/acesso/index.ts`, copie **tudo** e cole no editor.
5. Clique em **Deploy function** e espere aparecer que a função está ativa.
6. **Desligue o "Verify JWT"** (obrigatório nesta função): na página da função, abra **Details** (ou **Settings**),
   procure **Enforce JWT verification** / **Verify JWT with legacy secret**, desligue e clique em **Save**.

   *Por quê:* quando alguém erra a senha, o app avisa a função **sem** estar logado (é assim que as 5 senhas
   erradas seguidas chegam ao chat da Gestão). Com o "Verify JWT" ligado, o Supabase recusaria esse aviso.
   A função continua segura: todos os outros pedidos (entrou, saiu, sinal de vida, pedir acesso, cadastrar rede)
   conferem o login dentro dela, e as tentativas de senha errada têm limite de 20 por endereço por hora.

Não precisa cadastrar chave nenhuma: a função usa as chaves que o próprio Supabase já coloca nela.

**Conferir:** saia e entre de novo no sistema. Em **Administração** › **Acessos** deve aparecer uma linha
**ENTROU** com o seu nome, a hora e o seu endereço de rede.

## Passo 3: cadastrar a rede da empresa

Faça isso **no escritório**, conectado à internet da empresa (não no 4G do celular).

1. Entre no sistema como administrador.
2. Abra **Administração** e clique em **Acessos** (ou no item **Acessos** do menu).
3. Em **Rede da empresa**, clique em **Esta rede é da empresa**.
4. Confira o endereço mostrado (exemplo: `203.0.113.10`), escreva uma descrição (exemplo: "Escritório") e clique em
   **Cadastrar esta rede**.
5. Se o provedor deu um **IP fixo**, você também pode clicar em **Cadastrar IP fixo…** e digitar o número.

Se a internet da empresa não tiver IP fixo, o endereço pode mudar depois de uma queda. Enquanto estiver
"Só registrando", nada acontece; só o histórico vai mostrar "Fora da rede" para quem está no escritório.
Nesse caso, repita o passo 3. Por isso vale pedir o IP fixo ao provedor antes de ligar o bloqueio.

## Depois: as próximas 2 semanas (só registrando)

- Em **Acessos**, use **Mostrar** › **Só fora da rede** para ver quem entra de fora (casa, 4G, set).
- Para quem trabalha sempre fora (equipe de campo), clique em **Liberar acesso remoto**, escolha a pessoa,
  marque **Permanente**, escreva o motivo e confirme.
- **Antes de ligar o bloqueio**, peça para o suporte técnico fazer o "teste de cabeçalhos" (entrar de 3 lugares:
  escritório, 4G e casa) e conferir que o endereço mostrado em Acessos é o certo em cada um.
- Para ligar: **Acessos** › **Ligar o bloqueio…** › **Continuar** › **Ligar o bloqueio**. Para desligar a qualquer
  momento (por exemplo, se o IP da empresa mudar e todos ficarem de fora): **Desligar o bloqueio…**.
  Administradores nunca são barrados, então você sempre consegue entrar para desligar.

## Comunicado à equipe (LGPD) — pode copiar e mandar

> Olá, equipe. A partir de hoje, por segurança, o sistema da Naymovie registra a data, a hora, o endereço de rede (IP)
> e o aparelho de cada acesso, inclusive tentativas de senha errada. Esses dados servem só para proteger as
> informações da empresa e dos clientes, ficam guardados por 12 meses e depois são apagados automaticamente.
> Só a Gestão e a Diretoria veem o histórico de todos; cada um pode ver os próprios acessos em **Minha conta**
> (ícone de pessoas, no alto da tela). Em breve, o sistema poderá funcionar só na rede da empresa: quem precisar
> usar de fora (set, casa, 4G) pede a liberação à Gestão ou à Diretoria. Dúvidas, falem com a Gestão.
