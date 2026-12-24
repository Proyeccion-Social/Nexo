# Tasks

Proyección de `sdd/wip/14-study-plan-and-offer-import/tasks/tasks.json`; el JSON es la fuente de verdad.

## 1. T001 — Migración 0007

- [x] 1.1 T001: `plan_prerequisites` y `offer_imports` (D160). Requisitos: R041, R133. Verificación: Se aplica en PGlite y en PostgreSQL local sobre una base con datos.

## 2. T002 — Lectura del CSV

- [x] 2.1 T002: `plan-csv.ts` (D161). Requisitos: R135. Verificación: Pruebas unitarias de BOM, separadores, comillas, codificación, límites, repetidos y números de línea.

## 3. T003 — Cálculo de los cambios

- [x] 3.1 T003: `plan-changes.ts` (D162). Requisitos: R041, R130, R131, R132. Verificación: Pruebas unitarias de altas, cambios, campos vacíos, contradicciones, avisos y ciclos.

## 4. T004 — Rutas del plan

- [x] 4.1 T004: Vista previa y confirmación con token, decisiones y bloqueo (D163, D164). Requisitos: R041, R130, R131, R132. Verificación: Pruebas HTTP de cada código de error, repetición y falla a mitad. Con el CSV ficticio se comprueban el tope de 21 créditos, el filtro por tipo y el orden por semestre.

## 5. T005 — Cargas de oferta en PostgreSQL

- [x] 5.1 T005: `import-jobs.ts`, señal de vida y última carga (D165, D166). Requisitos: R133. Verificación: Pasan sin cambios las pruebas de R066 y R067. Una carga abandonada queda como fallida y se puede repetir.

## 6. T006 — Prerrequisitos en el catálogo

- [x] 6.1 T006: Campo `prerequisites` en la consulta del plan (D167). Requisitos: R134. Verificación: Pruebas HTTP con y sin prerrequisitos.

## 7. T007 — PostgreSQL real

- [x] 7.1 T007: Carga, confirmaciones simultáneas, una sola carga entre dos procesos y reinicio a mitad. Requisitos: R130, R133. Verificación: Pasa `test:db`.

## 8. T008 — Interfaz

- [x] 8.1 T008: `/admin/planes` y recuperación de la carga en curso (D166, D168). Requisitos: R041, R130, R131, R132, R133. Verificación: Pruebas de navegador del recorrido, con teclado, sin errores de axe y sin desplazamiento horizontal de 360 a 1920 px.

## 9. T009 — Documentación y recorrido real

- [x] 9.1 T009: README, `nexo-1.0.md` y recorrido en PostgreSQL local. Requisitos: soporte técnico. Verificación: La función Python aparte queda anotada en la feature 15. Capturas revisadas en computador y 360 px, claro y oscuro.
