-- Vincula las notas privadas del expediente con el aporte concreto y permite
-- que su autor o el Responsable las edite o elimine con RLS.
alter table public.case_notes
  add column if not exists report_id uuid references public.case_reports(id) on delete cascade;

create index if not exists case_notes_report_created_idx
  on public.case_notes(report_id, created_at desc)
  where report_id is not null;

create or replace function public.validate_report_note_case()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.report_id is not null and not exists (
    select 1 from public.case_reports r
    where r.id = new.report_id and r.case_id = new.case_id
  ) then
    raise exception 'report_case_mismatch' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.validate_report_note_case() from public, anon, authenticated;

drop trigger if exists case_notes_validate_report_case on public.case_notes;
create trigger case_notes_validate_report_case
  before insert or update of report_id, case_id on public.case_notes
  for each row execute function public.validate_report_note_case();

drop policy if exists note_delete_member on public.case_notes;
create policy note_delete_member on public.case_notes for delete to authenticated
  using (
    author_user_id = (select auth.uid())
    or public.is_case_role_member(case_id, array['owner']::text[])
  );

grant delete on table public.case_notes to authenticated;

-- Conserva las notas previamente guardadas dentro de report_reviews. El NOT
-- EXISTS hace que la migración sea segura si se vuelve a ejecutar.
insert into public.case_notes(case_id, report_id, author_user_id, body, created_at, updated_at)
select r.case_id, rr.report_id, rr.reviewer_user_id, rr.internal_note, rr.created_at, rr.created_at
from public.report_reviews rr
join public.case_reports r on r.id = rr.report_id
where rr.internal_note is not null
  and length(trim(rr.internal_note)) between 1 and 5000
  and not exists (
    select 1 from public.case_notes n
    where n.report_id = rr.report_id
      and n.author_user_id = rr.reviewer_user_id
      and n.body = rr.internal_note
  );

comment on column public.case_notes.report_id is
  'When set, associates this private team note with one report in the same case.';
