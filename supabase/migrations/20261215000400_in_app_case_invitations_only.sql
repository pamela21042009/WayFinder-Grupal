-- Las invitaciones se dirigen a cuentas existentes y se responden desde la app.
begin;

alter table public.case_invitations alter column token_hash drop not null;

alter table public.notifications drop constraint if exists notifications_event_type_check;
alter table public.notifications add constraint notifications_event_type_check check (event_type in (
  'new_follower','case_followed_update','case_comment','comment_reply','case_reaction',
  'comment_reaction','message_request','message_request_accepted','new_message','case_invitation'
));

create or replace function public.create_case_invitation(p_case_id uuid,p_email text,p_token_hash text) returns uuid
language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare v_id uuid; v_email text; v_recipient uuid;
begin
  if auth.uid() is null or not public.is_case_role_member(p_case_id,array['owner']::text[]) then raise exception 'case_owner_required'; end if;
  v_email := lower(trim(p_email));
  if length(v_email) not between 3 and 320 then raise exception 'invalid_invitation'; end if;
  if exists (select 1 from auth.users where id=auth.uid() and lower(email)=v_email) then raise exception 'cannot_invite_self'; end if;
  select id into v_recipient from auth.users where lower(email)=v_email and email_confirmed_at is not null limit 1;
  if v_recipient is null then raise exception 'invited_user_not_found'; end if;
  if exists (select 1 from public.case_invitations where case_id=p_case_id and lower(invited_email)=v_email and status='pending' and expires_at>now()) then
    raise exception 'invitation_already_pending';
  end if;

  insert into public.case_invitations(case_id,invited_email,token_hash,expires_at,invited_by)
  values(p_case_id,v_email,p_token_hash,now()+interval '7 days',auth.uid()) returning id into v_id;
  insert into public.case_audit_log(case_id,actor_user_id,action,entity_type,entity_id,safe_change_summary)
  values(p_case_id,auth.uid(),'invitation_created','case_invitation',v_id::text,'Se creó una invitación de Editor');

  if v_recipient<>auth.uid() then
    insert into public.notifications(recipient_user_id,actor_user_id,event_type,safe_reference_id)
    values(v_recipient,auth.uid(),'case_invitation',v_id);
  end if;
  return v_id;
end $$;

create or replace function public.list_my_case_invitations()
returns table(invitation_id uuid,case_id uuid,case_label text,inviter_name text,created_at timestamptz,expires_at timestamptz)
language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare v_email text;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select lower(email) into v_email from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if v_email is null then raise exception 'verified_email_required'; end if;

  insert into public.notifications(recipient_user_id,actor_user_id,event_type,safe_reference_id)
  select auth.uid(),i.invited_by,'case_invitation',i.id
  from public.case_invitations i
  where lower(i.invited_email)=v_email and i.status='pending' and i.expires_at>now()
    and not exists (select 1 from public.notifications n
      where n.recipient_user_id=auth.uid() and n.event_type='case_invitation' and n.safe_reference_id=i.id);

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

create or replace function public.respond_my_case_invitation(p_invitation_id uuid,p_accept boolean) returns uuid
language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare v_inv public.case_invitations; v_email text;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select lower(email) into v_email from auth.users where id=auth.uid() and email_confirmed_at is not null;
  select * into v_inv from public.case_invitations
    where id=p_invitation_id and status='pending' and expires_at>now() for update;
  if v_email is null or v_inv.id is null or lower(v_inv.invited_email)<>v_email then raise exception 'invitation_invalid'; end if;
  if p_accept then
    insert into public.case_members(case_id,user_id,case_role,membership_status)
      values(v_inv.case_id,auth.uid(),'editor','active')
      on conflict(case_id,user_id) do update set case_role='editor',membership_status='active';
    update public.case_invitations set status='accepted',responded_at=now() where id=v_inv.id;
    insert into public.case_audit_log(case_id,actor_user_id,action,entity_type,entity_id,safe_change_summary)
      values(v_inv.case_id,auth.uid(),'invitation_accepted','case_member',auth.uid()::text,'Invitación aceptada');
  else
    update public.case_invitations set status='rejected',responded_at=now() where id=v_inv.id;
    insert into public.case_audit_log(case_id,actor_user_id,action,entity_type,entity_id,safe_change_summary)
      values(v_inv.case_id,auth.uid(),'invitation_rejected','case_invitation',v_inv.id::text,'Invitación rechazada');
  end if;
  return v_inv.case_id;
end $$;

revoke all on function public.list_my_case_invitations() from public,anon;
grant execute on function public.list_my_case_invitations() to authenticated;
revoke all on function public.respond_my_case_invitation(uuid,boolean) from public,anon;
grant execute on function public.respond_my_case_invitation(uuid,boolean) to authenticated;
revoke all on function public.create_case_invitation(uuid,text,text) from public,anon;
grant execute on function public.create_case_invitation(uuid,text,text) to authenticated;
revoke all on function public.respond_case_invitation(text,boolean) from public,anon,authenticated;

commit;
