-- Resolve a private report target by its hashed tracking code for the
-- unauthenticated photo-upload Edge Function. Never expose reporter details.
begin;

create or replace function public.resolve_visitor_report_attachment(p_token_hash text)
returns table(report_id uuid, case_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.case_id
  from public.report_private_sources s
  join public.case_reports r on r.id = s.report_id
  where p_token_hash is not null
    and length(p_token_hash) = 64
    and s.visitor_token_hash = p_token_hash
  limit 1;
$$;

revoke all on function public.resolve_visitor_report_attachment(text) from public, anon, authenticated;
grant execute on function public.resolve_visitor_report_attachment(text) to service_role;

commit;
