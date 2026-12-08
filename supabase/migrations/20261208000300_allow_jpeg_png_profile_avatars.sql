-- WayFinder - ampliar formatos aceptados para fotos de perfil
-- Ejecutar en el SQL Editor de WayFinder-Dev después de la migración 002.
-- Conserva el bucket público y el límite de 5 MiB; solo amplía los MIME types.

do $$
begin
  if not exists (
    select 1
    from storage.buckets
    where id = 'profile-avatars'
  ) then
    raise exception 'No existe el bucket profile-avatars. Ejecuta primero la migración 20261208000200.';
  end if;

  update storage.buckets
  set allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']::text[]
  where id = 'profile-avatars';
end;
$$;
