# Especificación funcional — 7-platform-atlas-alignment

## Objetivo

Alinear Nexo con la infraestructura de Atlas para que pueda desplegarse en Vercel con PostgreSQL en Neon, bajo `proysocial.org`. La feature deja la configuración validada, la API versionada, las migraciones automatizadas y un entorno local de desarrollo, sin cambiar las reglas académicas ni la interfaz.

## Contexto observado

- **Base:** `develop` en `2e8bffa`, con las features 5 y 6 fusionadas.
- **Atlas** (`../Atlas`, clonado el 17-dic-2026 desde `Proyeccion-Social/Atlas`, `0335c82`, solo lectura):
  - valida variables con `@nestjs/config` y Joi (`src/config/env.config.ts`);
  - usa el prefijo global `api/v1`;
  - se despliega en Vercel sin `vercel.json`;
  - lee `NEON_DATABASE_URL`;
  - tiene `docker-compose.yml` con Postgres 16;
  - su CI usa Node 22 y npm.
- **Nexo hoy:**
  - Lee `DATABASE_URL`, `JWT_SECRET`, `PORT` y `PYTHON_BIN` directamente de `process.env`.
  - Sin `DATABASE_URL` arranca igual: `/ping` responde y las rutas con base responden 503.
  - Las rutas cuelgan de la raíz (`/auth`, `/catalog`, `/planner`, `/schedules`, `/me`, `/admin`); Swagger está en `/api` y la interfaz en `/app/`.
  - Las migraciones `0001` y `0002` se aplican a mano con `psql`, no se pueden repetir y no hay registro de cuáles se aplicaron.
- **Versión de Node:**
  - `package.json` declara `>=24.15.0 <27`.
  - La especificación técnica global dice `>=24.15.0 <25`: no coinciden.
  - Vercel ofrece 22.x, 24.x y 26.x (por defecto), y solo permite elegir la versión mayor ([documentación de Vercel](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions), consultada el 17-dic-2026). Con el rango actual Vercel tomaría la 26, que Nexo no prueba.
