-- Interacciones sociales V1: comentarios, reacciones, seguimientos, guardados,
-- bloqueos y avisos. Depende de profiles, cases y case_publications (001 y 004).
begin;

create table public.blocked_profiles (
  blocker_user_id uuid not null references auth.users(id) on delete cascade,
  blocked_user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_user_id, blocked_user_id),
  check (blocker_user_id <> blocked_user_id)
);

create table public.user_follows (
  follower_user_id uuid not null references auth.users(id) on delete cascade,
  followed_user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_user_id, followed_user_id),
  check (follower_user_id <> followed_user_id)
);
create index user_follows_followed_idx on public.user_follows(followed_user_id, created_at desc);

create table public.case_follows (
  follower_user_id uuid not null references auth.users(id) on delete cascade,
  case_id uuid not null references public.case_publications(case_id) on delete cascade,
  notifications_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (follower_user_id, case_id)
);
create index case_follows_case_idx on public.case_follows(case_id, created_at desc);

create table public.case_public_updates (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.case_publications(case_id) on delete cascade,
  author_user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body_public text not null check (char_length(btrim(body_public)) between 5 and 1000),
  publication_status text not null default 'draft' check (publication_status in ('draft','published','removed')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((publication_status = 'published' and published_at is not null) or publication_status <> 'published')
);
create index case_public_updates_feed_idx on public.case_public_updates(published_at desc) where publication_status = 'published';

create table public.saved_cases (
  user_id uuid not null references auth.users(id) on delete cascade,
  case_id uuid not null references public.case_publications(case_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, case_id)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.case_publications(case_id) on delete cascade,
  author_user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  parent_id uuid references public.comments(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  status text not null default 'active' check (status in ('active','hidden','removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index comments_case_created_idx on public.comments(case_id, created_at desc) where status = 'active';
create index comments_parent_created_idx on public.comments(parent_id, created_at) where status = 'active';

create function public.enforce_public_comment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_parent public.comments%rowtype;
begin
  if not exists (select 1 from public.case_publications cp
      where cp.case_id = new.case_id and cp.publication_status = 'published') then
    raise exception 'La publicación no está disponible para comentarios.';
  end if;
  if exists (select 1 from public.blocked_profiles bp
      where (bp.blocker_user_id = new.author_user_id and bp.blocked_user_id = (select c.owner_user_id from public.cases c where c.id = new.case_id))
         or (bp.blocker_user_id = (select c.owner_user_id from public.cases c where c.id = new.case_id) and bp.blocked_user_id = new.author_user_id)) then
    raise exception 'No se puede comentar en esta publicación.';
  end if;
  if new.parent_id is not null then
    select * into v_parent from public.comments where id = new.parent_id and status = 'active';
    if not found or v_parent.case_id <> new.case_id then
      raise exception 'La respuesta debe pertenecer a un comentario activo del mismo caso.';
    end if;
    if v_parent.parent_id is not null then raise exception 'Las respuestas no admiten otro nivel de anidación.'; end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger comments_validate_publication before insert or update on public.comments
  for each row execute function public.enforce_public_comment();

-- Una reacción apunta a una publicación o a un comentario, nunca a ambos.
create table public.reactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  case_id uuid references public.case_publications(case_id) on delete cascade,
  comment_id uuid references public.comments(id) on delete cascade,
  reaction_type text not null default 'like' check (reaction_type = 'like'),
  created_at timestamptz not null default now(),
  check ((case_id is not null)::integer + (comment_id is not null)::integer = 1)
);
create unique index reactions_case_unique on public.reactions(user_id, case_id) where case_id is not null;
create unique index reactions_comment_unique on public.reactions(user_id, comment_id) where comment_id is not null;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  event_type text not null check (event_type in (
    'new_follower','case_followed_update','case_comment','comment_reply','case_reaction',
    'comment_reaction','message_request','message_request_accepted','new_message'
  )),
  case_id uuid references public.case_publications(case_id) on delete cascade,
  comment_id uuid references public.comments(id) on delete cascade,
  conversation_id uuid,
  safe_reference_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (actor_user_id is null or actor_user_id <> recipient_user_id)
);
create index notifications_recipient_created_idx on public.notifications(recipient_user_id, created_at desc);
create index notifications_unread_idx on public.notifications(recipient_user_id, created_at desc) where read_at is null;

create table public.notification_preferences (
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in (
    'general','likes','comments','followers','mentions','caseAlerts','caseUpdates','caseReviews',
    'directMessages','groupMessages','appUpdates','recommendations'
  )),
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id,category)
);

create function public.notification_allowed(p_user_id uuid,p_category text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select enabled from public.notification_preferences where user_id = p_user_id and category = 'general'),true)
    and coalesce((select enabled from public.notification_preferences where user_id = p_user_id and category = p_category),true);
