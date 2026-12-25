# Tasks

Proyección de `sdd/wip/15-release-readiness/tasks/tasks.json`; el JSON es la fuente de verdad.

## 1. T001 — Semestre de ingreso

- [x] 1.1 T001: Migración `0008` y registro sin cálculo propio (D180). Requisitos: R140. Verificación: Pruebas de la migración con cuentas en `2024-2` y `2024-1`, del registro y de una inserción de la API anterior.

## 2. T002 — Cabeceras y Swagger de la API

- [x] 2.1 T002: Middleware de cabeceras y documentación solo fuera de producción (D183, D184). Requisitos: R141, R144. Verificación: Pruebas HTTP por perfil: cabeceras en respuestas, errores y `/ping`; HSTS y 404 de la documentación en producción; hashes al día.

## 3. T003 — Cabeceras de la interfaz

- [x] 3.1 T003: `web/vercel.json` como única copia, servidor de archivos compartido y `vite preview` (D181). Requisitos: R141. Verificación: Las pruebas de navegador, la demo y `vite preview` envían la política de ese archivo y no HSTS.

## 4. T004 — Piezas de Radix

- [x] 4.1 T004: Prueba que limita las piezas y los modos admitidos (D182). Requisitos: R141. Verificación: La prueba falla con un menú modal, un `Select` y un `Dialog`, y pasa con el código actual.

## 5. T005 — Respaldo y restauración

- [x] 5.1 T005: `db:backup` y `db:restore` (D185 a D187). Requisitos: R063. Verificación: Ida y vuelta en PostgreSQL local, uso de la API sobre la base restaurada, base con datos, archivo dañado, cortado y alterado.

## 6. T006 — Demo local

- [x] 6.1 T006: `pnpm run demo` (D188) y R073. Requisitos: R143, R073. Verificación: Pruebas de datos, reinicio, puerto ocupado y base señuelo; recorrido real en el navegador.

## 7. T007 — Flujos críticos en el navegador

- [x] 7.1 T007: `critical.spec.mjs` y `security.spec.mjs` en los tres motores (D189). Requisitos: R064, R141. Verificación: Pasan en Chromium, Firefox y WebKit; tiempo de la suite medido.

## 8. T008 — Guías

- [x] 8.1 T008: Despliegue, respaldo y demo; prueba de las variables (D191). Requisitos: R142, R063, R143. Verificación: La prueba de variables falla si falta una; la guía no tiene valores reales.

## 9. T009 — Seguimiento y plan

- [x] 9.1 T009: `seguimiento.md`, README, `CLAUDE.md`, `nexo-1.0.md` y specs globales (D191, D192). Requisitos: R145. Verificación: Cada fila coincide con `sdd/features/` y los merges; búsqueda de datos sensibles sin hallazgos.

## 10. T010 — Pruebas unitarias en CI

- [x] 10.1 T010: Paso `pnpm run test:unit` en `ci.yml` (D190). Requisitos: R140, R063. Verificación: El diff de `.github/` tiene solo ese paso y el comando pasa.

## 11. T011 — Verificación completa

- [x] 11.1 T011: Todas las suites, recorrido manual y revisión de secretos. Requisitos: R063, R064, R073, R140, R141, R142, R143, R144, R145. Verificación: Todas las suites pasan y no hay cambios en las rutas prohibidas.
