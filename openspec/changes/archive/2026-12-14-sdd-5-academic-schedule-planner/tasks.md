# Tasks

Proyección de `sdd/wip/5-academic-schedule-planner/tasks/tasks.json`; el JSON es la fuente de verdad.

## 1. T001 — Módulo de base de datos compartido y SqlExecutor

- [x] 1.1 T001: Extraer el DataSource de AuthModule a un DatabaseModule global, con cierre ordenado, y definir SqlExecutor (query y transaction) con implementación TypeORM y otra no disponible (503). Requisitos: soporte técnico. Verificación: AuthModule usa el DataSource exportado por DatabaseModule sin cambiar su contrato HTTP. SqlExecutor ejecuta cada transacción en un QueryRunner propio y hace rollback ante error. pnpm run test:e2e y pnpm run test:unit siguen pasando.

## 2. T002 — PGlite para pruebas con SQL real

- [x] 2.1 T002: Agregar @electric-sql/pglite 0.6.3 como dependencia de desarrollo y un helper de pruebas que cree una base en memoria, aplique migraciones y seed y exponga un SqlExecutor. Requisitos: soporte técnico. Verificación: pnpm install --frozen-lockfile --strict-peer-dependencies termina sin errores con el lockfile actualizado. El helper ejecuta transacciones con rollback ante error.

## 3. T003 — Migración 0002, seed de demostración y documentación de preparación

- [x] 3.1 T003: Crear migrations/0002_academic_planner.sql según D002, migrations/seed/demo_catalog.sql idempotente según D008, el script pnpm run db:seed y la sección de README para aplicar migración y seed. Requisitos: R011, R014, R015, R022, R023. Verificación: 0001, 0002 y el seed se aplican sobre PGlite; el seed se puede ejecutar dos veces sin duplicar filas. Las restricciones rechazan dos semestres activos, códigos de plan repetidos en la misma versión, horas inválidas y colores inválidos. Borrar un usuario elimina sus horarios, plan y aprobadas. README documenta migración, seed y su carácter ilustrativo.

## 4. T004 — Reglas puras del planeador

- [x] 4.1 T004: Implementar src/planner/planner-rules.ts con límites, detección de cruces por día con intervalos semiabiertos y evaluate() con sus códigos de violación; cubrir con pruebas unitarias. Requisitos: R017, R018, R019, R024, R025. Verificación: Pruebas unitarias cubren cruces, contigüidad, otro día, 21 y 22 créditos, asignatura repetida, semestre distinto y ausencia de reglas de prerrequisitos. pnpm run test:unit pasa.

## 5. T005 — Catálogo académico público

- [x] 5.1 T005: CatalogModule con repositorio SQL y controlador público para semestres, sedes, planes, asignaturas de un plan y búsqueda de oferta con filtros, límite y tipo de electiva. Requisitos: R011, R012, R013, R014, R015. Verificación: Pruebas e2e sobre PGlite validan los escenarios de R011–R015, incluida la búsqueda sin tildes y los filtros por sede y plan. Los parámetros inválidos responden 400 y las rutas no exigen token.

## 6. T006 — Horarios persistentes con reglas

- [x] 6.1 T006: PlannerModule con repositorio SQL transaccional y bloqueos (D004), y endpoints de horarios, grupos y bloques manuales con límites, cruces, créditos, asignatura única, colores, notas, histórico de solo lectura y propiedad. Requisitos: R016, R017, R018, R019, R020, R021, R022, R023, R025. Verificación: Pruebas e2e sobre PGlite validan los escenarios de R016–R023 y R025 con los códigos 409 definidos. Un horario ajeno responde 404 y sin token 401. Las violaciones de unicidad concurrentes se traducen a 409.

## 7. T007 — Validación pública para visitantes

- [x] 7.1 T007: POST /planner/validate público que evalúa grupos y bloques manuales con las mismas reglas y devuelve créditos, conflictos y todas las violaciones sin persistir. Requisitos: R024. Verificación: Prueba e2e del escenario de R024 sin token y comprobación de que no se crean filas. Grupos inexistentes responden 400.

## 8. T008 — Progreso académico

- [x] 8.1 T008: Endpoints /me/study-plan, /me/approved-subjects y /me/progress con total calculado como suma de créditos del plan. Requisitos: R026. Verificación: Prueba e2e de ambos escenarios de R026, incluido el 400 para asignaturas fuera del plan. Cambiar de plan descarta aprobadas que no pertenezcan al nuevo plan.

## 9. T009 — Interfaz web navegable

- [x] 9.1 T009: Servir public/app en /app/ y construir las vistas de planeador semanal, histórico, progreso, guía SGA, sesión, modo invitado, modo oscuro y avisos; documentar uso y rutas en README. Requisitos: R027. Verificación: Prueba e2e: GET /app/ devuelve HTML y GET / sigue respondiendo 404. Recorrido en navegador: registro, login, crear horario, buscar, filtrar, agregar grupo, ver choque y límite de créditos, bloque manual arrastrado, color, notas, histórico, progreso, modo oscuro y modo invitado. README describe la interfaz y las rutas nuevas.

## 10. T010 — Exportación e impresión

- [x] 10.1 T010: Exportar PNG dibujando la grilla en canvas y PDF/impresión mediante window.print con @page letter landscape y estilos de impresión. Requisitos: R028. Verificación: En navegador, la exportación descarga un PNG con la grilla y sus entradas. La hoja de estilos de impresión declara letter landscape y oculta todo salvo el horario.

## 11. T011 — Integración contra PostgreSQL real

- [x] 11.1 T011: Ampliar test/postgres.integration.test.mjs para aplicar el planeador sobre PostgreSQL real con peticiones paralelas que no superen 5 horarios ni 21 créditos, y ejecutarlo en un clúster temporal. Requisitos: R016, R018, R023. Verificación: pnpm run test:db pasa contra nexo_integration_test con 0001, 0002 y seed aplicados. Peticiones paralelas dejan exactamente 5 horarios y como máximo 21 créditos.

## Workflow follow-up

- Ejecutar sdd_kit.archive 5-academic-schedule-planner tras la verificación completa.
- Abrir la PR feature/5-academic-schedule-planner → develop con la plantilla feature_template.md.