- **Vercel y NestJS:** Vercel detecta `src/main.ts` y despliega la aplicación como una sola función, sin configuración, siempre que el archivo conserve `app.listen()` ([documentación](https://vercel.com/docs/frameworks/backend/nestjs)).
- **Prueba del PORT inválido:** lanza tres procesos con `spawnSync` y 10 s de límite cada uno. No usa `sleep`. En las últimas ejecuciones tardó de 9,5 a 10 s en total bajo carga paralela.
- **Este equipo:** no tiene Docker instalado.
- **Repositorio:** `Proyeccion-Social/Nexo` es público. Antes de incluir `documentacion/` y `CLAUDE.md` se buscaron en ellos correos, códigos de estudiante, documentos de identidad, claves y URL de bases de datos: solo aparece `no-reply@proysocial.org`, además del nombre de pila «@Tomas» en dos encabezados.

## Alcance

El Modelo Funcional no tiene casos de uso de despliegue: cada requisito cita el requisito no funcional (RNF) que sirve, o indica que es soporte del despliegue descrito en `nexo-1.0`.

| ID | Resultado esperado | Fuente |
| --- | --- | --- |
| R074 | Todas las rutas de la API responden bajo `/api/v1`. `/ping` sigue en la raíz como health. La interfaz usa el prefijo nuevo y se sigue sirviendo en `/app/`; Swagger sigue en `/api`. | Despliegue (`nexo-1.0`, «Qué se toma de Atlas») |
| R075 | El arranque valida la configuración y falla, nombrando la variable, si falta una obligatoria o es inválida, sin mostrar su valor. Hay perfiles `local`, `test` y `production`. | Despliegue; RNF-7 (secretos) |
| R076 | La aplicación se conecta a Neon con `DATABASE_URL`, con TLS verificado, un máximo de 5 conexiones por instancia y compatible con el pooler. Sigue funcionando con PostgreSQL local y con PGlite en las pruebas. | RNF-1, RNF-7 |
| R077 | Las migraciones SQL pendientes se aplican en orden, cada una una sola vez, con una tabla de control. Repetir el proceso no cambia nada y una migración que falla no queda a medias. | RNF-2 |
| R078 | Un workflow de GitHub Actions aplica las migraciones pendientes a la base configurada. Nunca se ejecuta con código de una PR. | RNF-2 |
| R079 | `docker-compose.yml` levanta un PostgreSQL 16 para desarrollo. | Despliegue (como Atlas) |
| R080 | La aplicación arranca como función de Vercel sobre Node 24 y un Preview responde `GET /ping`. | RNF-2, RNF-7 (HTTPS lo da Vercel) |

Entregables de soporte, sin requisito nuevo:

- **Documentación versionada:** `documentacion/` (Modelo Funcional, `requerimientos_estado`, revisión entidad-relación y nexo-1.0) y `CLAUDE.md`. El archivo de nexo-1.0 se renombra a `documentacion/nexo-1.0.md`, que es la ruta que citan `CLAUDE.md` y las instrucciones.
- **Prueba intermitente del PORT inválido:** se corrige dando más tiempo a cada arranque, sin quitar ninguna comprobación.
- **README:** variables de entorno, rutas nuevas, migraciones, Docker y los pasos del Preview en Vercel.

## Decisiones propuestas

Se vuelven confirmadas al aprobar este documento.

1. **Configuración obligatoria.** `DATABASE_URL` es obligatoria en `production`: si falta, el arranque falla y la nombra. `JWT_SECRET` (32 bytes o más) es obligatoria en `local` y `production`. Es el mismo patrón de Atlas con `NEON_DATABASE_URL`.
2. **Sin base en `local` y `test`.** En esos perfiles `DATABASE_URL` sigue siendo opcional y la aplicación arranca y responde 503 en las rutas que necesitan base, como hoy.
3. **Sin rutas antiguas.** No se mantienen redirecciones desde las rutas sin prefijo: la interfaz es su único cliente y se actualiza en la misma feature.
4. **`DATABASE_URL` y no `NEON_DATABASE_URL`.** Se mantiene el nombre que Nexo ya usa, como pide el alcance, aunque Atlas y la tabla de `nexo-1.0` usen el otro.
5. **Node 24.** **No se amplía `engines` a 22.** Se fija `>=24.15.0 <25`, igual que la especificación técnica global, y Vercel usa 24.
6. **Bases ya creadas a mano.** Para una base que ya tiene `0001` y `0002` sin tabla de control, el operador las marca como aplicadas con un comando explícito, documentado en el README con un ejemplo. El comando nunca corre solo: ni al arrancar, ni desde el workflow, ni como parte de la migración normal.
8. **Documentos sin cambios.** `documentacion/` y `CLAUDE.md` entran tal como están. El repositorio pasará a privado por RNF-16 (`requerimientos_estado`: el código no se publica como software de código abierto).
7. **Preview sin equipo de Proyección Social.** El criterio se cumple con una cuenta personal de Vercel y una base Neon gratuita. Los pasos los ejecuta el usuario, y R080 no se da por hecho sin la evidencia (URL del Preview y respuesta de `/ping`).

## Suposiciones registradas

- El perfil sale de `NODE_ENV`: `production` es `production`, `test` es `test`, y cualquier otro caso permitido (`development` o ausente) es `local`. En Vercel, los Preview usan `production`.
- Las pruebas fijan el perfil `test` por sí mismas, sin depender del entorno del equipo.
- En el Preview solo se exige `/ping`. La interfaz `/app/` en Vercel se resuelve en la feature 11.
- En Vercel la carga de PDF por la pestaña Administrar **no funciona**: depende del subproceso provisional de Python (D018). Lo resuelve la feature 14.
- El workflow de migraciones usa el secreto `DATABASE_URL` del repositorio. Mientras no exista, el workflow lo informa y no aplica nada.
- La verificación de `docker-compose.yml` queda manual en este equipo, porque no hay Docker.

## Exclusiones

- Separar la interfaz en `web/` (feature 11).
- Correo y SQS (feature 9).
- Extractor de PDF como función aparte (feature 14).
- Dominio de producción y acceso al equipo de Vercel (feature 15).
- **R062 y R063.** La tabla de `nexo-1.0` los asigna a la feature 7, pero quedan fuera: la limitación de intentos de R062 va en la feature 9; las cabeceras CSP y HSTS y los respaldos (R063) van en la 15.
- Sesiones de refresh, `audit_log` y los demás cambios de autenticación (feature 9).

## Propuesta OpenSpec

El siguiente bloque es la fuente de la proyección proposal.md:

```markdown
# Proposal

## Why

Nexo debe desplegarse como Atlas, en Vercel con PostgreSQL en Neon, para que el mismo equipo lo opere bajo proysocial.org. Hoy lee variables sin validarlas, expone la API en la raíz, aplica las migraciones a mano y no tiene un entorno local reproducible.

## What Changes

- **BREAKING:** todas las rutas de la API pasan a /api/v1; /ping queda en la raíz.
- **BREAKING:** el arranque exige la configuración completa; en producción ya no arranca sin base de datos.
- Validación de configuración con perfiles local, test y production.
- Conexión a Neon con TLS y un pool de máximo 5 conexiones.
- Migraciones con tabla de control, aplicables desde GitHub Actions.
- PostgreSQL 16 con docker-compose para desarrollo.
- Despliegue como función de Vercel sobre Node 24.
- documentacion/ y CLAUDE.md quedan versionados y se corrige la prueba intermitente del PORT.

## Capabilities

### New Capabilities

- `deployment-platform`: configuración validada, API versionada, conexión a PostgreSQL gestionado, migraciones controladas, entorno local y despliegue.

### Modified Capabilities

- `offer-administration`: las rutas de administración pasan a /api/v1/admin.

## Impact

- src/ (arranque, configuración, base de datos), public/app/api.js, pruebas HTTP, scripts de migración, .github/workflows, docker-compose.yml, package.json y README.
- Fuera de alcance: separar la interfaz, correo y SQS, extractor como función, dominio de producción, R062 y R063.
```

## Contratos por capacidad

### deployment-platform

```markdown
# Spec Delta

## Purpose

Let Nexo run on Vercel with a managed PostgreSQL database, with validated configuration, a versioned API, controlled migrations and a reproducible local environment.

## ADDED Requirements

### Requirement: R074 - Versioned API prefix
The application SHALL serve every API route under /api/v1 and SHALL keep GET /ping at the root as the health check. The web interface SHALL keep being served under /app/ and SHALL call the versioned routes.

#### Scenario: Versioned route
- **WHEN** a caller requests GET /api/v1/catalog/semesters
- **THEN** the catalog responds as it did before under its former path

#### Scenario: Former route
- **WHEN** a caller requests GET /catalog/semesters
- **THEN** the response is 404

#### Scenario: Health check
- **WHEN** a caller requests GET /ping
- **THEN** the response is 200 with body pong

#### Scenario: Web interface
- **WHEN** a student signs in and plans a schedule in /app/
- **THEN** every request of the interface reaches a route under /api/v1

### Requirement: R075 - Validated configuration
The application SHALL validate its configuration at startup for the local, test and production profiles, and SHALL refuse to start when a required variable is missing or invalid, naming the variable without printing its value. DATABASE_URL SHALL be required in production and optional in local and test. JWT_SECRET SHALL be required in local and production.

#### Scenario: Missing database in production
- **WHEN** the application starts in the production profile without DATABASE_URL
- **THEN** it exits with a non-zero code and the message names DATABASE_URL

#### Scenario: Missing secret
- **WHEN** the application starts in the production profile without JWT_SECRET
- **THEN** it exits with a non-zero code and the message names JWT_SECRET

#### Scenario: Invalid value is not leaked
- **WHEN** the application starts with a JWT_SECRET shorter than 32 bytes
- **THEN** it exits with a non-zero code and the message does not contain the value

#### Scenario: Local or test profile without database
- **WHEN** the application starts in the local or test profile without DATABASE_URL
- **THEN** it starts, /ping responds and routes that need the database respond 503

### Requirement: R076 - Managed PostgreSQL connection
The application SHALL connect using DATABASE_URL, SHALL use verified TLS when the connection requires it, SHALL open at most 5 connections per instance, and SHALL work through a transaction-mode connection pooler as well as against a local PostgreSQL server.

#### Scenario: Pool limit
- **WHEN** more than 5 requests need the database at the same time
- **THEN** the instance holds at most 5 connections and the other requests wait

#### Scenario: Rules under the pooler
- **WHEN** concurrent requests try to exceed the schedule or credit limits through the pooled connection
- **THEN** the transactional rules hold as they do on a direct connection

#### Scenario: Local server without TLS
- **WHEN** DATABASE_URL points to a local server that does not offer TLS
- **THEN** the application connects and works

### Requirement: R077 - Controlled SQL migrations
The application SHALL provide a command that applies pending numbered SQL migrations in order, records each applied migration in a control table, applies each one only once and leaves no partial change when one fails. It SHALL NOT assume migrations are applied to a database without that record unless an operator says so explicitly.

#### Scenario: Empty database
- **WHEN** the command runs against an empty database
- **THEN** every migration is applied in order and recorded

#### Scenario: Run again
- **WHEN** the command runs a second time
- **THEN** nothing is applied and it exits successfully

#### Scenario: Failing migration
- **WHEN** a migration fails
- **THEN** its changes are not kept, it is not recorded, later migrations do not run and the command exits with a non-zero code

#### Scenario: Database created by hand
- **WHEN** the database already has the tables of 0001 and 0002 but no control table
- **THEN** the command stops with instructions until the operator marks them as applied

#### Scenario: Concurrent runs
- **WHEN** two runs happen at the same time
- **THEN** each migration is applied only once

### Requirement: R078 - Migrations from GitHub Actions
The repository SHALL include a GitHub Actions workflow that applies pending migrations to the configured database using the same command, without running on pull requests and without printing the connection string.

#### Scenario: Secret configured
- **WHEN** the workflow runs on the integration branch or is launched manually with the database secret configured
- **THEN** it applies the pending migrations

#### Scenario: Secret not configured
- **WHEN** the workflow runs without the database secret
- **THEN** it reports that nothing was applied and does not fail other checks

### Requirement: R079 - Local development database
The repository SHALL include a docker-compose file that starts a PostgreSQL 16 server for development, with data kept between restarts.

#### Scenario: Start the database
- **WHEN** a developer starts the compose file and runs the migration command with its connection string
- **THEN** the application works against that server

### Requirement: R080 - Deployment as a Vercel function
The application SHALL start as a single Vercel function on Node 24 without changing its local start commands.

#### Scenario: Preview health check
- **WHEN** a Preview deployment with its environment variables configured receives GET /ping
- **THEN** the response is 200 with body pong
```

### offer-administration

```markdown
# Spec Delta

## MODIFIED Requirements

### Requirement: R065 - Administration access
The application SHALL reserve the administration interface and every /api/v1/admin route to accounts whose current role in the database is ADMINISTRADOR.

#### Scenario: Request without token
- **WHEN** a caller requests an /api/v1/admin route without a bearer token
- **THEN** the response is 401

#### Scenario: Student account
- **WHEN** an authenticated account with role ESTUDIANTE requests an /api/v1/admin route
- **THEN** the response is 403 and the interface does not show the Administrar tab

#### Scenario: Administrator account
- **WHEN** an authenticated account with role ADMINISTRADOR opens the interface
- **THEN** the Administrar tab is visible and its routes respond
```

## Revisión requerida

Aprobado por el usuario con las precisiones sobre R062/R063, `DATABASE_URL` por perfil, Node 24, documentación sin cambios y el comando de marcado manual, ya incorporadas arriba.
