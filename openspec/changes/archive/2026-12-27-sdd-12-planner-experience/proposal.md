## Why

Al planificador le faltan funciones que la 1.0 exige: ver y cambiar una clase desde el calendario, anotar materias antes de elegir grupo, deshacer, comparar horarios, usar todos los filtros de la búsqueda y planear desde el celular. El servidor ya resuelve casi todos los filtros, pero la interfaz no los ofrece.

## What Changes

- Ventana con el detalle y las acciones de una clase del calendario.
- Materias sin grupo en el horario, con cuenta y sin ella, que no cuentan para los 21 créditos.
- Deshacer y rehacer los cambios del horario.
- Los horarios del semestre a un clic, duplicar uno y comparar dos lado a lado.
- Estados del contador de créditos.
- Siete filtros más en la interfaz, varios tipos y facultades por búsqueda, y todos los resultados separados por semestre.
- Búsqueda en la dirección de la página, y la carrera recordada sin cuenta.
- Cuántos grupos de cada materia se pueden elegir, reportes abiertos, prerrequisitos y acceso al formulario de reporte.
- Los grupos ordenados y con filtro rápido, y la carrera preguntada en la primera visita.
- Barra inferior, vista de semana y gestos en pantallas angostas.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `planner-web`: cambian R036 (clic en una clase y grupos según los filtros), R081 (pantallas angostas) y R163 (filtros), y se agregan R037, R038, R039, R040, R043 y R175 a R182.
- `schedule-planner`: se agregan R170 (materias sin grupo), R171 (duplicar), R172 (estado de los créditos) y R173 (reportes abiertos en el horario).
- `academic-catalog`: cambia R030 (varios tipos y facultades) y se agrega R174 (grupos que se pueden elegir).
- `design-system`: cambia R058 (contador, cambio de horario y de vista, y aviso de cruce).

## Impact

- web/src: planificador, búsqueda, calendario, horario de invitado, estado compartido, avisos y formulario de reporte, con sus pruebas.
- src/planner: materias sin grupo, duplicar, estado de los créditos y reportes abiertos.
- src/offer-search: varios tipos y facultades, y la cantidad de grupos que se pueden elegir. Una búsqueda con una sola opción responde lo mismo que antes.
- Base de datos: una migración para las materias sin grupo. Los horarios guardados no cambian.
- Fuera de alcance: recomendaciones, rutas, progreso, avisos y el despliegue.
