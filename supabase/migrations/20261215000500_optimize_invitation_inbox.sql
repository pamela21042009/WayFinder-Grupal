-- Mueve la creación de avisos históricos fuera de la lectura y acelera las búsquedas.
begin;

create index if not exists case_invitations_invitee_pending_idx
  on public.case_invitations (lower(invited_email), created_at desc)
  where status='pending';

create index if not exists notifications_invitation_inbox_idx
  on public.notifications (recipient_user_id, safe_reference_id)
  where event_type='case_invitation';

-- Crear una sola vez los avisos de invitaciones pendientes que ya existían.
insert into public.notifications(recipient_user_id,actor_user_id,event_type,safe_reference_id)
select u.id,i.invited_by,'case_invitation',i.id
from public.case_invitations i
join auth.users u on lower(u.email)=lower(i.invited_email) and u.email_confirmed_at is not null
where i.status='pending' and i.expires_at>now() and i.invited_by<>u.id
  and not exists (
    select 1 from public.notifications n
    where n.recipient_user_id=u.id and n.event_type='case_invitation' and n.safe_reference_id=i.id
  );

create or replace function public.list_my_case_invitations()
returns table(invitation_id uuid,case_id uuid,case_label text,inviter_name text,created_at timestamptz,expires_at timestamptz)
language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare v_email text;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select lower(email) into v_email from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if v_email is null then raise exception 'verified_email_required'; end if;

  return query
  select i.id,i.case_id,
    case when cp.publication_status='published' and nullif(btrim(cp.public_name_or_alias),'') is not null
      then cp.public_name_or_alias else 'Expediente privado' end,
    coalesce(nullif(btrim(p.display_name),''),nullif(btrim(p.username),''),'Responsable del caso'),
    i.created_at,i.expires_at
  from public.case_invitations i
  left join public.case_publications cp on cp.case_id=i.case_id
  left join public.profiles p on p.user_id=i.invited_by
  where lower(i.invited_email)=v_email and i.status='pending'
  order by i.created_at desc;
end $$;

commit;
