-- Propuesta V1 del expediente, reportes privados y moderacion.
-- Revisar/aprobar con docs/MODELO_DATOS_Y_PERMISOS.md antes de aplicar.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.global_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('moderator','administrator')),
  granted_by uuid references auth.users(id), created_at timestamptz not null default now(),
  primary key (user_id, role)
);
-- `cases`, `case_publications` y `case_members` ya existen en WayFinder-Dev.
-- Esta migración solo añade el bloque privado de Pamela; primero importar el
-- esquema remoto a `supabase/migrations` y revisar las políticas existentes.
do $$
begin
  if to_regclass('public.cases') is null or to_regclass('public.case_publications') is null or to_regclass('public.case_members') is null then
    raise exception 'Se requieren las tablas existentes cases, case_publications y case_members';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='cases' and column_name='owner_user_id')
     or not exists (select 1 from information_schema.columns where table_schema='public' and table_name='cases' and column_name='internal_status')
     or not exists (select 1 from information_schema.columns where table_schema='public' and table_name='case_publications' and column_name='publication_status')
     or not exists (select 1 from information_schema.columns where table_schema='public' and table_name='case_members' and column_name='case_role')
     or not exists (select 1 from information_schema.columns where table_schema='public' and table_name='case_members' and column_name='membership_status') then
    raise exception 'El esquema actual de WayFinder no coincide con el contrato que usa esta migración';
  end if;
