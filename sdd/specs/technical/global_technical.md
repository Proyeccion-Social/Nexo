# Especificación técnica global

Decisiones técnicas vigentes consolidadas de la feature inicial. Los detalles y alternativas aprobadas se conservan en la [especificación técnica de origen](../../features/1-initial-scaffolding/technical/technical.md).

## Runtime y dependencias

- Usar Node.js 24 LTS, con soporte del proyecto para `>=24.15.0 <25`.
- Usar pnpm 11.25.0 fijado en `packageManager` y mantener `pnpm-lock.yaml` como lockfile reproducible.
- La base implementada fija NestJS 12.7.6, Nest CLI 12.1.0, TypeScript 6.0.3 y `@types/node` 24.19.2. Mantener las versiones exactas y revisar compatibilidad antes de actualizarlas.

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
- Las reglas del planeador viven en `src/planner/domain/`, sin Nest ni SQL, y `Schedule` es la única forma de cambiar un horario. `PlannerService` carga, pide el cambio y guarda; el SQL está en `ScheduleRepository` (D050 y D051 de la feature 11). Las mutaciones bloquean con `SELECT … FOR UPDATE` la fila del usuario o del horario y las violaciones responden 409 con un `code` estable.
- Las pruebas de catálogo, planeador, progreso, oferta y web usan PGlite con las migraciones reales y el fixture de demostración; `pnpm run test:db` comprueba la concurrencia contra PostgreSQL.
- La interfaz no inserta datos con `innerHTML`. Su arquitectura está en «Interfaz web y sistema de diseño»: D035 y D038 de la feature 11 sustituyen a D009 de la feature 5.
- Decisiones de origen: [5-academic-schedule-planner](../../features/5-academic-schedule-planner/technical/technical.md).

## Oferta oficial y administración

- El módulo `offer` depende solo de la interfaz `OfferExtractor` (`extract(files: {name, content: Buffer}[])`), inyectada con `OFFER_EXTRACTOR`. Todo adaptador devuelve el JSON `RawSubject[]` del parser de NEXO-UD, con campos en español; cada hora trae `sede`, `edificio` y `salon` por separado (D193 de la feature 16, que cambia D012). La fuente de verdad es `test/offer-contract.unit.test.mjs` sobre `test/fixtures/extractor-sample.json`.
- `normalizeOffer` es una función pura:
  - une las horas seguidas del mismo salón;
  - toma la sede solo de su columna o deja `null`, y una sede desconocida queda escrita al comienzo del salón (D194);
  - da códigos estables a los grupos sin número (`<carrera>-S<sha6>`), que salen de sus horas y no de sus salones (D195).
- `extractor_horarios.py` lee las palabras por su posición, según la fila de títulos de cada página. Si a un PDF le faltan los de sede, edificio, salón o docente, la carga queda fallida y la oferta no cambia (D193).
- `importOffer` corre en una sola transacción y es idempotente:
  - conserva los créditos ya registrados;
  - reemplaza las sesiones de los grupos cargados;
  - reconoce por sus días y horas los grupos sin código que ya estaban, y conserva su id: los horarios guardados y los reportes no se enteran (D195);
  - busca las materias también sin los ceros a la izquierda, y deja el código como viene en los horarios (D176);
  - retira grupos solo si se pide, dentro de las asignaturas y carreras cargadas, y nunca si `schedule_groups` los referencia;
  - activa el semestre con `SELECT … FOR UPDATE`, dejando uno solo activo.
- Las rutas `/api/v1/admin/*` exigen el rol `ADMINISTRADOR` leído de la base por el guard JWT. La carga simultánea responde 409 con `code: 'IMPORT_IN_PROGRESS'`.
- Los créditos sin registrar se guardan como 0, que no es un valor válido de créditos (1–30). Suman 0 al tope de 21.
- Decisiones **PROVISIONALES**, válidas solo para correr en local:
  - D018: extractor como subproceso Python con `PYTHON_BIN`. Lo reemplaza la feature 17 con una función Python aparte y `HttpExtractor`, un PDF de hasta 4,5 MB por solicitud y el mismo contrato.
  - D021: PDF de hasta 10 MB y 10 archivos por solicitud. Lo reemplaza la feature 17 con un PDF de hasta 4,5 MB por solicitud.
