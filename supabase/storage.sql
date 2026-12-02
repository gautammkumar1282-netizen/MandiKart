-- Product image storage. Run with the Supabase CLI or the SQL editor.
-- Bucket is public for reads (so <img src> works), while uploads and
-- deletes are limited to active admins.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'products',
  'products',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists products_public_read on storage.objects;
create policy products_public_read on storage.objects
for select to anon, authenticated
using (bucket_id = 'products');

drop policy if exists products_admin_insert on storage.objects;
create policy products_admin_insert on storage.objects
for insert to authenticated
with check (bucket_id = 'products' and public.is_admin());

drop policy if exists products_admin_update on storage.objects;
create policy products_admin_update on storage.objects
for update to authenticated
using (bucket_id = 'products' and public.is_admin())
with check (bucket_id = 'products' and public.is_admin());

drop policy if exists products_admin_delete on storage.objects;
create policy products_admin_delete on storage.objects
for delete to authenticated
using (bucket_id = 'products' and public.is_admin());
