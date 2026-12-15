-- update-case uses the server-side service client to read and update a
-- publication after it has verified the authenticated owner and case state.
-- These grants do not expose the table to anon/authenticated client roles.
grant select, update on table public.case_publications to service_role;
