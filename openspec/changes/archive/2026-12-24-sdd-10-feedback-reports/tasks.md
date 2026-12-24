# Tasks

Proyección de `sdd/wip/10-feedback-reports/tasks/tasks.json`; el JSON es la fuente de verdad.

## 1. T001 — Migración 0006

- [x] 1.1 T001: Crear `0006_reports.sql` con las dos tablas, índices y el disparador del historial (D120, D126). Requisitos: R049, R053, R111. Verificación: Se aplica sobre 0001–0004 y en una base vacía. Una 0005 que llega después de la 0006 se aplica. El historial rechaza ediciones.

## 2. T002 — Enviar un reporte

- [x] 2.1 T002: Módulo `feedback` con `POST /reports`: validación, copia de lo reportado, contexto y límite (D121–D123). Requisitos: R049, R050, R051. Verificación: Pasan las pruebas e2e de R049, R050 y R051.

## 3. T003 — Mis reportes

- [x] 3.1 T003: `GET /me/reports` y `GET /me/reports/:id` (D124). Requisitos: R052. Verificación: Un reporte ajeno responde igual que uno inexistente. La vista no revela al administrador.

## 4. T004 — Bandeja de administración

- [x] 4.1 T004: Listado con filtros, detalle con historial y cambio de estado; `AdminGuard` pasa a `auth` (D124, D125, D128). Requisitos: R053, R110. Verificación: Pasan las pruebas e2e de R053 y R110. Un estudiante recibe 403.

## 5. T005 — Marca en la búsqueda

- [x] 5.1 T005: `openReport` en cada grupo de `GET /catalog/subjects` (D127). Requisitos: R054. Verificación: Aparece y desaparece según el estado y el tipo.

## 6. T006 — Pruebas en PostgreSQL real

- [x] 6.1 T006: Concurrencia, borrado de cuentas, disparador y recarga de la oferta contra PostgreSQL 18. Requisitos: R049, R051, R110, R111. Verificación: `test:db` pasa. 20 envíos simultáneos dejan exactamente 10.

## 7. T007 — Medición de R061

- [x] 7.1 T007: Medir la búsqueda con la oferta 2026-1 completa y miles de reportes. Requisitos: R054. Verificación: p95 ≤ 300 ms y sin empeorar frente a la medición previa.

## 8. T008 — Documentación y recorrido

- [x] 8.1 T008: README, `nexo-1.0.md` y recorrido de la API en PostgreSQL local. Requisitos: soporte técnico. Verificación: El README describe las rutas y los códigos. El recorrido completo responde lo esperado.
