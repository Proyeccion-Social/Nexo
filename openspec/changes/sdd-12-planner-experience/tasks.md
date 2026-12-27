# Tasks

Proyección de `sdd/wip/12-planner-experience/tasks/tasks.json`; el JSON es la fuente de verdad.

## 1. Datos y reglas del servidor

- [x] 1.1 T001, Materias sin grupo en la base de datos (D220): Traer develop a la rama. Crear migrations/0005_subjects_without_group.sql: group_id opcional, llave por horario y materia, relación con subjects, position y schedules.version. Adaptar ScheduleRepository a la llave y al orden nuevos, sin cambiar todavía ninguna ruta. Requisitos: R170.
- [x] 1.2 T002, Reglas de las materias sin grupo (D221): Schedule recibe las materias sin grupo y suma addSubject, releaseGroup, recolorSubject y removeSubject. changeGroup también le pone grupo a una que no tiene. optionsFor devuelve el código de la regla y los cruces. El tope de créditos se revisa solo al agregar una materia con grupo o al ponerle uno a la que no tenía. Máximo de 30 materias, con SUBJECT_LIMIT_REACHED. Requisitos: R170, R172.
- [x] 1.3 T003, Rutas por materia (D222): Rutas POST, PATCH y DELETE de /schedules/:id/subjects, y DELETE de su grupo. El horario devuelve ungrouped y position. La lista de horarios cuenta solo las que tienen grupo. La validación y las opciones sin sesión aceptan subjectIds. Requisitos: R170.
- [x] 1.4 T004, Reemplazar un horario completo (D223): PUT /schedules/:id/contents con versión, materias en orden y bloques. Schedule.restore revisa todo con las reglas de siempre, y el repositorio escribe solo las diferencias en una transacción. Código nuevo SCHEDULE_CHANGED. Todo cambio de contenido sube la versión; el nombre y las notas, no. Requisitos: R038, R170.
- [x] 1.5 T005, Duplicar un horario (D224): POST /schedules/:id/duplicate en una transacción que bloquea a la persona, como al crear. El servidor pone el nombre y lo recorta a 60 caracteres. Requisitos: R171.
- [x] 1.6 T006, Estado de los créditos, reportes y carrera (D225): Cada horario y la validación sin sesión traen credits, con una función pura junto a MAX_CREDITS. GroupView suma project y openReport en los horarios y en los grupos de una materia. La condición de openReport queda en una sola constante SQL. Requisitos: R172, R173.

## 2. Búsqueda del servidor

- [x] 2.1 T007, Contar los grupos que sirven (D226): Consulta liviana con todos los grupos de las materias pedidas, y conteo con Schedule.optionsFor. Rutas POST /schedules/:id/selectable y /planner/selectable, de hasta 500 materias, que no guardan nada. Requisitos: R174, R178.
- [x] 2.2 T008, Filtros, secciones y cantidades en la búsqueda (D227): type y faculty reciben listas. Parámetros nuevos subjectId, onlyCompatible y counts. Cada materia trae section. Sube la versión del cursor. measure-offer-search.mjs suma estos casos y el máximo de selectable. Requisitos: R030, R174, R177.
- [x] 2.3 T009, Prerrequisitos de una materia (D228): GET /catalog/subjects/:id/prerequisites con uno o varios planes, y con la regla de R134 para una carrera completa. Requisitos: R179.

## 3. Planificador

- [x] 3.1 T010, Fila de pestañas y botones a 1024 px (D233): Primero lo más apretado: armar la fila con cinco nombres largos y todos los botones. Pestañas con la pieza Tabs, botón para crear, y menú de la abierta con renombrar, duplicar y eliminar. Por debajo de 1024 px se conserva el menú, con «Duplicar». Sin cuenta se ofrece guardar el horario. Requisitos: R039, R081.
- [x] 3.2 T011, Direcciones del horario (D234): Una sola ruta /planificador/:id?. Cambiar de horario agrega un paso al historial del navegador. Un horario que no existe o es de otra persona abre el propio. Requisitos: R039, R176.
- [x] 3.3 T012, Horario de invitado (D230): El formato guardado suma ungrouped, version y la carrera del grupo. El estado de los créditos llega con validate. El paso a la cuenta usa una sola petición de contenido. Requisitos: R170, R175.
- [x] 3.4 T013, Deshacer y rehacer (D229): state/history.ts, anotado desde send y guardado en sessionStorage, con 50 pasos por horario. Botones, teclado y acción «Deshacer» en el aviso. Los bloques de varios días se guardan en una sola petición, y se quita el arreglo para cuando fallaba la mitad. Requisitos: R038.
- [x] 3.5 T014, Agregar sin grupo y sacar del calendario (D231): «Agregar» en cada materia de la búsqueda. Fichas «Sin grupo» en «Mis materias», unidas por puesto con las demás. «Sacar del calendario», con su explicación. Se ven en los horarios de otros semestres, y no salen en la impresión ni en los archivos. Requisitos: R175, R170.
- [x] 3.6 T015, Contador de créditos (D236): CreditMeter muestra el estado que dice el servidor, con texto y color, y aparte las materias sin grupo y las que no tienen créditos registrados. Requisitos: R040.
- [x] 3.7 T016, Ventana de una clase (D232, D246): ClassDetails con todos los datos y las acciones, en un popover desde 1024 px y en una hoja por debajo. Reemplaza a EntryDialog en los horarios de solo lectura. Color dentro de la misma ventana, prerrequisitos, aviso de reporte y «¿Algo está mal?». Requisitos: R037, R179, R173.

