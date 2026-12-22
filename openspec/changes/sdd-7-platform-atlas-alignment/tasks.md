# Tasks

Proyección de `sdd/wip/7-platform-atlas-alignment/tasks/tasks.json`; el JSON es la fuente de verdad.

## 1. T001 — Dependencias, engines, .gitignore y .env.example (D024, D032)

- [ ] 1.1 T001: Agregar @nestjs/config 12.1.1 y joi 18.3.2 con versiones exactas y actualizar pnpm-lock.yaml. Fijar engines.node en ">=24.15.0 <25". Excluir .env y .env.* del repositorio salvo .env.example, que se crea sin valores reales. Sin cambios de estilos. Requisitos: R075, R080. Verificación: pnpm install --frozen-lockfile --strict-peer-dependencies termina con código 0. node -e "console.log(require('./package.json').engines.node)" imprime >=24.15.0 <25. git check-ignore .env .env.local da ambas rutas y git check-ignore .env.example no da ninguna. grep de valores: .env.example no contiene JWT_SECRET ni DATABASE_URL con valores reales (solo marcadores).

## 2. T002 — Validación de configuración y arranque (D024, D025)

- [ ] 2.1 T002: Crear src/config/env.ts con el esquema Joi y validateEnv(env) por perfil (tabla de D024), con mensajes que nombran variables sin valores. main.ts carga .env, valida y luego importa app.js de forma dinámica, conservando bootstrap() y app.listen(); ConfigModule.forRoot usa validateEnv. Crear test/support/env.mjs (NODE_ENV=test) y cargarlo con node --import en test:e2e, test:unit y test:db. Requisitos: R075. Verificación: pnpm run build compila sin errores. Pruebas unitarias de validateEnv pasan: production sin DATABASE_URL falla nombrándola; JWT_SECRET de 31 bytes falla; local y test sin DATABASE_URL pasan; un valor inválido nunca aparece en el mensaje. pnpm run test:unit y pnpm run test:e2e siguen en verde con --import (sin cambios de resultados por el perfil test).

## 3. T003 — Pruebas de arranque con procesos reales y prueba del PORT (R075, D033)

- [ ] 3.1 T003: En test/ping.e2e.test.mjs (o un archivo nuevo): arrancar dist/main.js con NODE_ENV=production sin DATABASE_URL y sin JWT_SECRET, con un JWT_SECRET corto, y con NODE_ENV=local sin DATABASE_URL. Subir el límite de runBootstrap de 10 s a 60 s sin cambiar valores ni aserciones de la prueba del PORT. Requisitos: R075. Verificación: node --test test/ping.e2e.test.mjs pasa: código ≠ 0 y salida con "DATABASE_URL" y con "JWT_SECRET" respectivamente; el secreto corto no aparece en stdout ni stderr; local sin base arranca, /ping responde 200 y /api/v1/catalog/semesters responde 503. pnpm run test:e2e completo pasa 3 veces seguidas sin fallos (D033).

## 4. T004 — Prefijo /api/v1 en servidor, cliente y pruebas (D026)

- [ ] 4.1 T004: En configureApplication: setGlobalPrefix("api/v1") con GET /ping excluido, antes de generar OpenAPI. public/app/api.js antepone /api/v1 en request. El cliente de test/support/app.mjs y las pruebas con fetch directo usan el prefijo. Sin cambios de estilos ni de lógica visual. Requisitos: R074, R065. Verificación: pnpm run test:e2e pasa: /api/v1/catalog/semesters 200, /catalog/semesters 404, /ping 200 en la raíz y 404 en /api/v1/ping, GET / 404, /app/ 200. OpenAPI (/api-json) lista rutas con /api/v1 y /api sigue sirviendo Swagger. Las pruebas de acceso de administración dan 401, 403 y 200 sobre /api/v1/admin/offer/semesters (R065). grep -rn "request('[A-Z]*', '/api" public/app no encuentra el prefijo duplicado; navegación con Playwright (modo invitado y sesión) sin ninguna respuesta 404. styles.css e index.html sin cambios (git diff --stat).

## 5. T005 — Opciones de conexión PostgreSQL (D027)

- [ ] 5.1 T005: Función pura connectionOptions(url) con TLS verificado si la URL trae sslmode require/prefer/verify-ca/verify-full, sin TLS en caso contrario, poolSize 5, connectionTimeoutMillis e idleTimeoutMillis de 10 s. DatabaseModule y los scripts de consola (promote-admin, seed-reference, import-offer, migrate) la usan. Requisitos: R076. Verificación: pnpm run test:unit pasa las pruebas de connectionOptions: URL de Neon con sslmode=require → TLS con rejectUnauthorized true; URL local sin sslmode → sin TLS; max = 5. pnpm run test:e2e sigue en verde y pnpm run build compila. grep -rn "new pg.Client({ connectionString" scripts no encuentra usos fuera de connectionOptions.

