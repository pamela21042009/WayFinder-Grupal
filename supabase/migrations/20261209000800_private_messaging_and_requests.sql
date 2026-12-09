-- Mensajes privados 1:1. Depende de profiles y de la migración social 007.
begin;

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  requester_user_id uuid not null references auth.users(id) on delete cascade,
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','active','declined','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_user_id <> recipient_user_id)
);
create unique index conversations_pair_pending_active on public.conversations
  (least(requester_user_id,recipient_user_id), greatest(requester_user_id,recipient_user_id))
  where status in ('pending','active');

create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  last_read_at timestamptz,
  joined_at timestamptz not null default now(),
  primary key (conversation_id,user_id)
);
create index conversation_members_user_idx on public.conversation_members(user_id,joined_at desc);
alter table public.notifications add constraint notifications_conversation_id_fkey
  foreign key (conversation_id) references public.conversations(id) on delete cascade;

create function public.set_profile_block(p_username text,p_block boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := (select auth.uid()); v_target uuid;
begin
  if v_actor is null then raise exception 'Inicia sesión para administrar perfiles bloqueados.'; end if;
  select user_id into v_target from public.profiles
    where username = lower(btrim(regexp_replace(coalesce(p_username,''),'^@','')));
  if v_target is null or v_target = v_actor then raise exception 'El perfil no está disponible.'; end if;
  if p_block then
    insert into public.blocked_profiles(blocker_user_id,blocked_user_id) values(v_actor,v_target)
      on conflict do nothing;
    delete from public.user_follows where (follower_user_id = v_actor and followed_user_id = v_target)
      or (follower_user_id = v_target and followed_user_id = v_actor);
    update public.conversations set status = 'closed',updated_at = now()
      where status in ('pending','active') and (
        (requester_user_id = v_actor and recipient_user_id = v_target)
        or (requester_user_id = v_target and recipient_user_id = v_actor));
  else
    delete from public.blocked_profiles where blocker_user_id = v_actor and blocked_user_id = v_target;
  end if;
end;
$$;

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text check (body is null or char_length(body) between 1 and 4000),
  attachment_path text,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  check (nullif(btrim(coalesce(body,'')),'') is not null or attachment_path is not null)
);
create index messages_conversation_created_idx on public.messages(conversation_id,created_at desc);

create function public.enforce_message_sender()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_conversation public.conversations%rowtype;
begin
  select * into v_conversation from public.conversations where id = new.conversation_id;
  if not found or v_conversation.status <> 'active'
    or new.sender_user_id not in (v_conversation.requester_user_id,v_conversation.recipient_user_id) then
    raise exception 'La conversación no está disponible para enviar mensajes.';
  end if;
  if public.is_blocked_between(v_conversation.requester_user_id,v_conversation.recipient_user_id) then
    raise exception 'La conversación no está disponible.';
  end if;
  return new;
end;
$$;
create trigger messages_validate_sender before insert on public.messages
  for each row execute function public.enforce_message_sender();

create function public.notify_message_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_recipient uuid;
begin
  select case when c.requester_user_id = new.sender_user_id then c.recipient_user_id else c.requester_user_id end
    into v_recipient from public.conversations c where c.id = new.conversation_id and c.status = 'active';
  if v_recipient is not null and public.notification_allowed(v_recipient,'directMessages') then
    insert into public.notifications(recipient_user_id,actor_user_id,event_type,conversation_id,safe_reference_id)
      values(v_recipient,new.sender_user_id,'new_message',new.conversation_id,new.id);
  end if;
  return new;
end;
$$;
create trigger messages_notify after insert on public.messages for each row execute function public.notify_message_activity();

