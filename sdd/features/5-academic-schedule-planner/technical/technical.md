# Design

## Context

Feature: 5-academic-schedule-planner. El funcional aprobado define R011–R028 (ver functional/functional.md, proposal.md y los delta specs academic-catalog, schedule-planner, academic-progress y planner-web).

La base `develop` es NestJS 12 ESM sobre Express 5 con TypeORM 1.1.2 y `pg`, migraciones SQL manuales (`migrations/0001_create_users.sql`, `synchronize: false`), un `DataSource` creado dentro de `AuthModule`, guard JWT global con `@Public()` y pruebas `node:test` sobre `dist/` que sustituyen repositorios mediante tokens de inyección. Las restricciones técnicas globales (Node 24, pnpm 11.25.0, versiones exactas, comandos portables, pruebas nativas) siguen vigentes. CI ejecuta `pnpm install --frozen-lockfile --strict-peer-dependencies`, la prueba de la política SDD y `pnpm run test:e2e`; no dispone de PostgreSQL.

## Goals / Non-Goals

**Goals:**
- Reglas académicas en funciones puras compartidas por la validación pública y los horarios persistidos.
- Persistencia con SQL parametrizado, transacciones y bloqueos que mantengan los límites ante peticiones concurrentes.
- SQL de migración y repositorios comprobado contra un motor PostgreSQL real sin exigir un servidor en CI.
- Interfaz navegable sin paso de build ni despliegue separado.

**Non-Goals:**
- Importación de la oferta oficial, administración del catálogo, roles adicionales, paginación avanzada, internacionalización y caché.
- Cambiar el comportamiento de `/ping`, `/auth/*` o `GET /`.

## Decisions

### D001 — Módulo de base de datos compartido

Mover la creación del `DataSource` y su cierre a un `DatabaseModule` global que lo exporta (o `null` sin `DATABASE_URL`). `AuthModule` lo consume sin cambiar su contrato. Sobre el `DataSource` se define `SqlExecutor` (`query(sql, params)` y `transaction(work)`); `TypeOrmSqlExecutor` usa un `QueryRunner` por transacción. Sin `DATABASE_URL`, los repositorios del planeador responden `503`, igual que el registro.

Alternativas: un segundo pool por módulo duplica conexiones; entidades TypeORM con `synchronize` contradicen la política de migraciones; repositorios TypeORM por entidad complican los bloqueos explícitos y el SQL de búsqueda.

### D002 — Modelo de datos (migración 0002)

`migrations/0002_academic_planner.sql`, aplicada en una transacción, crea:

- `semesters(code 'AAAA-1|3' único, active)` con índice único parcial que permite un solo activo.
- `campuses(name único, faculty, address)`.
- `study_plans(code, name, faculty, version ANTIGUO|NUEVO)`, único `(code, version)`.
- `subjects(internal_code único, snies_code, name, credits 0–30)`, con `name_search` generado sin tildes para la búsqueda.
- `plan_subjects(study_plan_id, subject_id, elective_type INTRINSECA|EXTRINSECA|NINGUNA, level)`, PK compuesta.
- `course_groups(semester_id, subject_id, code, teacher)`, único `(semester_id, subject_id, code)`.
- `course_sessions(group_id, day 1–7, start_hour, end_hour 0–24 con inicio < fin, campus_id nullable, room)`.
- `schedules(user_id → users ON DELETE CASCADE, semester_id, name, notes ≤ 2000, timestamps)`.
- `schedule_groups(schedule_id CASCADE, group_id, subject_id, color)`, PK `(schedule_id, group_id)` y único `(schedule_id, subject_id)` como respaldo de R019.
- `schedule_blocks(schedule_id CASCADE, label, day, start_hour, end_hour, color)`.
- `user_study_plans(user_id PK CASCADE, study_plan_id)` y `user_approved_subjects(user_id CASCADE, subject_id)`.

Los colores se restringen a `#RRGGBB`. La sede va en la sesión, porque un grupo puede tener clases en sedes distintas (revisión ER). La normalización sin tildes usa `translate` en una columna generada, para no requerir la extensión `unaccent`.

### D003 — Reglas puras

`src/planner/planner-rules.ts` define `MAX_CREDITS = 21`, `MAX_SCHEDULES = 5`, la detección de cruces por día con intervalos semiabiertos `[inicio, fin)` (sesiones contiguas no chocan; no se comparan sesiones del mismo grupo) y `evaluate()`, que devuelve créditos y violaciones `SCHEDULE_CONFLICT`, `CREDIT_LIMIT_EXCEEDED`, `SUBJECT_ALREADY_IN_SCHEDULE` y `GROUP_NOT_IN_SEMESTER`. La validación pública devuelve todas las violaciones; las operaciones persistentes evalúan el estado resultante y rechazan con la primera, dentro de `409 { statusCode, error, code, message, conflicts? }`.

### D004 — Concurrencia y consistencia

Crear un horario bloquea la fila del usuario (`SELECT … FOR UPDATE`) antes de contar sus horarios del semestre activo. Cada mutación de un horario bloquea primero la fila del horario filtrando por propietario, carga su estado, evalúa las reglas y escribe en la misma transacción. Así dos peticiones paralelas no superan cinco horarios ni 21 créditos. Las restricciones únicas actúan como última barrera y su violación (`23505`) se traduce a `409`.

