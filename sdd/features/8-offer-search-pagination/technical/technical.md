# Design

## Context

Feature 8-offer-search-pagination. El funcional (revisión 4) agrega R029, R030, R031, R033, R034 y R061 y modifica R014.

Base: `develop` en `d0332e2`, con la feature 11. Siguen vigentes las decisiones hasta D054; estas empiezan en D055.

Estado que condiciona el diseño:

- `CatalogRepository.searchOffer` hace dos consultas: materias con `LIMIT` y luego sus grupos. No calcula totales.
- `CatalogController` es `@Public()` y el guard global no lee el token en esas rutas.
- `PlannerModule` importa `CatalogModule` y no exporta nada. La búsqueda necesita datos de los dos.
- Las reglas del horario están en `src/planner/domain/` (`Schedule`, `TimeSlot.overlaps`) y su SQL en `ScheduleRepository`. `planner-rules.ts` ya no existe.
- Las rutas de grupos (`GET /schedules/:id/subjects/:subjectId/groups` y `POST /planner/options`) dan a cada grupo `CHOSEN`, `AVAILABLE` o `BLOCKED` con `Schedule.optionsFor`.
- La interfaz es `web/` (React). `public/app/` ya no existe y Nest no sirve archivos estáticos.
- `course_groups.code` empieza por el código del proyecto (`020-81`, `020-Sa1b2c3`). Si un PDF repite un número con otro horario, la carga agrega un sufijo (`020-81~a1b2c3`); en 2026-1 no hay ninguno.
- `importOffer` busca los grupos por semestre, materia y código. El código de los grupos sin número sale del día, la hora y el salón, **no de la sede**.
- En la oferta 2026-1 los prefijos de Macarena son solo `MACARENA - A` (1263 sesiones) y `MACARENA - B` (374). No hay grupos sin sesiones ni sesiones fuera de 6–22.

### Prototipo

La consulta de D058 se probó el 22-dic-2026 en una copia local de la oferta completa (PostgreSQL 18, `nexo_proto`), sin HTTP:

- 14 búsquedas, 280 mediciones: p95 global de 55 ms. La más lenta, «noche», tuvo un p95 de 61 ms.
- Recorrer las 2325 materias tomó 47 páginas, sin repetir ni omitir ninguna.
- Los totales de las 10 búsquedas sin plan ni texto coinciden con el mismo filtro calculado en JavaScript.
- Con índices `pg_trgm` el p95 global fue de 68 ms: no ayudan con este volumen.

Tras integrar la feature 11 se comparó el predicado de compatibilidad con `Schedule.optionsFor` sobre los 6043 grupos: en 40 horarios válidos (241 720 comparaciones) coinciden todos. Las diferencias posibles están en D060.

Son cifras del prototipo, no la evidencia de R061. Esa se toma al implementar (D065).

## Goals / Non-Goals

**Goals:** los del funcional, con una sola definición de cada filtro que valga para los resultados y para los totales.

**Non-Goals:** interfaz de filtros, detalle de los choques (R036), carga de planes, prerrequisitos y prueba de carga.

## Decisions

### D055 — Módulo propio para la búsqueda

`src/offer-search/` importa `CatalogModule`, `PlannerModule` y `AuthModule`, y sirve `GET /api/v1/catalog/subjects`. La ruta no cambia. `PlannerModule` pasa a exportar `PlannerService`, y el controlador usa `PlannerErrorFilter` para traducir los errores del dominio.

| Archivo | Contenido |
| --- | --- |
| `offer-search.controller.ts` | Ruta, DTO y OpenAPI |
| `offer-search.service.ts` | Semestre, permisos, horario ocupado, cursor y respuesta |
| `offer-search.repository.ts` | SQL |
| `offer-search-rules.ts` | Funciones puras: franjas, término de grupo, señal de sede |
| `search-cursor.ts` | Codificar y validar el cursor |

`searchOffer` y `SubjectSearchQuery` salen de `src/catalog`. Se descartó dejarlo ahí porque `CatalogModule` y `PlannerModule` se importarían entre sí.

### D056 — Parámetros de la URL

Las listas van separadas por comas. Un valor inválido, repetido o vacío responde 400.

| Parámetro | Valor |
| --- | --- |
| `q`, `campusId`, `studyPlanId`, `semesterId`, `limit` | Sin cambios |
| `days` | 1 a 7: `days=2,4` |
| `bands` | `MANANA`, `TARDE`, `NOCHE` |
| `teacher` | Texto de hasta 100 caracteres y 6 palabras |
| `group` | `020-81` o `81` |
| `faculty` | Nombre exacto, como lo devuelve `/catalog/study-plans` |
| `type` | `OBLIGATORIA`, `INTRINSECA`, `EXTRINSECA`; exige `studyPlanId` |
| `groupIds` | Hasta 30 grupos del horario del invitado |
| `blocks` | Hasta 30 bloques `día-inicio-fin`: `blocks=1-6-8,3-14-16` |
| `scheduleId` | Horario guardado; exige token |
| `cursor` | El `nextCursor` de la página anterior |

