# Supabase y base de datos de WayFinder

## Propósito de esta carpeta

Esta carpeta es el **registro compartido y versionado de todo cambio relacionado con la base de datos de Supabase**. Es la fuente de referencia del equipo para entender qué se propone, qué se revisó y qué SQL se aplicó.

El SQL debe guardarse aquí y revisarse en el repositorio **antes de ejecutarlo en Supabase**. Así Michael y Pamela pueden consultar los cambios, revisarlos en conjunto cuando afecten áreas compartidas y ver quién los preparó mediante el historial de Git.

La carpeta no sustituye el servicio de Supabase: mantiene en el proyecto el código fuente de los cambios para que el trabajo no dependa solo de lo que alguien haya escrito en el editor web.

## Organización

```text
supabase/
├── README.md       # Propósito, organización y reglas de trabajo
└── migrations/     # SQL ordenado para crear o modificar la base de datos
```

Cuando se acuerde el formato de datos ficticios, los archivos de carga inicial también se guardarán aquí, por ejemplo en `supabase/seed.sql`. No se deben añadir datos reales de personas desaparecidas, informantes ni usuarios.

## Qué debe guardarse aquí

Todo el código fuente de base de datos y sus cambios, incluyendo:

- creación y modificación de tablas, columnas, relaciones, restricciones e índices;
- políticas de acceso a filas (RLS), permisos y funciones SQL relacionadas;
- funciones, procedimientos, triggers y otros objetos de PostgreSQL;
- cambios de esquema para autenticación o almacenamiento cuando requieran SQL;
- vistas y consultas persistentes que formen parte del modelo de datos;
- datos ficticios de desarrollo, cuando el equipo acuerde cómo cargarlos.

Si un cambio se realiza desde el Dashboard de Supabase, su SQL equivalente debe quedar guardado y revisado en esta carpeta antes de considerarlo parte del trabajo compartido. No se debe dejar un cambio importante únicamente en el Dashboard.

## Qué no debe guardarse aquí

- Contraseñas, claves privadas, tokens, cadenas de conexión ni archivos `.env`.
- Datos personales reales, contactos de informantes, reportes reales o adjuntos privados.
- Exportaciones de producción con información de usuarios.
- Cambios ejecutados sin conservar el SQL correspondiente en el repositorio.

Las credenciales se gestionan por separado, fuera de Git, mediante variables de entorno o un gestor seguro acordado por el equipo.

## Conexión de la app Ionic/Angular

El cliente de Supabase vive en `src/app/core/services/supabase.service.ts`. La app lee `supabaseUrl` y `supabasePublishableKey` desde `src/environments/environment.ts`; el archivo `environment.prod.ts` debe apuntar a un proyecto de producción separado cuando ese entorno exista.

La URL del proyecto y la Publishable key (o la clave heredada `anon`) son configuración pública del cliente. RLS y las políticas del servidor deben limitar todo acceso a las tablas. **Nunca** poner `service_role`, `secret key`, contraseñas o claves de base de datos en Angular, porque llegan al navegador o a la app instalada.

### Fotos públicas de perfil

La migración `20261208000200_profile_avatars_storage.sql` crea el bucket público `profile-avatars`, limitado a imágenes de hasta 5 MiB. La migración `20261208000300_allow_jpeg_png_profile_avatars.sql` configura los formatos aceptados como PNG, JPEG/JPG y WebP. Las fotos de perfil son públicas porque se muestran en perfiles públicos; no se deben guardar aquí imágenes privadas, pistas ni documentos del expediente. El cliente convierte las imágenes seleccionadas a WebP para quitar metadatos antes de subirlas. Cada cuenta solo puede subir, listar o borrar archivos dentro de su carpeta identificada por su propio UUID. Las descargas por URL pública no requieren una política `SELECT` global.

## Reglas de trabajo del equipo

1. Antes de escribir un archivo SQL, revisar el `PLAN_REPARTO_BACKEND.pdf`, `MODELO_DATOS_Y_PERMISOS.md` y `PROJECT_OVERVIEW.md`.
2. Crear un archivo SQL por cambio lógico dentro de `migrations/`, con nombre ordenable por fecha y propósito, por ejemplo: `YYYYMMDDHHMMSS_perfiles_y_roles.sql`.
3. No sobrescribir ni editar una migración que ya se haya aplicado en un entorno compartido. Crear otra migración que corrija o amplíe el esquema.
4. Aplicar los cambios únicamente en el SQL Editor del proyecto `WayFinder-Dev`, usando datos ficticios, y comprobar allí las tablas, políticas y flujos antes de cualquier entorno de producción.
5. Usar commits descriptivos. Git conserva quién hizo cada cambio y cuándo; el nombre del archivo indica qué modifica.
6. Revisar entre ambos todo cambio que afecte tablas compartidas, relaciones, autenticación, RLS, datos privados/sensibles o permisos de roles.
7. Ejecutar los archivos SQL en orden. Como Pamela y Michael comparten `WayFinder-Dev`, coordinar quién los ejecuta y evitar ejecuciones simultáneas o cambios en Dashboard que contradigan el historial del repositorio.
8. Registrar en el commit qué se probó y cualquier decisión pendiente. No marcar una función como segura solo porque la interfaz oculte un botón: la autorización debe comprobarse en el servidor.

