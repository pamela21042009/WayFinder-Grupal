-- WayFinder - perfiles y aceptaciones del registro
-- Ejecutar una sola vez en el SQL Editor de WayFinder-Dev.
-- No guarda correo ni contrasena: Supabase Auth conserva esos datos en auth.users.
-- user_metadata solo se usa para crear datos de perfil y registrar las casillas
-- declaradas durante el registro. Nunca debe usarse para asignar roles o permisos.

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
    check (char_length(btrim(display_name)) between 2 and 80),
  username text not null
    check (
      username = lower(username)
      and username ~ '^[a-z0-9._]{3,24}$'
    ),
  bio_public text not null default '',
  avatar_public_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index profiles_username_unique
  on public.profiles (username);

create table public.account_eligibility (
  user_id uuid primary key references auth.users (id) on delete cascade,
  adult_confirmed_at timestamptz not null,
  responsible_use_accepted_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.account_eligibility enable row level security;

revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (display_name, username, bio_public, avatar_public_path)
  on table public.profiles to authenticated;

revoke all on table public.account_eligibility from anon, authenticated;
grant select on table public.account_eligibility to authenticated;

create policy profiles_read_by_authenticated_users
  on public.profiles
  for select
  to authenticated
  using (true);

create policy profiles_update_own_row
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy account_eligibility_read_own_row
  on public.account_eligibility
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create function public.set_profile_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_profile_updated_at();

create function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_display_name text := btrim(coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  v_username text := lower(btrim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  v_adult_confirmed boolean := coalesce(new.raw_user_meta_data ->> 'is_adult' = 'true', false);
  v_responsible_use_accepted boolean := coalesce(
    new.raw_user_meta_data ->> 'accepts_responsible_use' = 'true',
    false
  );
begin
  if char_length(v_display_name) not between 2 and 80
    or v_username !~ '^[a-z0-9._]{3,24}$'
    or not v_adult_confirmed
    or not v_responsible_use_accepted
  then
    raise exception 'Los datos requeridos del registro no son validos.';
  end if;

  insert into public.profiles (user_id, display_name, username)
  values (new.id, v_display_name, v_username);

  insert into public.account_eligibility (
    user_id,
    adult_confirmed_at,
    responsible_use_accepted_at
  )
  values (new.id, new.created_at, new.created_at);

  return new;
end;
$$;

create trigger on_auth_user_created_create_wayfinder_profile
  after insert on auth.users
  for each row
  execute function public.handle_new_auth_user();