- `scheduleId` junto con `groupIds` o `blocks` responde 400: no queda claro qué horario usar.
- Los bloques viajan sin nombre, porque la búsqueda no lo necesita y la URL se comparte.
- `OBLIGATORIA` corresponde al valor `NINGUNA` de la base.
- Un plan, una sede o una facultad que no existen dan 0 resultados, como hoy el plan y la sede.

### D057 — Respuesta

```json
{
  "semester": { "id": 1, "code": "2026-1", "active": true },
  "totals": { "subjects": 77, "groups": 623 },
  "nextCursor": "eyJ2Ijox…",
  "items": [{
    "id": 10, "internalCode": "…", "sniesCode": null, "name": "…", "credits": 3,
    "electiveType": null, "level": null,
    "groups": [{
      "id": 99, "code": "020-81", "teacher": "…", "semesterId": 1,
      "project": { "code": "020", "name": "…", "faculty": "Facultad de Ingeniería" },
      "sessions": [{ "day": 1, "startHour": 6, "endHour": 8, "room": "…",
        "campus": { "id": 2, "name": "…" }, "campusStatus": "OTHER" }]
    }]
  }]
}
```

- `campusStatus` es `REQUESTED`, `OTHER` o `UNKNOWN` (sin sede conocida), y `null` si no se filtró por sede.
- `project` sale de `study_plans` por el prefijo del código. Si hay plan nuevo y antiguo, usa el nuevo. Es `null` si el prefijo no es un proyecto conocido, caso que no ocurre en 2026-1.
- Las respuestas de horarios no cambian: `project` y `campusStatus` son solo de la búsqueda.

### D058 — Una consulta para filtrar, contar y paginar

1. `hits`: grupos que cumplen **todos** los filtros, agrupados por materia con la lista de sus `id`.
2. `totals`: materias y grupos de `hits`.
3. `page`: las filas de `hits` posteriores al cursor, con `LIMIT limit + 1` para saber si hay otra página.

Una segunda consulta trae el detalle de los grupos por los `id` de la página. Los filtros no se escriben dos veces, así que los resultados y los totales no pueden discrepar.

- **Un mismo grupo:** cada filtro de grupo es una condición sobre la misma fila de `course_groups`.
- **Días y franja:** el grupo tiene al menos una sesión y ninguna queda fuera de lo elegido. Lo primero excluye a los grupos sin sesiones.
- **Franjas:** `bandRanges` une las contiguas. Mañana y tarde dan 6–18; mañana y noche siguen separadas.
- **Grupo:** se compara sin el sufijo `~…`, que no aparece en el PDF.
- Todos los valores van como parámetros. Los comodines de `LIKE` se escapan, como hoy.

**Orden:** `(rango, name_search, internal_code)`, comparado con `COLLATE "C"` para que sea igual en cualquier base. `internal_code` es único, así que no hay empates. Con plan, el rango es el semestre; 100 para las electivas y 200 para las que no tienen semestre. Sin plan es 0.

### D059 — Cursor

`base64url` de un JSON con la versión, una huella de los filtros y la última posición `(rango, name_search, internal_code)`.

- La huella es un SHA-256 de los filtros normalizados y del semestre **ya resuelto**. Si cambia un filtro o el semestre activo, el cursor responde 400.
- `limit` no entra en la huella: se puede cambiar entre páginas.
- Se valida la forma, los tipos y el largo (hasta 1024 caracteres).
- No va firmado. Alterarlo solo cambia desde dónde se sigue leyendo una oferta pública; los permisos se comprueban en cada solicitud.
- Con `scheduleId`, la huella lleva el identificador, no el contenido. Si el estudiante edita el horario mientras pagina, los resultados pueden variar.

Se descartó `OFFSET`, porque repite u omite materias si la oferta cambia.

### D060 — Compatibilidad

El servicio obtiene una lista de tramos ocupados `{ materia | null, día, inicio, fin }`, y la consulta descarta los grupos con alguna sesión que se cruce.

`PlannerService.occupation` devuelve el contenido del `Schedule` y la búsqueda deriva de él los tramos. No hay SQL ni reglas nuevas para leer un horario.