## Reparto y coordinación

El reparto funcional del plan backend sirve para orientar quién prepara cada área. No crea bases separadas por integrante: ambos trabajan con **esta misma carpeta y el mismo historial**.

- Michael prepara principalmente autenticación, perfiles, casos públicos, interacción social y mensajería.
- Pamela prepara principalmente expedientes privados, reportes, colaboración y moderación.
- Ambos revisan el modelo de datos, las relaciones entre estas áreas, las políticas RLS, los contratos compartidos y la integración.

Los roles definidos para el producto son **Usuario registrado**, **Responsable del caso**, **Editor del caso** y **Administrador**. No hay un rol de Visitante ni un rol separado de Moderador. Las pantallas de la app requieren una sesión iniciada; una persona sin sesión debe ir al inicio de sesión. Responsable y Editor son permisos por expediente. Administrador es global e integra moderación y gestión de roles, pero no obtiene acceso automático a todos los expedientes ni a datos sensibles: las revisiones deben estar asignadas, limitadas y auditadas.

Una asignación de trabajo no autoriza a un rol de la app a acceder a datos. Los permisos efectivos deben definirse y verificarse del lado del servidor.

## Secuencia para cada cambio

```text
Definir el cambio y su responsable
        ↓
Escribir y revisar el SQL en migrations/
        ↓
Guardar y compartir el SQL en Git
        ↓
Copiarlo en el SQL Editor de WayFinder-Dev y ejecutarlo
        ↓
Verificarlo en la app contra WayFinder-Dev
        ↓
Registrar cualquier ajuste en una nueva migración
```

Antes de ejecutar SQL, confirmar que el Dashboard abierto corresponde a `WayFinder-Dev` y revisar especialmente operaciones que borren datos, cambien permisos o expongan información. No se necesita CLI ni Docker para este flujo.

### Casos y publicaciones públicas

`20261208000400_public_cases_and_publications.sql` prepara el bloque de casos públicos trabajado por Michael:

- `cases` es el registro privado mínimo del caso y su Responsable.
- `case_members` es el contrato compartido de pertenencia por caso. Esta migración crea la membresía del Responsable; Pamela podrá ampliar la gestión de Editores e invitaciones con nuevas migraciones.
- `case_publications` contiene exclusivamente la proyección pública y sus estados. Las pistas, el contacto del informante, las ubicaciones exactas y el resto del expediente no pertenecen a esta tabla.
- `create_case_draft`, `set_case_publication_images`, `publish_case` y `set_case_publication_status` validan identidad, correo confirmado, elegibilidad, pertenencia y límites. Los cambios de estado de moderación no se permiten desde la función del Responsable.
- El bucket `case-public-images` es privado y acepta JPG/JPEG, PNG o WebP de hasta 5 MiB. Las rutas usan `<user_uuid>/<case_uuid>/<archivo>`; una publicación puede asociar hasta cinco fotos y una portada. El cliente solicita URLs firmadas; la política solo permite leerlas al Responsable, a integrantes activos o en casos publicados.
- Si la persona del caso es menor, la proyección pública oculta nombre, edad exacta, fecha, zona precisa y ropa. Con la migración `006`, el Responsable adulto puede declarar que cuenta con autorización para mostrar una foto y rasgos generales; la declaración no constituye una verificación legal. Si la edad es desconocida, se ocultan también la descripción y las fotos. La V1 no permite cuentas de menores.

#### Integración vinculada a Pamela

1. No crear otra tabla de casos ni duplicar `cases` o `case_publications`. Las tablas privadas de su alcance deben relacionarse mediante `case_id uuid references public.cases(id)`.
2. Ampliar `case_members` para invitaciones y membresías de Editor (`pending`, `active`, `revoked`), manteniendo una fila por `(case_id,user_id)`. La fila `owner` creada aquí no se reemplaza ni se puede degradar desde el cliente.
3. Guardar reportes, fuentes privadas, adjuntos, pistas, eventos, historial, colaboración y moderación en tablas separadas con RLS independiente. Nunca añadir esos datos a `case_publications`.
4. Las policies de miembro deben consultar `public.is_case_member(case_id)` o una función más específica. No confiar en roles enviados desde Angular. El contacto del informante queda reservado al Responsable conforme al modelo de datos.
5. Compartir cualquier cambio de contrato en `cases`, `case_members`, funciones o RLS antes de ejecutarlo en `WayFinder-Dev`. Una vez aplicada esta migración, no editarla: preparar otra migración aditiva y coordinar el orden.
6. El bloque público de Michael no depende de que Pamela termine las tablas privadas. El enlace queda establecido por `cases.id`; al completar sus migraciones, se integra la consulta del expediente y se validan juntos los permisos.

