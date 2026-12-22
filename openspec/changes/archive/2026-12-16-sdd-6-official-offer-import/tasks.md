# Tasks

Proyección de `sdd/wip/6-official-offer-import/tasks/tasks.json`; el JSON es la fuente de verdad.

## 1. T001 — OfferExtractor como interfaz que recibe el contenido de los PDF (D012, D018)

- [x] 1.1 T001: Convertir OfferExtractor en interfaz extract(files: {name, content: Buffer}[]): Promise<RawSubject[]>. Implementarla con la clase PythonProcessExtractor, que crea y borra sus propios archivos temporales con nombres elegidos por el servidor. ImportJobs pasa los buffers sin escribir en disco. scripts/import-offer.mjs lee los PDF y usa la misma clase. normalizeOffer e importOffer no cambian. Sin cambios de estilos. Requisitos: R066, R071. Verificación: pnpm run build compila sin errores. grep "writeFile\|mkdtemp" src/offer/offer.module.ts no encuentra nada: los temporales viven solo en el adaptador. git diff src/offer/offer-normalize.ts src/offer/offer-import.ts muestra 0 líneas cambiadas. node --test test/offer.e2e.test.mjs pasa con las 3 pruebas existentes.

## 2. T002 — Contrato del JSON del extractor fijado con un fixture (D012)

- [x] 2.1 T002: Guardar en test/fixtures/extractor-sample.json un extracto real y pequeño del JSON de extractor_horarios.py, de 2 o 3 asignaturas de un PDF de NEXO-UD, incluido un grupo IMPL sin número. Agregar una prueba unitaria que lo pase por normalizeOffer y fije los campos de los que depende el contrato. Requisitos: R067. Verificación: pnpm run test:unit pasa, con la nueva prueba "el JSON del extractor cumple el contrato de normalizeOffer". La prueba verifica códigos de grupo estables, horas seguidas unidas en una sesión y sede null cuando no se reconoce.

## 3. T003 — Carga simultánea: 409 con code IMPORT_IN_PROGRESS (D016, D020)

- [x] 3.1 T003: Reemplazar el ConflictException sin código de ImportJobs.start por un error 409 con el mismo formato que PlannerRuleException: {statusCode: 409, error: "Conflict", code: "IMPORT_IN_PROGRESS", message}. Anotar la respuesta 409 en Swagger. El control sigue en memoria (D020, provisional). Requisitos: R066. Verificación: pnpm run build compila sin errores. Lo cierra la prueba de T006: la segunda carga responde 409 con body.code === "IMPORT_IN_PROGRESS".

## 4. T004 — Prueba R068: el retiro nunca toca grupos que estén en un horario

- [x] 4.1 T004: En test/offer.e2e.test.mjs: cargar 2026-1 con dos grupos A y B de una asignatura; un estudiante guarda un horario con A; recargar con prune sin A ni B. Además, una recarga parcial sin prune no retira nada. Requisitos: R068. Verificación: node --test test/offer.e2e.test.mjs pasa la prueba "R068: el retiro conserva los grupos que están en un horario". Resultado esperado: B retirado (removedGroups = 1), A presente con sus sesiones y GET del horario 200 con A; la recarga sin prune da removedGroups = 0.

## 5. T005 — Prueba R067: una carga que falla a mitad no cambia nada

- [x] 5.1 T005: Primera parte: crear un SqlExecutor de prueba que delega en PGlite y lanza un error en la N-ésima consulta de la transacción, después de insertar asignaturas y grupos. Comparar los conteos de semestres, asignaturas, grupos y sesiones, los créditos registrados y el semestre activo antes y después de importOffer. Segunda parte: por HTTP, un OfferExtractor falso que falla deja la carga en failed con mensaje. Requisitos: R067. Verificación: node --test test/offer.e2e.test.mjs pasa "R067: un error a mitad de la transacción no cambia la oferta" y "R067: un extractor que falla deja la carga en failed". Resultado esperado: la instantánea antes y después es idéntica (deepEqual); GET offer/imports/:id da status "failed" con error no vacío.

## 6. T006 — Prueba R066: ciclo de la carga y 409 de carga simultánea