- **Invitado:** usa el mismo armado que `validate` y `options` (`guestSchedule`). Un grupo inexistente responde 400; uno de otro semestre también. `TimeSlot` rechaza las horas inválidas (400).
- **Horario guardado:** `ScheduleRepository.read(userId, scheduleId)` filtra por dueño **en la misma consulta**. Si no hay horario responde 404, tanto si es ajeno como si no existe. Después se compara el semestre (400).
- Los tramos de una materia no cuentan para sus propios grupos. Los bloques cuentan siempre.

La regla de cruce queda en SQL además de en `TimeSlot.overlaps`, porque los totales exigen filtrar en la base. Una prueba compara la búsqueda con las dos rutas de grupos sobre todos los grupos de prueba, para que no se separen.

La búsqueda **solo mira cruces de hora** (regla 10 del funcional). Las rutas de grupos aplican además las otras reglas, así que pueden dar `BLOCKED` a un grupo que la búsqueda muestra:

| Caso | Rutas de grupos | Búsqueda |
| --- | --- | --- |
| El grupo pasaría de 21 créditos | `BLOCKED` | Lo muestra si no se cruza |
| El horario ya trae un cruce, por ejemplo tras volver a importar la oferta | `BLOCKED` para las demás materias | Muestra lo que no se cruza |
| Horario de un semestre cerrado, buscando en ese semestre | `BLOCKED` salvo el elegido | Muestra lo que no se cruza |

Al revés, con un horario que ya trae un cruce las rutas marcan `CHOSEN` los grupos puestos y la búsqueda no los muestra. La interfaz ya enseña el motivo de cada `BLOCKED`. Los dos primeros casos se comprobaron con datos; el tercero sale de leer el código. En 2026-1 ninguna materia tiene créditos registrados, así que hoy el primero no ocurre.

### D061 — Token solo cuando hace falta

La verificación de `JwtAuthGuard` pasa a un servicio `AccessTokenService.authenticate(cabecera)`, exportado por `AuthModule`. El guard y la búsqueda usan el mismo código.

- La ruta sigue pública. El token se verifica **solo si llega `scheduleId`**; un token vencido no impide una búsqueda normal, como hoy.
- El orden es 401, 404 y 400, para no revelar nada de un horario ajeno.
- Con `scheduleId` la respuesta lleva `Cache-Control: private, no-store`.

### D062 — Migración `0003_offer_search.sql`

```sql
ALTER TABLE plan_subjects
  ALTER COLUMN elective_type DROP DEFAULT,
  ALTER COLUMN elective_type DROP NOT NULL;
UPDATE plan_subjects SET elective_type = NULL
  WHERE elective_type = 'NINGUNA' AND level IS NULL;
ALTER TABLE course_groups
  ADD COLUMN project_code TEXT GENERATED ALWAYS AS (split_part(code, '-', 1)) STORED,
  ADD COLUMN teacher_search TEXT GENERATED ALWAYS AS (
    translate(lower(teacher), 'ÁÉÍÓÚÜÑáéíóúüñ', 'aeiouunaeiouun')) STORED;
```

- Solo pasa a `NULL` lo que tiene el valor por defecto **y** no tiene semestre: es lo que dejan los PDF. Una fila con semestre vino de un plan, y su `NINGUNA` es un dato.
- La carga de oferta no cambia: al no indicar tipo, deja `NULL`.
- El código anterior sigue funcionando con esta migración aplicada.
- **Sin índices `pg_trgm`.** R061 los menciona como ejemplo, pero el prototipo no mejora con ellos y agregarían una extensión. Si la medición final pasara de 300 ms se reconsideran con una revisión de este documento.
- `test/support/database.mjs` pasa a leer la carpeta `migrations/`, para no repetir la lista. Lo usan también las pruebas de navegador (`web/test/server.mjs`).
- El servicio `api` de Docker (D054) ya aplica las migraciones pendientes al arrancar. Un volumen con la oferta cargada necesita volver a importarla por Macarena B.

### D063 — Macarena B y nueva importación

`campusFor` reconoce `MACARENA - A` y `MACARENA - B` por separado. Un «MACARENA» sin letra queda sin sede: asignarlo a una de las dos sería inventar el dato.

La nueva importación conserva los grupos porque la sede no participa en su código y `importOffer` actualiza la fila existente. Solo reemplaza las sesiones, y ninguna tabla las referencia. Se importa **sin `--prune`**.

Se comprueba en dos niveles:

1. **PGlite:** oferta con A y B, sesiones de B puestas en A como hoy, grupos con y sin número dentro de un horario guardado. Tras importar otra vez, los `id` y el horario son iguales, B queda en B y A no cambia.
2. **Oferta completa local (`nexo_oferta`):** misma comparación con los 6043 grupos y un horario de prueba. Se esperan 374 sesiones en Macarena B.

### D064 — Interfaz actual

