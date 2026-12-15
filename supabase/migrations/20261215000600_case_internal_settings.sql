-- Ajustes privados del expediente administrados por el Responsable.
begin;

alter table public.cases
  add column if not exists internal_reference text
    check (internal_reference is null or length(btrim(internal_reference)) between 1 and 100);

create or replace function public.get_case_internal_settings(p_case_id uuid)
returns table(internal_reference text, internal_status text, can_manage boolean)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  if not public.is_case_role_member(p_case_id) then raise exception 'case_access_required'; end if;

  return query
    select c.internal_reference, c.internal_status,
      public.is_case_role_member(c.id, array['owner']::text[])
    from public.cases c
    where c.id = p_case_id;
end;
$$;

create or replace function public.update_case_internal_settings(
  p_case_id uuid,
  p_internal_reference text,
  p_internal_status text,
  p_note text default null
)
returns table(internal_reference text, internal_status text, can_manage boolean)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_reference text := nullif(btrim(p_internal_reference), '');
  v_note text := nullif(btrim(p_note), '');
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  if not public.is_case_role_member(p_case_id, array['owner']::text[]) then
    raise exception 'case_owner_required';
  end if;
  if v_reference is null or length(v_reference) > 100 then
    raise exception 'invalid_internal_reference';
  end if;
  if p_internal_status is null or p_internal_status not in ('active', 'paused', 'closed', 'located') then
    raise exception 'invalid_internal_status';
  end if;
  if v_note is not null and length(v_note) > 5000 then
    raise exception 'invalid_internal_note';
  end if;

  update public.cases c
    set internal_reference = v_reference,
        internal_status = p_internal_status
    where c.id = p_case_id;
  if not found then raise exception 'case_not_found'; end if;

  if v_note is not null then
    insert into public.case_notes(case_id, author_user_id, body)
      values (p_case_id, auth.uid(), v_note);
  end if;

  return query
    select c.internal_reference, c.internal_status, true
    from public.cases c where c.id = p_case_id;
end;
$$;

revoke all on function public.get_case_internal_settings(uuid) from public, anon;
grant execute on function public.get_case_internal_settings(uuid) to authenticated;
revoke all on function public.update_case_internal_settings(uuid, text, text, text) from public, anon;
grant execute on function public.update_case_internal_settings(uuid, text, text, text) to authenticated;

drop trigger if exists cases_audit_internal_settings on public.cases;
create trigger cases_audit_internal_settings
  after update of internal_reference, internal_status on public.cases
  for each row execute function public.audit_casework_change();

commit;