- [x] 6.1 T006: Con un OfferExtractor falso que espera una promesa controlada por la prueba: un POST válido responde 202 processing; un segundo POST mientras el primero espera responde 409 IMPORT_IN_PROGRESS; al liberar la promesa, la carga termina en done con el informe. Se conserva la prueba existente de archivo no PDF → 400. Requisitos: R065, R066. Verificación: node --test test/offer.e2e.test.mjs pasa "R066: una sola carga a la vez responde 409 IMPORT_IN_PROGRESS". Resultado esperado: 202 → 409 con code "IMPORT_IN_PROGRESS" → done con report.groups > 0; la prueba de acceso 401/403/200 sigue pasando.

## 7. T007 — Prueba R072: las materias con 0 créditos no cuentan para el tope de 21

- [x] 7.1 T007: Prueba unitaria en planner-rules: grupos que suman 21 créditos más un grupo de 0 créditos. Prueba e2e en planner: agregar ese grupo a un horario de 21 créditos y luego registrar 3 créditos por /admin/subjects/credits. Prueba unitaria de presentación: importar public/app/ui.js y comprobar creditsText(0). No se toca CSS. Requisitos: R072. Verificación: pnpm run test:unit pasa "R072: 0 créditos no cuentan para el tope": valid true, totalCredits 21, sin CREDIT_LIMIT_EXCEEDED. pnpm run test:e2e pasa "R072: agregar una materia sin créditos a 21 créditos": POST responde 201 y, tras registrar 3 créditos, el total leído es 24. creditsText(0) devuelve "créditos sin registrar".

## 8. T008 — Pruebas de R069, R070, R071 y R073

- [x] 8.1 T008: R069: activar otro semestre deja exactamente uno activo, y modificar un horario del anterior responde SEMESTER_CLOSED. R070: 0 o 31 créditos responden 400 sin cambios; un código inexistente aparece en notFound (se amplía la prueba actual). R071: node scripts/import-offer.mjs sin DATABASE_URL ni argumentos sale con código distinto de 0 y muestra el uso. R073: aplicar migraciones más migrations/seed/reference.sql sobre PGlite vacío deja sedes y planes y 0 semestres, asignaturas y grupos. Requisitos: R069, R070, R071, R073. Verificación: node --test test/offer.e2e.test.mjs pasa las pruebas R069, R070, R071 y R073. Resultado esperado: count(active) = 1 y 409 SEMESTER_CLOSED; 400 sin cambios en credits; exit code ≠ 0 con "Uso"; conteos 0 de semestres, asignaturas y grupos y > 0 de sedes y planes.

## 9. T009 — Carga real con el adaptador local (evidencia manual)

- [x] 9.1 T009: Repetir la carga de los 8 PDF de 2026-1 con pnpm run db:import-offer 2026-1 --activate <carpeta> contra la base local de pruebas (PostgreSQL temporal en 127.0.0.1:55432, base nexo_oferta) para comprobar PythonProcessExtractor tras T001. Si la base no está disponible, levantarla o dejar la tarea bloqueada con el motivo. Requisitos: R066, R067, R071. Verificación: El comando termina con código 0 e imprime un informe con 54 planes, 2325 asignaturas, 6043 grupos y 11944 sesiones (los mismos conteos que antes de T001). Repetirlo deja los mismos conteos.

## 10. T010 — Verificación final

- [x] 10.1 T010: Volver a correr las suites y reportar los resultados exactos, incluido el estado de la prueba intermitente del PORT inválido (problema conocido). Comprobar git diff --stat sobre public/app/styles.css e index.html frente al estado aprobado: no debe haber cambios visuales (D022). Requisitos: R065, R066, R067, R068, R069, R070, R071, R072, R073. Verificación: pnpm run test:e2e: todas pasan (antes 43/43, más las nuevas). pnpm run test:unit: todas pasan (antes 14/14, más las nuevas). node --test scripts/ci/sdd-policy.test.cjs: 15/15. pnpm run test:db: pasa si DATABASE_URL está definida; si no, se reporta como no ejecutada, sin contarla como pass. Los hashes de public/app/styles.css e index.html no cambian respecto a la aprobación del técnico.

## Workflow follow-up

- Ejecutar sdd_kit.archive 6-official-offer-import tras la verificación completa.
- Abrir la PR feature/6-official-offer-import → develop con la plantilla feature_template.md.
