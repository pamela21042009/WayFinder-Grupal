# Backend de WayFinder con Supabase

Este directorio contiene el backend de Pamela: reportes privados, expediente colaborativo, análisis como sugerencia, auditoría y moderación.

## Estado actual

- La migración `202612080001_pamela_casework_and_moderation.sql` se aplicó manualmente desde SQL Editor al proyecto `WayFinder-Dev`, rama `main`, el 8 de diciembre de 2026.
- Se verificaron las 20 tablas nuevas con RLS habilitada y el bucket privado `report-attachments`.
- Según el registro anterior, las siete Edge Functions originales están desplegadas en el mismo proyecto. Las tres funciones públicas (`submit-report`, `report-status`, `submit-protection-request`) tienen desactivada la verificación JWT heredada; `submit-report` limita envíos por IP y las otras validan el token de seguimiento o Turnstile según su flujo. De las cuatro funciones privadas originales, `case-invitations` valida la sesión dentro del handler para permitir el preflight CORS; las otras tres conservan verificación JWT en el gateway.
- Esta versión del cliente agrega `casework-review` y `global-roles`, y actualiza `moderation` con consulta de cola sin asignar. Esas tres funciones deben desplegarse para que las pantallas nuevas funcionen contra Supabase.
- Los secretos `APP_ORIGIN`, `TURNSTILE_SECRET_KEY` e `IP_HASH_SECRET` ya existen en Supabase. No se guardaron sus valores en el repositorio. `submit-report` ya no necesita Turnstile; `APP_ORIGINS` permite autorizar varios orígenes de la app separados por comas y `APP_ORIGIN` queda como compatibilidad con una sola dirección.
- `case-invitations` valida en su propio código la sesión y que el correo esté confirmado; `verify_jwt = false` evita que el control JWT heredado del gateway bloquee el preflight CORS del navegador. La invitación requiere una cuenta existente con correo confirmado y aparece en Avisos y en Configuración → Invitaciones recibidas. No se envía ni se copia enlace externo; la aceptación se hace con la sesión autenticada dentro de la app. Ejecutar las migraciones `20261215000300_case_invitation_inbox.sql`, `20261215000400_in_app_case_invitations_only.sql` y `20261215000500_optimize_invitation_inbox.sql`, y desplegar la función actualizada.
- La pestaña **Panel del expediente → Ajustes** usa la migración `20261215000600_case_internal_settings.sql`: guarda referencia y estado privados, añade las notas internas como nuevas entradas y limita la modificación al Responsable. Ejecutar la migración una sola vez después del esquema compartido de `cases` y `case_notes`.
- La URL, la clave pública y la Sitekey de Turnstile están configuradas en ambos entornos Angular. La clave pública es visible en el navegador por diseño; nunca debe usarse una clave `secret` o `service_role` en Angular.
- Como la migración se ejecutó desde SQL Editor y las funciones desde el editor web, sincroniza el historial de migraciones y descarga/exporta las funciones antes de usar `supabase db push` o redeplegar desde CLI.

## Requisitos previos para aplicarla

1. Pamela y Michael deben aprobar el proveedor, el esquema, los campos públicos, la política de adjuntos, la retención y los permisos de moderación.
2. Michael debe confirmar el contrato de `cases`, `case_publications` y `global_roles`, ya que el esquema compartido de este archivo cubre dependencias de ambos bloques.
3. La migración ya se aplicó a `main`, que Supabase marca como `PRODUCTION`. Para nuevos cambios de esquema, preparar primero un entorno de desarrollo y revisar el SQL antes de promoverlo.
4. Capturar primero el esquema existente de `cases`, `case_publications` y `case_members` en migraciones locales, y revisar sus políticas RLS. Esta migración depende de esas tablas y no las recrea.
5. Revisar la migración y ejecutarla en una base local/dev. No aplicar desde Angular ni editar una base compartida manualmente.

## Archivos

- `migrations/202612080001_pamela_casework_and_moderation.sql`: tablas, RLS, funciones, Storage privado y auditoría.
- `proposals/harden_case_public_feed.sql`: propuesta separada para la vista pública existente; debe revisarse con Michael y probarse en desarrollo antes de aplicarla.
- `functions/submit-report`: limita envíos por IP con digest HMAC y crea el reporte y contacto en una operación SQL. No depende de Cloudflare Turnstile.
- `functions/submit-protection-request`: recibe solicitudes de privacidad/retiro/protección con Turnstile y guarda contacto/detalles en una tabla separada.
- `functions/report-status`: devuelve solo estado y fecha al presentar el token de seguimiento.
- `functions/case-invitations`: crea invitaciones (solo Responsable) y acepta (correo autenticado coincidente); los tokens se almacenan con hash.
- `functions/update-case`: carga y actualiza solo la publicación pública del Responsable autenticado; el servidor vuelve a comprobar su propietario y mantiene limitados los campos públicos de casos de menores.
- `functions/analyze-case`: compara términos generales de reportes del mismo expediente y crea sugerencias pendientes de revisión humana.
- `functions/moderation`: asignaciones administrativas, decisiones del moderador asignado y acceso excepcional auditado al contacto.
- `functions/casework-review`: registra revisiones privadas de reportes y cambia su estado dentro de una operación validada por la sesión y los permisos del expediente.
- `functions/global-roles`: permite que una Administradora consulte cuentas y cambie roles globales; exige el rol de Administradora en el servidor.
- `functions/report-files`: recibe imágenes autenticadas, valida el contenido decodificándolo y las reescribe como PNG sin metadatos; las descargas generan URL firmada de 5 minutos después de verificar acceso al expediente.
- `src/app/core/data/wayfinder-backend.service.ts`: contratos tipados del cliente.

