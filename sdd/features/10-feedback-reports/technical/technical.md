# Técnico — 10-feedback-reports

## Context

- `0002` borra en cascada lo que cuelga de `users`. Recargar la oferta conserva el id de los grupos, borra y recrea **todas** las sesiones, y con `prune` borra grupos.
- El guard global ya niega a una cuenta sin verificar toda ruta que no sea `GET` (D081). `AdminGuard` vive en `offer.module.ts`.
- Los límites de `auth` cuentan en `auth_attempts`, que se purga cada día y guarda correo e IP.
- `SessionView` no expone el id de la sesión, y ese id no sobrevive a una recarga.

## Goals / Non-Goals

**Goals:** los del funcional.

**Non-Goals:** pantallas, fotos, correos de aviso, cambios en `web/` y en el planeador.

## Decisions

### D120 — Migración `0006`

| Tabla | Columnas |
| --- | --- |
| `reports` | `user_id` (cascada), `type`, `description`, `subject_id` y `group_id` (`ON DELETE SET NULL`), `target JSONB`, `context JSONB`, `status`, `version`, `created_at` |
| `report_events` | `report_id` (cascada), `actor_id` (`ON DELETE SET NULL`), `from_status`, `to_status`, `note`, `created_at` |

Índices: `reports (user_id, created_at)` para el límite y «Mis reportes», `reports (group_id)` para la marca de la búsqueda y el borrado de grupos, y `report_events (report_id, id)`. La bandeja recorre la clave primaria.

Diferencias con la propuesta de `nexo-1.0.md`:

- Sin `session_id`: cada recarga lo dejaría en `NULL`.
- Sin `semester_id`: el semestre está en la copia y nada filtra por él.
- Sin `admin_note` ni `updated_at`: son la nota y la fecha de la última entrada del historial.

La `0005` es de la feature 12. El ejecutor aplica lo que falte aunque llegue después de la `0006`; se añade una prueba.

### D121 — Qué se reporta

`POST /reports { type, description, context, subjectId? | groupId?, session? }`. `session` es `{ day, startHour }` y exige `groupId`: es lo que la interfaz ya tiene, y en la oferta 2026-1 no hay dos sesiones de un grupo que empiecen el mismo día a la misma hora.

El servidor arma `target` en una sola consulta: `kind` (`SUBJECT`, `GROUP`, `SESSION`), `semester`, `subject { code, name }`, `group { code, teacher }` y `sessions` (todas las del grupo, o solo la reportada). Toma `FOR KEY SHARE` sobre la asignatura o el grupo para que una recarga simultánea no lo borre entre la lectura y la inserción. Si no aparece en el semestre activo, 409 `NOT_IN_ACTIVE_OFFER`, sin distinguir si existió.

Se descartó que el navegador envíe la copia: guardaría datos que Nexo no puede comprobar.

### D122 — Contexto

`context { path, appVersion, screen { width, height } }`, obligatorio y con todos los campos. `ValidationPipe` ya rechaza los campos desconocidos. El servidor corta `path` en el primer `?` o `#` **antes** de validarlo (`/` inicial, letras, números, `-`, `_` y `/`, hasta 200). El navegador sale de la cabecera `User-Agent`, hasta 300 caracteres: el cliente no lo declara.

Las longitudes se cuentan en puntos de código, como PostgreSQL (`FreeText`): `Length` de class-validator cuenta menos en algunos emojis y la base respondería con un error.

### D123 — Límite

Dentro de la transacción del envío se bloquea la fila del usuario (`FOR NO KEY UPDATE`) y se busca su décimo reporte más reciente de las últimas 24 horas. Si existe, 429 `REPORT_LIMIT_REACHED` con `Retry-After`. Los reportes no se pueden borrar sin borrar la cuenta, así que ellos mismos son el contador; no se usa `auth_attempts`.

`TooManyAttempts` pasa a heredar de `RateLimited`, que atiende el mismo filtro global.

### D124 — Rutas

| Ruta | Quién | Respuesta |
| --- | --- | --- |
| `POST /reports` | Verificado | 201 con el reporte |
| `GET /me/reports?cursor&limit` | Con sesión | `{ total, nextCursor, items }` |
| `GET /me/reports/:id` | Con sesión | El reporte o 404 |
| `GET /admin/reports?status&type&subject&cursor&limit` | Administrador | `{ total, nextCursor, items }` |
| `GET /admin/reports/:id` | Administrador | El reporte con `context`, `version` y `events` |
| `PATCH /admin/reports/:id { status, note, version }` | Administrador | Lo mismo que el detalle |

Orden por id descendente; el cursor es el último id entregado. A diferencia de la búsqueda no necesita huella: «más antiguos que este» vale con cualquier filtro. Total y página salen de una sola consulta, como en D058. `subject` busca por nombre o código, sin tildes, con las reglas de HOR-02.

La vista propia no incluye el contexto, la versión ni quién atendió. La del administrador no incluye quién reportó.

### D125 — Cambio de estado

`SELECT … FOR UPDATE` del reporte, comprobación en una función pura y, en la misma transacción, `UPDATE` con `version + 1` y la entrada del historial. Si `version` no es la vigente, 409 `REPORT_CHANGED`; si el estado es el mismo, 409 `REPORT_STATUS_UNCHANGED`. Una versión, y no el estado leído, porque dos cambios seguidos pueden volver al mismo estado.

### D126 — Historial

Un disparador rechaza todo `UPDATE` de `report_events` que no sea poner `actor_id` en `NULL`, que es lo que hace la base al borrar la cuenta. No impide `DELETE`, porque borrar la cuenta del autor debe llevárselo. Cubre la decisión de la feature 9 de dejar la auditoría para la 10; no se crea una tabla general.

### D127 — Marca en la búsqueda

`openReport: boolean` en cada grupo de `GET /catalog/subjects`, en la consulta que trae el detalle de los grupos de la página, no en la que filtra. Los grupos marcados se buscan una vez por página: con un `EXISTS` por sesión, la mediana subía 1,6 ms con 9000 reportes. Se mide R061 con la oferta 2026-1 completa y miles de reportes.

### D128 — `AdminGuard`

Pasa a `src/auth/admin.guard.ts`: ahora lo usan dos módulos y solo depende de `auth`.

## Risks / Trade-offs

- Cualquier usuario verificado puede marcar un grupo. Lo limitan los 10 reportes diarios, y descartar el reporte quita la marca.
- El código nuevo de la búsqueda necesita la `0006`: hay que aplicarla antes de publicar.
- Si la oferta se recarga mientras alguien tiene la pantalla abierta, la copia guarda lo vigente al enviar, no lo que veía. Si el grupo o la sesión ya no están, se le pide recargar.

## Pruebas

- **Unit:** ruta del contexto, cambio de estado, migraciones (incluida una `0005` que llega tarde).
- **E2E (PGlite):** cada escenario del funcional.
- **PostgreSQL real:** límite con 20 envíos simultáneos, dos administradores a la vez, borrado de autor y de administrador, disparador del historial y recarga con `prune`.
- **Rendimiento:** `measure-offer-search.mjs` antes y después.