$$;

create function public.save_case_public_update(p_case_id uuid,p_body text,p_publish boolean default true,p_update_id uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select auth.uid()); v_id uuid; v_body text := btrim(coalesce(p_body,''));
begin
  if v_user is null or not public.is_case_owner(p_case_id) then raise exception 'Solo el Responsable puede preparar actualizaciones públicas.'; end if;
  if char_length(v_body) not between 5 and 1000 then raise exception 'La actualización debe tener entre 5 y 1000 caracteres.'; end if;
  if not exists(select 1 from public.case_publications cp where cp.case_id = p_case_id and cp.publication_status = 'published') then
    raise exception 'Publica el caso antes de agregar una actualización.';
  end if;
  if p_update_id is null then
    insert into public.case_public_updates(case_id,author_user_id,body_public,publication_status,published_at)
      values(p_case_id,v_user,v_body,case when p_publish then 'published' else 'draft' end,case when p_publish then now() else null end)
      returning id into v_id;
  else
    update public.case_public_updates set body_public = v_body,
      publication_status = case when p_publish then 'published' else 'draft' end,
      published_at = case when p_publish then coalesce(published_at,now()) else null end,
      updated_at = now()
      where id = p_update_id and case_id = p_case_id and author_user_id = v_user and publication_status <> 'removed'
      returning id into v_id;
    if not found then raise exception 'La actualización no está disponible.'; end if;
  end if;
  return v_id;
end;
$$;

create function public.is_blocked_between(p_left uuid, p_right uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocked_profiles b
    where (b.blocker_user_id = p_left and b.blocked_user_id = p_right)
       or (b.blocker_user_id = p_right and b.blocked_user_id = p_left));
$$;

create function public.notify_social_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_recipient uuid; v_type text; v_case uuid; v_parent uuid;
begin
  if tg_table_name = 'user_follows' then
    if public.is_blocked_between(new.follower_user_id, new.followed_user_id) then return new; end if;
    if public.notification_allowed(new.followed_user_id,'followers') then
      insert into public.notifications(recipient_user_id,actor_user_id,event_type,safe_reference_id)
        values(new.followed_user_id,new.follower_user_id,'new_follower',new.follower_user_id);
    end if;
  elsif tg_table_name = 'comments' then
    select c.owner_user_id into v_owner from public.cases c where c.id = new.case_id;
    v_recipient := v_owner;
    v_type := 'case_comment';
    if new.parent_id is not null then
      select author_user_id into v_recipient from public.comments where id = new.parent_id;
      v_type := 'comment_reply';
    end if;
    if v_recipient is not null and v_recipient <> new.author_user_id
      and public.notification_allowed(v_recipient,'comments')
      and not public.is_blocked_between(new.author_user_id,v_recipient) then
      insert into public.notifications(recipient_user_id,actor_user_id,event_type,case_id,comment_id)
        values(v_recipient,new.author_user_id,v_type,new.case_id,new.id);
    end if;
  elsif tg_table_name = 'reactions' then
    if new.case_id is not null then
      select c.owner_user_id into v_recipient from public.cases c where c.id = new.case_id;
      v_case := new.case_id; v_type := 'case_reaction';
    else
      select author_user_id,case_id into v_recipient,v_case from public.comments where id = new.comment_id;
      v_type := 'comment_reaction';
    end if;
    if v_recipient is not null and v_recipient <> new.user_id
      and public.notification_allowed(v_recipient,'likes')
      and not public.is_blocked_between(new.user_id,v_recipient) then
      insert into public.notifications(recipient_user_id,actor_user_id,event_type,case_id,comment_id)
        values(v_recipient,new.user_id,v_type,v_case,new.comment_id);
    end if;
  elsif tg_table_name = 'case_public_updates' then
    insert into public.notifications(recipient_user_id,actor_user_id,event_type,case_id,safe_reference_id)
      select cf.follower_user_id,new.author_user_id,'case_followed_update',new.case_id,new.id
      from public.case_follows cf where cf.case_id = new.case_id and cf.notifications_enabled
        and public.notification_allowed(cf.follower_user_id,'caseUpdates')
        and cf.follower_user_id <> new.author_user_id;
  end if;
  return new;
