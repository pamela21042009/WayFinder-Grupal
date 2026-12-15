-- Habilita fotos optimizadas en actualizaciones públicas.
-- Requiere las migraciones 007 y 012. Ejecutar después de 012.
begin;

alter table public.case_public_updates
  add column if not exists attachment_paths text[] not null default '{}';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'case_public_updates_attachment_count_check'
      and conrelid = 'public.case_public_updates'::regclass
  ) then
    alter table public.case_public_updates
      add constraint case_public_updates_attachment_count_check
      check (cardinality(attachment_paths) <= 5);
  end if;
end;
$$;

create or replace function public.publish_case_public_update(
  p_case_id uuid,
  p_body text,
  p_notify_followers boolean,
  p_attachment_paths text[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_body text := btrim(coalesce(p_body, ''));
  v_paths text[] := coalesce(p_attachment_paths, '{}'::text[]);
  v_update_id uuid;
begin
  if v_user is null then
    raise exception 'Debes iniciar sesión para publicar una actualización.';
  end if;
  if not public.is_case_owner(p_case_id) then
    raise exception 'Solo el Responsable puede publicar esta actualización.';
  end if;
  if char_length(v_body) not between 10 and 500 then
    raise exception 'La actualización debe tener entre 10 y 500 caracteres.';
  end if;
  if cardinality(v_paths) > 5 then
    raise exception 'Puedes adjuntar hasta 5 fotos.';
  end if;
  if cardinality(v_paths) > 0 and not exists (
    select 1
    from public.cases c
    join public.case_publications cp on cp.case_id = c.id
    where c.id = p_case_id
      and (c.subject_type = 'adult'
        or (c.subject_type = 'minor' and cp.minor_public_info_authorized is true))
  ) then
    raise exception 'Por privacidad, las fotos adicionales requieren un caso adulto o autorización pública activa para fotos de un menor.';
  end if;
  if exists (
    select 1 from unnest(v_paths) as item(path)
    where item.path !~ ('^' || v_user::text || '/' || p_case_id::text || '/[^/]+$')
       or not exists (
         select 1 from storage.objects o
         where o.bucket_id = 'case-public-images' and o.name = item.path
       )
  ) then
    raise exception 'Una o más fotos no pertenecen a este caso o ya no están disponibles.';
  end if;
  if not exists (
    select 1
    from public.cases c
    join public.case_publications cp on cp.case_id = c.id
    where c.id = p_case_id
      and c.internal_status = 'active'
      and cp.publication_status = 'published'
  ) then
    raise exception 'Publica el caso antes de agregar una actualización.';
  end if;

  insert into public.case_public_updates (
    case_id, author_user_id, body_public, publication_status, published_at,
    notify_followers, attachment_paths
  ) values (
    p_case_id, v_user, v_body, 'published', now(), coalesce(p_notify_followers, true), v_paths
  ) returning id into v_update_id;

  return v_update_id;
end;
$$;

revoke all on function public.publish_case_public_update(uuid, text, boolean, text[]) from public, anon;
grant execute on function public.publish_case_public_update(uuid, text, boolean, text[]) to authenticated;

commit;