## 6. T006 — Ejecutor de migraciones y marcado manual (D028, D029)

- [ ] 6.1 T006: Crear scripts/lib/migrations.mjs (lógica sobre un cliente mínimo) y scripts/migrate.mjs con db:migrate en package.json. Tabla schema_migrations, una transacción por archivo con pg_advisory_xact_lock y segunda comprobación, retiro de BEGIN;/COMMIT; externos, checksum con LF normalizado, detención ante base sin tabla de control que ya tiene users, y --mark-applied NNNN con comprobación de tablas y sin correr solo. Requisitos: R077. Verificación: pnpm run build compila y node scripts/migrate.mjs sin DATABASE_URL termina con código ≠ 0 y muestra el uso. Las pruebas de T007 cubren el comportamiento.

## 7. T007 — Pruebas del ejecutor de migraciones con PGlite (R077)

- [ ] 7.1 T007: Pruebas con PGlite sobre el cliente mínimo: base vacía, segunda ejecución sin cambios, migración que falla sin dejar rastro ni registro y sin ejecutar las siguientes, base creada a mano con detención e instrucciones, --mark-applied (feliz, tabla ausente, control ya poblado), checksum alterado y checksum igual con CRLF y con LF. Requisitos: R077. Verificación: node --test test/migrations.unit.test.mjs pasa todos los escenarios de R077 menos la ejecución simultánea. Tras la migración fallida: count de schema_migrations y de tablas creadas por ese archivo es 0.

## 8. T008 — Prueba de concurrencia real: migraciones y pool (R076, R077)

- [ ] 8.1 T008: En test/postgres.integration.test.mjs: dos db:migrate simultáneos contra nexo_integration_test aplican cada migración una sola vez, y la prueba de concurrencia del planeador sigue pasando con la conexión de connectionOptions (máximo 5 conexiones). Las tablas se limpian al terminar. Requisitos: R076, R077. Verificación: DATABASE_URL=<base aislada nexo_integration_test> pnpm run test:db pasa; schema_migrations tiene una fila por migración tras dos ejecuciones simultáneas. Si no hay PostgreSQL local, la tarea queda bloqueada con el motivo y no cuenta como hecha.

## 9. T009 — Workflow db-migrate.yml (D030)

