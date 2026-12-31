# Tasks

Proyección de `sdd/wip/18-planner-refinement/tasks/tasks.json`; el JSON es la fuente de verdad.

## 1. Errores

- [x] 1.1 T001, Medir el punto de partida (D269, D270): Medir la base sin cambios y sin nada más corriendo: tres corridas de la prueba de R058, el peso de la carga inicial y la semana de R081 en sus tamaños. Dejar anotados los números con los que se compara cada bloque. Requisitos: R058.
- [x] 1.2 T002, La flecha responde (D248): La flecha de la ficha deja pasar el clic. Revisar una por una las de carrera, sede, plan, facultad, «Más filtros», menú de horarios y grupos que no cumplen los filtros. Requisitos: R036, R163, R182.
- [x] 1.3 T003, Avisos de 6 segundos (D249): Reloj propio en ui/Toast.tsx con entero, desvaneciéndose y detenido. Quitar LONG_MS. Actualizar la tabla de esperas de la guía visual. Requisitos: R161.
- [x] 1.4 T004, Terminar una sesión no deja rastro (D250): state/visit.ts y un solo camino para salir, vencer y eliminar la cuenta. Marca en cada paso del historial, aviso a las otras pestañas y contenido del planificador nuevo por visita. Requisitos: R186, R176, R182.
- [x] 1.5 T005, El servidor separa lo que está en otros planes (D251): planMembers distingue 250 y 300, y la búsqueda suma outsidePlan sin cambiar section. Documentarlo en el README y en la descripción de la API. Requisitos: R033.
- [x] 1.6 T006, Semestres solo del plan vigente (D251): Sección «De planes anteriores» con su explicación, y aviso con un botón por plan cuando la carrera tiene varios vigentes. Requisitos: R177.
- [x] 1.7 T007, La demo con los planes reales de Sistemas (D252): scripts/lib/demo-catalog.mjs con los planes 205, 325 y 335 de los CSV y oferta ficticia. demo.mjs arma el horario por código. La base de las demás pruebas no cambia. Requisitos: R143.

## 2. Tarjetas y textos

- [x] 2.1 T008, La ficha: nombre, créditos y grupos (D253): Una pieza común para «Buscar» y «Mis materias». Las propias van de primeras en la petición de cantidades que ya existe. Requisitos: R036.
- [x] 2.2 T009, Los códigos, solo donde sirven (D254): Quitarlos de fichas, prerrequisitos y lista en pantalla. Conservarlos en la ventana de la clase, la hoja impresa y Administrar. format/homonyms.ts para las que se llaman igual. Requisitos: R036, R037, R028.
- [x] 2.3 T010, Cruces en un renglón (D255): format/crossings.ts agrupa los cruces por materia o bloque. El grupo los muestra en renglones, sin párrafo rojo ni tarjeta roja. Requisitos: R036.
- [x] 2.4 T011, Cursor de la carrera y botones de la clase (D256): Mano en «Escribe tu carrera» con la lista cerrada. La explicación de «Sacar del calendario» dentro del botón. Requisitos: R182, R037.
- [x] 2.5 T012, Guía de inscripción y SGA (D257): Cambiar el menú y los textos. Constante con el nombre completo, y una frase en la guía que dice qué es. Requisitos: R027, R176, R187.
- [x] 2.6 T013, Créditos por asignatura solo si faltan (D258): El total sin búsqueda decide si la sección existe. Texto que explica que son materias nuevas que no están en los planes. Requisitos: R189.

## 3. Planificador

- [x] 3.1 T014, Colores del modo oscuro (D261): Tabla de colores oscuros y función para los propios en swatch.ts. Suma dot. Actualizar la guía visual. Requisitos: R183.
- [x] 3.2 T015, Bloque Nodo en el calendario (D260): Forma nueva en Calendar.module.css, sin borde lateral, con el punto antes del nombre. Bloque personal con trama y borde punteado. measure.ts con las medidas nuevas. Requisitos: R183.
- [x] 3.3 T016, El mismo bloque en las demás vistas (D260): Semana compacta, comparación, horario de solo lectura, muestra del inicio, hoja impresa e imagen. Requisitos: R183.
- [x] 3.4 T017, El horario como panel (D259): Panel con márgenes, columna sin fondo ni borde, y barra del buscador que solo tiene fondo cuando hay fichas debajo. Requisitos: R184.
- [x] 3.5 T018, Pestañas fundidas y opciones aparte (D262): Pestaña abierta unida al panel. Botón de opciones ubicado sobre ella y fuera de Tabs.List. «Nuevo horario» con su nombre. «Buscar» y «Mis materias» como control de dos partes. Requisitos: R039.
- [x] 3.6 T019, Deshacer y rehacer compactos (D263): Botones de 40 px con su nombre como etiqueta que se extiende por encima. Requisitos: R038.
- [x] 3.7 T020, Bloques personales en «Mis materias» (D264): Franja con título, cantidad y «+» al inicio de «Mis materias». Quitar el botón de la barra. Requisitos: R162.
- [x] 3.8 T021, El planificador en el celular (D262, D263): Menú del horario con «Nuevo horario», cuántos hay de cinco y las opciones. Deshacer y rehacer con su nombre a la vista. Requisitos: R038, R039, R162, R184.
- [x] 3.9 T022, Casilla circular (D265): Casilla propia para «Que quepan en mi horario». Comprobar que los nueve filtros y su botón siguen junto a la búsqueda. Requisitos: R163.
- [x] 3.10 T023, Barras de desplazamiento (D266): Colores de Nexo con el estándar, y atenuadas al dejar de usarlas. Requisitos: R185.

## 4. Movimiento y fondo

- [x] 4.1 T024, Respuesta al pasar el cursor (D267): data-lit desde un solo oyente en el planificador. El bloque se alza y la ficha cambia de tinte. Actualizar la guía visual. Requisitos: R058.
- [x] 4.2 T025, La Aurora (D268): Capa fija en el inicio y el planificador, con sus tonos en tokens.css. Cambiar las dos reglas de la guía visual, con los límites. Requisitos: R188.

## 5. Cierre

- [x] 5.1 T026, Documentar y repasar la guía (D271): Revisar el cambio completo: comentarios, README, demo.md y guía visual. Borrar lo que se reemplazó. Requisitos: R143, R183, R187, R188.
- [x] 5.2 T027, Medidas y accesibilidad finales (D269, D270): Repetir todas las medidas sobre el código final y compararlas con T001. Requisitos: R058, R184, R188.
- [x] 5.3 T028, Verificación final (D271): Correr todo sobre el código final, recorrer la aplicación con la demo y repasar los 17 hallazgos uno por uno. Requisitos: R027, R028, R033, R036, R037, R038, R039, R058, R143, R161, R162, R163, R176, R177, R182, R183, R184, R185, R186, R187, R188, R189.
