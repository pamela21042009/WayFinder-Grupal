begin;

-- Publish invalidation events for private timeline entries. Postgres Changes
-- still applies case_timeline_events RLS, so only authorized case members can
-- receive changes for their cases.
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise exception 'No existe la publicación supabase_realtime. Activa Realtime y vuelve a ejecutar esta migración.';
  end if;

  if to_regclass('public.case_timeline_events') is null then
    raise exception 'Falta public.case_timeline_events. Ejecuta primero la migración de expedientes.';
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'case_timeline_events'
  ) then
    alter publication supabase_realtime add table public.case_timeline_events;
  end if;
end;
$$;

commit;
