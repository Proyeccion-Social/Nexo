# Design

## Context

Feature 7-platform-atlas-alignment. El funcional (revisión 3) define R074–R079 y modifica R065; R080 pasa a la feature 15; están en `functional/functional.md`, `proposal.md` y los delta specs `deployment-platform` y `offer-administration`.

Base: `develop` en `2e8bffa`. Siguen vigentes D001–D007, D009–D023, con las provisionales D018–D022 sin cambios. D009 (interfaz servida por Nest en `/app/`) se mantiene hasta la feature 11.

Estado que condiciona el diseño:

- `main.ts` lee `PORT`; `database.module.ts` lee `DATABASE_URL`; `login.service.ts` lee `JWT_SECRET`. No hay validación central.
- Las migraciones `0001` y `0002` abren con `BEGIN;`, cierran con `COMMIT;` y no se pueden repetir.
- El checkout en Windows usa `core.autocrlf=true`; en GitHub Actions los archivos tienen LF.
- `.gitignore` no excluye `.env`. El repositorio es público y el código no se publica como software de código abierto (RNF-16).
- Atlas (`../Atlas`, `0335c82`) es referencia de lectura: no se copian archivos.

Límites externos, consultados el 17-dic-2026:

- [Vercel Hobby no despliega por integración Git un repositorio privado de una organización](https://vercel.com/docs/git). Con el repositorio **público** la integración sí aplica, pero en Hobby el autor del commit debe ser el dueño de la cuenta de Vercel.
- En GitHub Free para organizaciones la protección de ramas solo aplica a repositorios públicos. Por estos dos límites el repositorio **se queda público** (decisión del usuario, 20-dic-2026).
- Vercel [elige pnpm por el lockfile](https://vercel.com/docs/package-managers); para respetar `packageManager` hay que definir `ENABLE_EXPERIMENTAL_COREPACK=1`.
- Vercel [solo permite elegir la versión mayor de Node](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) y [detecta `src/main.ts`](https://vercel.com/docs/frameworks/backend/nestjs), que debe conservar `app.listen()`.

## Goals / Non-Goals

**Goals:**

- Que la misma compilación arranque en local y en las pruebas, quede lista para Vercel y compruebe la configuración antes de abrir el puerto.
- Migraciones repetibles y sin estados a medias, con la misma herramienta en local y en Actions.
- No cambiar reglas académicas, contratos de cuerpo ni la interfaz visual.

**Non-Goals:**

- Separar la interfaz, correo y SQS, función del extractor, límites de intentos, CSP, HSTS, respaldos y dominio de producción.
- Introducir una herramienta de migraciones de terceros o las migraciones de TypeORM.

## Decisions

### D024 — Configuración validada antes de cargar la aplicación

`src/config/env.ts` define el esquema Joi y una función pura `validateEnv(env)`. El perfil sale de `NODE_ENV`: `production`, `test`, y `local` para `development` o ausente; otro valor es inválido.

| Variable | local | test | production |
| --- | --- | --- | --- |
| `DATABASE_URL` (`postgres://` o `postgresql://`) | opcional | opcional | obligatoria |
| `JWT_SECRET` (32 **bytes** o más) | obligatoria | opcional | obligatoria |
| `PORT` | opcional | opcional | opcional |
| `PYTHON_BIN` | opcional | opcional | opcional |

- Una variable opcional presente pero inválida también hace fallar el arranque.
- El mensaje de error se compone solo con los **nombres** de las variables y el motivo. No se usa el mensaje crudo de Joi, porque algunas reglas incluyen el valor.
- `PORT` conserva su validación y su mensaje actuales (`readPort`).
- `ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env', validate: validateEnv })` usa la misma función.
- `main.ts` carga `.env`, valida y **después** importa `app.js` de forma dinámica. Así un error se informa en una línea y no como traza de importación. Conserva `bootstrap()` y `app.listen()`.
- `JWT_SECRET` ausente en `test` sigue respondiendo 503 en el inicio de sesión (`signingSecret`).
- Se agrega `.env.example` sin valores reales, y `.gitignore` excluye `.env` y `.env.*` salvo el ejemplo.
- Dependencias exactas nuevas: `@nestjs/config` 12.1.1 y `joi` 18.3.2.

Se descartó `validationSchema` directo (como Atlas), porque no controla el texto del error.

### D025 — Perfil `test` en las pruebas sin depender del equipo

`test/support/env.mjs` fija `NODE_ENV=test` y se carga con `node --import ./test/support/env.mjs --test …` en `test:e2e`, `test:unit` y `test:db`. Es portable entre `cmd`, PowerShell y bash, a diferencia de `NODE_ENV=test node …`. Las pruebas de arranque que necesitan otro perfil lo pasan en el `env` del proceso hijo.

### D026 — Prefijo `api/v1`

En `configureApplication`, antes de generar OpenAPI:

```ts
app.setGlobalPrefix('api/v1', { exclude: [{ path: 'ping', method: RequestMethod.GET }] });
```

- Los controladores no cambian sus rutas propias.
- Swagger sigue en `/api` y `/api-json`; sus rutas documentadas pasan a llevar `/api/v1`.
- `/app/` sigue como recurso estático y `GET /` sigue en 404.
- `public/app/api.js` antepone `/api/v1` en un solo lugar, la función `request`.
- El cliente de `test/support/app.mjs` antepone el prefijo; las pruebas que usan `fetch` directo se actualizan.

No hay redirecciones desde las rutas anteriores.

### D027 — Conexión PostgreSQL

- `DatabaseModule` obtiene las opciones de una función pura `connectionOptions(url)`.
- TLS: si la URL trae `sslmode` igual a `require`, `prefer`, `verify-ca` o `verify-full`, se conecta con verificación completa del certificado. Sin `sslmode`, o con `disable`, no usa TLS (Postgres local). La cadena de Neon trae `sslmode=require`.
- Pool: `poolSize: 5`, con `connectionTimeoutMillis` de 10 s e `idleTimeoutMillis` de 10 s, para que una instancia inactiva libere sus conexiones.
- Pooler en modo transacción: la aplicación no usa estado de sesión, sentencias preparadas con nombre, `LISTEN` ni bloqueos de sesión. Los `SELECT … FOR UPDATE` y los bloqueos ocurren dentro de una transacción.
- Los scripts de consola (`promote-admin`, `seed-reference`, `import-offer`, `migrate`) usan la misma función.

### D028 — Ejecutor de migraciones propio

`scripts/lib/migrations.mjs` contiene la lógica sobre un cliente mínimo (`query`, `exec`), para probarla con PGlite; `scripts/migrate.mjs` es el comando (`pnpm run db:migrate`).

- Tabla de control `schema_migrations(filename TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`, creada por el propio ejecutor.
- Toma los archivos `migrations/NNNN_*.sql` en orden. `migrations/seed/` no participa.
- Cada archivo corre en **su propia transacción**, junto con la inserción de su registro:
  1. se abre la transacción y se toma `pg_advisory_xact_lock`, que funciona a través del pooler;
  2. se vuelve a consultar si ya está aplicado, para que dos ejecuciones simultáneas no lo repitan;
  3. se ejecuta el SQL y se registra;
  4. se confirma, o se revierte todo ante un error y el proceso termina con código distinto de cero.
- El ejecutor **retira la primera línea `BEGIN;` y la última `COMMIT;`** del archivo en memoria. Si queda otro control de transacción, lo rechaza. Los archivos no se editan y siguen sirviendo con `psql`. Sentencias que no admiten transacción (`CREATE INDEX CONCURRENTLY`) quedan fuera de esta convención.
- El checksum (SHA-256) se calcula con los saltos de línea normalizados a LF, para que Windows y Actions coincidan. Si un archivo ya aplicado cambió, el comando se detiene.
- Se conecta con `DATABASE_URL`; en Neon se recomienda la URL **directa** (sin pooler).

Se descartaron las migraciones de TypeORM, porque las del proyecto son SQL, y una librería externa, por ser una dependencia para muy poco código.

### D029 — Marcado manual de bases existentes

Si no existe `schema_migrations` pero ya existe la tabla `users`, `db:migrate` **se detiene sin cambiar nada** y explica qué hacer. El operador ejecuta, a mano:

```bash
pnpm run db:migrate -- --mark-applied 0002
```

- Registra como aplicadas, sin ejecutarlas, las migraciones hasta el número indicado.
- Antes comprueba que la tabla representativa de cada una exista (`users` para `0001`, `schedules` para `0002`). Si falta, no marca nada.
- Se rechaza si la tabla de control ya tiene registros.
- **Nunca corre solo:** no lo invocan el arranque, el workflow ni `db:migrate` sin el argumento.
- El README lo documenta con el ejemplo anterior y el caso de una base que solo tiene `0001` (`--mark-applied 0001`, seguido de `db:migrate`).

### D030 — Workflow `db-migrate.yml`

- Disparadores: `workflow_dispatch` y `push` a `develop` cuando cambian `migrations/*.sql` o el ejecutor. **No** usa `pull_request` ni `pull_request_target`.
- `permissions: contents: read`, `concurrency` de un solo trabajo sin cancelar el que corre, Node 24 y pnpm 11.25.0.
- `DATABASE_URL` se lee **únicamente** de `${{ secrets.DATABASE_URL }}` de GitHub y llega solo como variable de entorno del paso que migra: no se toma de `vars`, de `inputs` de `workflow_dispatch`, de argumentos ni de archivos del repositorio. Si el secreto está vacío, el paso lo informa y termina con éxito sin aplicar nada.
- No imprime la cadena de conexión; los errores del cliente se muestran sin ella.
- Una sola base por ahora (la de integración). La de producción se define en la feature 15.

### D031 — Entorno local con Docker

`docker-compose.yml` con `postgres:16`, base `nexo`, usuario y clave de desarrollo, volumen con nombre, `healthcheck` con `pg_isready` y puerto `${NEXO_DB_PORT:-5432}:5432`. El puerto es configurable porque este equipo ya tiene PostgreSQL nativo instalado. No incluye pgAdmin.

### D032 — Vercel

Queda como preparación. El despliegue y su comprobación (R080) pasan a la feature 15.

- `engines.node` queda en `>=24.15.0 <25`. En el proyecto de Vercel se elige además Node 24.x, y el Preview se comprueba con la versión que informa el registro de build.
- Variables del proyecto: `DATABASE_URL`, `JWT_SECRET` y `ENABLE_EXPERIMENTAL_COREPACK=1`. `NODE_ENV=production` lo pone la plataforma.
- Sin `vercel.json` mientras no haga falta. Si el build de Vercel exige configuración, se agrega entonces la mínima necesaria.
- `.vercelignore` excluye `.env*`, `documentacion/`, `test/`, `sdd/`, `openspec/`, `.agents/`, `scripts/pdf-extractor/.venv` y `node_modules`. Importa sobre todo para la CLI, que sube los archivos del equipo.
- **Preview por la integración de Git de Vercel**, porque el repositorio es público: cada PR genera su Preview. En Hobby solo se despliegan los commits cuyo autor es el dueño de la cuenta de Vercel; los de otras personas no. El despliegue con la CLI (`vercel deploy`) queda como alternativa documentada en el README, con sus pasos.
- La evidencia de R080 (URL del Preview, `GET /ping` y versión de Node del build) se exige en la feature 15.

### D033 — Prueba del PORT inválido

`runBootstrap` pasa de 10 s a 60 s por arranque. No cambian los valores probados ni las aserciones. La prueba no usa `sleep`: espera la salida del proceso, así que el límite más alto no la hace más lenta cuando todo va bien.

### D034 — Documentación versionada

`documentacion/` y `CLAUDE.md` entran **sin cambios de contenido**. Solo se renombra el archivo de nexo-1.0 a `documentacion/nexo-1.0.md`.

El README cubre perfiles y variables, rutas, `db:migrate` y el marcado manual con su ejemplo, Docker y el Preview de Vercel (Git y CLI), y agrega dos secciones:

- **«Licencia»**, con este texto: «Todos los derechos reservados. Este repositorio es visible, pero no es software de código abierto (RNF-16).» **No se agrega archivo `LICENSE`.**
- **«Colaborar»**: quien tiene permiso de escritura trabaja en una rama `feature/<id>` y quien no, en un fork; el número de la feature se reserva con un issue **antes** de `sdd_kit.init`; y la rama se sube **justo después** de `init`.

## Comprobaciones

1. **R074:** `/api/v1/catalog/semesters` responde, `/catalog/semesters` da 404, `/ping` responde en la raíz y no bajo `/api/v1`, `/app/` sirve la interfaz y OpenAPI lista rutas con `/api/v1`. Un recorrido en el navegador no produce ningún 404.
2. **R075:** unitarias de `validateEnv` por perfil. Con procesos reales: `production` sin `DATABASE_URL` y sin `JWT_SECRET` salen con código distinto de cero nombrando la variable; un secreto corto no aparece en la salida; `local` sin `DATABASE_URL` arranca y responde 503.
3. **R076:** unitarias de `connectionOptions` (Neon con TLS, local sin TLS, `poolSize` 5); `test:db` contra PostgreSQL real, incluida la concurrencia; comprobación manual contra la URL con pooler de Neon.
4. **R077:** con PGlite, base vacía, segunda ejecución, migración que falla, base creada a mano, marcado y checksum alterado. La ejecución simultánea se prueba en `test:db`.
5. **R078:** prueba estática del archivo del workflow: sin `pull_request` ni `pull_request_target`, permisos de solo lectura, `DATABASE_URL` únicamente como `secrets.DATABASE_URL` (sin `vars` ni `inputs`) y asignada solo en el paso que migra. Ejecución manual sin secreto una vez fusionado.
6. **R079:** validación estática de `docker-compose.yml` (imagen, `healthcheck`, volumen y puerto). Comprobación manual **no bloqueante**, para quien tenga Docker: `docker compose up -d`, `db:migrate` dos veces y `/ping`.
7. **R080:** pasa a la feature 15.
8. **README:** las secciones «Licencia» (con el texto exacto) y «Colaborar», el ejemplo de `--mark-applied`, y que no existe archivo `LICENSE`.
9. **R065:** las pruebas de acceso 401, 403 y 200 sobre `/api/v1/admin`.
10. **D033:** `test:e2e` completo tres veces seguidas sin fallos.
11. `sdd-policy`, `test:unit`, `test:e2e` y `test:db` al final.

## Risks / Trade-offs

- **[Vercel detecta otro punto de entrada]** (`src/app.ts` también está en su lista) → comprobarlo en el registro de build; si ocurre, renombrar `app.ts` sin cambiar su contenido.
- **[El build de Vercel no emite metadatos de decoradores o no resuelve ESM con extensiones `.js`]** → solo se confirma con el Preview; por eso R080 exige evidencia.
- **[Repositorio público sin licencia]** Sin `LICENSE`, la ley deja los derechos reservados, pero el repositorio es visible → la sección «Licencia» del README lo declara y RNF-16 lo respalda.
- **[Preview solo para commits del dueño de la cuenta Hobby]** Las PR de otras personas no tendrán Preview hasta contar con el equipo de Proyección Social → usar la CLI desde una copia local mientras tanto.
- **[Roto para clientes de rutas antiguas]** → el único cliente es `/app/`. La PR #5, abierta sobre autenticación, tendría que rebasarse.
- **[Arranque en frío contra Neon]** Si Neon tarda en despertar, el arranque espera hasta 10 s y `/ping` depende de él → aceptable en Preview.
- **[Carga de PDF en Vercel]** No funciona (D018); lo resuelve la feature 14.

## Migration Plan

1. En cada base existente: `pnpm run db:migrate -- --mark-applied 0002` una vez.
2. Definir `JWT_SECRET` (y `DATABASE_URL` si se usa base) en el `.env` local.
3. Para el Preview (feature 15): base Neon gratuita, `db:migrate` con la URL directa, variables en Vercel con la URL del pooler y despliegue por la integración de Git (o `vercel deploy`).
4. **Rollback:** volver a `develop` anterior. La tabla `schema_migrations` no afecta a la versión previa.

## Open Questions

- Plan de Neon y días de historial disponibles para respaldos (feature 15).