- El estado de las cargas está en `offer_imports`: un índice único parcial permite una sola en proceso y, sin señal de vida en 30 segundos, pasa a fallida. La importación y el cambio a `done` van en la misma transacción (D165, D166; reemplazan D019 y D020).
- D022 (identidad visual de Atlas) ya no rige: la feature 11 la reemplazó con el sistema de diseño propio (R056, R060).
- Decisiones de origen: [6-official-offer-import](../../features/6-official-offer-import/technical/technical.md) (D011–D023).

## Planes de estudio

- Un plan es una fila de `study_plans` con su número. La carrera completa es la fila sin número, y su id es el que guardan las cuentas y recibe la API en `studyPlanId`. `0008_study_plan_numbers.sql` quita `version` y agrega `number`, `is_current`, `incomplete_to` y `common_elective` (D169).
- `src/catalog/plan-members.ts` es la única regla que dice qué materias trae un plan o una carrera, con qué tipo y en qué semestre. La usan la búsqueda, los horarios, el catálogo y el progreso (D170).
- `GET /catalog/study-plans` es una lista plana: cada carrera sale una vez, seguida de sus planes, con `number`, `current`, `incompleteTo` y `campusIds`, que se calcula de la oferta cargada (D171).
- `data/study-plans/` guarda un CSV por plan y las listas de carreras, planes, avisos y electivos extrínsecos. Los escribe `pnpm run plans:build` desde las páginas guardadas del reporte oficial, solo con reglas: con las mismas páginas, el resultado es idéntico. Nadie los edita a mano, y las páginas no se suben (D173–D175).
- `carreras.csv` es la única lista de carreras. De ahí sale `migrations/seed/reference.sql`, y una prueba falla si dejan de coincidir (D178).
- La pantalla y `pnpm run db:import-plans` usan la misma carga: una sola transacción para uno o varios archivos, sin importar su orden. El archivo manda sobre el plan, así que lo que no trae sale de él. El comando acepta todas las sugerencias y no pregunta nada (D176, D177).
- `plan-csv.ts` lee y escribe el formato y `plan-changes.ts` calcula los cambios de uno o varios archivos; son funciones puras y la vista previa y la confirmación usan el mismo resultado (D161, D162). Cada caso trae sus opciones con una sugerida, y elegir otra vuelve a pedir la revisión (D176).
- No se guarda nada entre los dos pasos: al confirmar se vuelve a calcular y se compara con el `token` de la vista previa. Si algo cambió, 409 `PLAN_PREVIEW_CHANGED` (D163). `CREDITS_DECISION_REQUIRED` ya no existe.
- Toda escritura de asignaturas o planes toma `lockCatalog` antes de leer (D164).
- `plan_prerequisites` depende del plan y solo informa (D160, D167).
- Decisiones de origen: [14-study-plan-and-offer-import](../../features/14-study-plan-and-offer-import/technical/technical.md) (D160–D168) y [16-calendar-visible-days](../../features/16-calendar-visible-days/technical/technical.md) (D169–D171 y D173–D178).

## Búsqueda de la oferta

- `GET /api/v1/catalog/subjects` vive en `src/offer-search/` y responde `{ semester, totals, nextCursor, items }` (D055, D057).
- `campusId` y `studyPlanId` reciben uno o varios números separados por comas, hasta 100 sedes y 300 planes; un plan puede ser una carrera completa. Ninguna materia se repite ni se cuenta dos veces (D172 de la feature 16).
- Una sola consulta filtra, cuenta y pagina por posición; el cursor lleva una huella de los filtros y del semestre y no va firmado (D058, D059).
- La compatibilidad solo mira horas, con la regla de `TimeSlot.overlaps` repetida en SQL y comparada en pruebas; no mira créditos, cruces previos ni semestre cerrado (D060).
- `0003` deja `elective_type` en `NULL` cuando no se registró y añade `project_code` y `teacher_search`. Tras aplicarla hay que volver a importar la oferta, sin `--prune`, para separar Macarena B de A (D062, D063). `elective_type` admite también `PROPEDEUTICA` (D169), y la sede sale de su propia columna del PDF (D194).
- `scripts/measure-offer-search.mjs` mide el p95 por HTTP, por búsqueda y global (D065).
- En Neon (rama develop), medido el 23-dic-2026 desde el equipo local en solo lectura, el p95 global fue de 420 ms: cada consulta cuesta unos 76 ms de ida y vuelta y una búsqueda hace hasta cinco seguidas. R061 se cumple en PostgreSQL local (p95 35 ms). Hay que volver a medirlo con la API desplegada (feature 17). Reducir las consultas por búsqueda queda como mejora posible. Con varias sedes y planes solo se ha medido en local: 520 solicitudes, p95 de 16 ms.
- Decisiones de origen: [8-offer-search-pagination](../../features/8-offer-search-pagination/technical/technical.md) (D055–D066) y [16-calendar-visible-days](../../features/16-calendar-visible-days/technical/technical.md) (D172).

