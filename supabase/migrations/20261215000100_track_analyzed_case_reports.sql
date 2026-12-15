begin;

-- Keeps a private record of which reports were already included in an analysis.
-- Only Edge Functions using service_role may read or write this table.
create table if not exists public.analysis_run_reports (
  run_id uuid not null references public.analysis_runs(id) on delete cascade,
  report_id uuid not null references public.case_reports(id) on delete cascade,
  case_id uuid not null references public.cases(id) on delete cascade,
  analyzed_at timestamptz not null default now(),
  primary key (run_id, report_id),
  unique (case_id, report_id)
);

create index if not exists analysis_run_reports_case_idx
  on public.analysis_run_reports(case_id, analyzed_at desc);

alter table public.analysis_run_reports enable row level security;
revoke all on public.analysis_run_reports from anon, authenticated;
grant all on public.analysis_run_reports to service_role;

-- Treat all reports already present in cases with a completed analysis as
-- processed, so the next run only handles reports received after this change.
with latest_runs as (
  select distinct on (case_id)
    id as run_id,
    case_id,
    coalesce(completed_at, started_at) as analyzed_at
  from public.analysis_runs
  where status = 'completed'
  order by case_id, coalesce(completed_at, started_at) desc, started_at desc
)
insert into public.analysis_run_reports (run_id, report_id, case_id, analyzed_at)
select latest_runs.run_id, reports.id, reports.case_id, latest_runs.analyzed_at
from latest_runs
join public.case_reports as reports on reports.case_id = latest_runs.case_id
on conflict (case_id, report_id) do nothing;

commit;
