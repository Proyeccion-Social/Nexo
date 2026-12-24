# Técnico — 14-study-plan-and-offer-import

## Context

- `subjects.credits` es de la materia (0 = sin registrar); `plan_subjects` guarda `elective_type` y `level`, que admiten `NULL` desde la `0003`.
- La carga de oferta escribe en `subjects` y `plan_subjects` (siempre versión `NUEVO`) y cambia los nombres de las materias por los del PDF.
- `ImportJobs` guarda el estado y el bloqueo en memoria (D019, D020, provisionales).
- La API puede correr en varios procesos y detrás de un pooler de transacciones: no sirven los bloqueos de sesión.

## Goals / Non-Goals

**Goals:** los del funcional.

**Non-Goals:** la función Python aparte (feature 15), guardar el archivo o la procedencia de cada dato, y quitar materias de un plan.

## Decisions

### D160 — Migración `0007`

| Tabla | Columnas |
| --- | --- |
| `plan_prerequisites` | `study_plan_id` y `subject_id` (juntas, a `plan_subjects`, cascada), `prerequisite_id` (a `subjects`, cascada); clave primaria las tres y sin apuntarse a sí misma |
| `offer_imports` | `id` UUID, `semester`, `status`, `report` JSONB, `error`, `heartbeat_at`, `created_at`, `finished_at`; índice único parcial que permite una sola fila `processing` |

Solo añade. La `0005` sigue reservada para la feature 12.

### D161 — Lectura del CSV

`plan-csv.ts` es una función pura de bytes a filas o errores. Decodifica en UTF-8 estricto: un archivo en otra codificación se rechaza en vez de guardar nombres dañados. El separador sale de la primera línea. Admite comillas, comillas dobles escapadas y saltos dentro de una celda, y reporta la línea del archivo donde empieza cada fila. Las columnas se reconocen por su nombre; deben estar las siete y ninguna más. Hasta 1 MB y 1000 filas.

Se escribió a mano, en unas cincuenta líneas, en lugar de añadir una dependencia: hacen falta el número de línea y mensajes propios.

### D162 — Una sola función decide los cambios

`plan-changes.ts` recibe las filas y el estado actual, y devuelve la vista previa: lo que entra, lo que cambia, los créditos que se contradicen, los avisos y los errores. No usa la base. La confirmación escribe a partir de ese mismo resultado, así que no puede hacer algo distinto de lo que se mostró.

Un código que Nexo no tiene, pero que solo se diferencia de uno existente en los ceros a la izquierda, es un error y no una materia nueva; lo mismo con un prerrequisito. Al principio era un aviso, y con un CSV reabierto en Excel se podían crear materias duplicadas sin querer. El código exacto siempre gana: si Nexo lo tiene, no se busca otro parecido. (Ajuste pedido por el usuario después de archivar.)

### D163 — Vista previa sin estado

| Ruta | Recibe | Responde |
| --- | --- | --- |
| `POST /admin/study-plans/preview` | `file`, `planCode`, `version` | 200 con la vista previa y su `token` |
| `POST /admin/study-plans/import` | lo mismo, `token` y `decisions` | 200 con el resumen |

El `token` es un resumen SHA-256 de la vista previa. Al confirmar, el servidor vuelve a calcularla dentro de la transacción y la compara: si no coincide, 409 `PLAN_PREVIEW_CHANGED`. El archivo se envía dos veces; a cambio no hay que guardar archivos a medio confirmar ni limpiarlos.

`decisions` es un objeto JSON de código a `ARCHIVO` o `NEXO`. Falta una: 409 `CREDITS_DECISION_REQUIRED`. Archivo con errores al confirmar: 400 `PLAN_FILE_INVALID`.

### D164 — Escrituras simultáneas

La carga de un plan, la de oferta y el registro de créditos toman el mismo bloqueo de transacción (`pg_advisory_xact_lock`) antes de leer. Van de una en una: sin eso, dos cargas podrían bloquearse entre sí al tocar las mismas materias en distinto orden, o aplicar una vista previa sobre datos que cambiaron un instante antes.

### D165 — Cargas de oferta

`start` inserta la fila `processing`; el índice único parcial rechaza la segunda, también entre procesos. Mientras el extractor trabaja, el proceso actualiza `heartbeat_at` cada 5 segundos. Al consultar o iniciar una carga, toda fila `processing` sin señal en 30 segundos pasa a `failed`.

La importación y el cambio a `done` van en la misma transacción, que empieza bloqueando la fila si sigue en `processing`. Un proceso que se creía muerto no la encuentra y no aplica nada.

Se descartó marcar como fallidas las cargas al arrancar: con varios procesos, uno nuevo mataría la carga de otro.

### D166 — Volver a una carga en curso

`GET /admin/offer/imports/latest` entrega la última carga. La vista la consulta al abrirse: si sigue en proceso, retoma el avance; si terminó, muestra el resultado y su fecha.

### D167 — Prerrequisitos en la API

`GET /catalog/study-plans/:id/subjects` añade `prerequisites: [{ id, internalCode, name }]`. No se añade a la búsqueda: la feature 12 puede pedir el plan una vez y cruzarlo por materia, sin costo para R061.

### D168 — Interfaz

`/admin/planes`, junto a «Oferta» y «Reportes». Se elige el proyecto, la versión y el archivo; «Revisar archivo» muestra la vista previa y «Aplicar al plan» la confirma. Cambiar cualquiera de los tres la descarta. Cada contradicción de créditos es un grupo de dos opciones sin ninguna marcada.

## Risks / Trade-offs

- Con un CSV no se borra un dato: para eso habría que corregir a mano en la base.
- Los avisos de «no está en la oferta» pueden ser muchos; se agrupan por tipo y una lista de más de diez empieza cerrada.
- Una materia que ya está en horarios guardados puede llevarlos a más de 21 créditos al registrar los suyos. El horario se conserva, no admite más materias y se puede reducir, como ya ocurría al registrar créditos a mano.

## Migration Plan

Aplicar la `0007` antes de publicar. La versión anterior de la API la ignora. Una carga en memoria se pierde al actualizar, como hasta ahora.

## Open Questions

Ninguna.
