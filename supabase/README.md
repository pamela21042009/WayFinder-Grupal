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

## Estado actual

El equipo ya creó el proyecto alojado `WayFinder-Dev` y decidió crear y administrar las tablas desde su SQL Editor. La migración de perfiles y elegibilidad de cuenta ya fue ejecutada por el equipo. La migración de Storage para fotos de perfil debe ejecutarse desde el SQL Editor antes de probar la carga de imágenes.