end;
$$;
create trigger user_follows_notify after insert on public.user_follows for each row execute function public.notify_social_activity();
create trigger comments_notify after insert on public.comments for each row when (new.status = 'active') execute function public.notify_social_activity();
create trigger reactions_notify after insert on public.reactions for each row execute function public.notify_social_activity();
create trigger case_updates_notify_insert after insert on public.case_public_updates
  for each row when (new.publication_status = 'published') execute function public.notify_social_activity();
create trigger case_updates_notify_publish after update of publication_status on public.case_public_updates
  for each row when (old.publication_status <> new.publication_status and new.publication_status = 'published')
  execute function public.notify_social_activity();

alter table public.blocked_profiles enable row level security;
alter table public.user_follows enable row level security;
alter table public.case_follows enable row level security;
alter table public.case_public_updates enable row level security;
alter table public.saved_cases enable row level security;
alter table public.comments enable row level security;
alter table public.reactions enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;

revoke all on public.blocked_profiles,public.user_follows,public.case_follows,public.saved_cases,public.comments,public.reactions,public.notifications,public.notification_preferences,public.case_public_updates from anon,authenticated;
grant select,insert,delete on public.blocked_profiles,public.user_follows,public.case_follows,public.saved_cases,public.reactions to authenticated;
grant update(notifications_enabled) on public.case_follows to authenticated;
grant select,insert,delete on public.comments to authenticated;
grant update(body) on public.comments to authenticated;
grant update(body) on public.comments to authenticated;
grant select on public.case_public_updates to authenticated;
grant select on public.notifications to authenticated;
grant update(read_at) on public.notifications to authenticated;
grant select,insert,update,delete on public.notification_preferences to authenticated;

create policy blocked_profiles_self on public.blocked_profiles for select to authenticated using (blocker_user_id = (select auth.uid()));
create policy blocked_profiles_add_self on public.blocked_profiles for insert to authenticated with check (blocker_user_id = (select auth.uid()));
create policy blocked_profiles_remove_self on public.blocked_profiles for delete to authenticated using (blocker_user_id = (select auth.uid()));

create policy user_follows_read_involved on public.user_follows for select to authenticated using (
  follower_user_id = (select auth.uid()) or followed_user_id = (select auth.uid()));
create policy user_follows_add_self on public.user_follows for insert to authenticated with check (
  follower_user_id = (select auth.uid()) and not public.is_blocked_between(follower_user_id,followed_user_id));
create policy user_follows_remove_self_or_remove_follower on public.user_follows for delete to authenticated using (
  follower_user_id = (select auth.uid()) or followed_user_id = (select auth.uid()));

create policy case_follows_read_self on public.case_follows for select to authenticated using (follower_user_id = (select auth.uid()));
create policy case_follows_add_self on public.case_follows for insert to authenticated with check (
  follower_user_id = (select auth.uid()) and public.can_read_public_case(case_id)
  and not public.is_case_owner(case_id));