## Configuración

Para desarrollo local, instala Supabase CLI según la guía oficial y ejecuta desde la raíz:

```sh
supabase start
supabase db reset
```

Antes de `db reset`, incorpora únicamente seeds ficticios y después de aprobar el esquema. Configura secretos en el proyecto Supabase o en un archivo local ignorado por Git, nunca en Angular:

```sh
supabase secrets set APP_ORIGINS=http://localhost:8100,http://127.0.0.1:8100,https://tu-dominio-de-dev.example
supabase secrets set TURNSTILE_SECRET_KEY=...
supabase secrets set IP_HASH_SECRET=...
```

El runtime de Edge Functions también necesita `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` provistos por Supabase. La clave `service_role` nunca se copia a `src/`, `environment*.ts`, el navegador o el repositorio.

En `src/environments/environment.ts` y `environment.prod.ts` ya están asignados `supabaseUrl`, la clave pública `supabaseAnonKey` y el `turnstileSiteKey`. Estos valores quedan visibles en el cliente. La clave de Turnstile permanece para los formularios de protección/retiro; no se usa para enviar aportes desde «Tengo información».

Las funciones actuales se publicaron desde el editor web de Supabase. Al actualizar, sincroniza los archivos del editor con `supabase/functions/` y después usa `supabase functions deploy <nombre>`. La función `submit-report` no exige sesión; valida el origen configurado y limita a cinco envíos por hora por IP mediante `report_submission_limits`; `report-status` usa un token opaco; las demás validan la sesión de Supabase. Configura `APP_ORIGINS` como una lista separada por comas de orígenes exactos, sin rutas ni barra final. El helper compartido de CORS permite al navegador leer errores de configuración; la función sigue validando el origen antes de aceptar el aporte.

## Límites que requieren cierre antes de producción

### Análisis incremental de aportes

La migración `20261215000100_track_analyzed_case_reports.sql` crea un registro privado de los aportes ya procesados por `analyze-case`. Ejecutarla una vez en el SQL Editor de `WayFinder-Dev`. La migración marca como procesados los aportes existentes en expedientes que ya tenían un análisis completado, para que el siguiente análisis no vuelva a recorrerlos. Luego desplegar `analyze-case` desde la raíz del repositorio:

```powershell
npx supabase@latest functions deploy analyze-case
```

Desde entonces, cada ejecución toma solo los aportes nuevos y los compara con los anteriores. Si no hay aportes nuevos, conserva las sugerencias existentes y lo indica en la pantalla. La tabla de seguimiento solo es accesible por la Edge Function con `service_role`.

### Cronología privada en tiempo real

Ejecutar `20261215000200_enable_private_timeline_realtime.sql` una vez en el SQL Editor de `WayFinder-Dev`, después de la migración `202612080001_pamela_casework_and_moderation.sql`. Habilita señales Realtime solo para `case_timeline_events`; sus políticas RLS siguen limitando los cambios a integrantes autorizados. No requiere despliegue de Edge Function.

- La subida admite imágenes JPEG, PNG y WebP de hasta 5 MB que se decodifican, limitan a 10 megapíxeles y se reescriben en PNG sin metadatos; PDF queda rechazado hasta contar con un procesador que retire metadatos. El bucket permanece privado y sin política de carga directa.
- La cola necesita asignaciones creadas por un administrador. El contacto del informante no se devuelve por RLS y solo lo entrega la función tras comprobar una asignación de `report_contact`, registrando el acceso.
- Se debe definir retención/limpieza de reportes, solicitudes, tokens y digests de IP; configurar correo de invitación; y revisar si el Editor puede ver adjuntos.
- La función de análisis es una heurística de términos compartidos. Sus salidas son sugerencias no verificadas; nunca confirma identidades ni modifica reportes.
- Las operaciones de Responsable, Editor o Moderador requieren que Angular envíe una sesión válida de Supabase. No se hizo una prueba de extremo a extremo tras el despliegue.

## Roles implementados en la propuesta

RLS resuelve Responsable/Editor mediante `auth.uid()` y `case_members`. Solo el Responsable lee `report_private_sources` y administra publicaciones/invitaciones. Moderación se concede por tarea asignada. La tabla de roles globales no permite escritura desde el cliente; la asignación debe entrar por operación administrativa del servidor. Ninguna pantalla puede elevar permisos.