## Cuentas, sesión y correo

- `auth` usa `SqlExecutor` como el resto de la API; ya no hay entidades TypeORM (D068).
- El token de acceso dura 15 minutos y lleva el id de sesión, que se comprueba en cada solicitud: cerrar sesión o cambiar la contraseña surte efecto al instante. La cookie `nexo_refresh` rota en cada uso, con 10 segundos de margen, y sus rutas exigen `Content-Type: application/json` (D069–D072).
- Verificar y recuperar usan enlaces de un solo uso con el token tras `#`; en la base solo está su resumen (D073–D076).
- El guard niega por defecto toda ruta que no sea `GET` a una cuenta sin verificar (D081).
- Registro, reenvío y recuperación responden igual exista o no la cuenta, con un tiempo mínimo (D077, D078). Los límites se cuentan en `auth_attempts`, con correo e IP como HMAC (D079, D080).
- `Mailer` escribe en la consola en local y publica en SQS en producción, que no arranca sin su configuración (D083, D084).
- `SqlExecutor.query()` devuelve siempre solo las filas. PGlite no pasa por TypeORM, así que todo lo que escriba en la base se prueba también con `test:db` (D089).
- Decisiones de origen: [9-accounts-session-verification](../../features/9-accounts-session-verification/technical/technical.md) (D067–D089).

## Reportes

- `feedback` guarda en `reports` una copia de lo reportado (`target`), armada por el servidor: recargar la oferta recrea las sesiones y puede borrar grupos (D120, D121).
- El contexto es una lista cerrada y de la ruta solo queda el camino (D122).
- El límite de 10 cada 24 horas se cuenta sobre los propios reportes, con la fila del usuario bloqueada (D123). `RateLimited` es la base de todo 429 con `Retry-After`.
- Un cambio de estado lleva la `version` que se estaba viendo; si no es la vigente, 409 (D125). Un disparador impide editar `report_events` (D126).
- `openReport` se calcula una vez por página de resultados, fuera de la consulta que filtra (D127).
- `AdminGuard` vive en `auth` y lo usan `offer` y `feedback` (D128).
- La `0005` es de la feature 12; el ejecutor la aplica aunque llegue después de la `0006` a la `0009`.
- Decisiones de origen: [10-feedback-reports](../../features/10-feedback-reports/technical/technical.md) (D120–D128).

## Plataforma y despliegue

- La configuración se valida con Joi por perfil (`local`, `test`, `production`) antes de importar la aplicación; los errores nombran variables y nunca valores. Las pruebas fijan `NODE_ENV=test` con `test/support/env.mjs` y no leen `.env`.
- Toda la API vive bajo `/api/v1`; `/ping` queda en la raíz y Swagger en `/api`, salvo en `production`, donde no se registra (D184 de la feature 15). El servidor no entrega la interfaz: `/` y `/app/` responden 404 (D038 de la feature 11).
- `connectionOptions(url)` es la única fuente de opciones de PostgreSQL: TLS verificado si la URL trae `sslmode`, pool de 5 y sin estado de sesión, para funcionar tras el pooler.
- Las migraciones se aplican con `pnpm run db:migrate` (tabla `schema_migrations`, una transacción y un bloqueo por archivo, checksum). Una base creada a mano se marca solo a petición con `--mark-applied`. Los archivos aplicados no se editan. En Neon se usa la URL directa.
- El workflow `db-migrate.yml` lee la conexión solo de `secrets.DATABASE_URL` y no se dispara con pull requests.
- Los scripts `db:*` no leen `.env`: se usa `node --env-file=.env` o variables del entorno.
- `engines.node` es `>=24.15.0 <25`. El repositorio es público y no lleva licencia de código abierto (RNF-16).
- Pendiente para la feature 17: despliegue en Vercel y su Preview (R080), dominio de producción.
- `docker-compose.yml` levanta solo la base (`docker compose up -d db`) o la aplicación completa: `api` aplica migraciones y datos de referencia, y `web` entrega la interfaz compilada. Es solo para local, no la imagen de producción, y `JWT_SECRET` se genera en cada arranque (D054 de la feature 11, que amplía D031).
- Decisiones de origen: [7-platform-atlas-alignment](../../features/7-platform-atlas-alignment/technical/technical.md) (D024–D034).