### D005 — API HTTP

Públicas: `GET /catalog/semesters|campuses|study-plans`, `GET /catalog/study-plans/:id/subjects`, `GET /catalog/subjects?q&campusId&studyPlanId&semesterId&limit` (límite máximo 50) y `POST /planner/validate`. Protegidas: `GET|POST /schedules`, `GET|PATCH|DELETE /schedules/:id`, `POST /schedules/:id/groups`, `PATCH|DELETE /schedules/:id/groups/:groupId`, `POST /schedules/:id/blocks`, `PATCH|DELETE /schedules/:id/blocks/:blockId`, `GET|PUT /me/study-plan`, `PUT /me/approved-subjects` y `GET /me/progress`. Los DTO usan `class-validator` con el `ValidationPipe` global (`whitelist`, `forbidNonWhitelisted`); los identificadores son enteros positivos. Un horario ajeno o inexistente responde `404`. Las respuestas incluyen `readOnly`, `totalCredits`, `maxCredits` y entradas con asignatura, grupo, sesiones con sede y color, para que la interfaz no recalcule datos.

### D006 — Repositorios sustituibles

`CATALOG_REPOSITORY`, `PLANNER_REPOSITORY` y `PROGRESS_REPOSITORY` son interfaces con implementación SQL sobre `SqlExecutor` y otra no disponible (`503`). Las pruebas e2e sustituyen el `SqlExecutor` por PGlite, de modo que ejercitan el mismo SQL de producción.

### D007 — Pruebas con PGlite

Agregar `@electric-sql/pglite` 0.6.3 como única dependencia de desarrollo (PostgreSQL 17 en WASM, sin peers). Las pruebas cargan `0001`, `0002` y el seed en una base en memoria. Se descarta `pglite-socket`, porque declara peers obligatorios incompatibles con `--strict-peer-dependencies`, y también un servidor PostgreSQL en CI, porque `test:e2e` debe seguir siendo autónomo. PGlite usa una sola conexión: los bloqueos de D004 se revisan con el código y la prueba `test:db` contra PostgreSQL real, que se amplía al planeador.

### D008 — Seed de demostración

`migrations/seed/demo_catalog.sql` es idempotente (`ON CONFLICT`) y se ejecuta con `pnpm run db:seed` (script Node que usa `pg` y `DATABASE_URL`). Contiene los semestres 2026-3 (histórico) y 2027-1 (activo), las sedes de NEXO-UD sin coordenadas, los 66 planes de NEXO-UD (licenciaturas incluidas, RF-34) y un pensum y oferta de demostración para Ingeniería de Sistemas (versiones NUEVO y ANTIGUO) más asignaturas de otro proyecto curricular (RF-32), con sus electivas. El README advierte que estos créditos y horarios son ilustrativos.

### D009 — Interfaz web estática

`public/app/` contiene HTML, CSS y módulos ES sin framework ni build, servidos con `useStaticAssets(…, { prefix: '/app/' })` desde la fábrica `createApplication`. `GET /` sigue en `404` y el guard global no afecta a los estáticos. La navegación es por hash (`#/planner`, `#/schedules`, `#/progress`, `#/guide`). El token se guarda en `sessionStorage`. El modo invitado guarda el horario en `localStorage` y lo valida con `POST /planner/validate`. Solo los bloques manuales son arrastrables (Pointer Events), y al soltarlos se envía `PATCH` al bloque. La exportación PNG dibuja la grilla en un `<canvas>`; PDF e impresión usan `window.print()` con `@page { size: letter landscape }`. El modo oscuro se basa en variables CSS y `prefers-color-scheme`, con preferencia guardada. La accesibilidad incluye HTML semántico, etiquetas, foco visible y `aria-live` para errores.

Alternativas: React/Vite (como NEXO-UD) exige un segundo build y pipeline; plantillas del servidor acoplan la vista a Nest. Se elige vanilla para desplegar un solo proceso.

### D010 — Documentación y comandos

Actualizar README con la migración `0002`, `db:seed`, la URL `/app/` y las rutas nuevas. `test:e2e` incluye las pruebas del planeador; `test:unit` incluye las reglas puras.

## Risks / Trade-offs

- [PGlite no reproduce la concurrencia entre conexiones] → bloqueos explícitos revisados y prueba `test:db` opcional contra PostgreSQL real.
- [Datos de demostración confundidos con datos oficiales] → seed separado de las migraciones estructurales, rotulado en el SQL, el README y la interfaz.
- [Interfaz sin framework más difícil de escalar] → módulos ES pequeños por vista y API estable; puede migrarse a un SPA con build sin tocar el backend.
- [Búsqueda con `ILIKE` sobre texto normalizado sin índice trigram] → límite de 50 resultados; índice `pg_trgm` como mejora futura.

## Migration Plan

1. Aplicar `0002_academic_planner.sql` sobre una base con `0001`. 2. Opcionalmente ejecutar `pnpm run db:seed`. 3. Desplegar el build. Rollback: la migración solo agrega tablas; se revierte eliminándolas en orden inverso, sin tocar `users`.

## Open Questions

- Fuente oficial de créditos y SNIES para importar la oferta real (feature posterior).
