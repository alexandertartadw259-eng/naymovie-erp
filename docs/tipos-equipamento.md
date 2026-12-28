# Tipos de equipamento editáveis

Gestão, Diretoria e administradores criam e excluem tipos de equipamento em **Equipamentos → Gerenciar tipos**
(também na aba Tipos e no Editar cadastro, com a opção "+ Novo tipo…"). Acessório é fixo. Um tipo que ainda tem
equipamentos não pode ser excluído.

## Ligar no Supabase (uma vez)
1. Supabase → **SQL Editor** → **New query**.
2. Cole todo o arquivo `supabase/migrations/0019_tipos_equipamento.sql` → **Run** → deve aparecer **Success**.
3. Recarregue o site. O botão "Gerenciar tipos" aparece para a Gestão, a Diretoria e os administradores.

Antes do SQL, o site funciona com os 13 tipos de fábrica e sem o botão.
O SQL pode ser rodado de novo sem problema.
