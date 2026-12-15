-- Store each tracking code separately from reporter contact data. Only the
-- trusted Edge Functions can read or write this table; account users receive
-- only the code attached to their own contribution through my-contributions.
begin;

create table if not exists public.account_report_tracking_codes (
  report_id uuid primary key references public.case_reports(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  tracking_code text not null check (length(trim(tracking_code)) between 12 and 120),
  created_at timestamptz not null default now()
);

alter table public.account_report_tracking_codes enable row level security;
revoke all on public.account_report_tracking_codes from public, anon, authenticated;
grant select, insert, update on public.account_report_tracking_codes to service_role;

drop function if exists public.create_account_case_report(uuid,text,text,date,text,text,text,text,text,text,text,uuid);
create function public.create_account_case_report(
  p_case_id uuid,
  p_report_type text,
  p_description text,
  p_event_date_approx date,
  p_general_area text,
  p_contact_name text,
  p_relationship text,
  p_contact_email text,
  p_contact_phone text,
  p_visitor_token_hash text,
  p_ip_digest text,
  p_submitter_user_id uuid,
  p_tracking_code text
)
returns uuid
language plpgsql
security definer
set search_path=public,extensions,pg_temp
as $$
declare
  v_id uuid;
begin
  if p_submitter_user_id is null or not exists (
    select 1 from auth.users u
    where u.id=p_submitter_user_id and u.email_confirmed_at is not null
  ) then
    raise exception 'verified_account_required';
  end if;
  if length(trim(coalesce(p_description,''))) not between 5 and 5000 then raise exception 'invalid_report'; end if;
  if p_report_type not in ('sighting','information','document','other') then raise exception 'invalid_report_type'; end if;
  if p_visitor_token_hash is null or length(p_visitor_token_hash)<>64 then raise exception 'invalid_tracking_token'; end if;
  if p_tracking_code is null or length(trim(p_tracking_code)) not between 12 and 120 then raise exception 'invalid_tracking_token'; end if;
  if not exists(
    select 1 from public.case_publications cp
    join public.cases c on c.id=cp.case_id
    where cp.case_id=p_case_id and cp.publication_status='published' and c.internal_status='active'
  ) then raise exception 'case_not_available'; end if;
  if p_ip_digest is null or length(p_ip_digest)<32 then raise exception 'rate_limit_key_required'; end if;

  perform pg_advisory_xact_lock(hashtext(p_ip_digest));
  if (select count(*) from public.report_submission_limits l where l.ip_digest=p_ip_digest and l.submitted_at>now()-interval '1 hour')>=5 then
    raise exception 'rate_limited';
  end if;
  insert into public.report_submission_limits(ip_digest) values(p_ip_digest);
  insert into public.case_reports(case_id,report_type,description,event_date_approx,general_area)
    values(p_case_id,p_report_type,trim(p_description),p_event_date_approx,nullif(trim(p_general_area),''))
    returning id into v_id;
  insert into public.report_private_sources(
    report_id,contact_name,source_relationship,submitter_user_id,contact_email,contact_phone,visitor_token_hash
  ) values(
    v_id,nullif(trim(p_contact_name),''),p_relationship,p_submitter_user_id,
    nullif(trim(p_contact_email),''),nullif(trim(p_contact_phone),''),p_visitor_token_hash
  );
  insert into public.account_report_tracking_codes(report_id,user_id,tracking_code)
    values(v_id,p_submitter_user_id,trim(p_tracking_code));
  insert into public.case_audit_log(case_id,action,entity_type,entity_id,safe_change_summary)
    values(p_case_id,'report_submitted','case_report',v_id::text,'Reporte recibido para revisión humana');
  return v_id;
end;
$$;

drop function if exists public.list_my_case_reports(uuid);
create function public.list_my_case_reports(p_user_id uuid)
returns table(
  report_id uuid,
  case_id uuid,
  case_name text,
  report_type text,
  report_status text,
  created_at timestamptz,
  tracking_code text
)
language sql
stable
security definer
set search_path=public,pg_temp
as $$
  select r.id,r.case_id,coalesce(nullif(cp.public_name_or_alias,''),'Caso público'),
    r.report_type,r.report_status,r.created_at,t.tracking_code
  from public.report_private_sources s
  join public.case_reports r on r.id=s.report_id
  left join public.case_publications cp on cp.case_id=r.case_id
  left join public.account_report_tracking_codes t on t.report_id=r.id and t.user_id=p_user_id
  where p_user_id is not null and s.submitter_user_id=p_user_id
  order by r.created_at desc
$$;

drop function if exists public.claim_visitor_case_report(uuid,text);
create function public.claim_visitor_case_report(p_user_id uuid,p_token_hash text,p_tracking_code text)
returns uuid
language plpgsql
security definer
set search_path=public,pg_temp
as $$
declare
  v_report_id uuid;
  v_rows integer;
begin
  if p_user_id is null or p_token_hash is null or length(p_token_hash)<>64
    or p_tracking_code is null or length(trim(p_tracking_code)) not between 12 and 120 then
    raise exception 'report_not_claimable';
  end if;
  update public.report_private_sources
  set submitter_user_id=p_user_id
  where visitor_token_hash=p_token_hash
    and (submitter_user_id is null or submitter_user_id=p_user_id)
  returning report_id into v_report_id;
  if v_report_id is null then raise exception 'report_not_claimable'; end if;

  insert into public.account_report_tracking_codes(report_id,user_id,tracking_code)
    values(v_report_id,p_user_id,trim(p_tracking_code))
  on conflict (report_id) do update
    set tracking_code=excluded.tracking_code
    where public.account_report_tracking_codes.user_id=excluded.user_id;
  get diagnostics v_rows = row_count;
  if v_rows=0 then raise exception 'report_not_claimable'; end if;
  return v_report_id;
end;
$$;

revoke all on function public.create_account_case_report(uuid,text,text,date,text,text,text,text,text,text,text,uuid,text) from public,anon,authenticated;
revoke all on function public.list_my_case_reports(uuid) from public,anon,authenticated;
revoke all on function public.claim_visitor_case_report(uuid,text,text) from public,anon,authenticated;
grant execute on function public.create_account_case_report(uuid,text,text,date,text,text,text,text,text,text,text,uuid,text) to service_role;
grant execute on function public.list_my_case_reports(uuid) to service_role;
grant execute on function public.claim_visitor_case_report(uuid,text,text) to service_role;

commit;