## Seguridad, respaldo y demo

- `web/vercel.json` es la única copia de la CSP y de las cabeceras de la interfaz: la leen también las pruebas de navegador, la demo y `vite preview`. Fuera de Vercel se omite HSTS (D181 de la feature 15).
- La CSP no admite estilos ni scripts en línea. De Radix solo se usan las piezas que no insertan hojas de estilo, y una prueba rechaza las demás (D182 de la feature 15).
- La API envía sus cabeceras desde un middleware propio, también en los errores; HSTS solo en `production` (D183 de la feature 15).
- El semestre de ingreso lo escribe un disparador de la `0009` a partir del código; la API no lo calcula (D180 de la feature 15).
- `db:backup` y `db:restore` usan `pg_dump` y `psql`. El archivo lleva su propia comprobación y se restaura en una sola transacción sobre una base vacía. No incluye sesiones ni enlaces de correo (D185–D187 de la feature 15).
- La demo corre con el perfil `test` sobre PGlite, sin leer `.env` ni `DATABASE_URL` (D188 de la feature 15).
- `test:unit` corre en CI; `test:db` sigue solo en local (D190 de la feature 15).
- Decisiones de origen: [15-release-readiness](../../features/15-release-readiness/technical/technical.md) (D180–D192 de la feature 15).

## Planificador

- `schedule_groups` admite una materia sin grupo y guarda su puesto; `schedules.version` sube con cada cambio de contenido (`0005`, D220). `Schedule` aplica las reglas, con un máximo de 30 materias; los créditos cuentan solo las que tienen grupo (D221, D222).
- `PUT /schedules/:id/contents` reemplaza el horario en una sola operación y responde 409 `SCHEDULE_CHANGED` si cambió desde que se leyó. Lo usan deshacer, los bloques de varios días y el paso del horario de invitado (D223, D230). Duplicar es una ruta propia (D224).
- El estado de los créditos, los reportes abiertos y la carrera de cada grupo llegan en las respuestas (D225). Cuántos grupos sirven sale de `Schedule.optionsFor`, no de otra consulta (D226, D227). Los prerrequisitos se piden por materia (D228).
- El historial de deshacer vive en `sessionStorage`, 50 pasos por horario, y se vacía si otra ventana cambió el horario (D229).
- La dirección lleva el número del horario y la búsqueda; los filtros reemplazan la entrada del historial del navegador (D234). Comparar es una vista aparte y sus diferencias salen de `format/compare.ts` (D235).
- La ventana de una clase es popover desde 1024 px y hoja por debajo (D232). En pantallas angostas hay tres partes, semana compacta bajo 768 px y gestos con su botón equivalente (D241–D243).
- Se descargan al usarlos la portada, los diálogos, la impresión, la imagen, la comparación y la semana compacta; una prueba limita la carga inicial a 200 KB (D245).
- En WebKit, la barra de desplazamiento queda puesta tras un fundido y los diálogos detienen la rueda y el toque: al aparecer o desaparecer la barra, la página se cerraba.
- Decisiones de origen: [12-planner-experience](../../features/12-planner-experience/technical/technical.md) (D220–D247).

## Interfaz web y sistema de diseño

