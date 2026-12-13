-- The casework-review Edge Function checks the signed-in user's case role
-- before using the server-only service role to store a review and update status.
-- These grants stay restricted to service_role; anon/authenticated are unchanged.
grant select, insert on table public.report_reviews to service_role;
grant select, update on table public.case_reports to service_role;