create policy case_follows_update_self on public.case_follows for update to authenticated using (follower_user_id = (select auth.uid())) with check (follower_user_id = (select auth.uid()));
create policy case_follows_remove_self on public.case_follows for delete to authenticated using (follower_user_id = (select auth.uid()));
create policy case_updates_read_public_or_owner on public.case_public_updates for select to authenticated using (
  (publication_status = 'published' and public.can_read_public_case(case_id)) or public.is_case_owner(case_id));

create policy saved_cases_read_self on public.saved_cases for select to authenticated using (user_id = (select auth.uid()));
create policy saved_cases_add_self on public.saved_cases for insert to authenticated with check (user_id = (select auth.uid()) and public.can_read_public_case(case_id));
create policy saved_cases_remove_self on public.saved_cases for delete to authenticated using (user_id = (select auth.uid()));

create policy comments_read_public on public.comments for select to authenticated using (
  status = 'active' and public.can_read_public_case(case_id)
  and not exists (select 1 from public.blocked_profiles b where
    (b.blocker_user_id = (select auth.uid()) and b.blocked_user_id = author_user_id)
    or (b.blocker_user_id = author_user_id and b.blocked_user_id = (select auth.uid()))));
create policy comments_add_self on public.comments for insert to authenticated with check (
  author_user_id = (select auth.uid()) and status = 'active' and public.can_read_public_case(case_id)
  and exists (select 1 from public.account_eligibility e where e.user_id = (select auth.uid()))
  and not public.is_blocked_between((select auth.uid()),(select c.owner_user_id from public.cases c where c.id = case_id)));
create policy comments_edit_self on public.comments for update to authenticated using (author_user_id = (select auth.uid()) and status = 'active') with check (author_user_id = (select auth.uid()) and status = 'active');
create policy comments_remove_self on public.comments for delete to authenticated using (author_user_id = (select auth.uid()));

create policy reactions_read_self on public.reactions for select to authenticated using (user_id = (select auth.uid()));
create policy reactions_add_self on public.reactions for insert to authenticated with check (
  user_id = (select auth.uid()) and exists (select 1 from public.account_eligibility e where e.user_id = (select auth.uid()))
  and ((case_id is not null and public.can_read_public_case(case_id))
    or (comment_id is not null and exists (select 1 from public.comments c where c.id = comment_id and c.status = 'active' and public.can_read_public_case(c.case_id)))));
create policy reactions_remove_self on public.reactions for delete to authenticated using (user_id = (select auth.uid()));

create policy notifications_read_self on public.notifications for select to authenticated using (recipient_user_id = (select auth.uid()));
create policy notifications_mark_read_self on public.notifications for update to authenticated using (recipient_user_id = (select auth.uid())) with check (recipient_user_id = (select auth.uid()));
create policy notification_preferences_read_self on public.notification_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy notification_preferences_add_self on public.notification_preferences for insert to authenticated with check (user_id = (select auth.uid()));
create policy notification_preferences_update_self on public.notification_preferences for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notification_preferences_remove_self on public.notification_preferences for delete to authenticated using (user_id = (select auth.uid()));

create function public.get_case_social_summary(p_case_id uuid)
returns table (comment_count bigint, like_count bigint, is_liked boolean, is_saved boolean, is_following boolean, notifications_enabled boolean)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*) from public.comments c where c.case_id = p_case_id and c.status = 'active'),
    (select count(*) from public.reactions r where r.case_id = p_case_id),
    exists(select 1 from public.reactions r where r.case_id = p_case_id and r.user_id = (select auth.uid())),
    exists(select 1 from public.saved_cases s where s.case_id = p_case_id and s.user_id = (select auth.uid())),
    exists(select 1 from public.case_follows f where f.case_id = p_case_id and f.follower_user_id = (select auth.uid())),
    coalesce((select f.notifications_enabled from public.case_follows f where f.case_id = p_case_id and f.follower_user_id = (select auth.uid())), false)
  where public.can_read_public_case(p_case_id);