create function public.create_message_request(p_recipient_user_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_requester uuid := (select auth.uid()); v_id uuid; v_existing public.conversations%rowtype;
        v_mutual boolean;
begin
  if v_requester is null or p_recipient_user_id is null or p_recipient_user_id = v_requester then
    raise exception 'Selecciona un perfil válido.';
  end if;
  if not exists(select 1 from public.account_eligibility where user_id = v_requester) then
    raise exception 'La cuenta no puede enviar mensajes.';
  end if;
  if not exists(select 1 from public.profiles where user_id = p_recipient_user_id)
    or public.is_blocked_between(v_requester,p_recipient_user_id) then
    raise exception 'No se pudo iniciar la conversación.';
  end if;
  select * into v_existing from public.conversations c where
    least(c.requester_user_id,c.recipient_user_id) = least(v_requester,p_recipient_user_id)
    and greatest(c.requester_user_id,c.recipient_user_id) = greatest(v_requester,p_recipient_user_id)
    and c.status in ('pending','active') limit 1;
  if found then return v_existing.id; end if;

  select exists(select 1 from public.user_follows a where a.follower_user_id = v_requester and a.followed_user_id = p_recipient_user_id)
    and exists(select 1 from public.user_follows b where b.follower_user_id = p_recipient_user_id and b.followed_user_id = v_requester)
    into v_mutual;
  if not v_mutual and not exists(select 1 from public.user_follows a
      where a.follower_user_id = v_requester and a.followed_user_id = p_recipient_user_id) then
    raise exception 'Sigue este perfil antes de enviar una solicitud de mensaje.';
  end if;
  insert into public.conversations(requester_user_id,recipient_user_id,status)
    values(v_requester,p_recipient_user_id,case when v_mutual then 'active' else 'pending' end)
    returning id into v_id;
  insert into public.conversation_members(conversation_id,user_id) values(v_id,v_requester),(v_id,p_recipient_user_id);
  if not v_mutual and public.notification_allowed(p_recipient_user_id,'directMessages') then
    insert into public.notifications(recipient_user_id,actor_user_id,event_type,conversation_id,safe_reference_id)
      values(p_recipient_user_id,v_requester,'message_request',v_id,v_id);
  end if;
  return v_id;
end;
$$;

create function public.respond_to_message_request(p_conversation_id uuid,p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select auth.uid()); v_requester uuid; v_status text;
begin
  select requester_user_id,status into v_requester,v_status from public.conversations
    where id = p_conversation_id and recipient_user_id = v_user for update;
  if not found or v_status <> 'pending' then raise exception 'La solicitud ya no está pendiente.'; end if;
  if public.is_blocked_between(v_user,v_requester) then raise exception 'La solicitud no está disponible.'; end if;
  update public.conversations set status = case when p_accept then 'active' else 'declined' end,
    updated_at = now() where id = p_conversation_id;
  if p_accept and public.notification_allowed(v_requester,'directMessages') then
    insert into public.notifications(recipient_user_id,actor_user_id,event_type,conversation_id,safe_reference_id)
      values(v_requester,v_user,'message_request_accepted',p_conversation_id,p_conversation_id);
  end if;
end;
$$;

create function public.cancel_message_request(p_conversation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations set status = 'closed',updated_at = now()
    where id = p_conversation_id and requester_user_id = (select auth.uid()) and status = 'pending';
  if not found then raise exception 'No se pudo cancelar la solicitud.'; end if;
end;
$$;

create function public.send_private_message(p_conversation_id uuid,p_body text,p_attachment_path text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_body text := nullif(btrim(coalesce(p_body,'')),''); v_user uuid := (select auth.uid());
begin
  if v_body is not null and char_length(v_body) > 4000 then raise exception 'El mensaje no puede superar 4000 caracteres.'; end if;
  if v_body is null and p_attachment_path is null then raise exception 'Escribe un mensaje o adjunta una imagen.'; end if;
  if not exists(select 1 from public.conversation_members cm join public.conversations c on c.id = cm.conversation_id
    where cm.conversation_id = p_conversation_id and cm.user_id = v_user and c.status = 'active') then
    raise exception 'No tienes acceso a esta conversación.';
  end if;
  if p_attachment_path is not null and (split_part(p_attachment_path,'/',1) <> p_conversation_id::text
      or split_part(p_attachment_path,'/',2) <> v_user::text
      or not exists(select 1 from storage.objects o where o.bucket_id = 'message-media' and o.name = p_attachment_path)) then
    raise exception 'El archivo adjunto no está disponible.';
  end if;
  insert into public.messages(conversation_id,sender_user_id,body,attachment_path)
    values(p_conversation_id,v_user,v_body,p_attachment_path) returning id into v_id;
  update public.conversations set updated_at = now() where id = p_conversation_id;
  return v_id;
end;
$$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('message-media','message-media',false,10485760,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false,file_size_limit = excluded.file_size_limit,allowed_mime_types = excluded.allowed_mime_types;
create policy message_media_upload_participant on storage.objects for insert to authenticated with check (
  bucket_id = 'message-media' and (storage.foldername(name))[2] = (select auth.uid())::text
  and exists(select 1 from public.conversations c join public.conversation_members cm on cm.conversation_id = c.id
    where c.id::text = (storage.foldername(name))[1] and c.status = 'active' and cm.user_id = (select auth.uid())));
create policy message_media_read_participant on storage.objects for select to authenticated using (
  bucket_id = 'message-media' and exists(select 1 from public.conversations c join public.conversation_members cm on cm.conversation_id = c.id
    where c.id::text = (storage.foldername(name))[1] and c.status = 'active' and cm.user_id = (select auth.uid())));
create policy message_media_delete_owner on storage.objects for delete to authenticated using (
  bucket_id = 'message-media' and (storage.foldername(name))[2] = (select auth.uid())::text);

create function public.mark_conversation_read(p_conversation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.conversation_members set last_read_at = now()
    where conversation_id = p_conversation_id and user_id = (select auth.uid());
  if not found then raise exception 'No tienes acceso a esta conversación.'; end if;
  update public.notifications set read_at = now()
    where recipient_user_id = (select auth.uid()) and conversation_id = p_conversation_id and read_at is null;
end;
$$;

alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
revoke all on public.conversations,public.conversation_members,public.messages from anon,authenticated;
grant select on public.conversations,public.conversation_members,public.messages to authenticated;

create policy conversations_read_participants on public.conversations for select to authenticated using (
  (requester_user_id = (select auth.uid()) or recipient_user_id = (select auth.uid()))
  and not public.is_blocked_between(requester_user_id,recipient_user_id));
create policy conversation_members_read_own_row on public.conversation_members for select to authenticated using (
  user_id = (select auth.uid()));
create policy messages_read_participants on public.messages for select to authenticated using (
  exists(select 1 from public.conversation_members cm join public.conversations c on c.id = cm.conversation_id
    where cm.conversation_id = messages.conversation_id and cm.user_id = (select auth.uid()) and c.status = 'active'));

revoke insert,delete on public.blocked_profiles from authenticated;

revoke all on function public.enforce_message_sender() from public,anon,authenticated;
revoke all on function public.notify_message_activity() from public,anon,authenticated;
revoke all on function public.create_message_request(uuid) from public,anon;
revoke all on function public.respond_to_message_request(uuid,boolean) from public,anon;
revoke all on function public.cancel_message_request(uuid) from public,anon;
revoke all on function public.send_private_message(uuid,text,text) from public,anon;
revoke all on function public.mark_conversation_read(uuid) from public,anon;
revoke all on function public.set_profile_block(text,boolean) from public,anon;
grant execute on function public.create_message_request(uuid) to authenticated;
grant execute on function public.respond_to_message_request(uuid,boolean) to authenticated;
grant execute on function public.cancel_message_request(uuid) to authenticated;
grant execute on function public.send_private_message(uuid,text,text) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.set_profile_block(text,boolean) to authenticated;
commit;
