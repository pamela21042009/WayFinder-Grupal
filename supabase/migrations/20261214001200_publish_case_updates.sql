-- Publicación segura de actualizaciones por el Responsable del caso.
-- Ejecutar después de las migraciones sociales 007 y 010 en WayFinder-Dev.
begin;

alter table public.case_public_updates
  add column if not exists notify_followers boolean not null default true;

-- El selector de avisos de la app se respeta en ambos caminos de publicación.
drop trigger if exists case_updates_notify_insert on public.case_public_updates;
create trigger case_updates_notify_insert
  after insert on public.case_public_updates
  for each row when (new.publication_status = 'published' and new.notify_followers)
  execute function public.notify_social_activity();

drop trigger if exists case_updates_notify_publish on public.case_public_updates;
create trigger case_updates_notify_publish
  after update of publication_status on public.case_public_updates
  for each row when (old.publication_status <> 'published'
    and new.publication_status = 'published' and new.notify_followers)
  execute function public.notify_social_activity();

create or replace function public.publish_case_public_update(
  p_case_id uuid,
  p_body text,
  p_notify_followers boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_body text := btrim(coalesce(p_body, ''));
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
    case_id, author_user_id, body_public, publication_status, published_at, notify_followers
  ) values (
    p_case_id, v_user, v_body, 'published', now(), coalesce(p_notify_followers, true)
  ) returning id into v_update_id;

  return v_update_id;
end;
$$;

revoke all on function public.publish_case_public_update(uuid, text, boolean) from public, anon;
grant execute on function public.publish_case_public_update(uuid, text, boolean) to authenticated;

commit;
