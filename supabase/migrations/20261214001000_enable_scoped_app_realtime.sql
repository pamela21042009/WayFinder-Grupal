-- Habilita señales de cambios para las vistas públicas y sociales de WayFinder.
-- Los clientes reciben solo invalidaciones; consultan los datos por sus servicios
-- normales, donde RLS continúa controlando qué filas puede leer cada sesión.
-- Las tablas privadas de expedientes y reportes no se agregan aquí.
begin;

do $$
declare
  v_table text;
  v_tables text[] := array[
    'case_publications',
    'case_public_updates',
    'comments',
    'reactions',
    'user_follows',
    'case_follows',
    'saved_cases',
    'notifications',
    'profiles'
  ];
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise exception 'No existe la publicación supabase_realtime. Activa Realtime en el proyecto y vuelve a ejecutar esta migración.';
  end if;

  foreach v_table in array v_tables loop
    if to_regclass(format('public.%I', v_table)) is null then
      raise exception 'Falta public.%: ejecuta primero las migraciones de tablas sociales y perfiles.', v_table;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;

commit;