## 4. Buscador

- [ ] 4.1 T017, Filtros de la búsqueda (D237): Los siete filtros nuevos, con «Más filtros», en su propio archivo. Sede, plan y facultad con MultiSelect. Etiquetas de los puestos, y aviso al quitar el tipo junto con el último plan. Requisitos: R163.
- [ ] 4.2 T018, Búsqueda en la dirección (D234): Dos funciones puras leen y escriben los filtros en la dirección. Un filtro reemplaza la dirección, sin agregar pasos. Se avisa lo que no se reconoce. Requisitos: R176.
- [ ] 4.3 T019, Todos los resultados (D239): Carga al acercarse al final, botón «Mostrar más», títulos por semestre y total de materias y de grupos. Una página que llega tarde se descarta. Requisitos: R177.
- [ ] 4.4 T020, Cuántos grupos sirven, en cada ficha (D239): Cada ficha dice cuántos de sus grupos se pueden elegir. Al cambiar el horario se piden solo las cantidades de las fichas cargadas. Requisitos: R178.
- [ ] 4.5 T021, Grupos de una materia (D238): La tarjeta pasa a ser un contenedor con sus botones. Orden fijo mientras está abierta, grupos que no cumplen los filtros plegados, clase en otra sede, filtro rápido, aviso de reporte, prerrequisitos y «¿Algo está mal?». Requisitos: R036, R181, R179, R173.
- [ ] 4.6 T022, «¿Qué estudias?» y la carrera recordada (D240): La pregunta encima de la búsqueda, con Combobox. Con cuenta se guarda en ella; sin cuenta, en el navegador. Requisitos: R182, R176.

## 5. Pantallas angostas

- [ ] 5.1 T023, Tres partes y barra inferior (D241): Por debajo de 1024 px: «Buscar», «Horario» y «Mis materias», con los créditos a la vista. Cada parte conserva su posición. El campo de búsqueda aprende a moverse con la página. Requisitos: R043, R081.
- [ ] 5.2 T024, Semana, vista previa y gestos en el celular (D242, D243): CompactWeek con color y siglas, y format/initials.ts. Elección de día o semana, que se recuerda. «Ver en mi horario» con su panel, mantener presionado, y deslizar entre días. Requisitos: R043, R081, R036.

## 6. Comparar, movimiento y cierre

- [ ] 6.1 T025, Comparar dos horarios (D235): Vista aparte en /planificador/comparar/:a/:b, con dos calendarios de solo lectura sobre los mismos días y horas, y format/compare.ts para las diferencias. Requisitos: R180.
- [ ] 6.2 T030, Movimiento y peso (D244, D245): Fundido al cambiar de horario y de vista, contador gradual, y aviso de cruce con la clase resaltada. Separar lo que dice D245 y agregar la prueba que mide la carga inicial. Requisitos: R058.
- [ ] 6.3 T026, Documentar el código: El código se documenta al escribirlo, en cada tarea. Aquí se revisa todo el cambio de una vez. /** */ es para quien usa algo, en todo lo que se exporta, salvo que el nombre ya lo diga todo. // es para quien lo modifica. El comentario dice lo que el código no muestra: por qué se hizo así, qué significa un null, si un límite se incluye y qué errores lanza. Requisitos: R030, R036, R037, R038, R039, R040, R043, R058, R081, R163, R170, R171, R172, R173, R174, R175, R176, R177, R178, R179, R180, R181, R182.
- [ ] 6.4 T027, README y guía visual: Actualizar el mapa del código, las rutas, la migración y las pruebas en el README. Sumar a la guía visual los estados de los créditos, la ventana, las pestañas y la barra inferior. Requisitos: R037, R040, R043, R058.
- [ ] 6.5 T028, Medidas y accesibilidad: Repetir sobre el código final las medidas que pueden haber cambiado, sin nada más corriendo. Requisitos: R030, R058, R081, R174.
- [ ] 6.6 T029, Verificación final (D247): Traer develop a la rama y resolver lo que haga falta, también si ya entró la feature 15. Copiar la base local, reconstruir Docker y recorrer la aplicación. Requisitos: R030, R036, R037, R038, R039, R040, R043, R058, R081, R163, R170, R171, R172, R173, R174, R175, R176, R177, R178, R179, R180, R181, R182.
