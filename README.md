# WayFinder

WayFinder conecta la difusión pública de casos de personas desaparecidas con un espacio privado para recibir y organizar información sobre cada caso. La app permite consultar casos, compartir información, colaborar en expedientes y gestionar interacciones desde una misma plataforma.

> **Uso responsable:** para desarrollo y demostraciones, usa únicamente casos ficticios o autorizados. Un reporte o una coincidencia es información para revisión humana; no confirma hechos ni sustituye a las autoridades. Mantén privados los datos de contacto de informantes, las ubicaciones precisas y los archivos adjuntos privados.

## Contenido

- [Funciones](#funciones)
- [Tecnologías](#tecnologías)
- [Requisitos](#requisitos)
- [Instalación y ejecución](#instalación-y-ejecución)
- [Configuración de Supabase](#configuración-de-supabase)
- [Comandos útiles](#comandos-útiles)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Privacidad y seguridad](#privacidad-y-seguridad)
- [Equipo](#equipo)

## Funciones

- Registro e inicio de sesión con correo, verificación y recuperación de contraseña.
- Perfiles públicos y publicación de casos con sus imágenes.
- Feed y exploración de casos y perfiles.
- Comentarios, reacciones, seguimiento, contenido guardado y mensajería privada.
- Aportes privados vinculados a un caso, con código de seguimiento.
- Expedientes por caso para organizar reportes, notas, pistas, eventos, análisis y colaboradores.
- Avisos, invitaciones a expedientes y herramientas de moderación.

Los datos públicos y privados se manejan por separado. Los casos de menores tienen una publicación pública limitada; WayFinder V1 no permite cuentas para menores de edad.

## Tecnologías

| Área | Tecnología |
| --- | --- |
| Aplicación web | Angular 22, TypeScript 6, Ionic 9 |
| Aplicación móvil | Capacitor 8 (proyectos Android e iOS incluidos) |
| Servicios de datos | Supabase: Auth, PostgreSQL, Storage, Realtime y Edge Functions |
| Iconos y estilos | Ionicons, SCSS y Poppins |
| Pruebas automatizadas | Vitest y Playwright |

Las versiones exactas de dependencias están fijadas en `package-lock.json`. La versión de Node se indica en `.nvmrc`.

## Requisitos

- Node.js `24.16.0`.
- npm `11.13.0`.
- Git.
- Una cuenta/proyecto de Supabase para ejecutar la app conectada a los servicios remotos.
- Para compilar o ejecutar la app móvil: Android Studio y Android SDK para Android; Xcode en macOS para iOS.

Comprueba las versiones instaladas:

```bash
node --version
npm --version
```

En Windows, NVM for Windows puede instalar y activar la versión del proyecto:

```powershell
nvm install 24.16.0
nvm use 24.16.0
npm install -g npm@11.13.0
```

## Instalación y ejecución

Clona el repositorio y entra en la carpeta:

```bash
git clone <URL_DEL_REPOSITORIO>
cd WayFinder-Grupal
```

Instala las dependencias exactas del lockfile:

```bash
npm ci
```

Inicia el servidor de desarrollo:

```bash
npm start
```

Abre la dirección local que indique Angular en la terminal. Para detener el servidor, usa `Ctrl+C`.

## Configuración de Supabase

La conexión del cliente está centralizada en `src/app/core/services/supabase.service.ts` y lee la configuración desde los archivos de `src/environments/`.

- `environment.ts` se usa en desarrollo.
- `environment.prod.ts` debe contener la URL y la clave pública del proyecto destinado a producción antes de compilar para ese entorno.
- En el navegador solo se permite una **publishable/anon key**. Nunca pongas `service_role`, contraseñas de base de datos ni secretos de Edge Functions en Angular.
- Los secretos de Edge Functions se configuran en Supabase y no se guardan en el repositorio.

Las tablas, políticas RLS, funciones SQL, índices y cambios versionados están en [`supabase/migrations/`](supabase/migrations/). Las Edge Functions están en [`supabase/functions/`](supabase/functions/). Antes de ejecutar SQL, revisa el orden, los requisitos y el estado de cada migración en [`supabase/README.md`](supabase/README.md); no vuelvas a ejecutar una migración ya aplicada.

Para configurar o desplegar servicios, consulta ese README. El proyecto conserva también `supabase/config.toml` para las opciones locales de Supabase CLI; usar Docker o la CLI no es necesario para desarrollar la interfaz ni para aplicar el SQL desde el SQL Editor del Dashboard.

## Comandos útiles

| Comando | Uso |
| --- | --- |
| `npm start` | Ejecutar Angular en modo desarrollo. |
| `npm run build` | Generar la compilación de producción. |
| `npm run watch` | Compilar continuamente en configuración de desarrollo. |
| `npm run eslint` | Revisar reglas de ESLint. |
| `npm run prettier -- --check` | Comprobar formato de archivos TypeScript y HTML. |
| `npm run test:unit` | Ejecutar pruebas unitarias con Vitest. |
| `npm run test:e2e` | Ejecutar pruebas end-to-end con Playwright. |
| `npm test` | Ejecutar pruebas unitarias y end-to-end. |

Las pruebas end-to-end pueden requerir instalar los navegadores de Playwright la primera vez:

```bash
npx playwright install
```

## Estructura del proyecto

```text
.
├── android/                  Proyecto nativo Android de Capacitor
├── docs/                     Visión del producto, planes y documentación
├── e2e/                      Pruebas end-to-end
├── ios/                       Proyecto nativo iOS de Capacitor
├── src/
│   ├── app/
│   │   ├── core/             Servicios y guards compartidos
│   │   ├── features/         Funcionalidades agrupadas por dominio
│   │   ├── shared/           Componentes reutilizables
│   │   └── tests/            Pruebas del cliente
│   ├── environments/         Configuración de desarrollo y producción
│   └── theme/                Estilos globales y temas
├── supabase/
│   ├── functions/            Edge Functions
│   ├── migrations/           SQL versionado
│   └── README.md             Guía de base de datos y servicios
├── capacitor.config.ts       Configuración de Capacitor
├── package.json              Scripts y dependencias
└── package-lock.json         Versiones exactas instalables
```

Las funciones de `src/app/features/` incluyen autenticación, feed, exploración, casos, expedientes, comentarios, mensajes, avisos, contenido guardado, perfiles y actualización de casos.

## Privacidad y seguridad

- Los permisos se validan en Supabase mediante políticas y funciones del servidor; ocultar una acción en la interfaz no sustituye esa validación.
- Los reportes de visitantes, contactos y adjuntos privados no deben exponerse en el feed ni en perfiles públicos.
- No incluyas credenciales privadas, tokens, contraseñas ni información real de informantes en commits, capturas o documentación.
- Usa datos ficticios o autorizados en pruebas y demostraciones.
- Los análisis automáticos generan sugerencias para revisión humana; no verifican reportes ni constituyen evidencia.

Consulta [`docs/PROJECT_OVERVIEW.md`](docs/PROJECT_OVERVIEW.md) para las reglas del producto y [`docs/PLAN_REPARTO_BACKEND.pdf`](docs/PLAN_REPARTO_BACKEND.pdf) para el reparto de trabajo del backend.

## Equipo

Proyecto realizado por:

- **Ashley Pamela Reding Hernandez**
- **Michael Ramirez Feliz**
