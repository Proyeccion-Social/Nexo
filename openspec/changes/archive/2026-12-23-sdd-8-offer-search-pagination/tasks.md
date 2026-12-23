# Tasks

Proyección de `sdd/wip/8-offer-search-pagination/tasks/tasks.json`; el JSON es la fuente de verdad.

## 1. T001 — Migración 0003 y tipo sin registrar (D062)

- [x] 1.1 T001: Crear migrations/0003_offer_search.sql. test/support/database.mjs lee la carpeta migrations/. Actualizar las listas de migraciones en test/migrations.unit.test.mjs y test/postgres.integration.test.mjs. Requisitos: R014. Verificación: Prueba: con filas NINGUNA con y sin semestre antes de 0003, solo las que no tienen semestre pasan a null. Prueba: una materia cargada desde los PDF tiene electiveType null. test:unit y test:e2e pasan con las tres migraciones.

## 2. T002 — Macarena A y B, y nueva importación sin perder grupos (D063)

- [x] 2.1 T002: campusFor distingue MACARENA - A y MACARENA - B; sin letra queda sin sede. Prueba con PGlite que parte del estado actual (sesiones de B guardadas en A) y vuelve a importar. Requisitos: R034. Verificación: Prueba: tras importar otra vez, los id de todos los grupos son iguales, con y sin número en el PDF. Prueba: el horario guardado conserva sus grupos y colores. Prueba: las sesiones de B quedan en Macarena B, las de A no cambian y removedGroups es 0.

## 3. T003 — Verificación del token reutilizable (D061)

- [x] 3.1 T003: Extraer la verificación de JwtAuthGuard a AccessTokenService, exportado por AuthModule. El guard lo usa sin cambiar su comportamiento. Requisitos: R030. Verificación: Las pruebas de acceso existentes pasan sin modificarlas (401, 403, 200 y 503 sin JWT_SECRET).

## 4. T004 — Reglas puras, parámetros y cursor (D056, D058, D059)

- [x] 4.1 T004: Crear offer-search-rules.ts, search-cursor.ts y el DTO de la búsqueda, con pruebas unitarias. Requisitos: R029, R030, R031. Verificación: Unitarias: unión de franjas, incluidas mañana y noche separadas; grupo con código completo y con número; bloques; señal de sede. Unitarias: el cursor se codifica y se lee; se rechaza si está mal formado, es demasiado largo o viene de otros filtros u otro semestre. Unitarias: las listas con valores inválidos, repetidos o vacíos se rechazan.

## 5. T005 — Consulta de búsqueda (D057, D058, D060)

- [x] 5.1 T005: Crear offer-search.repository.ts: filtros, totales y página en una consulta, y el detalle de los grupos en otra. Todos los valores van como parámetros. Requisitos: R029, R030, R033, R034. Verificación: Prueba: los totales y los grupos coinciden con el mismo filtro calculado en JavaScript sobre los datos de prueba. Prueba: la regla de cruce en SQL y TimeSlot.overlaps dan el mismo resultado para todos los grupos de prueba.

## 6. T006 — Endpoint, horario guardado y cliente web (D055, D057, D060, D061, D064)

- [x] 6.1 T006: Crear el módulo offer-search con controlador y servicio, y PlannerService.occupation, que reutiliza ScheduleRepository.read y el armado del invitado. PlannerModule exporta PlannerService. Retirar searchOffer de src/catalog. Adaptar searchSubjects en web/src/api/client.ts, el comentario de ElectiveType en types.ts y las pruebas que leían la lista, incluidas las de web/. Requisitos: R029, R030, R031, R033, R034. Verificación: GET /api/v1/catalog/subjects responde con semester, totals, nextCursor e items, y OpenAPI documenta los parámetros. git diff de web/src muestra cambios solo en searchSubjects y en el comentario de ElectiveType. test:e2e y web:test pasan; web:build compila.

## 7. T007 — Pruebas e2e de filtros, páginas y orden

- [x] 7.1 T007: Una prueba por filtro y las combinaciones del funcional. Los nombres de las pruebas citan el R-ID y el caso de uso. Requisitos: R014, R029, R030, R031, R033, R034. Verificación: Una prueba por cada escenario de R029, R031, R033, R034 y R014, y por cada filtro de R030. Dos grupos que cumplen por separado, pero no juntos, no devuelven la materia. Un grupo sin sesiones no cumple los filtros de días ni de franja.