$$;

create function public.get_case_social_summaries(p_case_ids uuid[])
returns table (case_id uuid, comment_count bigint, like_count bigint, is_liked boolean, is_saved boolean, is_following boolean, notifications_enabled boolean)
language sql stable security definer set search_path = '' as $$
  select cp.case_id,
    (select count(*) from public.comments c where c.case_id = cp.case_id and c.status = 'active'),
    (select count(*) from public.reactions r where r.case_id = cp.case_id),
    exists(select 1 from public.reactions r where r.case_id = cp.case_id and r.user_id = (select auth.uid())),
    exists(select 1 from public.saved_cases s where s.case_id = cp.case_id and s.user_id = (select auth.uid())),
    exists(select 1 from public.case_follows f where f.case_id = cp.case_id and f.follower_user_id = (select auth.uid())),
    coalesce((select f.notifications_enabled from public.case_follows f where f.case_id = cp.case_id and f.follower_user_id = (select auth.uid())), false)
  from public.case_publications cp
  where cp.case_id = any(coalesce(p_case_ids,'{}'::uuid[])) and public.can_read_public_case(cp.case_id);
$$;

create function public.get_followed_usernames(p_usernames text[])
returns table (username text)
language sql stable security definer set search_path = '' as $$
  select p.username from public.profiles p join public.user_follows f on f.followed_user_id = p.user_id
  where f.follower_user_id = (select auth.uid())
    and p.username = any(coalesce(p_usernames,'{}'::text[]));
$$;

create function public.get_public_profile_social_summary(p_username text)
returns table (follower_count bigint, following_count bigint, viewer_follows boolean, viewer_followed_by boolean)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*) from public.user_follows f where f.followed_user_id = p.user_id),
    (select count(*) from public.user_follows f where f.follower_user_id = p.user_id),
    exists(select 1 from public.user_follows f where f.follower_user_id = (select auth.uid()) and f.followed_user_id = p.user_id),
    exists(select 1 from public.user_follows f where f.follower_user_id = p.user_id and f.followed_user_id = (select auth.uid()))
  from public.profiles p
  where p.username = lower(btrim(regexp_replace(coalesce(p_username,''),'^@','')))
    and not public.is_blocked_between((select auth.uid()),p.user_id);
$$;

create function public.get_comment_reaction_summary(p_case_id uuid)
returns table (comment_id uuid, like_count bigint, viewer_liked boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, count(r.id), bool_or(r.user_id = (select auth.uid()))
  from public.comments c left join public.reactions r on r.comment_id = c.id
  where c.case_id = p_case_id and c.status = 'active' and public.can_read_public_case(p_case_id)
  group by c.id;
$$;

revoke all on function public.is_blocked_between(uuid,uuid) from public,anon;
grant execute on function public.is_blocked_between(uuid,uuid) to authenticated;
revoke all on function public.notify_social_activity() from public,anon,authenticated;
revoke all on function public.get_case_social_summary(uuid) from public,anon;
grant execute on function public.get_case_social_summary(uuid) to authenticated;
revoke all on function public.get_case_social_summaries(uuid[]) from public,anon;
grant execute on function public.get_case_social_summaries(uuid[]) to authenticated;
revoke all on function public.get_followed_usernames(text[]) from public,anon;
grant execute on function public.get_followed_usernames(text[]) to authenticated;
revoke all on function public.get_public_profile_social_summary(text) from public,anon;
grant execute on function public.get_public_profile_social_summary(text) to authenticated;
revoke all on function public.get_comment_reaction_summary(uuid) from public,anon;
grant execute on function public.get_comment_reaction_summary(uuid) to authenticated;
revoke all on function public.notification_allowed(uuid,text) from public,anon;
grant execute on function public.notification_allowed(uuid,text) to authenticated;
revoke all on function public.save_case_public_update(uuid,text,boolean,uuid) from public,anon;
grant execute on function public.save_case_public_update(uuid,text,boolean,uuid) to authenticated;
commit;
