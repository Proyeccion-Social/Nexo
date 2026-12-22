# Especificación técnica global

Decisiones técnicas vigentes consolidadas de la feature inicial. Los detalles y alternativas aprobadas se conservan en la [especificación técnica de origen](../../features/1-initial-scaffolding/technical/technical.md).

## Runtime y dependencias

- Usar Node.js 24 LTS, con soporte del proyecto para `>=24.15.0 <25`.
- Usar pnpm 11.25.0 fijado en `packageManager` y mantener `pnpm-lock.yaml` como lockfile reproducible.
- La base implementada fija NestJS 12.1.2, Nest CLI 12.0.8, TypeScript 6.0.3 y `@types/node` 24.19.2. Mantener las versiones exactas y revisar compatibilidad antes de actualizarlas.

## Aplicación y módulos

- Mantener TypeScript ESM con `module` y `moduleResolution` NodeNext, modo estricto y metadata de decoradores Nest.
- `src/main.ts` inicia el proceso; `src/app.ts` expone una fábrica que puede usarse sin abrir un puerto al importarse. `AppModule` incorpora módulos de capacidad.
- Mantener `dist/main.js` como salida de producción y excluir tests del build de producción.

## HTTP y liveness

- Usar el adaptador Express estándar de NestJS.
- GET /ping es público, devuelve estado 200, cuerpo exacto `pong` con media type `text/plain`, y no consulta servicios externos.
- El puerto se configura mediante `PORT`, con valor predeterminado 3000; aceptar enteros de 1 a 65535 y fallar con código distinto de cero ante valores inválidos o errores de escucha.

## Verificación y documentación

- Usar las APIs nativas `node:test`, `node:assert` y `fetch` para pruebas HTTP de extremo a extremo sobre la fábrica compartida y puertos dinámicos.
- Mantener comandos portables para desarrollo, build, producción y pruebas documentados en README; no depender de CLI Nest global.
- La feature de origen está archivada en [1-initial-scaffolding](../../features/1-initial-scaffolding/technical/technical.md).

## Persistencia y planeador académico

- `DatabaseModule` global provee el `DataSource` de TypeORM y un `SqlExecutor` (consultas y transacciones con un QueryRunner propio); sin `DATABASE_URL` (solo en `local` y `test`; en `production` es obligatoria), las rutas que dependen de la base responden 503.
- Los cambios de esquema se hacen solo con migraciones SQL numeradas (`migrations/0002_academic_planner.sql` para catálogo, horarios y progreso); `pnpm run db:seed` carga de forma idempotente solo los datos de referencia (sedes y planes, `migrations/seed/reference.sql`). El catálogo de demostración existe únicamente como fixture de pruebas (`test/fixtures/demo_catalog.sql`). D011 de la feature 6 sustituye a D008 de la feature 5.
- Las reglas del planeador son funciones puras (`planner-rules.ts`); las mutaciones bloquean con `SELECT … FOR UPDATE` la fila del usuario o del horario y las violaciones responden 409 con un `code` estable.
- Las pruebas de catálogo, planeador, progreso, oferta y web usan PGlite con las migraciones reales y el fixture de demostración; `pnpm run test:db` comprueba la concurrencia contra PostgreSQL.
- La interfaz web es estática (módulos ES sin build), se sirve en `/app/` y no inserta datos con `innerHTML`.
- Decisiones de origen: [5-academic-schedule-planner](../../features/5-academic-schedule-planner/technical/technical.md).

## Oferta oficial y administración

- El módulo `offer` depende solo de la interfaz `OfferExtractor` (`extract(files: {name, content: Buffer}[])`), inyectada con `OFFER_EXTRACTOR`. Todo adaptador devuelve el JSON `RawSubject[]` del parser de NEXO-UD, con campos en español. La fuente de verdad es `test/offer-contract.unit.test.mjs` sobre `test/fixtures/extractor-sample.json`.
- `normalizeOffer` es una función pura:
  - une las horas seguidas del mismo salón;
  - deduce la sede o deja `null`;
  - da códigos estables a los grupos sin número (`<carrera>-S<sha6>`).
- `importOffer` corre en una sola transacción y es idempotente:
  - conserva los créditos ya registrados;
  - reemplaza las sesiones de los grupos cargados;
  - retira grupos solo si se pide, dentro de las asignaturas y carreras cargadas, y nunca si `schedule_groups` los referencia;
  - activa el semestre con `SELECT … FOR UPDATE`, dejando uno solo activo.
- Las rutas `/api/v1/admin/*` exigen el rol `ADMINISTRADOR` leído de la base por el guard JWT. La carga simultánea responde 409 con `code: 'IMPORT_IN_PROGRESS'`.
- Los créditos sin registrar se guardan como 0, que no es un valor válido de créditos (1–30). Suman 0 al tope de 21.
- Decisiones **PROVISIONALES**, válidas solo para correr en local:
  - D018: extractor como subproceso Python con `PYTHON_BIN`. Lo reemplaza la feature 14 con una función Python aparte y `HttpExtractor`, un PDF de hasta 4,5 MB por solicitud y el mismo contrato.
  - D019: estado de la carga en memoria y respuesta 202. Lo reemplaza la feature 14 con una tabla `import_jobs` en Postgres.
  - D020: una sola carga a la vez, controlada en memoria. Lo reemplaza la feature 14 con `pg_try_advisory_xact_lock` y un índice único parcial.
  - D021: PDF de hasta 10 MB y 10 archivos por solicitud. Lo reemplaza la feature 14 con un PDF de hasta 4,5 MB por solicitud.
  - D022: identidad visual de Atlas (fuentes por CDN, Open Sauce Two, Cabinet Grotesk, Caveat, píldora y firma). La reemplaza la feature 11 con un sistema de diseño propio que conserva solo la paleta, con tipografía self-hosted (R056, R060).
- Decisiones de origen: [6-official-offer-import](../../features/6-official-offer-import/technical/technical.md) (D011–D023).

## Plataforma y despliegue

- La configuración se valida con Joi por perfil (`local`, `test`, `production`) antes de importar la aplicación; los errores nombran variables y nunca valores. Las pruebas fijan `NODE_ENV=test` con `test/support/env.mjs` y no leen `.env`.
- Toda la API vive bajo `/api/v1`; `/ping` queda en la raíz, Swagger en `/api` y la interfaz en `/app/`.
- `connectionOptions(url)` es la única fuente de opciones de PostgreSQL: TLS verificado si la URL trae `sslmode`, pool de 5 y sin estado de sesión, para funcionar tras el pooler.
- Las migraciones se aplican con `pnpm run db:migrate` (tabla `schema_migrations`, una transacción y un bloqueo por archivo, checksum). Una base creada a mano se marca solo a petición con `--mark-applied`. Los archivos aplicados no se editan. En Neon se usa la URL directa.
- El workflow `db-migrate.yml` lee la conexión solo de `secrets.DATABASE_URL` y no se dispara con pull requests.
- Los scripts `db:*` no leen `.env`: se usa `node --env-file=.env` o variables del entorno.
- `engines.node` es `>=24.15.0 <25`. El repositorio es público y no lleva licencia de código abierto (RNF-16).
- Pendiente para la feature 15: despliegue en Vercel y su Preview (R080), dominio de producción. Pendiente manual no bloqueante: arrancar `docker-compose.yml`.
- Decisiones de origen: [7-platform-atlas-alignment](../../features/7-platform-atlas-alignment/technical/technical.md) (D024–D034).