- `web/` es un paquete del mismo repositorio, con React y Vite, que se compila a archivos estáticos en `web/dist/`. Un solo `pnpm-lock.yaml` y versiones exactas (D035, D036).
- La interfaz pide siempre rutas relativas `/api/v1/...` en su mismo origen. En local, Vite reenvía `/api` a la API (D037).
- Capas de `web/src`: `api/` (única salida a la red), `state/`, `guest/`, `format/` (funciones puras), `ui/` (tokens y componentes base) y `views/`. Las pruebas comprueban qué carpeta puede importar a cuál y que `src/planner/domain/` no dependa de Nest ni de SQL (D039).
- La lógica de negocio va en el servidor. Por decisión del usuario, la interfaz conserva la que ya tenía: el horario del invitado, en `guest/`, y la aceptación de términos del registro (D049, D052).
- No hay cambios optimistas: el horario se reemplaza completo con la respuesta. El horario con sesión y el de invitado tienen la misma forma para las vistas (D040).
- Los componentes solo usan roles de color de `ui/tokens.css`. Cada color se define una vez, con sus dos valores en `light-dark()`, y lo decide `color-scheme`; `data-mode` fija el modo de una zona, como la hoja de impresión. Por eso `build.cssTarget` está fijo en `vite.config.mjs` (D185 de la feature 16). El tema se aplica antes de pintar con `web/public/theme.js`, un archivo propio (D042, D043).
- Los diálogos y las hojas usan `<dialog>` nativo, y no se usa `Select` de Radix: sus versiones insertan estilos que una CSP estricta bloquea (D044).
- La letra es Archivo, servida por Nexo. Su ancho solo baja dentro del calendario y de la imagen (D192 de la feature 16).
- `web/GUIA-VISUAL.md` describe colores, medidas, componentes, movimiento y redacción. Una prueba la compara con `tokens.css` y con los componentes de `web/src/ui/` (D192 de la feature 16).
- `visibleWeek` devuelve del primer al último día ocupado, o de lunes a viernes si no hay ninguno, para el calendario, la exportación y la impresión. Las flechas recorren los siete días, y al arrastrar se ven todos (D179; reemplaza la regla de días de D045).
- Desde 1024 px, la columna de materias y el calendario van lado a lado, cada uno con su desplazamiento; por debajo de 1024 px hay tres partes: Buscar, Horario y Mis materias (D180, D199 de la feature 16; D241 de la 12).
- La semana siempre se ve completa en el computador: `views/schedule/measure.ts` mide las palabras con un canvas y `format/fit.ts` reparte el alto entre las horas y escoge la letra más grande que cabe, de 13 a 9 px. Si no cabe ni con 9, se desplaza solo el calendario. La vista previa cabe en sus horas y no las cambia de alto (D196, D197).
- Las clases seguidas de un grupo se dibujan en un solo cuadro, con el salón de cada hora si cambia. El salón nunca se omite (D198).
- `SubjectCard` es la única ficha de materia y `format/groupCard.ts` arma la tarjeta de cada grupo (D181 de la feature 16). La búsqueda y sus filtros son una sola pieza, y `ui/MultiSelect.tsx` es la lista de varias opciones (D182 de la feature 16).
- El movimiento usa `Element.animate` desde `ui/motion.ts`: anima solo `transform`, `opacity` y recortes, se interrumpe con la acción siguiente y no se crea si se pide movimiento reducido. Entre vistas y horarios hay un fundido con View Transitions (`ui/crossfade.ts`), sin librerías (D183 de la feature 16; D244 de la 12).
- Un color en prueba vive en el estado del planificador y no se envía al servidor hasta confirmarlo (D184 de la feature 16).
- `PrintSheet` es lo único que se imprime. Se monta al imprimir y se retira al terminar. La imagen y el PDF salen en el modo de la interfaz, e imprimir deja elegir (D186 de la feature 16; amplía D046).
- `state/guest-import.ts` guarda el horario de invitado al entrar a una cuenta con el correo confirmado, y borra la copia del navegador solo al terminar. Si algo falla, borra lo que alcanzó a crear (D187 de la feature 16). Una sesión vencida lleva a «Ingresar» y vuelve al mismo horario (D188 de la feature 16).
- Los bloques personales con el mismo nombre y color son una actividad (`format/activity.ts`). Los cruces los decide `POST /planner/validate` (D190 de la feature 16).
- Cambiar de grupo: `PUT /schedules/:id/subjects/:subjectId/group`. Estados de los grupos: `GET /schedules/:id/subjects/:subjectId/groups` y, para el invitado, `POST /planner/options`. La vista previa no hace solicitudes (D053).
- Pruebas: `node:test` para `format/` y `guest/`; Playwright contra la interfaz compilada, la API real sobre PGlite y una CSP estricta. El flujo principal corre en Chromium, Firefox y WebKit (D048).
- Pendiente para la feature 17: ajustes de tipografía, logotipo y tonos, y comprobar en un Safari real antes de la 1.0.
- `useAccount()` abre el ingreso, el registro y el formulario de reporte desde cualquier vista; `report({ subject, group, session })` lo abre ya lleno (D140, D141).
- `usePages` atiende las listas por páginas con cursor (D143). Los filtros de la bandeja son estado de la vista, no de la dirección (D144).
- Decisiones de origen: [11-web-app-and-design-system](../../features/11-web-app-and-design-system/technical/technical.md) (D035–D054), [13-account-and-feedback-ui](../../features/13-account-and-feedback-ui/technical/technical.md) (D140–D147) y [16-calendar-visible-days](../../features/16-calendar-visible-days/technical/technical.md) (D179–D199).
