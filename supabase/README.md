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

Cuando se acuerde el formato de datos ficticios locales, los archivos de carga inicial también se guardarán aquí, por ejemplo en `supabase/seed.sql`. No se deben añadir datos reales de personas desaparecidas, informantes ni usuarios.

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

Las credenciales se gestionan por separado, fuera de Git, usando la configuración local o segura que el equipo defina.

## Reglas de trabajo del equipo

1. Antes de escribir una migración, revisar el `PLAN_REPARTO_BACKEND.pdf`, `MODELO_DATOS_Y_PERMISOS.md` y `PROJECT_OVERVIEW.md`.
2. Crear un archivo SQL por cambio lógico dentro de `migrations/`, con nombre ordenable por fecha y propósito, por ejemplo: `YYYYMMDDHHMMSS_perfiles_y_roles.sql`.
3. No sobrescribir ni editar una migración que ya se haya aplicado en un entorno compartido. Crear otra migración que corrija o amplíe el esquema.
4. Probar los cambios en desarrollo con datos ficticios antes de aplicarlos en un entorno compartido.
5. Usar commits descriptivos. Git conserva quién hizo cada cambio y cuándo; el nombre del archivo indica qué modifica.
6. Revisar entre ambos todo cambio que afecte tablas compartidas, relaciones, autenticación, RLS, datos privados/sensibles o permisos de roles.
7. Aplicar las migraciones en el mismo orden en que aparecen. No hacer cambios manuales en una base compartida que contradigan el historial del repositorio.
8. Registrar en el commit qué se probó y cualquier decisión pendiente. No marcar una función como segura solo porque la interfaz oculte un botón: la autorización debe comprobarse en el servidor.

## Reparto y coordinación

El reparto funcional del plan backend sirve para orientar quién prepara cada área. No crea bases separadas por integrante: ambos trabajan con **esta misma carpeta y el mismo historial**.

- Michael prepara principalmente autenticación, perfiles, casos públicos, interacción social y mensajería.
- Pamela prepara principalmente expedientes privados, reportes, colaboración y moderación.
- Ambos revisan el modelo de datos, las relaciones entre estas áreas, las políticas RLS, los contratos compartidos y la integración.

Una asignación de trabajo no autoriza a un rol de la app a acceder a datos. Los permisos efectivos deben definirse y verificarse del lado del servidor.

## Secuencia para cada cambio

```text
Definir el cambio y su responsable
        ↓
Escribir y revisar el SQL en migrations/
        ↓
Probarlo en desarrollo con datos ficticios
        ↓
Guardar el cambio en Git y compartirlo
        ↓
Aplicar el mismo SQL en el entorno Supabase acordado
        ↓
Verificar el resultado y registrar cualquier ajuste en otra migración
```

Antes de aplicar SQL en un proyecto compartido, confirmar el entorno y revisar especialmente operaciones que borren datos, cambien permisos o expongan información. Las migraciones deben poder repetirse desde una base de desarrollo limpia siguiendo su orden.

## Estado actual

Esta carpeta establece el lugar y las reglas de colaboración; **no contiene todavía un esquema aplicado ni conecta el proyecto a Supabase**. El proveedor y la configuración de entornos deben confirmarse antes de crear la configuración de CLI o ejecutar la primera migración. La primera tarea será revisar juntos el modelo y convertir las decisiones aprobadas en migraciones pequeñas y verificables.
