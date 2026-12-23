# Proposal

## Why

La búsqueda de la oferta corta los resultados en 50 materias sin decir cuántas hay, y solo filtra por texto, sede y plan. Un estudiante no puede recorrer su plan completo ni encontrar grupos que le sirvan por horario, docente, grupo o facultad, como piden HOR-02 y RF-2.1.

## What Changes

- **BREAKING:** la búsqueda devuelve un objeto con resultados, totales y cursor, en lugar de una lista.
- Paginación con cursor y total de materias y grupos.
- Filtros combinables por sede, plan, días, franja, docente, grupo, facultad, tipo y compatibilidad con un horario, cumplidos en un mismo grupo.
- Compatibilidad para invitados y para horarios guardados propios.
- Proyecto curricular de cada grupo y sesiones en otra sede señaladas.
- El tipo sin dato se informa como sin registrar.
- La carga distingue Macarena A de Macarena B.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `academic-catalog`: paginación, filtros combinables, orden, proyecto por grupo, señal de sede y tiempo de respuesta de la búsqueda; tipo de electiva sin registrar.

## Impact

- src/catalog, reglas de cruce de src/planner, reconocimiento de sedes de src/offer, una migración SQL, una función de web/src/api/client.ts y pruebas.
- Hay que volver a importar la oferta para corregir Macarena B.
- Fuera de alcance: interfaz de filtros, carga de planes, prerrequisitos y prueba de carga.
