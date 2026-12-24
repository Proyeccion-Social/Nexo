# Tasks

Proyección de `sdd/wip/13-account-and-feedback-ui/tasks/tasks.json`; el JSON es la fuente de verdad.

## 1. T001 — Cliente, textos y listas

- [x] 1.1 T001: Rutas nuevas en `api/client.ts` y sus tipos, `format/reports.ts`, `usePages`, `refreshUser` y `deleteAccount` (D142, D143, D145). Requisitos: R120, R121, R122, R123, R124. Verificación: Pruebas unitarias de las rutas, los mensajes y la ruta enviada.

## 2. T002 — Formulario de reporte

- [x] 2.1 T002: `ReportDialog`, `report()` en `useAccount`, y accesos en el menú y el pie (D140, D141). Requisitos: R122. Verificación: Pasan las pruebas de navegador de R122, incluido el formulario ya lleno.

## 3. T003 — Mi cuenta

- [x] 3.1 T003: Vista `/cuenta` y diálogo para eliminarla (D145). Requisitos: R120, R121. Verificación: Pasan las pruebas de navegador de R120 y R121.

## 4. T004 — Mis reportes

- [x] 4.1 T004: Vista `/mis-reportes` con páginas y estado vacío (D143). Requisitos: R123. Verificación: Pasan las pruebas de navegador de R123.

## 5. T005 — Bandeja de administración

- [x] 5.1 T005: Vista `/admin/reportes` con filtros, detalle y cambio de estado (D144). Requisitos: R124. Verificación: Pasan las pruebas de navegador de R124, incluido el cambio simultáneo.

## 6. T006 — Teclado, anchos y accesibilidad

- [x] 6.1 T006: Vistas y diálogos nuevos en el barrido de anchos, axe y el recorrido con teclado. Requisitos: R120, R121, R122, R123, R124. Verificación: Sin errores de axe ni desplazamiento horizontal de 360 a 1920 px. El recorrido se completa solo con teclado.

## 7. T007 — Documentación y recorrido real

- [x] 7.1 T007: README con el uso desde la feature 12, `nexo-1.0.md` y recorrido en PostgreSQL local. Requisitos: soporte técnico. Verificación: El README explica cómo abrir el formulario ya lleno. Capturas revisadas en computador y 360 px, claro y oscuro.