## 8. T008 — Pruebas e2e de compatibilidad y privacidad

- [x] 8.1 T008: Compatibilidad como invitado y con un horario guardado, sus rechazos y su comparación con las rutas de grupos. Requisitos: R030, R031. Verificación: Invitado con grupos y bloques, horario propio y cambio de grupo de una materia ya puesta. Horario ajeno e inexistente: 404 con el mismo cuerpo. Sin token o con uno inválido: 401. De otro semestre: 400. scheduleId con groupIds o blocks: 400. La respuesta no incluye nombre, bloques ni choques del horario, y lleva Cache-Control private, no-store. Con un horario válido, los grupos que devuelve la búsqueda son los CHOSEN y AVAILABLE de POST /planner/options y de GET /schedules/:id/subjects/:subjectId/groups, para todas las materias de prueba. Las diferencias de D060 (tope de créditos, cruce previo y semestre cerrado) tienen cada una su prueba.

## 9. T009 — Script de medición (D065)

- [x] 9.1 T009: Crear scripts/measure-offer-search.mjs. Requisitos: R061. Verificación: Informa base y versión, tamaño de la oferta, número de solicitudes, p50, p95 y la búsqueda más lenta, sin imprimir la conexión. Termina con error si el p95 pasa de 300 ms.

## 10. T010 — Oferta completa en local: importar otra vez y medir R061

- [x] 10.1 T010: En nexo_oferta (PostgreSQL 18 local): aplicar 0003, volver a importar los 8 PDF sin --prune y medir por HTTP. Requisitos: R034, R061. Verificación: Los 6043 id de grupo y un horario de prueba son iguales antes y después; 374 sesiones quedan en Macarena B. El recorrido con cursor devuelve las 2325 materias una sola vez y las 77 del plan 020. p95 de 300 ms o menos, con el informe del script como evidencia.

## 11. T011 — Pruebas en navegador de web/ (D064)

- [x] 11.1 T011: Adaptar test/browser/support.mjs y planner.spec.mjs a la nueva respuesta y correr web:test:browser. Instalar los navegadores de Playwright si faltan. Requisitos: R029. Verificación: web:test y web:test:browser pasan en los proyectos que corre CI. En /planificador, buscar, filtrar por plan y sede, abrir una materia y agregar un grupo funciona sin errores de consola y con el mismo aspecto.

## 12. T012 — Documentación

- [x] 12.1 T012: README: parámetros de la búsqueda, medición y necesidad de volver a importar la oferta. Incluir documentacion/nexo-1.0.md tal como lo entregó el usuario. Requisitos: R030, R034, R061. Verificación: El README explica los tres puntos con ejemplos que funcionan. documentacion/nexo-1.0.md es idéntico al archivo entregado (SHA-256).

## 13. T013 — Verificación local completa

- [x] 13.1 T013: Correr todas las pruebas en local y revisar que no entren secretos. Requisitos: R014, R029, R030, R031, R033, R034, R061. Verificación: test:unit, test:e2e, web:test, web:test:browser y sdd-policy pasan; test:db pasa en nexo_integration_test local. openspec validate --strict pasa y no hay .env ni secretos entre los archivos nuevos.

## 14. T014 — Neon: migrar, importar y medir (D066)

- [x] 14.1 T014: Seguir D066: aplicar 0003, guardar id y horarios, importar sin --prune, comparar y medir en solo lectura. Sin imprimir valores de .env y sin correr pruebas automáticas contra Neon. Ante un fallo o una diferencia, detenerse y avisar al usuario. Requisitos: R034, R061. Verificación: 0003 aplicada; una segunda ejecución no cambia nada. Los id de grupo y los horarios son iguales antes y después; sesiones de Macarena B contadas. Medición informada aparte. Su resultado no bloquea R061.

## Workflow follow-up

- Ejecutar sdd_kit.archive 8-offer-search-pagination tras la verificación completa.
- Abrir la PR feature/8-offer-search-pagination → develop con la plantilla feature_template.md.
