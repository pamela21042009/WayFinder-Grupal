-- report-files uses the server-only service role after validating the signed-in
-- user's case membership. Keep attachment and audit writes server-side.
grant select, insert, delete on table public.report_attachments to service_role;
grant insert on table public.case_audit_log to service_role;
