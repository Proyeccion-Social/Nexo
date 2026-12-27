## Why

Al ver la demo de la feature 12, el usuario encontró 17 puntos por corregir. Hay cuatro errores: una flecha que no responde, avisos que se van antes de leerlos, la búsqueda de una persona que queda para la siguiente, y materias en semestres que no les tocan. El resto es orden y apariencia: fichas con códigos que nadie usa, cruces en un párrafo rojo y un horario pegado a los bordes.

## What Changes

- La flecha de cada ficha responde, y los avisos duran 6 segundos, se desvanecen y se detienen con el cursor o el foco.
- Cerrar la sesión, que se venza o eliminar la cuenta borra la búsqueda, los filtros y la carrera, también de la dirección.
- Los semestres salen solo del plan vigente o del elegido, con una sección para lo que está en planes anteriores. La demo usa los planes reales de Sistemas.
- Fichas con nombre, créditos y grupos, sin códigos, y cruces agrupados por materia. La lista impresa conserva los códigos.
- «Guía de inscripción», el SGA con su nombre completo, y los créditos por asignatura solo cuando faltan.
- El horario como panel, un bloque de materia propio con más color en modo oscuro, pestañas nuevas, deshacer y rehacer compactos y los bloques personales en «Mis materias».
- Casilla circular, barras de desplazamiento con color propio, respuesta al pasar el cursor y degradados suaves con límites en la guía visual.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `planner-web`: cambian R027, R028, R036, R037, R038, R039, R161, R162, R163, R176, R177 y R182, y se agregan R183 a R187.
- `design-system`: cambia R058 y se agrega R188.
- `academic-catalog`: cambia R033.
- `offer-administration`: se agrega R189.
- `deployment-platform`: cambia R143.

## Impact

- web/src: fichas, grupos, calendario, pestañas, avisos, sesión, búsqueda, filtros, guía, administración, impresión e imagen, con sus pruebas.
- web/GUIA-VISUAL.md: degradados, movimiento, avisos, bloque, pestañas y barras de desplazamiento.
- src/offer-search: la sección de una materia que está fuera del plan de referencia.
- Datos de la demo: planes reales de Ingeniería de Sistemas. Los de las demás pruebas no cambian.
- Sin migraciones, sin librerías nuevas y sin cambios de reglas.
