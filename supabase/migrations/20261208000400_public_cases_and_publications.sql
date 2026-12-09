-- Casos y publicaciones públicas de WayFinder (ámbito de Michael).
-- Pamela integra reportes, eventos e invitaciones usando cases.id; ver README.
-- Ejecutar tras las migraciones de perfiles/eligibilidad en WayFinder-Dev.
begin;

create table public.cases (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  subject_type text not null check (subject_type in ('adult','minor','unknown')),
  internal_status text not null default 'active'
    check (internal_status in ('active','paused','closed','located')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz,
  check ((internal_status = 'closed' and closed_at is not null)
      or (internal_status <> 'closed' and closed_at is null))
);
create index cases_owner_created_idx on public.cases(owner_user_id, created_at desc);

-- Contrato compartido mínimo. La membresía de Responsable se crea atómicamente;
-- Pamela puede añadir invitaciones y gestión de Editores en migraciones posteriores.
create table public.case_members (
  case_id uuid not null references public.cases(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  case_role text not null check (case_role in ('owner','editor')),
  membership_status text not null default 'active'
    check (membership_status in ('active','pending','revoked')),
  created_at timestamptz not null default now(),
  primary key (case_id,user_id)
);
create index case_members_user_status_idx on public.case_members(user_id,membership_status);

-- Esta tabla contiene solo la proyección pública; no incluye ubicación exacta,
-- nacimiento, contactos, pistas ni datos privados del expediente.
create table public.case_publications (
  case_id uuid primary key references public.cases(id) on delete cascade,
  publication_status text not null default 'draft'
    check (publication_status in ('draft','published','paused','closed','removed')),
  public_name_or_alias text,
  age_years smallint check (age_years between 0 and 120),
  country text not null check (char_length(btrim(country)) between 2 and 80),
  city_or_general_area text not null check (char_length(btrim(city_or_general_area)) between 2 and 100),
  last_seen_date_approx date,
  last_seen_area_general text,
  public_description text not null check (char_length(btrim(public_description)) between 15 and 500),
  clothing_description_public text,
  public_image_paths text[] not null default '{}',
  primary_image_path text,
  is_minor_limited boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (cardinality(public_image_paths) <= 5),
  check (primary_image_path is null or primary_image_path = any(public_image_paths)),
  check ((publication_status = 'published' and published_at is not null)
      or publication_status <> 'published')
);
create index case_publications_feed_idx on public.case_publications(published_at desc)
  where publication_status = 'published';

create function public.is_case_member(p_case_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.case_members cm
    where cm.case_id = p_case_id and cm.user_id = (select auth.uid())
      and cm.membership_status = 'active');
$$;

create function public.is_case_owner(p_case_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cases c
    where c.id = p_case_id and c.owner_user_id = (select auth.uid()));
$$;

-- Security-definer predicates let the public projection/storage policies check
-- private case rows without granting users direct access to public.cases.
create function public.can_read_public_case(p_case_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cases c
    join public.case_publications cp on cp.case_id = c.id
    where c.id = p_case_id and c.internal_status <> 'closed'
      and cp.publication_status = 'published');
$$;

create function public.can_read_public_case_images(p_case_id_text text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cases c
    join public.case_publications cp on cp.case_id = c.id
    where c.id::text = p_case_id_text and (
      c.owner_user_id = (select auth.uid())
      or exists (select 1 from public.case_members cm where cm.case_id = c.id
        and cm.user_id = (select auth.uid()) and cm.membership_status = 'active')
      or (c.internal_status <> 'closed' and cp.publication_status = 'published')
    ));
$$;

create function public.enforce_public_case_projection()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_subject_type text;
begin
  select c.subject_type into v_subject_type from public.cases c where c.id = new.case_id;
  if not found then raise exception 'El caso asociado no existe.'; end if;
  if v_subject_type in ('minor', 'unknown') then
    -- La V1 no expone identidad, edad precisa, fecha, ropa ni fotos de menores.
    new.is_minor_limited := true;
    new.public_name_or_alias := 'Persona menor de edad';
    new.age_years := null;
    new.city_or_general_area := 'Ubicación general';
    new.last_seen_date_approx := null;
    new.last_seen_area_general := null;
    new.public_description := 'La información pública se limita para proteger la identidad de la persona menor de edad.';
    new.clothing_description_public := null;
    new.public_image_paths := '{}'::text[];
    new.primary_image_path := null;
  else
    new.is_minor_limited := false;
  end if;
  if new.last_seen_date_approx > current_date then
    raise exception 'La fecha aproximada no puede estar en el futuro.';
  end if;
  if new.publication_status = 'published' and new.published_at is null then
    new.published_at := now();
  elsif new.publication_status <> 'published' then
    new.published_at := null;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger case_publications_enforce_projection before insert or update
  on public.case_publications for each row execute function public.enforce_public_case_projection();

create function public.set_case_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.internal_status = 'closed' and old.internal_status <> 'closed' then new.closed_at := now();
  elsif new.internal_status <> 'closed' then new.closed_at := null;
  end if;
  return new;
end;
$$;
create trigger cases_set_updated_at before update on public.cases
  for each row execute function public.set_case_updated_at();

-- Crea el registro privado, al Responsable y el borrador público en una transacción.
create function public.create_case_draft(
  p_age_years smallint, p_public_name_or_alias text, p_country text,
  p_city_or_general_area text, p_last_seen_date_approx date,
  p_last_seen_area_general text, p_public_description text,
  p_clothing_description_public text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := (select auth.uid());
  v_case_id uuid;
  v_subject_type text;
begin
  if v_user_id is null then raise exception 'Debes iniciar sesión para registrar un caso.'; end if;
  if not exists (select 1 from auth.users u where u.id = v_user_id and u.email_confirmed_at is not null) then
    raise exception 'Confirma tu correo antes de registrar un caso.';
  end if;
  if not exists (select 1 from public.account_eligibility ae where ae.user_id = v_user_id
      and ae.adult_confirmed_at is not null and ae.responsible_use_accepted_at is not null) then
    raise exception 'La cuenta no cumple los requisitos para registrar un caso.';
  end if;
  if p_age_years is not null and p_age_years not between 0 and 120 then
    raise exception 'La edad debe estar entre 0 y 120 años.';
  end if;
  if p_last_seen_date_approx is null then
    raise exception 'Indica la fecha aproximada del caso.';
  end if;
  if p_last_seen_date_approx > current_date then raise exception 'La fecha no puede ser futura.'; end if;
  if char_length(btrim(coalesce(p_country,''))) not between 2 and 80
    or char_length(btrim(coalesce(p_city_or_general_area,''))) not between 2 and 100
    or char_length(btrim(coalesce(p_public_description,''))) not between 15 and 500 then
    raise exception 'Revisa los campos obligatorios de la publicación.';
  end if;
  if p_age_years is not null and p_age_years >= 18
    and char_length(btrim(coalesce(p_public_name_or_alias,''))) not between 2 and 100 then
    raise exception 'Indica el nombre público de la persona.';
  end if;
  if p_age_years is not null and p_age_years >= 18
    and char_length(btrim(coalesce(p_last_seen_area_general,''))) not between 2 and 120 then
    raise exception 'Indica una zona general, sin dirección exacta.';
  end if;
  v_subject_type := case when p_age_years < 18 then 'minor'
    when p_age_years >= 18 then 'adult' else 'unknown' end;
  insert into public.cases(owner_user_id,subject_type)
    values (v_user_id,v_subject_type) returning id into v_case_id;
  insert into public.case_members(case_id,user_id,case_role,membership_status)
    values (v_case_id,v_user_id,'owner','active');
  insert into public.case_publications(case_id,public_name_or_alias,age_years,country,
    city_or_general_area,last_seen_date_approx,last_seen_area_general,public_description,
    clothing_description_public)
  values (v_case_id,p_public_name_or_alias,p_age_years,btrim(p_country),
    btrim(p_city_or_general_area),p_last_seen_date_approx,
    nullif(btrim(coalesce(p_last_seen_area_general,'')),''),btrim(p_public_description),
    nullif(btrim(coalesce(p_clothing_description_public,'')),''));
  return v_case_id;
end;
$$;

-- Vincula hasta cinco objetos cargados previamente en el bucket privado.
create function public.set_case_publication_images(
  p_case_id uuid, p_image_paths text[], p_primary_image_path text
)
returns void language plpgsql security definer set search_path = '' as $$
declare v_paths text[] := coalesce(p_image_paths,'{}'::text[]); v_user_id uuid := (select auth.uid());
  v_is_minor boolean; v_path text;
begin
  if v_user_id is null or not public.is_case_owner(p_case_id) then
    raise exception 'No tienes permiso para modificar estas fotos.';
  end if;
  if cardinality(v_paths) > 5 then raise exception 'Puedes guardar hasta cinco fotos.'; end if;
  if cardinality(v_paths) <> cardinality(array(select distinct unnest(v_paths))) then
    raise exception 'La lista contiene fotos duplicadas.';
  end if;
  select c.subject_type <> 'adult' into v_is_minor from public.cases c where c.id = p_case_id;
  if coalesce(v_is_minor, true) and cardinality(v_paths) > 0 then
    raise exception 'No se permiten fotos públicas en casos de menores.';
  end if;
  if p_primary_image_path is not null and not (p_primary_image_path = any(v_paths)) then
    raise exception 'La portada debe estar en la lista de fotos.';
  end if;
  foreach v_path in array v_paths loop
    if v_path not like v_user_id::text || '/' || p_case_id::text || '/%' then
      raise exception 'La ruta de la foto no corresponde a este caso.';
    end if;
    if not exists (select 1 from storage.objects o
      where o.bucket_id = 'case-public-images' and o.name = v_path) then
      raise exception 'No se encontró una de las fotos cargadas.';
    end if;
  end loop;
  update public.case_publications set public_image_paths = v_paths,
    primary_image_path = p_primary_image_path where case_id = p_case_id;
  if not found then raise exception 'La publicación no está disponible.'; end if;
end;
$$;

create function public.publish_case(p_case_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not public.is_case_owner(p_case_id) then
    raise exception 'Solo el Responsable puede publicar este caso.';
  end if;
  update public.case_publications set publication_status = 'published', published_at = now()
    where case_id = p_case_id and publication_status <> 'removed';
  if not found then raise exception 'La publicación no está disponible.'; end if;
  update public.cases set internal_status = 'active' where id = p_case_id;
end;
$$;

-- El dueño puede pausar o cerrar su publicación. La retirada por moderación se
-- reserva para una futura función administrativa asignada.
create function public.set_case_publication_status(p_case_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not public.is_case_owner(p_case_id) then
    raise exception 'Solo el Responsable puede cambiar el estado de su publicación.';
  end if;
  if p_status is null or p_status not in ('published','paused','closed') then
    raise exception 'Estado de publicación no permitido.';
  end if;
  update public.case_publications set publication_status = p_status,
    published_at = case when p_status = 'published' then coalesce(published_at, now()) else null end
    where case_id = p_case_id and publication_status <> 'removed';
  if not found then raise exception 'La publicación no está disponible.'; end if;
  update public.cases set internal_status = p_status where id = p_case_id;
end;
$$;

alter table public.cases enable row level security;
alter table public.case_members enable row level security;
alter table public.case_publications enable row level security;
revoke all on public.cases, public.case_members, public.case_publications from anon, authenticated;
grant select on public.cases, public.case_members, public.case_publications to authenticated;
grant update(public_name_or_alias,country,city_or_general_area,
  last_seen_date_approx,last_seen_area_general,public_description,clothing_description_public)
  on public.case_publications to authenticated;

create policy cases_read_owner_or_member on public.cases for select to authenticated
  using (owner_user_id = (select auth.uid()) or public.is_case_member(id));
create policy case_members_read_self_or_owner on public.case_members for select to authenticated
  using (user_id = (select auth.uid()) or public.is_case_owner(case_id));
create policy case_publications_read_published_or_member on public.case_publications
  for select to authenticated using (
    public.is_case_member(case_id)
    or public.can_read_public_case(case_id)
  );
create policy case_publications_update_owner on public.case_publications for update to authenticated
  using (public.is_case_owner(case_id)) with check (public.is_case_owner(case_id));

-- Bucket privado: la app entrega URL firmada tras validar el acceso.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('case-public-images','case-public-images',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
create policy case_images_upload_owner on storage.objects for insert to authenticated
  with check (bucket_id = 'case-public-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.cases c where c.id::text = (storage.foldername(name))[2]
      and c.owner_user_id = (select auth.uid())));
create policy case_images_read_published_or_member on storage.objects for select to authenticated
  using (bucket_id = 'case-public-images'
    and public.can_read_public_case_images((storage.foldername(name))[2]));
create policy case_images_delete_owner on storage.objects for delete to authenticated
  using (bucket_id = 'case-public-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.cases c where c.id::text = (storage.foldername(name))[2]
      and c.owner_user_id = (select auth.uid())));

revoke all on function public.is_case_member(uuid) from public,anon;
revoke all on function public.is_case_owner(uuid) from public,anon;
revoke all on function public.can_read_public_case(uuid) from public,anon;
revoke all on function public.can_read_public_case_images(text) from public,anon;
revoke all on function public.create_case_draft(smallint,text,text,text,date,text,text,text) from public,anon;
revoke all on function public.set_case_publication_images(uuid,text[],text) from public,anon;
revoke all on function public.publish_case(uuid) from public,anon;
revoke all on function public.set_case_publication_status(uuid,text) from public,anon;
grant execute on function public.is_case_member(uuid) to authenticated;
grant execute on function public.is_case_owner(uuid) to authenticated;
grant execute on function public.can_read_public_case(uuid) to authenticated;
grant execute on function public.can_read_public_case_images(text) to authenticated;
grant execute on function public.create_case_draft(smallint,text,text,text,date,text,text,text) to authenticated;
grant execute on function public.set_case_publication_images(uuid,text[],text) to authenticated;
grant execute on function public.publish_case(uuid) to authenticated;
grant execute on function public.set_case_publication_status(uuid,text) to authenticated;
commit;
