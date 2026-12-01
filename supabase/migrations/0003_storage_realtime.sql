-- Naymovie ERP — arquivos (Storage) e tempo real.

-- Buckets privados: leitura só por URL assinada para quem tem perfil ativo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('fotos', 'fotos', false, 2097152, array['image/jpeg','image/png','image/webp']),
  ('equipamentos', 'equipamentos', false, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy arquivos_ler on storage.objects for select to authenticated
  using (bucket_id in ('fotos','equipamentos') and public.ativo());
create policy arquivos_enviar on storage.objects for insert to authenticated
  with check (bucket_id in ('fotos','equipamentos') and public.ativo());
create policy arquivos_substituir on storage.objects for update to authenticated
  using (bucket_id in ('fotos','equipamentos') and public.ativo())
  with check (bucket_id in ('fotos','equipamentos') and public.ativo());
create policy arquivos_apagar on storage.objects for delete to authenticated
  using (bucket_id in ('fotos','equipamentos') and public.sou_gestao());

-- Tabelas que avisam os outros aparelhos em tempo real (a RLS continua valendo).
alter publication supabase_realtime add table
  public.mensagens, public.expedicoes, public.exp_itens, public.exp_linhas,
  public.pedidos_compra, public.reservas, public.reserva_itens, public.bos, public.manutencoes;
