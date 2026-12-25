# Nexo: seguimiento del proyecto

Última actualización: 25 de diciembre de 2026. Rama de referencia: `develop`.

Este archivo es el punto de entrada para quien herede el proyecto. El detalle de requerimientos y arquitectura está en [`nexo-1.0.md`](nexo-1.0.md), y la instalación en el [`README.md`](../README.md).

## Estado actual

- Nexo es un planificador de horarios para estudiantes de la Universidad Distrital. No es un sistema oficial.
- Funciona en local. **No está desplegado.**
- `develop` tiene lo último. `main` conserva la versión anterior.
- De las 11 features planeadas para la 1.0 (6 a 16) hay 9 terminadas. Faltan la 12 y la 16.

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
| 12 | `planner-experience` | Rediseño del flujo del planificador | **Pendiente** |
| 13 | `account-and-feedback-ui` | Mi cuenta, mis reportes y bandeja de administración | En `develop` |
| 14 | `study-plan-and-offer-import` | Planes de estudio desde CSV y estado de las cargas | En `develop` |
| 15 | `release-readiness` | Cabeceras de seguridad, respaldo, flujos críticos, demo y guías, todo en local | En `develop` |
| 16 | `production-release` | Despliegue, lectura de PDF en producción, respaldo diario y revisión final | **Pendiente** |

El funcional, el técnico, las tareas y la verificación de cada feature archivada están en `sdd/features/`; su propuesta y sus cambios a las especificaciones, en `openspec/changes/archive/`.

## Qué falta para la 1.0

**Desarrollo**

- Ajustes visuales, incluida la regla de días: el calendario muestra solo los días con clases, sin quitar los días intermedios.
- Feature 12: filtros en la interfaz, canasta, cambio de grupo con un clic, deshacer y rehacer, pestañas de horarios y conexión de "¿Algo está mal?".
- Feature 16: la función que lee los PDF en producción, las reglas de `web/vercel.json`, el respaldo diario, el despliegue y la revisión final de accesibilidad.

**Datos**

- Cargar los planes de estudio oficiales (CSV). Los PDF no traen créditos, tipo, semestre ni SNIES, y la carga por CSV solo se ha probado con planes ficticios.

**Sin probar todavía**

- `docker compose` en una máquina con Docker.
- Respaldo y restauración contra Neon. En PostgreSQL local sí se probaron, con la oferta real 2026-1.
- La migración `0008` sobre Neon.
- Envío real de correos (SQS y SES).
- Cookie segura sobre HTTPS.
- Safari real y lector de pantalla.
- Despliegue en Vercel, incluidas las cabeceras de seguridad de `web/vercel.json`.

**Depende de los organizadores**

- Acceso a la infraestructura: proyecto en Vercel, base en Neon, cola de correos y subdominio. Los pasos están en [`despliegue.md`](despliegue.md).
- Decidir dónde se guardan los respaldos.
- Decidir quién administra los reportes y quién mantiene la oferta y los planes cada semestre.

## Cómo se trabaja

- Cada cambio es una feature SDD (`sdd_kit`): funcional, técnico, implementación y archivo.
- Rama `feature/<id>` desde `develop`, y pull request hacia `develop`.
- Las migraciones ya aplicadas no se editan: se crea una nueva.
- El repositorio es público: nunca se suben `.env`, contraseñas, tokens ni direcciones de base de datos.

## Bitácora

Se agrega una línea por cada feature o decisión importante, la más reciente arriba.

| Fecha | Qué pasó |
| --- | --- |
| 25-dic-2026 | Feature 15 terminada: cabeceras de seguridad, respaldo y restauración, demo local, flujos críticos en tres navegadores y guías. El despliegue pasa a la feature 16. La migración `0008` corrige el semestre de ingreso (`2024-3`). |
| 25-dic-2026 | Las features 9, 10, 13 y 14 quedan en `develop`, junto con la corrección de códigos con ceros a la izquierda. |
| 23-dic-2026 | Feature 8 en `develop`. |
| 22-dic-2026 | Feature 11 en `develop`. |
| 21-dic-2026 | Feature 7 en `develop`. |
| 17-dic-2026 | Feature 6 en `develop`. |
| 16-dic-2026 | Feature 5 en `develop`. |