end $$;
create table if not exists public.case_invitations (
  id uuid primary key default gen_random_uuid(), case_id uuid not null references public.cases(id) on delete cascade,
  invited_email text not null, token_hash text not null unique,
  status text not null default 'pending' check (status in ('pending','accepted','rejected','revoked','expired')),
  expires_at timestamptz not null, invited_by uuid not null references auth.users(id), responded_at timestamptz,
  created_at timestamptz not null default now(), check(length(invited_email) between 3 and 320)
);
create table if not exists public.case_reports (
  id uuid primary key default gen_random_uuid(), case_id uuid not null references public.cases(id) on delete cascade,
  report_type text not null check (report_type in ('sighting','information','document','other')),
  description text not null check (length(trim(description)) between 5 and 5000), event_date_approx date,
  general_area text check (general_area is null or length(general_area) <= 300),
  report_status text not null default 'pending' check (report_status in ('pending','reviewing','relevant','not_related','reviewed','withdrawn')),
  submitted_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.report_private_sources (
  report_id uuid primary key references public.case_reports(id) on delete cascade,
  contact_name text,
  source_relationship text check (source_relationship is null or source_relationship in ('personal_witness','heard_from_someone','other_information')),
  submitter_user_id uuid references auth.users(id) on delete set null, contact_email text, contact_phone text,
  visitor_token_hash text, created_at timestamptz not null default now(),
  check (contact_email is null or length(contact_email) <= 320), check (contact_phone is null or length(contact_phone) <= 80)
);
create table if not exists public.report_attachments (
  id uuid primary key default gen_random_uuid(), report_id uuid not null references public.case_reports(id) on delete cascade,
  bucket text not null default 'report-attachments' check (bucket = 'report-attachments'), object_path text not null unique,
  mime_type text not null check (mime_type = 'image/png'),
  byte_size bigint not null check (byte_size between 1 and 5242880),
  processing_status text not null default 'pending' check (processing_status in ('pending','clean','rejected')),
  created_at timestamptz not null default now()
);
create table if not exists public.report_reviews (
  id uuid primary key default gen_random_uuid(), report_id uuid not null references public.case_reports(id) on delete cascade,
  reviewer_user_id uuid not null references auth.users(id),
  classification text not null check (classification in ('relevant','not_related','needs_follow_up','reviewed')),
  internal_note text check (internal_note is null or length(internal_note) <= 5000), created_at timestamptz not null default now()
);
create table if not exists public.case_notes (
  id uuid primary key default gen_random_uuid(), case_id uuid not null references public.cases(id) on delete cascade,
  author_user_id uuid not null references auth.users(id), body text not null check(length(trim(body)) between 1 and 5000),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.clues (
  id uuid primary key default gen_random_uuid(), case_id uuid not null references public.cases(id) on delete cascade,
  title text not null check(length(trim(title)) between 1 and 200), description text not null check(length(trim(description)) between 1 and 5000),
  exact_location jsonb, status text not null default 'open' check(status in ('open','reviewing','resolved','archived')),
  created_by uuid not null references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.case_timeline_events (
  id uuid primary key default gen_random_uuid(), case_id uuid not null references public.cases(id) on delete cascade,
  event_type text not null check(event_type in ('report','case','review','clue','analysis','moderation')),
  title text not null check(length(trim(title)) between 1 and 200), description text check(description is null or length(description) <= 5000),
  event_at timestamptz not null default now(), created_by uuid not null references auth.users(id), created_at timestamptz not null default now()
);
create table if not exists public.analysis_runs (
  id uuid primary key default gen_random_uuid(), case_id uuid not null references public.cases(id) on delete cascade,
  started_by uuid not null references auth.users(id), algorithm_version text not null,
  status text not null default 'completed' check(status in ('queued','completed','failed')),
  started_at timestamptz not null default now(), completed_at timestamptz
);
create table if not exists public.analysis_suggestions (
  id uuid primary key default gen_random_uuid(), run_id uuid not null references public.analysis_runs(id) on delete cascade,
  source_report_id uuid not null references public.case_reports(id) on delete cascade,
  compared_report_id uuid not null references public.case_reports(id) on delete cascade,
  suggestion_type text not null check(suggestion_type in ('possible_match','possible_duplicate','possible_contradiction','incomplete_information')),
  explanation text not null check(length(trim(explanation)) between 1 and 3000),
  human_review_status text not null default 'pending' check(human_review_status in ('pending','relevant','not_related','reviewed')),
  reviewed_by uuid references auth.users(id), reviewed_at timestamptz, created_at timestamptz not null default now(),
  check(source_report_id <> compared_report_id)
);
create table if not exists public.case_audit_log (
  id bigint generated always as identity primary key, case_id uuid not null references public.cases(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null, action text not null, entity_type text not null, entity_id text,
  safe_change_summary text check(safe_change_summary is null or length(safe_change_summary) <= 500), created_at timestamptz not null default now()
);
create table if not exists public.moderation_reports (
  id uuid primary key default gen_random_uuid(), reporter_user_id uuid references auth.users(id) on delete set null,
  target_type text not null check(target_type in ('publication','comment','profile','message','case')), target_id text not null check(length(target_id) between 1 and 200),
  reason text not null check(reason in ('incorrect_information','privacy','harassment','spam','other')), details text check(details is null or length(details) <= 3000),
  status text not null default 'pending' check(status in ('pending','assigned','reviewing','resolved','dismissed')),
  assigned_moderator_id uuid references auth.users(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.support_requests (
  id uuid primary key default gen_random_uuid(), requester_user_id uuid references auth.users(id) on delete set null,
  category text not null check(category in ('account','safety','technical','other')), message text not null check(length(trim(message)) between 5 and 5000),
  status text not null default 'pending' check(status in ('pending','assigned','reviewing','resolved')),
  assigned_moderator_id uuid references auth.users(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(), case_id uuid references public.cases(id) on delete set null,
  report_id uuid references public.case_reports(id) on delete set null,
  request_type text not null check(request_type in ('privacy','withdrawal','protection')),
  status text not null default 'pending' check(status in ('pending','assigned','reviewing','resolved','rejected')),
  tracking_token_hash text not null unique, assigned_moderator_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), resolved_at timestamptz, check(case_id is not null or report_id is not null)
);
create table if not exists public.request_private_data (
  request_id uuid primary key references public.withdrawal_requests(id) on delete cascade,
  contact_data jsonb, sensitive_details text check(sensitive_details is null or length(sensitive_details) <= 5000), created_at timestamptz not null default now()
);
create table if not exists public.moderation_assignments (
  id uuid primary key default gen_random_uuid(), moderator_user_id uuid not null references auth.users(id),
  target_type text not null check(target_type in ('moderation_report','support_request','withdrawal_request','report_contact')),
  target_id uuid not null, assigned_by uuid references auth.users(id), active boolean not null default true, created_at timestamptz not null default now(), ended_at timestamptz
);
create table if not exists public.moderation_decisions (
  id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.moderation_assignments(id),
  actor_user_id uuid not null references auth.users(id), outcome text not null check(outcome in ('resolved','dismissed','request_more_information','restrict_temporarily','no_action')),
  internal_note text check(internal_note is null or length(internal_note) <= 3000), created_at timestamptz not null default now()
);
create table if not exists public.account_restrictions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  restriction_type text not null check(restriction_type in ('reporting','commenting','messaging','account')), reason_code text not null,
  starts_at timestamptz not null default now(), expires_at timestamptz, created_by uuid not null references auth.users(id), ended_at timestamptz,
  created_at timestamptz not null default now(), check(expires_at is null or expires_at > starts_at)
);
create table if not exists public.report_submission_limits (ip_digest text not null, submitted_at timestamptz not null default now());

create index case_reports_case_created_idx on public.case_reports(case_id,created_at desc);
create index report_attachments_report_idx on public.report_attachments(report_id);
create index case_timeline_case_event_idx on public.case_timeline_events(case_id,event_at desc);
create index analysis_suggestions_run_idx on public.analysis_suggestions(run_id,created_at desc);
create index moderation_reports_assignee_idx on public.moderation_reports(assigned_moderator_id,status);
create index withdrawal_requests_assignee_idx on public.withdrawal_requests(assigned_moderator_id,status);
create index moderation_assignments_actor_idx on public.moderation_assignments(moderator_user_id,target_type,target_id) where active;
create index report_submission_limits_lookup_idx on public.report_submission_limits(ip_digest,submitted_at desc);

create function public.is_case_role_member(p_case_id uuid, p_roles text[] default array['owner','editor']::text[])
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists(select 1 from public.case_members m where m.case_id=p_case_id and m.user_id=(select auth.uid()) and m.membership_status='active' and m.case_role=any(p_roles))
$$;
create function public.is_global_role(p_role text)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists(select 1 from public.global_roles g where g.user_id=(select auth.uid()) and g.role=p_role)
$$;
create function public.is_case_publicly_active(p_case_id uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists(select 1 from public.cases c join public.case_publications cp on cp.case_id=c.id where c.id=p_case_id and c.internal_status='active' and cp.publication_status='published')
$$;
create function public.has_moderation_assignment(p_target_type text,p_target_id uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists(select 1 from public.moderation_assignments a where a.moderator_user_id=(select auth.uid()) and a.target_type=p_target_type and a.target_id=p_target_id and a.active)
$$;
create function public.is_account_restricted(p_user_id uuid,p_restriction_type text)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select p_user_id=(select auth.uid()) and exists(select 1 from public.account_restrictions r where r.user_id=p_user_id and r.restriction_type in (p_restriction_type,'account') and r.ended_at is null and (r.expires_at is null or r.expires_at>now()))
$$;

alter table public.global_roles enable row level security;
alter table public.case_invitations enable row level security;
alter table public.case_reports enable row level security;
alter table public.report_private_sources enable row level security;
alter table public.report_attachments enable row level security;
alter table public.report_reviews enable row level security;
alter table public.case_notes enable row level security;
alter table public.clues enable row level security;
alter table public.case_timeline_events enable row level security;
alter table public.analysis_runs enable row level security;
alter table public.analysis_suggestions enable row level security;
alter table public.case_audit_log enable row level security;
alter table public.moderation_reports enable row level security;
alter table public.support_requests enable row level security;
alter table public.withdrawal_requests enable row level security;
alter table public.request_private_data enable row level security;
alter table public.moderation_assignments enable row level security;
alter table public.moderation_decisions enable row level security;
alter table public.account_restrictions enable row level security;
alter table public.report_submission_limits enable row level security;

create policy global_role_self on public.global_roles for select to authenticated using(user_id=(select auth.uid()));
create policy invitation_read_owner on public.case_invitations for select to authenticated using(public.is_case_role_member(case_id,array['owner']::text[]));
create policy report_read_member on public.case_reports for select to authenticated using(public.is_case_role_member(case_id));
create policy source_read_owner on public.report_private_sources for select to authenticated using(exists(select 1 from public.case_reports r where r.id=report_id and public.is_case_role_member(r.case_id,array['owner']::text[])));
create policy attachment_read_member on public.report_attachments for select to authenticated using(exists(select 1 from public.case_reports r where r.id=report_id and public.is_case_role_member(r.case_id)));
create policy review_read_member on public.report_reviews for select to authenticated using(exists(select 1 from public.case_reports r where r.id=report_id and public.is_case_role_member(r.case_id)));
create policy review_insert_member on public.report_reviews for insert to authenticated with check(reviewer_user_id=(select auth.uid()) and exists(select 1 from public.case_reports r where r.id=report_id and public.is_case_role_member(r.case_id)));
create policy note_read_member on public.case_notes for select to authenticated using(public.is_case_role_member(case_id));
create policy note_insert_member on public.case_notes for insert to authenticated with check(author_user_id=(select auth.uid()) and public.is_case_role_member(case_id));
create policy note_update_member on public.case_notes for update to authenticated using(author_user_id=(select auth.uid()) or public.is_case_role_member(case_id,array['owner']::text[])) with check(author_user_id=(select auth.uid()) or public.is_case_role_member(case_id,array['owner']::text[]));
create policy clue_read_member on public.clues for select to authenticated using(public.is_case_role_member(case_id));
create policy clue_insert_member on public.clues for insert to authenticated with check(created_by=(select auth.uid()) and public.is_case_role_member(case_id));
create policy clue_update_member on public.clues for update to authenticated using(public.is_case_role_member(case_id)) with check(public.is_case_role_member(case_id));
create policy timeline_read_member on public.case_timeline_events for select to authenticated using(public.is_case_role_member(case_id));
create policy timeline_insert_member on public.case_timeline_events for insert to authenticated with check(created_by=(select auth.uid()) and public.is_case_role_member(case_id));
create policy analysis_read_member on public.analysis_runs for select to authenticated using(public.is_case_role_member(case_id));
create policy suggestion_read_member on public.analysis_suggestions for select to authenticated using(exists(select 1 from public.analysis_runs ar where ar.id=run_id and public.is_case_role_member(ar.case_id)));
create policy suggestion_review_member on public.analysis_suggestions for update to authenticated using(exists(select 1 from public.analysis_runs ar where ar.id=run_id and public.is_case_role_member(ar.case_id))) with check(reviewed_by=(select auth.uid()) and exists(select 1 from public.analysis_runs ar where ar.id=run_id and public.is_case_role_member(ar.case_id)));
create policy audit_read_member on public.case_audit_log for select to authenticated using(public.is_case_role_member(case_id));
create policy modreport_insert_own on public.moderation_reports for insert to authenticated with check(reporter_user_id=(select auth.uid()));
create policy modreport_read_own_or_assigned on public.moderation_reports for select to authenticated using(reporter_user_id=(select auth.uid()) or assigned_moderator_id=(select auth.uid()));
create policy support_insert_own on public.support_requests for insert to authenticated with check(requester_user_id=(select auth.uid()));
create policy support_read_own_or_assigned on public.support_requests for select to authenticated using(requester_user_id=(select auth.uid()) or assigned_moderator_id=(select auth.uid()));
create policy withdrawal_read_assigned_or_owner on public.withdrawal_requests for select to authenticated using(assigned_moderator_id=(select auth.uid()) or (case_id is not null and public.is_case_role_member(case_id,array['owner']::text[])));
create policy request_private_read_assigned on public.request_private_data for select to authenticated using(public.has_moderation_assignment('withdrawal_request',request_id));
create policy assignment_read_self on public.moderation_assignments for select to authenticated using(moderator_user_id=(select auth.uid()));
create policy decision_read_self on public.moderation_decisions for select to authenticated using(exists(select 1 from public.moderation_assignments a where a.id=assignment_id and a.moderator_user_id=(select auth.uid())));
create policy restriction_read_self on public.account_restrictions for select to authenticated using(user_id=(select auth.uid()));

revoke all on public.report_private_sources,public.request_private_data,public.moderation_assignments,public.moderation_decisions,public.account_restrictions,public.report_submission_limits from anon,authenticated;
grant select,insert,update on public.case_invitations,public.case_reports,public.report_private_sources,public.report_attachments,public.report_reviews,public.case_notes,public.clues,public.case_timeline_events,public.analysis_runs,public.analysis_suggestions,public.case_audit_log,public.moderation_reports,public.support_requests,public.withdrawal_requests,public.request_private_data,public.moderation_assignments,public.moderation_decisions,public.account_restrictions,public.global_roles to authenticated;
revoke insert,update,delete,truncate on public.case_audit_log,public.global_roles,public.case_invitations,public.case_reports,public.report_private_sources,public.report_attachments,public.analysis_runs,public.moderation_assignments,public.moderation_decisions,public.account_restrictions from anon,authenticated;

create function public.create_case_invitation(p_case_id uuid,p_email text,p_token_hash text) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid;
begin
  if auth.uid() is null or not public.is_case_role_member(p_case_id,array['owner']::text[]) then raise exception 'case_owner_required'; end if;
  if length(trim(p_email)) not between 3 and 320 or p_token_hash is null or length(p_token_hash)<>64 then raise exception 'invalid_invitation'; end if;
  insert into public.case_invitations(case_id,invited_email,token_hash,expires_at,invited_by)
  values(p_case_id,lower(trim(p_email)),p_token_hash,now()+interval '7 days',auth.uid()) returning id into v_id;
  insert into public.case_audit_log(case_id,actor_user_id,action,entity_type,entity_id,safe_change_summary)
  values(p_case_id,auth.uid(),'invitation_created','case_invitation',v_id::text,'Se creó una invitación de Editor');
  return v_id;
end $$;

create function public.respond_case_invitation(p_token_hash text,p_accept boolean) returns uuid
language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare v_inv public.case_invitations; v_email text;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select lower(email) into v_email from auth.users where id=auth.uid();
  select * into v_inv from public.case_invitations where token_hash=p_token_hash and status='pending' and expires_at>now() for update;
  if not found or lower(v_inv.invited_email)<>v_email then raise exception 'invitation_invalid'; end if;
  if p_accept then
    insert into public.case_members(case_id,user_id,case_role,membership_status) values(v_inv.case_id,auth.uid(),'editor','active')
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

create function public.revoke_case_access(p_case_id uuid,p_invitation_id uuid default null,p_member_id uuid default null) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if auth.uid() is null or not public.is_case_role_member(p_case_id,array['owner']::text[]) then raise exception 'case_owner_required'; end if;
  if p_invitation_id is not null then
    update public.case_invitations set status='revoked',responded_at=now() where id=p_invitation_id and case_id=p_case_id and status='pending';
    if not found then raise exception 'invitation_unavailable'; end if;
    insert into public.case_audit_log(case_id,actor_user_id,action,entity_type,entity_id,safe_change_summary)
      values(p_case_id,auth.uid(),'invitation_revoked','case_invitation',p_invitation_id::text,'Invitación revocada');
  elsif p_member_id is not null and p_member_id<>auth.uid() then
    update public.case_members set membership_status='revoked' where case_id=p_case_id and user_id=p_member_id and case_role='editor' and membership_status='active';
    if not found then raise exception 'member_unavailable'; end if;
    insert into public.case_audit_log(case_id,actor_user_id,action,entity_type,entity_id,safe_change_summary)
      values(p_case_id,auth.uid(),'editor_access_revoked','case_member',p_member_id::text,'Se revocó el acceso de un Editor');
  else raise exception 'target_required'; end if;
end $$;

create function public.create_visitor_case_report(p_case_id uuid,p_report_type text,p_description text,p_event_date_approx date,p_general_area text,p_contact_name text,p_relationship text,p_contact_email text,p_contact_phone text,p_visitor_token_hash text,p_ip_digest text)
returns uuid language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare v_id uuid;
begin
  if length(trim(coalesce(p_description,''))) not between 5 and 5000 then raise exception 'invalid_report'; end if;
  if p_report_type not in ('sighting','information','document','other') then raise exception 'invalid_report_type'; end if;
  if not exists(select 1 from public.case_publications cp join public.cases c on c.id=cp.case_id where cp.case_id=p_case_id and cp.publication_status='published' and c.internal_status='active') then raise exception 'case_not_available'; end if;
  if p_ip_digest is null or length(p_ip_digest)<32 then raise exception 'rate_limit_key_required'; end if;
  perform pg_advisory_xact_lock(hashtext(p_ip_digest));
  if (select count(*) from public.report_submission_limits l where l.ip_digest=p_ip_digest and l.submitted_at>now()-interval '1 hour')>=5 then raise exception 'rate_limited'; end if;
  insert into public.report_submission_limits(ip_digest) values(p_ip_digest);
  insert into public.case_reports(case_id,report_type,description,event_date_approx,general_area)
    values(p_case_id,p_report_type,trim(p_description),p_event_date_approx,nullif(trim(p_general_area),'')) returning id into v_id;
  insert into public.report_private_sources(report_id,contact_name,source_relationship,contact_email,contact_phone,visitor_token_hash)
    values(v_id,nullif(trim(p_contact_name),''),p_relationship,nullif(trim(p_contact_email),''),nullif(trim(p_contact_phone),''),p_visitor_token_hash);
  insert into public.case_audit_log(case_id,action,entity_type,entity_id,safe_change_summary)
    values(p_case_id,'report_submitted','case_report',v_id::text,'Reporte recibido para revision humana');
  return v_id;
end $$;
create function public.get_visitor_report_status(p_token_hash text) returns table(report_status text,created_at timestamptz)
language sql stable security definer set search_path=public,pg_temp as $$
  select r.report_status,r.created_at from public.report_private_sources s join public.case_reports r on r.id=s.report_id where s.visitor_token_hash=p_token_hash limit 1
$$;
create function public.create_visitor_protection_request(p_case_id uuid,p_report_id uuid,p_request_type text,p_contact_data jsonb,p_sensitive_details text,p_tracking_token_hash text,p_ip_digest text)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid;
begin
  if p_request_type not in ('privacy','withdrawal','protection') or length(trim(coalesce(p_sensitive_details,''))) not between 1 and 5000 then raise exception 'invalid_request'; end if;
  if p_case_id is null and p_report_id is null then raise exception 'target_required'; end if;
  if p_case_id is not null and not exists(select 1 from public.case_publications where case_id=p_case_id and publication_status='published') then raise exception 'case_not_available'; end if;
  if p_report_id is not null and not exists(select 1 from public.case_reports r join public.case_publications cp on cp.case_id=r.case_id where r.id=p_report_id and cp.publication_status='published' and (p_case_id is null or cp.case_id=p_case_id)) then raise exception 'target_not_available'; end if;
  if p_ip_digest is null or length(p_ip_digest)<32 then raise exception 'rate_limit_key_required'; end if;
  perform pg_advisory_xact_lock(hashtext(p_ip_digest));
  if (select count(*) from public.report_submission_limits where ip_digest=p_ip_digest and submitted_at>now()-interval '1 hour')>=5 then raise exception 'rate_limited'; end if;
  insert into public.report_submission_limits(ip_digest) values(p_ip_digest);
  insert into public.withdrawal_requests(case_id,report_id,request_type,tracking_token_hash) values(p_case_id,p_report_id,p_request_type,p_tracking_token_hash) returning id into v_id;
  insert into public.request_private_data(request_id,contact_data,sensitive_details) values(v_id,p_contact_data,left(trim(p_sensitive_details),5000));
  if p_case_id is not null then insert into public.case_audit_log(case_id,action,entity_type,entity_id,safe_change_summary)
    values(p_case_id,'protection_request_received','withdrawal_request',v_id::text,'Solicitud confidencial recibida para revisión'); end if;
  return v_id;
end $$;
create function public.get_visitor_protection_status(p_token_hash text) returns table(request_status text,created_at timestamptz)
language sql stable security definer set search_path=public,pg_temp as $$
  select w.status,w.created_at from public.withdrawal_requests w where w.tracking_token_hash=p_token_hash limit 1
$$;
create function public.record_moderation_decision(p_assignment_id uuid,p_outcome text,p_internal_note text,p_restriction_user_id uuid default null,p_restriction_type text default null,p_restriction_expires_at timestamptz default null)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v_assignment public.moderation_assignments; v_id uuid;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select * into v_assignment from public.moderation_assignments where id=p_assignment_id and moderator_user_id=auth.uid() and active for update;
  if not found then raise exception 'assignment_required'; end if;
  if p_outcome not in ('resolved','dismissed','request_more_information','restrict_temporarily','no_action') then raise exception 'invalid_outcome'; end if;
  if p_outcome='restrict_temporarily' and (not public.is_global_role('administrator') or p_restriction_user_id is null or p_restriction_type not in ('reporting','commenting','messaging','account') or p_restriction_expires_at is null or p_restriction_expires_at<=now()) then raise exception 'restriction_not_authorized'; end if;
  insert into public.moderation_decisions(assignment_id,actor_user_id,outcome,internal_note) values(p_assignment_id,auth.uid(),p_outcome,nullif(trim(p_internal_note),'')) returning id into v_id;
  if p_outcome='restrict_temporarily' then insert into public.account_restrictions(user_id,restriction_type,reason_code,starts_at,expires_at,created_by) values(p_restriction_user_id,p_restriction_type,'moderation_decision',now(),p_restriction_expires_at,auth.uid()); end if;
  if v_assignment.target_type='moderation_report' then update public.moderation_reports set status=case when p_outcome='dismissed' then 'dismissed' when p_outcome in ('resolved','no_action') then 'resolved' else 'reviewing' end,updated_at=now() where id=v_assignment.target_id;
  elsif v_assignment.target_type='support_request' then update public.support_requests set status=case when p_outcome in ('resolved','dismissed','no_action') then 'resolved' else 'reviewing' end,updated_at=now() where id=v_assignment.target_id;
  elsif v_assignment.target_type='withdrawal_request' then update public.withdrawal_requests set status=case when p_outcome='dismissed' then 'rejected' when p_outcome in ('resolved','no_action') then 'resolved' else 'reviewing' end,resolved_at=case when p_outcome in ('resolved','dismissed','no_action') then now() else null end where id=v_assignment.target_id; end if;
  if p_outcome in ('resolved','dismissed','no_action') then update public.moderation_assignments set active=false,ended_at=now() where id=p_assignment_id; end if;
  return v_id;
end $$;
revoke all on function public.create_case_invitation(uuid,text,text) from public,anon;
grant execute on function public.create_case_invitation(uuid,text,text) to authenticated;
revoke all on function public.respond_case_invitation(text,boolean) from public,anon;
grant execute on function public.respond_case_invitation(text,boolean) to authenticated;
revoke all on function public.revoke_case_access(uuid,uuid,uuid) from public,anon;
grant execute on function public.revoke_case_access(uuid,uuid,uuid) to authenticated;
revoke all on function public.create_visitor_case_report(uuid,text,text,date,text,text,text,text,text,text,text) from public,anon,authenticated;
revoke all on function public.get_visitor_report_status(text) from public,anon,authenticated;
revoke all on function public.create_visitor_protection_request(uuid,uuid,text,jsonb,text,text,text) from public,anon,authenticated;
revoke all on function public.get_visitor_protection_status(text) from public,anon,authenticated;
revoke all on function public.record_moderation_decision(uuid,text,text,uuid,text,timestamptz) from public,anon;
grant execute on function public.record_moderation_decision(uuid,text,text,uuid,text,timestamptz) to authenticated;
grant usage on schema public to anon,authenticated;
grant execute on function public.is_case_role_member(uuid,text[]) to authenticated;
grant execute on function public.is_global_role(text) to authenticated;
grant execute on function public.is_case_publicly_active(uuid) to anon,authenticated;
grant execute on function public.has_moderation_assignment(text,uuid) to authenticated;
grant execute on function public.is_account_restricted(uuid,text) to authenticated;
grant execute on function public.create_visitor_case_report(uuid,text,text,date,text,text,text,text,text,text,text) to service_role;
grant execute on function public.get_visitor_report_status(text) to service_role;
grant execute on function public.create_visitor_protection_request(uuid,uuid,text,jsonb,text,text,text) to service_role;
grant execute on function public.get_visitor_protection_status(text) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('report-attachments','report-attachments',false,5242880,array['image/png'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;
create policy report_attachment_download on storage.objects for select to authenticated using(bucket_id='report-attachments' and exists(
  select 1 from public.report_attachments a join public.case_reports r on r.id=a.report_id where a.object_path=name and public.is_case_role_member(r.case_id)
));

create function public.audit_case_member_changes() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  insert into public.case_audit_log(case_id,actor_user_id,action,entity_type,entity_id,safe_change_summary)
  values(coalesce(new.case_id,old.case_id),auth.uid(),case when tg_op='INSERT' then 'member_added' else 'member_changed' end,'case_member',coalesce(new.user_id,old.user_id)::text,'Se actualizo membresia del expediente');
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create function public.touch_updated_at() returns trigger language plpgsql set search_path=public,pg_temp as $$ begin new.updated_at=now(); return new; end $$;
create trigger reports_touch before update on public.case_reports for each row execute function public.touch_updated_at();
create trigger notes_touch before update on public.case_notes for each row execute function public.touch_updated_at();
create trigger clues_touch before update on public.clues for each row execute function public.touch_updated_at();
create trigger modreports_touch before update on public.moderation_reports for each row execute function public.touch_updated_at();
create trigger support_touch before update on public.support_requests for each row execute function public.touch_updated_at();

create function public.audit_casework_change() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_case_id uuid; v_entity_id text; v_actor uuid; v_action text;
begin
  v_actor := auth.uid();
  if tg_table_name='case_publications' then
    if tg_op='DELETE' then v_case_id:=old.case_id; else v_case_id:=new.case_id; end if;
    v_entity_id:=v_case_id::text;
  elsif tg_table_name='cases' then
    if tg_op='DELETE' then v_case_id:=old.id; else v_case_id:=new.id; end if;
    v_entity_id:=v_case_id::text;
  elsif tg_table_name in ('case_notes','clues','case_timeline_events') then
    if tg_op='DELETE' then v_case_id:=old.case_id; v_entity_id:=old.id::text;
    else v_case_id:=new.case_id; v_entity_id:=new.id::text; end if;
  elsif tg_table_name='report_reviews' then
    v_entity_id:=new.id::text;
    select case_id into v_case_id from public.case_reports where id=new.report_id;
    v_actor:=new.reviewer_user_id;
  elsif tg_table_name='analysis_suggestions' then
    v_entity_id:=new.id::text;
    select ar.case_id into v_case_id from public.analysis_runs ar where ar.id=new.run_id;
    v_actor:=coalesce(new.reviewed_by,v_actor);
  end if;
  v_action:=lower(tg_table_name)||'_'||lower(tg_op);
  if v_case_id is not null then
    insert into public.case_audit_log(case_id,actor_user_id,action,entity_type,entity_id,safe_change_summary)
    values(v_case_id,v_actor,v_action,tg_table_name,v_entity_id,'Se registró un cambio del expediente');
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create trigger audit_case_notes after insert or update or delete on public.case_notes for each row execute function public.audit_casework_change();
create trigger audit_clues after insert or update or delete on public.clues for each row execute function public.audit_casework_change();
create trigger audit_timeline after insert or update or delete on public.case_timeline_events for each row execute function public.audit_casework_change();
create trigger audit_reviews after insert on public.report_reviews for each row execute function public.audit_casework_change();
create trigger audit_suggestions after update on public.analysis_suggestions for each row execute function public.audit_casework_change();
