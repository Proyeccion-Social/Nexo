## Why

Los PDF de horarios no traen créditos, semestre, tipo ni prerrequisitos, así que el límite de 21 créditos y los filtros por plan no sirven con la oferta real (ADMIN-04, R041). Además, el estado de una carga de oferta vive en memoria: un reinicio lo pierde (D019, D020).

## What Changes

- Carga de un plan de estudios desde un CSV, con vista previa, errores por línea y confirmación de todo o nada.
- Los créditos que se contradicen con los registrados exigen una decisión.
- Prerrequisitos informativos en la consulta del plan.
- Las cargas de oferta guardan su estado en PostgreSQL y una interrumpida queda como fallida.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `offer-administration`: R041, R130 a R133 y R135.
- `academic-catalog`: R134.

## Impact

Módulo `offer`, `GET /catalog/study-plans/:id/subjects` (campo nuevo), migración `0007` y la vista `/admin/planes`. Sin dependencias nuevas.
