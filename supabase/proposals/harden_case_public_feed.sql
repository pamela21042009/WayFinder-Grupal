-- PROPUESTA LOCAL; no ejecutar en main/PRODUCTION sin validar permisos y RLS.
-- Reemplaza la vista Security Definer por una vista que respeta RLS y expone
-- solo estados publicables. Los campos más sensibles de casos menores quedan nulos.
-- Requiere que anon tenga SELECT y políticas públicas estrechas en las tablas usadas.

create or replace view public.case_public_feed
with (security_invoker = true)
as
select
  cp.case_id,
  case when c.internal_status = 'located' then 'located' else 'active' end::text as internal_status,
  cp.publication_status,
  case when cp.is_minor_limited then 'Persona menor de edad' else cp.public_name_or_alias end as public_name_or_alias,
  case when cp.is_minor_limited then null else cp.age_years end as age_years,
  cp.country,
  case when cp.is_minor_limited then null else cp.city_or_general_area end as city_or_general_area,
  case when cp.is_minor_limited then null else cp.last_seen_date_approx end as last_seen_date_approx,
  case when cp.is_minor_limited then null else cp.last_seen_area_general end as last_seen_area_general,
  case when cp.is_minor_limited then null else cp.public_description end as public_description,
  case when cp.is_minor_limited then null else cp.clothing_description_public end as clothing_description_public,
  case when cp.is_minor_limited then null else cp.public_image_paths end as public_image_paths,
  case when cp.is_minor_limited then null else cp.primary_image_path end as primary_image_path,
  cp.is_minor_limited,
  cp.published_at,
  p.display_name as publisher_display_name,
  p.username as publisher_username,
  p.avatar_public_path as publisher_avatar_public_path
from public.case_publications cp
join public.cases c on c.id = cp.case_id
join public.profiles p on p.user_id = c.owner_user_id
where cp.publication_status = 'published'
  and c.internal_status in ('active', 'located');
