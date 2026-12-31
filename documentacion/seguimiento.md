# Nexo: seguimiento del proyecto

Última actualización: 28 de diciembre de 2026. Rama de referencia: `develop`.

Este archivo es el punto de entrada para quien herede el proyecto. El detalle de requerimientos y arquitectura está en [`nexo-1.0.md`](nexo-1.0.md), y la instalación en el [`README.md`](../README.md).

## Estado actual

- Nexo es un planificador de horarios para estudiantes de la Universidad Distrital. No es un sistema oficial.
- Funciona en local. **No está desplegado.**
- `develop` tiene lo último. `main` conserva la versión anterior.
- De las 12 features planeadas para la 1.0 (6 a 17) hay 11 terminadas. Falta la 17. La 18, que se agregó después, está terminada en su rama y espera revisión.

## Features

| # | Feature | Qué entrega | Estado |
| --- | --- | --- | --- |
| 5 | `academic-schedule-planner` | Planificador sobre NestJS y PostgreSQL | En `develop` |
| 6 | `official-offer-import` | Carga de la oferta desde los PDF de horarios | En `develop` |
| 7 | `platform-atlas-alignment` | Arquitectura alineada con Atlas | En `develop` |
| 8 | `offer-search-pagination` | Búsqueda paginada con filtros combinables | En `develop` |
| 9 | `accounts-session-verification` | Sesión persistente, verificación y recuperación de cuentas | En `develop` |
| 10 | `feedback-reports` | Reportes con seguimiento, bandeja e historial | En `develop` |
| 11 | `web-app-and-design-system` | Aplicación web y sistema de diseño | En `develop` |
| 12 | `planner-experience` | Rediseño del flujo del planificador: materias sin grupo, filtros completos, deshacer y rehacer, horarios en pestañas, comparación y uso en celular | En `develop` |
| 13 | `account-and-feedback-ui` | Mi cuenta, mis reportes y bandeja de administración | En `develop` |
| 14 | `study-plan-and-offer-import` | Planes de estudio desde CSV y estado de las cargas | En `develop` |
| 15 | `release-readiness` | Cabeceras de seguridad, respaldo, flujos críticos, demo y guías, todo en local | En `develop` |
| 16 | `calendar-visible-days` | Calendario y búsqueda rediseñados, planes de estudio oficiales y horario de invitado que se conserva | En `develop` |
| 17 | `production-release` | Despliegue, lectura de PDF en producción, respaldo diario y revisión final | **Pendiente** |
| 18 | `planner-refinement` | Ajustes tras ver la demo de la 12: errores, tarjetas sin códigos, planificador como panel, colores en modo oscuro, y movimiento y fondo con límites | En su rama, sin PR |

El funcional, el técnico, las tareas y la verificación de cada feature archivada están en `sdd/features/`; su propuesta y sus cambios a las especificaciones, en `openspec/changes/archive/`.

## Qué falta para la 1.0

**Desarrollo**

- Revisar la feature 18, archivarla y abrir su PR, en ese orden. No trae migraciones ni variables nuevas.
- Aplicar a mano la migración `0005` en Neon, con respaldo (ver «Datos»).
- Feature 17: la función que lee los PDF en producción, las reglas de `web/vercel.json`, el respaldo diario, el despliegue y la revisión final de accesibilidad.

**Datos**

- Los planes de estudio oficiales ya están en [`data/study-plans`](../data/study-plans/README.md). Falta cargarlos en la base real (`pnpm run db:import-plans`) y actualizarlos cuando la universidad publique cambios.
- Las migraciones `0008` y `0009` ya están aplicadas en Neon (26-dic-2026). **Falta la `0005`**, de la feature 12: el workflow de migraciones **no la aplica**, porque el secreto `DATABASE_URL` no está configurado en el repositorio. Se aplica a mano, con la `DATABASE_URL` directa de Neon definida en la terminal: primero un respaldo (`pnpm run db:backup`, ver [`respaldo.md`](respaldo.md)) y después `pnpm run db:migrate`. Hasta entonces, la API de la feature 12 no funciona con la base de Neon. Para verla, `pnpm run demo`.

**Sin probar todavía**

- `docker compose` en una máquina con Docker.
- Restaurar un respaldo en Neon. El respaldo desde Neon se hizo el 26-dic-2026; restaurar solo se ha probado en PostgreSQL local.
- Envío real de correos (SQS y SES).
- Cookie segura sobre HTTPS.
- Safari real, un celular o una tableta de verdad, y lector de pantalla. En la 18 importa sobre todo para las barras de desplazamiento y las pestañas de horarios.
- La migración `0005` en Neon. En PostgreSQL local, con cuentas y horarios ficticios, conservó todo.
- Despliegue en Vercel, incluidas las cabeceras de seguridad de `web/vercel.json`.

**Depende de los organizadores**

- Acceso a la infraestructura: proyecto en Vercel, base en Neon, cola de correos y subdominio. Los pasos están en [`despliegue.md`](despliegue.md).
- Decidir dónde se guardan los respaldos.
- Decidir quién administra los reportes y quién mantiene la oferta y los planes cada semestre.
- Definir cómo será el ingreso único con PS Hub.

## Cómo se trabaja

- Cada cambio es una feature SDD (`sdd_kit`): funcional, técnico, implementación y archivo.
- Rama `feature/<id>` desde `develop`, y pull request hacia `develop`.
- Las migraciones ya aplicadas no se editan: se crea una nueva.
- El repositorio es público: nunca se suben `.env`, contraseñas, tokens ni direcciones de base de datos.

## Bitácora

Se agrega una línea por cada feature o decisión importante, la más reciente arriba.

| Fecha | Qué pasó |
| --- | --- |
| 28-dic-2026 | Feature 18 terminada en su rama: los 17 hallazgos de la demo. La guía visual admite ahora un degradado de fondo en el inicio y el planificador, y la respuesta al cursor, con límites. |
| 27-dic-2026 | Feature 12 aprobada tras ver la demo y archivada. Lo que se encontró al verla va en una feature nueva. La `0005` queda por aplicar a mano en Neon. |
| 26-dic-2026 | Feature 12 terminada en su rama: planificador rediseñado para computador, tableta y celular. Agrega la migración `0005`, que se puede aplicar después de la `0009`. |
| 26-dic-2026 | La 15 incorpora lo de la 16: su migración pasa a ser la `0009` y el despliegue, la feature 17. |
| 26-dic-2026 | Feature 16 en `develop`: calendario y búsqueda rediseñados y planes de estudio oficiales. |
| 25-dic-2026 | Feature 15 terminada: cabeceras de seguridad, respaldo y restauración, demo local, flujos críticos en tres navegadores y guías. El despliegue pasa a una feature posterior. Una migración corrige el semestre de ingreso (`2024-3`). |
| 25-dic-2026 | Las features 9, 10, 13 y 14 quedan en `develop`, junto con la corrección de códigos con ceros a la izquierda. |
| 23-dic-2026 | Feature 8 en `develop`. |
| 22-dic-2026 | Feature 11 en `develop`. |
| 21-dic-2026 | Feature 7 en `develop`. |
| 17-dic-2026 | Feature 6 en `develop`. |
| 16-dic-2026 | Feature 5 en `develop`. |
