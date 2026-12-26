## Why

Nexo tiene hechas las cuentas, los reportes y la carga de planes, pero le falta lo que exige una 1.0 antes de publicarse: cabeceras de seguridad (R062), un respaldo que se haya restaurado de verdad (R063), los flujos críticos probados en los tres motores de navegador (R064) y una forma sencilla de mostrarlo y de preparar su despliegue. Además, el semestre de ingreso se escribe distinto que los de la oferta.

## What Changes

- El semestre de ingreso pasa de `2024-2` a `2024-3`, también en las cuentas existentes.
- Cabeceras de seguridad en la interfaz y en la API; HSTS solo en producción.
- **BREAKING**: la documentación interactiva de la API deja de publicarse en producción.
- Comandos de respaldo y restauración de PostgreSQL.
- Pruebas de navegador de los flujos críticos existentes.
- Guía de despliegue para los organizadores, sin valores reales.
- Demo local con un comando y datos ficticios.
- Documento de seguimiento enlazado desde el README y actualizado al archivar cada feature.
- El despliegue real y la función Python del extractor pasan a una feature posterior.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `user-accounts`: R140.
- `deployment-platform`: R063, R141, R142, R143, R144 y R145.
- `planner-web`: R064.
- `academic-catalog`: R073 modificado.

## Impact

Registro de cuentas, migración `0008`, arranque de la API, configuración de la interfaz publicada, scripts, pruebas de navegador, README, `documentacion/` y specs globales. No toca `web/src/views/planner`, `web/src/views/schedule` ni `web/src/format/week.ts`.