**Estado de la migración 004:** Michael confirmó que las tablas, el bucket y las funciones aparecen en Supabase. No volver a ejecutarla ni editar este archivo aplicado.

La migración `20261208000500_public_case_feed_and_edit.sql` agrega `case_public_feed`, una vista explícita que combina solo campos públicos con el nombre, usuario y avatar público del Responsable, además de `update_case_publication` para editar la publicación y su lista de fotos en una transacción. Es aditiva: no reemplaza ni edita la migración `004`.

La migración `20261208000600_authorized_minor_public_details.sql` permite que el Responsable adulto habilite una publicación limitada de fotos y rasgos generales de un caso de menor. El nombre, edad exacta, fecha de desaparición, zona precisa y ropa descrita siguen ocultos; los casos sin edad indicada permanecen limitados y sin fotos públicas. La confirmación en la app es una declaración del Responsable y **no verifica tutela ni permiso legal**. Ejecutar esta migración después de `005`; no editar migraciones ya aplicadas.

**Estado de conexión:** Michael confirmó que las migraciones `005` y `006` se ejecutaron en Supabase para probar la edición de casos. No repetir `004`, `005` ni `006`.

### Trabajo de Michael: interacciones, mensajes y avisos

Las migraciones `20261209000700_social_interactions_and_notifications.sql` y `20261209000800_private_messaging_and_requests.sql` amplían las tablas públicas existentes. No incluyen tablas de expedientes privados, reportes, colaboración ni moderación, que pertenecen a otra parte del reparto.

**Orden para el SQL Editor de WayFinder-Dev (después de `001` a `006`):**

1. `20261209000700_social_interactions_and_notifications.sql`
   - Crea comentarios/respuestas públicos, reacciones, seguimiento de perfiles y casos, guardados, bloqueos, preferencias de avisos y notificaciones.
   - Agrega actualizaciones públicas del caso y las funciones seguras para resumir actividad y guardar una actualización como Responsable.
   - Activa RLS, limita las acciones a la cuenta autenticada y genera avisos desde la base de datos.
2. `20261209000800_private_messaging_and_requests.sql`
   - Crea conversaciones, integrantes y mensajes; incorpora solicitudes pendientes, aceptación/rechazo/cancelación y lectura de mensajes.
   - Crea el bucket privado `message-media` para imágenes compartidas en chats, con acceso restringido a los participantes activos.
   - Depende de `notifications`, `blocked_profiles` y `user_follows` creadas en `007`.
3. `20261209000900_enable_private_message_realtime.sql`
   - Agrega `messages` a la publicación `supabase_realtime` para que el chat reciba mensajes entrantes sin recargar.
   - Es idempotente y conserva RLS; cada suscriptor solo recibe filas que sus políticas le permiten leer. La app mantiene un refresco de respaldo de baja frecuencia si se interrumpe el canal.
4. `20261214001000_enable_scoped_app_realtime.sql`
   - Habilita señales de cambios para publicaciones, comentarios, interacciones sociales, conexiones, guardados, notificaciones y perfiles.
   - La app usa esas señales para volver a consultar solo la vista afectada. No transmite la fila como estado de interfaz y las consultas siguen protegidas por RLS.
   - No añade tablas privadas de expedientes o reportes a Realtime.

Michael confirmó que `007`, `008` y `009` ya se ejecutaron. Ejecutar únicamente `010` para habilitar estas señales en `WayFinder-Dev`; no repetir las migraciones anteriores.

Michael confirmó previamente que las migraciones `001` a `009` se ejecutaron correctamente en `WayFinder-Dev`. No volver a ejecutar `001`–`009`; para activar la sincronización social compartida, ejecutar solo la migración `010` descrita arriba.

La app conecta comentarios, reacciones, seguimiento/guardados, conexiones, preferencias y avisos, solicitudes de mensaje y chat con estos contratos. Para recibir actualizaciones sociales y del feed en tiempo real, ejecutar `010` después de `009`. El proyecto se compila localmente; la validez en Supabase depende de aplicar la migración y comprobar las políticas y flujos con dos cuentas de prueba.

## Estado actual

El equipo trabaja en `WayFinder-Dev` desde el SQL Editor. Michael confirmó que las migraciones `001` a `009` se ejecutaron correctamente. La migración `010` queda pendiente para habilitar Realtime en tablas públicas y sociales. No volver a ejecutar migraciones ya aplicadas.