- [ ] 9.1 T009: Crear .github/workflows/db-migrate.yml: workflow_dispatch y push a develop con cambios en migrations/*.sql o en el ejecutor; sin pull_request ni pull_request_target; permissions contents read; concurrency sin cancelar; Node 24 y pnpm 11.25.0. DATABASE_URL solo desde secrets.DATABASE_URL, asignada únicamente en el paso que migra; sin el secreto informa y termina con éxito. Prueba estática del archivo. Requisitos: R078. Verificación: node --test test/workflow.unit.test.mjs pasa: no contiene pull_request ni pull_request_target; permissions contents: read; DATABASE_URL aparece solo como ${{ secrets.DATABASE_URL }}; no hay vars. ni inputs. relacionados; no se imprime la URL (sin echo de la variable). El YAML es válido: parseado sin errores por la prueba.

## 10. T010 — docker-compose.yml y .vercelignore (D031, D032)

- [ ] 10.1 T010: docker-compose.yml con postgres:16, volumen con nombre, healthcheck pg_isready y puerto ${NEXO_DB_PORT:-5432}:5432, sin pgAdmin. .vercelignore con .env*, documentacion/, test/, sdd/, openspec/, .agents/, scripts/pdf-extractor/.venv y node_modules. Sin vercel.json. Requisitos: R079, R080. Verificación: Prueba estática: el compose declara image postgres:16, healthcheck y el puerto parametrizado; node -e valida que el YAML se parsea. git ls-files vercel.json no devuelve nada. La verificación real con Docker es la tarea T013.

## 11. T011 — Documentación: renombrar nexo-1.0.md y README (D034)

- [ ] 11.1 T011: Renombrar el archivo de nexo-1.0 a documentacion/nexo-1.0.md con git mv, sin cambiar su contenido. README: perfiles y variables, rutas /api/v1, db:migrate y el ejemplo de --mark-applied (incluida la base que solo tiene 0001), Docker, Preview de Vercel por la integración de Git con la CLI como alternativa documentada, sección «Licencia» con el texto exacto «Todos los derechos reservados. Este repositorio es visible, pero no es software de código abierto (RNF-16).» y sección «Colaborar» (fork o rama según permiso, reservar el número con un issue antes de sdd_kit.init y subir la rama justo después). No agregar LICENSE. Actualizar las instrucciones antiguas del README que citan rutas sin prefijo y el 503 sin DATABASE_URL. Requisitos: R074, R075, R077, R079, R080. Verificación: git status muestra el renombrado (R) de documentacion/nexo-1.0.md y ningún cambio de contenido (git diff -M --stat sin líneas cambiadas). grep -n "Todos los derechos reservados. Este repositorio es visible, pero no es software de código abierto (RNF-16)." README.md encuentra la línea exacta; test -e LICENSE falla. grep -n "mark-applied 0002" README.md y grep -n "## Colaborar" README.md encuentran su contenido, incluidos el issue previo a sdd_kit.init y el push justo después. grep -n "/api/v1" README.md encuentra las rutas nuevas; ningún ejemplo conserva rutas sin prefijo.

## 12. T012 — Cobertura transversal de pruebas y política

- [ ] 12.1 T012: Revisar que el catálogo de comprobaciones de D024–D034 tenga prueba o verificación asociada, y ejecutar el recorrido con Playwright de /app/ (invitado, registro, planeación y pestaña Administrar con un administrador) contra el servidor local con base real, sin respuestas 404 ni errores de consola. Requisitos: R074, R065, R075, R076. Verificación: Recorrido manual con Playwright: 0 respuestas 404 de /api/v1 y 0 errores de consola; evidencia registrada con las rutas visitadas. pnpm run test:e2e y pnpm run test:unit pasan.

## 13. T013 — Verificación manual de Docker (R079)

- [ ] 13.1 T013: En un equipo con Docker: docker compose up -d, esperar healthy, DATABASE_URL apuntando al contenedor, pnpm run db:migrate, arrancar la app y comprobar /ping y /api/v1/catalog/semesters. Este equipo no tiene Docker: si sigue sin tenerlo, la tarea queda bloqueada y no se marca como hecha. Requisitos: R079. Verificación: docker compose ps muestra el servicio healthy. pnpm run db:migrate aplica 0001 y 0002; una segunda ejecución no aplica nada. curl /ping responde pong y /api/v1/catalog/semesters responde 200.

## 14. T014 — Verificación manual del Preview en Vercel (R080)

- [ ] 14.1 T014: Con una cuenta de Vercel y una base Neon gratuita: migrar con la URL directa, definir DATABASE_URL, JWT_SECRET y ENABLE_EXPERIMENTAL_COREPACK=1 en el proyecto, elegir Node 24.x y obtener un Preview por la integración de Git (commit del dueño de la cuenta) o por vercel deploy. Sin evidencia la tarea queda bloqueada y no se marca como hecha. Si Vercel no detecta src/main.ts, renombrar src/app.ts; si exige configuración, agregar un vercel.json mínimo y documentarlo. Requisitos: R080. Verificación: Evidencia: URL del Preview, GET /ping → 200 con pong y la versión de Node 24 en el registro de build. Registro de build sin errores de metadatos de decoradores ni de resolución ESM.

## 15. T015 — Verificación final

- [ ] 15.1 T015: Correr y reportar test:e2e, test:unit, sdd-policy y, con DATABASE_URL de la base aislada, test:db. Informar el estado de T013 y T014 (hechas o bloqueadas con su motivo). Comprobar que no entró ningún secreto ni .env al árbol y que styles.css e index.html no cambiaron salvo por el prefijo en api.js. Requisitos: R074, R075, R076, R077, R078, R079, R080. Verificación: pnpm run test:e2e pasa, y 3 veces seguidas sin fallos; pnpm run test:unit pasa; node --test scripts/ci/sdd-policy.test.cjs pasa. pnpm run test:db pasa contra nexo_integration_test, o se reporta sin ejecutar. git ls-files | grep -E "(^|/)\.env($|\.)" solo muestra .env.example; git diff --stat -- public/app/styles.css public/app/index.html vacío. T013 y T014 en done con evidencia; si siguen bloqueadas, la verificación no pasa a pass y lo informa el reporte.

## Workflow follow-up

- Ejecutar sdd_kit.archive 7-platform-atlas-alignment tras la verificación completa.
- Abrir la PR feature/7-platform-atlas-alignment → develop con la plantilla feature_template.md.
