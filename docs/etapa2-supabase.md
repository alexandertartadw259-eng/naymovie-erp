# Etapa 2 — Como aplicar o banco no Supabase

Tempo estimado: 15 minutos. Você não precisa me passar nenhuma chave.

## 1. Criar o projeto
1. Entre em https://supabase.com e crie um projeto (plano Free). Nome sugerido: `naymovie-erp`. Região: São Paulo (`sa-east-1`).
2. Guarde **só com você** a senha do banco.

## 2. Desligar a confirmação de e-mail
Authentication → Sign In / Providers → Email → desligue **Confirm email** → Save.

## 3. Rodar os comandos, nesta ordem
SQL Editor → New query → cole o conteúdo inteiro de cada arquivo → **Run**. Espere "Success" antes do próximo.

1. `supabase/migrations/0001_schema.sql`
2. `supabase/migrations/0002_rls.sql`
3. `supabase/migrations/0003_storage_realtime.sql`
4. `scripts/import/out/seed.sql` — gerado no seu computador com `npm run extract` e `npm run seed`. Não fica no GitHub (tem dados de clientes). É grande (~370 KB); se o editor recusar, me avise que divido em partes.

## 4. Conferir
Cole e rode:

```sql
select 'equipamentos' t, count(*) from equipamentos
union all select 'reservas', count(*) from reservas
union all select 'itens de reserva', count(*) from reserva_itens
union all select 'kits (peças)', count(*) from kit_itens
union all select 'manutenções', count(*) from manutencoes
union all select 'tabelas sem RLS', count(*) from pg_tables where schemaname = 'public' and not rowsecurity;
```

Esperado: 722 equipamentos, 1062 itens de reserva e **0 tabelas sem RLS**.

## 5. Me enviar
Em Project Settings → API (ou Data API): copie a **Project URL** e a chave **anon / publishable**. Essas duas são públicas por natureza e entram no site. **Nunca** me envie a `service_role` / secret nem a senha do banco.
