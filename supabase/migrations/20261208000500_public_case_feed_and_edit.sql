-- Contrato de lectura y edición para conectar feed, detalle y formulario.
-- Requiere 20261208000400_public_cases_and_publications.sql.
begin;

create or replace view public.case_public_feed
with (security_invoker = false)
as
select
  cp.case_id,
  c.internal_status,
  cp.publication_status,
  cp.public_name_or_alias,
  cp.age_years,
  cp.country,
  cp.city_or_general_area,
  cp.last_seen_date_approx,
  cp.last_seen_area_general,
  cp.public_description,
  cp.clothing_description_public,
  cp.public_image_paths,
  cp.primary_image_path,
  cp.is_minor_limited,
  cp.published_at,
  p.display_name as publisher_display_name,
  p.username as publisher_username,
  p.avatar_public_path as publisher_avatar_public_path
from public.case_publications cp
join public.cases c on c.id = cp.case_id
join public.profiles p on p.user_id = c.owner_user_id
where cp.publication_status = 'published'
  and c.internal_status <> 'closed';

revoke all on public.case_public_feed from public, anon;
grant select on public.case_public_feed to authenticated;

-- Keep unknown-age cases limited without labelling them as minors.
create or replace function public.enforce_public_case_projection()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_subject_type text;
begin
  select c.subject_type into v_subject_type from public.cases c where c.id = new.case_id;
  if not found then raise exception 'El caso asociado no existe.'; end if;
  if v_subject_type = 'minor' then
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
  elsif v_subject_type = 'unknown' then
    new.is_minor_limited := true;
    new.public_name_or_alias := 'Persona de edad no indicada';
    new.age_years := null;
    new.city_or_general_area := 'Ubicación general';
    new.last_seen_date_approx := null;
    new.last_seen_area_general := null;
    new.public_description := 'La publicación está limitada porque no se indicó una edad aproximada.';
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

-- Actualiza el borrador del dueño y su lista de imágenes de forma transaccional.
create or replace function public.update_case_publication(
  p_case_id uuid,
  p_age_years smallint,
  p_public_name_or_alias text,
  p_country text,
  p_city_or_general_area text,
  p_last_seen_date_approx date,
  p_last_seen_area_general text,
  p_public_description text,
  p_clothing_description_public text,
  p_image_paths text[],
  p_primary_image_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_paths text[] := coalesce(p_image_paths, '{}'::text[]);
  v_path text;
  v_subject_type text;
begin
  if v_user_id is null or not public.is_case_owner(p_case_id) then
    raise exception 'Solo el Responsable puede editar este caso.';
  end if;
  if p_age_years is not null and p_age_years not between 0 and 120 then
    raise exception 'La edad debe estar entre 0 y 120 años.';
  end if;
  v_subject_type := case when p_age_years < 18 then 'minor'
    when p_age_years >= 18 then 'adult' else 'unknown' end;
  if (v_subject_type = 'adult' and p_last_seen_date_approx is null)
    or p_last_seen_date_approx > current_date then
    raise exception 'Revisa la fecha aproximada del caso.';
  end if;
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
  if cardinality(v_paths) > 5
    or cardinality(v_paths) <> cardinality(array(select distinct unnest(v_paths))) then
    raise exception 'Selecciona como máximo cinco fotos sin repetirlas.';
  end if;
  if p_primary_image_path is not null and not (p_primary_image_path = any(v_paths)) then
    raise exception 'La foto de portada debe estar en la lista.';
  end if;

  if v_subject_type <> 'adult' and cardinality(v_paths) > 0 then
    raise exception 'No se permiten fotos públicas si la edad es menor de edad o desconocida.';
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

  update public.cases set subject_type = v_subject_type where id = p_case_id;
  update public.case_publications set
    public_name_or_alias = p_public_name_or_alias,
    age_years = p_age_years,
    country = btrim(p_country),
    city_or_general_area = btrim(p_city_or_general_area),
    last_seen_date_approx = p_last_seen_date_approx,
    last_seen_area_general = nullif(btrim(coalesce(p_last_seen_area_general,'')),''),
    public_description = btrim(p_public_description),
    clothing_description_public = nullif(btrim(coalesce(p_clothing_description_public,'')),''),
    public_image_paths = v_paths,
    primary_image_path = p_primary_image_path
  where case_id = p_case_id;
  if not found then raise exception 'La publicación no está disponible.'; end if;
end;
$$;

revoke all on function public.update_case_publication(uuid,smallint,text,text,text,date,text,text,text,text[],text)
  from public, anon;
grant execute on function public.update_case_publication(uuid,smallint,text,text,text,date,text,text,text,text[],text)
  to authenticated;

commit;
