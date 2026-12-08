-- WayFinder - almacenamiento público de fotos de perfil
-- Ejecutar una sola vez en el SQL Editor de WayFinder-Dev.
-- Las fotos de perfil son públicas por diseño. Este bucket solo acepta WebP
-- de hasta 5 MiB; el cliente convierte la imagen y elimina sus metadatos antes de subirla.
-- Los archivos se guardan en <user_id>/<uuid>.webp. Cada usuario solo puede
-- subir, listar y borrar objetos de su propia carpeta.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-avatars',
  'profile-avatars',
  true,
  5242880,
  array['image/webp']::text[]
)
on conflict (id) do update
set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists profile_avatars_insert_own_folder on storage.objects;
create policy profile_avatars_insert_own_folder
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- La lectura de imágenes por URL pública no necesita una policy SELECT.
-- Esta policy solo permite las operaciones de listado necesarias para borrar
-- la foto anterior, y restringe ese listado a la carpeta del usuario.
drop policy if exists profile_avatars_select_own_folder on storage.objects;
create policy profile_avatars_select_own_folder
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists profile_avatars_delete_own_folder on storage.objects;
create policy profile_avatars_delete_own_folder
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
