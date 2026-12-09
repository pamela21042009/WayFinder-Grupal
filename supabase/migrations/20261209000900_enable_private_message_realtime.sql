-- Habilita la recepción en tiempo real de mensajes privados.
-- La autorización de filas continúa protegida por RLS en la tabla messages.
begin;

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise exception 'No existe la publicación supabase_realtime. Activa Realtime para el proyecto y vuelve a ejecutar esta migración.';
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end;
$$;

commit;