`searchSubjects` de `web/src/api/client.ts` devuelve `items`, con la misma firma, así que `state/search.ts` y las vistas no cambian. En `web/src/api/types.ts` solo se ajusta el comentario de `ElectiveType`, y en `client.ts` se corrige además el comentario de `searchQuery`, que decía que no se podían pedir más resultados. La interfaz sigue mostrando las primeras 30 materias, y el tipo `null` se ve igual que antes.

También leen la respuesta las pruebas de `web/`: `test/unit/client.test.mjs`, `test/unit/planner.test.mjs`, `test/browser/support.mjs` y `test/browser/planner.spec.mjs` (su mock y las dos lecturas de la respuesta).

Se descartó añadir en la interfaz el cursor o filtros nuevos: son de la feature 12.

### D065 — Medición de R061

`scripts/measure-offer-search.mjs` recibe la URL de la API y mide por HTTP, una solicitud a la vez:

- Cubre cada filtro, combinaciones y páginas avanzadas, con al menos 20 mediciones por búsqueda después de un calentamiento.
- Informa base y versión de PostgreSQL, tamaño de la oferta, número de solicitudes, p50, p95 y la búsqueda más lenta. No imprime la cadena de conexión.
- Termina con error si el p95 pasa de 300 ms.

R061 se cumple con la medición en `nexo_oferta`, PostgreSQL 18 local.

### D066 — Pasos en Neon

Solo después de que la feature esté verificada en local, y sin imprimir valores de `.env`:

1. **Aplicar `0003`.** La búsqueda nueva no funciona sin sus columnas, así que la medición depende de este paso. Autorizado por el usuario el 22-dic-2026.
2. Guardar, en solo lectura, los `id` de los grupos y el contenido de los horarios.
3. Importar los 8 PDF de 2026-1, sin `--prune`.
4. Comparar con el paso 2 y contar las sesiones de Macarena B.
5. Medir con la sesión en `default_transaction_read_only=on`. La compatibilidad se mide como invitado, para no crear un usuario ni un horario.

Si un paso falla, o si los `id` o los horarios no coinciden, se detiene y se avisa al usuario.

El resultado se informa aparte y no bloquea R061. Ninguna prueba automática corre contra Neon.

## Comprobaciones

| Requisito | Prueba |
| --- | --- |
| R029 | e2e: recorrido completo de un plan sin repetir; totales iguales en cada página; última página; sin resultados; cursor inválido, de otros filtros y de otro semestre |
| R030 | e2e: una prueba por filtro y una con dos grupos que cumplen por separado pero no juntos; grupo sin sesiones; tipo sin plan; invitado, horario propio, ajeno, inexistente, sin token y de otro semestre; cambio de grupo de una materia ya puesta |
| R030 | Unitarias de `bandRanges`, término de grupo y bloques; comparación de la búsqueda con `TimeSlot.overlaps` y con las dos rutas de grupos, y las diferencias de D060 |
| R031 | e2e: la misma URL dos veces da la misma respuesta; la de un horario no sirve a otro usuario |
| R033 | e2e: orden por semestre, electivas y sin semestre; homónimas con código y proyecto |
| R034 | e2e: los tres valores de `campusStatus`; Macarena A y B; nueva importación (D063) |
| R014 | e2e: `NULL` sin registrar y `NINGUNA` registrado; migración sobre filas con y sin semestre |
| R061 | Script de D065 |
| Privacidad | e2e: la respuesta con `scheduleId` no trae nombre, bloques ni choques, y las de horario ajeno e inexistente son iguales |

Además: `test:unit`, `test:e2e`, `sdd-policy` y `test:db` local, con las migraciones de `0001` a `0003`. `web:test` y `web:test:browser`, como el trabajo «Web» de CI.

## Risks / Trade-offs

- **[La respuesta cambia de forma]** → la única interfaz que la usa se adapta en el mismo cambio (D064).
- **[La regla de cruce existe en SQL y en el dominio]** → una prueba la compara con las rutas de grupos (D060).
- **[Los totales se calculan en cada página]** → en los tres recorridos completos del prototipo, ninguna página pasó de 21 ms.
- **[URL larga con 30 grupos y 30 bloques]** → menos de 1 KB, dentro de los límites habituales.
- **[Una base sin volver a importar sigue con Macarena B en A]** → se documenta en el README.
- **[`0003` se aplica en Neon antes de fusionar]** → no se edita después de aplicarla; un ajuste va en `0004`.

## Migration Plan

1. `pnpm run db:migrate` aplica `0003`.
2. Desplegar el código.
3. Volver a importar la oferta con todos los PDF, sin `--prune`.

Para volver atrás basta el código anterior, que funciona con `0003` aplicada.
