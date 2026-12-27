# Design

## Context

Feature 12-planner-experience. El funcional (revisión 3) agrega R037 a R040, R043 y R170 a R182, y cambia R030, R036, R058, R081 y R163. Están en `functional/functional.md`, `proposal.md` y los delta specs `planner-web`, `schedule-planner`, `academic-catalog` y `design-system`.

**Base:** la rama está en `afb53ea`, el mismo commit de `develop`, con las features 8 a 11, 13, 14 y 16.

**Numeración:** la feature 16 llega hasta D199, y D200 a D219 quedan para la feature 15. Esta empieza en **D220** y usa la migración **`0005`**, que estaba reservada.

Siguen vigentes las decisiones anteriores, salvo estas:

| Decisión | Qué cambia aquí |
| --- | --- |
| D040 (feature 11) | Sigue habiendo un solo punto de salida para los cambios del horario. Ahora también anota cómo deshacerlos (D229) |
| D041 (feature 11) | La página de inicio también se descarga al abrirla (D245) |
| D059, D062 (feature 8) | Sube la versión del cursor, y el tipo y la facultad admiten varias opciones (D227) |
| D180, D181 (feature 16) | El clic en una clase abre una ventana (D232), y por debajo de 1024 px hay tres partes en lugar de una hoja (D241) |
| D187 (feature 16) | El horario de invitado pasa a la cuenta en una sola petición (D230) |
| D190 (feature 16), la forma de guardar | Un bloque de varios días se guarda en una sola petición. El formulario no cambia (D223) |
| D199 (feature 16) | Las pestañas ocupan el lugar del nombre y del menú «Horarios» (D233) |

Estado que condiciona el diseño:

- `schedule_groups` exige un grupo. Su llave es (horario, grupo) y ordena las materias por fecha de agregado.
- `Schedule` es la única forma de cambiar un horario. Cada método revisa el resultado completo, y `optionsFor` dice qué grupos se pueden elegir (R035).
- Enviar un horario a la búsqueda hoy siempre filtra por cruces, y no hay forma de solo contar.
- La interfaz guarda un bloque de varios días con una petición por cada hora. Si algo falla, intenta devolver lo que alcanzó a guardar.
- `openReport` y la carrera que ofrece un grupo solo salen en la búsqueda, no en el horario.
- La tarjeta de un grupo es un solo botón, así que no puede tener otros botones adentro.
- La ficha de invitado guarda en el navegador la materia y el grupo completos.
- La dirección ya funciona con React Router, sin el modo que trae transiciones propias.

### Pruebas previas

Se hicieron el 26-dic-2026, en copias temporales o en memoria, sin escribir en el repositorio. Las de base de datos usan PostgreSQL en memoria (PGlite) y una oferta inventada del tamaño real: 2.325 materias, 6.043 grupos y 11.944 clases.

| Prueba | Resultado |
| --- | --- |
| Migración sobre una base que ya tiene la `0008` y un horario de cuatro materias | Conserva las cuatro, con sus grupos y colores, en el mismo orden |
| La misma migración en su orden, en una base nueva | Queda el mismo esquema que en la anterior |
| Dejar una materia sin grupo, repetirla, usar una que no existe o ponerle el grupo de otra | Se acepta la primera y la base rechaza las otras tres |
| Contar los grupos que sirven en una página de 30 materias (357 grupos), con un horario de 7 | p95: 12 ms de base de datos y 3 ms de reglas |
| Lo mismo con 50 materias, incluidas las de más grupos | 13 ms y 4 ms |
| Lo mismo con 500 materias (3.289 grupos) | 57 ms y 25 ms |
| Peso de la carga inicial, comprimida y sin letra | 174,1 KB |
| Lo mismo si inicio, ingreso, registro, exportar y los diálogos del horario se descargan al usarlos | 168,6 KB |

Lo que **no** se ha probado y se mide al implementar: el tiempo por HTTP en PostgreSQL real, el peso de lo que se agrega, la fila de botones a 1024 px, y el fundido entre vistas en los tres navegadores.

## Goals / Non-Goals

**Goals**

- Que las reglas sigan en un solo lugar, el servidor, con cuenta y sin ella.
- Que deshacer devuelva el horario exacto, y nunca borre un cambio hecho en otra ventana.
- Que cada cambio se guarde completo o no se guarde.
- No pasar de 200 KB de carga inicial ni de 300 ms por búsqueda.
- No agregar dependencias.

**Non-Goals**

- Historial de cambios en el servidor, o deshacer desde otro equipo.
- Que dos personas o dos ventanas editen el mismo horario a la vez.
- Cambiar los formularios, la impresión o los archivos exportados.

## Decisions

### D220 — Una materia sin grupo es una fila de `schedule_groups` sin `group_id`

La migración `0005_subjects_without_group.sql`:

- `schedule_groups.group_id` admite `NULL`, y la llave pasa a ser (`schedule_id`, `subject_id`). La regla de una sola vez por materia (R019) queda en esa llave.
- La relación con `course_groups` se conserva: solo se revisa cuando hay grupo. `subject_id` gana su propia relación con `subjects`.
- `position` guarda el puesto en la lista. Las filas que existen se numeran en el orden que tienen hoy.
- `schedules.version` empieza en 0 y sube con cada cambio de contenido (D223). El nombre y las notas no la suben.
- Un índice por `group_id`, que antes daba la llave, para la carga de la oferta.

Elegir, cambiar o soltar el grupo actualiza la misma fila, y así la materia conserva su color y su puesto.

La migración solo cambia estas dos tablas, y por eso da igual que se aplique antes o después de la `0006` a la `0008`. Quitar grupos de la oferta (`--prune`) sigue respetando los que están en un horario.

**Alternativa:** otra tabla para las materias sin grupo. Se descarta: habría que mover la fila en cada cambio, y la regla de no repetir materia quedaría repartida en dos tablas.

### D221 — `Schedule` conoce las materias sin grupo

`Schedule` recibe `ungrouped`, con el id, el nombre, los créditos y el color de cada una, y suma estos métodos:

| Método | Qué hace | Rechazos |
| --- | --- | --- |
| `addSubject(materia, color)` | La agrega sin grupo, al final | `SUBJECT_ALREADY_IN_SCHEDULE`, `SUBJECT_LIMIT_REACHED` |
| `changeGroup(materia, grupo)` | El de hoy. Ahora también le pone grupo a una que no tiene | Los mismos de agregar un grupo |
| `releaseGroup(materia)` | La deja sin grupo | — |
| `recolorSubject` y `removeSubject` | Sirven con grupo y sin él | — |
| `restore(contenido)` | Reemplaza materias y bloques (D223) | Los de cada regla |

- Todos empiezan por `ensureOpen`, así que en un semestre anterior responden `SEMESTER_CLOSED`.
- `optionsFor` trata una materia sin grupo como si no estuviera, y devuelve además el código de la regla y los cruces, no solo el mensaje.
- **Tope de créditos:** solo cuentan las que tienen grupo. Se revisa al agregar una materia con grupo o al ponerle uno a la que no tenía. Mover un bloque, o cambiar entre grupos de la misma materia, no sube los créditos y ya no se rechaza por el tope. Hoy sí se rechazaría en un horario excedido, y R172 pide que se pueda seguir usando.
- **Máximo de 30 materias por horario, con grupo o sin él.** Es el límite que ya tiene el horario de invitado. Sin él, una cuenta podría guardar la oferta completa.

### D222 — Rutas por materia

| Ruta | Para qué | Respuesta |
| --- | --- | --- |
| `POST /schedules/:id/subjects` | Agregar sin grupo: `subjectId` y `color` | 201 con el horario |
| `PATCH /schedules/:id/subjects/:subjectId` | Cambiar el color | 200 |
| `DELETE /schedules/:id/subjects/:subjectId` | Quitar la materia, con grupo o sin él | 200 |
| `PUT /schedules/:id/subjects/:subjectId/group` | Elegir o cambiar el grupo. Ya existe | 200 |
| `DELETE /schedules/:id/subjects/:subjectId/group` | Sacar del calendario | 200 |

- Una materia que no existe o no tiene grupos en el semestre responde 404.
- Las rutas `/groups` siguen iguales. Agregar un grupo de una materia que ya está sin grupo responde `SUBJECT_ALREADY_IN_SCHEDULE`, porque lo que corresponde es elegirlo.
- El horario conserva `entries`, solo con las que tienen grupo, y suma `ungrouped`. Cada una trae su `position`. Por eso el calendario, la impresión y los archivos exportados las dejan por fuera sin cambiar nada.
- En la lista de horarios, los créditos y la cantidad de grupos cuentan solo las que tienen grupo.

### D223 — Un horario se puede reemplazar completo, en una sola operación

`PUT /schedules/:id/contents` recibe `version`, las materias en orden (`subjectId`, `groupId` o `null`, y `color`) y los bloques. `Schedule.restore` revisa todo con las reglas de siempre, y se guarda completo o no se guarda nada.

- **`version` es la que tenía el horario cuando la interfaz lo leyó.** Si ya cambió en otra ventana, responde 409 con el código nuevo `SCHEDULE_CHANGED` y no toca nada.
- El repositorio escribe solo las diferencias. Un bloque que sigue en el horario conserva su id, y uno que vuelve después de borrarlo recibe otro.
- El tope de créditos se revisa solo si el total sube. Así se puede deshacer un cambio de color en un horario excedido.
- Hasta 30 materias y 168 bloques, que son las horas de la semana: más no caben sin cruzarse. Un horario guardado no tiene otro límite de bloques, así que cualquiera se puede deshacer.

Lo usan tres cosas:

1. **Deshacer y rehacer** (D229).
2. **Los bloques de varios días.** Hoy son varias peticiones, con un arreglo para cuando falla la mitad. Pasa a ser una, y ese arreglo se quita. R162 se sigue cumpliendo: nunca queda una parte guardada. Si responde `SCHEDULE_CHANGED`, la interfaz trae el horario y lo intenta una vez más.
3. **Pasar el horario de invitado a la cuenta** (D230).

**Alternativa:** deshacer con la operación contraria de cada una. Se descarta: volver a crear un bloque le cambia el id y daña los pasos anteriores, una actividad de tres días necesitaría tres peticiones, y no habría cómo notar un cambio hecho en otra ventana.

### D224 — Duplicar

`POST /schedules/:id/duplicate` responde 201 con la copia. En una transacción bloquea a la persona, como al crear (R016), revisa el máximo de cinco y copia las filas con sus grupos, colores, puestos, bloques y notas.

- El servidor pone el nombre: «Copia de» y el original, recortado a los 60 caracteres que admite un nombre.
- No vuelve a revisar cruces ni créditos: una copia de un horario que existe siempre se puede crear, aunque esté excedido.

### D225 — Créditos, reportes y carrera en las respuestas

- Cada horario y la validación sin sesión traen `credits`: el estado (`NORMAL`, `NEAR`, `FULL` o `EXCEEDED`), cuántas materias están sin grupo y cuántos créditos sumarían. El estado sale de una función pura junto a `MAX_CREDITS`, con el límite de 18 como constante. `totalCredits` y `maxCredits` siguen igual.
- `GroupView` suma `project`, la carrera que lo ofrece, y `openReport`, y los traen también los grupos de un horario y los de una materia. La condición de `openReport` queda en una sola constante SQL, la que hoy usa la búsqueda. Solo dice sí o no (R054).
- En un horario de otro semestre, `openReport` es siempre falso.

### D226 — Contar los grupos que sirven con las mismas reglas, no con otra consulta

La cantidad sale de `Schedule.optionsFor`, el mismo método que responde al abrir la materia. Así las dos respuestas no se pueden contradecir (R178). Una consulta liviana trae todos los grupos de las materias pedidas, solo con sus horas, y las reglas corren en memoria.

Cada materia recibe cuántos grupos tiene, cuántos se pueden elegir, contando el elegido, y si no sirve ninguno, por cuál regla: `CREDIT_LIMIT_EXCEEDED` o `SCHEDULE_CONFLICT`.

- La búsqueda lo incluye si se pide (D227).
- `POST /schedules/:id/selectable` y `POST /planner/selectable`, para invitados, responden solo las cantidades de hasta 500 materias. Los usa la interfaz cuando cambia el horario, sin repetir la búsqueda. Aunque sean `POST`, no guardan nada.

**Alternativa:** contarlo en SQL dentro de la búsqueda. Ahorraría unos milisegundos, pero repetiría en otro lenguaje las reglas de cruces y créditos.

### D227 — Búsqueda

| Parámetro | Cambio |
| --- | --- |
| `type`, `faculty` | Listas separadas por comas. Un solo valor sigue funcionando. Ninguna facultad tiene comas en su nombre |
| `subjectId` | Nuevo, una lista. Limita la búsqueda a esas materias (D238) |
| `onlyCompatible` | Nuevo. `true` por defecto, como hoy. Con `false`, el horario no descarta grupos |
| `counts` | Nuevo. Con `true` agrega las cantidades de D226. Exige un horario |
| `ungroupedIds` | Nuevo, una lista de hasta 30. Las materias sin grupo de un invitado. Cuentan para el máximo de materias, y sin ellas la cantidad no coincidiría con el estado de los grupos (R174, R178) |

- Cada materia trae `section`: el número del semestre, `ELECTIVES`, `UNPLACED` o `null`. Sale del orden que ya calcula `planMembers`. Es `null` sin un plan guía, y también si ese plan no tiene ningún semestre registrado: en ese caso la lista sale por nombre.
- Ese último caso cambia el orden, y por eso sube la versión del cursor. Uno anterior responde 400, como cualquiera que no corresponde.
- Los rechazos y su orden no cambian: 401, 404 y 400 (D061).

### D228 — Prerrequisitos de una materia

`GET /catalog/subjects/:id/prerequisites?studyPlanId=12,15` es pública. Devuelve una entrada por cada plan pedido que tenga prerrequisitos registrados para esa materia, con el plan y la lista. Usa la regla de R134: en una carrera completa, solo si sus planes coinciden. Un plan sin datos no sale en la respuesta, y la interfaz no dice nada sobre él.

Se pide al abrir la materia y se recuerda mientras Nexo siga abierto. La ruta que ya existe devuelve el plan entero, que es mucho más de lo que se necesita.

### D229 — Deshacer y rehacer

`state/history.ts` guarda por cada horario cómo estaba antes de cada cambio: materias con su grupo y color, y bloques. Deshacer envía el estado anterior a `PUT /contents` (D223).

- **Una sola entrada:** todo cambio pasa por `send`, en `state/planner.ts`. Ahí se anota lo que había antes, solo si el servidor lo aceptó. Las vistas no saben nada del historial.
- **Cambios en otra ventana:** el historial vale mientras la versión del horario sea la que dejó el último cambio propio. Si llega otra, se vacía, para no devolver algo que otra ventana modificó. Con `SCHEDULE_CHANGED` se explica, y se muestra el horario como está.
- **Dónde vive:** en `sessionStorage`, que se conserva al recargar y se borra al cerrar la pestaña. Guarda 50 pasos por horario. Al cerrar sesión, o al eliminar un horario, se borra lo suyo.
- **Teclado:** no responde si el foco está en un campo, ni con un diálogo abierto.
- **Aviso:** `toast` acepta una acción, con el botón de la pieza de avisos que ya se usa. Con acción dura 9 segundos, para que alcance a usarse.
- Un cambio nuevo borra lo que se podía rehacer. No se anota lo que no cambió nada.

### D230 — Horario de invitado

- El formato guardado suma `ungrouped` y `version`, los dos opcionales: lo que ya está en los navegadores se sigue leyendo.
- `validate` y `options` aceptan `subjectIds`, las materias sin grupo.
- El estado de los créditos llega con `validate`. Se pide al abrir y después de cada cambio. Quitar una materia sigue funcionando sin conexión: hasta que el servidor responda, el contador muestra los números sin estado.
- El grupo guardado suma la carrera que lo ofrece. No guarda si tiene reportes, porque cambia: la ventana de la clase lo pregunta al abrirse.
- Deshacer funciona igual, con `validate` antes de guardar.
- **Paso a la cuenta:** crear el horario y llenarlo con `PUT /contents`, en lugar de una petición por materia y por bloque. Se conservan las protecciones de D187.

### D231 — Agregar una materia sin elegir grupo

El botón «Agregar» usa la cantidad que ya trae la ficha:

- Si solo un grupo sirve, pregunta al servidor cuál es, la agrega con ese y lo avisa.
- En cualquier otro caso la agrega sin grupo. Si no sirve ninguno, lo dice.
- Si la cantidad todavía no se sabe, primero la pide.

«Mis materias» une `entries` y `ungrouped` por `position`. La ficha sin grupo usa la misma pieza que las demás, con «Sin grupo» en el lugar del docente y las horas.

### D232 — Ventana de una clase

Una sola pieza, `ClassDetails`, muestra los datos y recibe las acciones que apliquen. La usan el planificador, un horario anterior y la comparación, y reemplaza a `EntryDialog`.

- **Desde 1024 px** es un popover junto a la clase, sin bloquear lo demás. Se ubica con la clase como referencia, cambia de lado si no cabe y se desplaza por dentro si es más alto que la pantalla.
- **Por debajo**, es una hoja con el `Dialog` de Nexo.
- «Color» cambia el contenido de la misma ventana, con un botón para volver. Así no hay un panel dentro de otro.
- Al cerrarla, el foco vuelve a la clase. Si la acción la quitó del calendario, pasa al calendario.
- Se abre de inmediato con lo que ya se sabe. Los prerrequisitos llegan después, en su propio renglón.
- «¿Algo está mal?» usa el formulario de reporte que ya existe, con la clase que se tocó.

### D233 — Pestañas de los horarios y fila de botones

- Las pestañas usan la pieza `Tabs`, la misma de la columna. Las flechas mueven el foco y Enter abre, para no cargar un horario por cada flecha.
- El menú de la pestaña abierta es un botón aparte, junto a ella: renombrar, duplicar y eliminar.
- Cuando no caben, la tira de pestañas se desplaza por dentro. La abierta siempre queda a la vista, los nombres largos se recortan con puntos, y el completo se lee al pasar el cursor.
- Entre 1024 y 1279 px, el espacio de trabajo mide unos 680 px. Ahí «Deshacer», «Rehacer» y «Comparar» son solo íconos, con su nombre al pasar el cursor y para lectores de pantalla. Quedan cerca de 280 px para las pestañas.
- Por debajo de 1024 px se conserva el menú de hoy, con «Duplicar».

### D234 — Direcciones

| Dirección | Qué muestra |
| --- | --- |
| `/planificador` | El último horario usado |
| `/planificador/12` | Ese horario |
| `/planificador/comparar/12/15` | Los dos, lado a lado |

- Las dos primeras son la misma ruta, así que cambiar de horario no vuelve a armar el planificador ni la búsqueda.
- R039 pide que la dirección cambie con el horario, y R176 que no lleve datos del horario. Se cumplen las dos: el número solo sirve a su dueño. Si otra persona abre ese enlace, no se le dice de quién es: ve la misma búsqueda, con su propio horario.
- La búsqueda usa `q`, `sede`, `plan`, `dias`, `franja`, `tipo`, `docente`, `grupo`, `facultad` y `caben`. Los planes van con su código, como `020` o `020-335`, que no cambia al volver a cargar los datos.
- Leer y escribir la dirección son dos funciones puras. Lo que no se reconoce se ignora y se devuelve en una lista, para avisarlo.
- Un filtro **reemplaza** la dirección actual, no agrega un paso al historial. Si no, habría que pulsar Atrás una vez por cada filtro para salir. Cambiar de horario y comparar sí agregan un paso.
- Al abrir, manda la dirección. Si no trae filtros, se conservan los que había. Si no había, se usa la carrera de la cuenta o la recordada.

### D235 — Comparar

Es una vista aparte, que se descarga al abrirla. Reutiliza el calendario en modo de consulta.

- `Calendar` recibe la semana desde afuera, y los dos usan la que cubre a ambos.
- Las diferencias salen de una función pura, `format/compare.ts`: qué materias están solo en uno y cuáles tienen otro grupo. Cuenta también las que están sin grupo, y solo compara ids. No es una regla del horario.
- En el calendario, cada clase distinta lleva un borde y un texto, «Solo aquí» u «Otro grupo». La lista va debajo.
- «Seguir con este» abre `/planificador/<id>`. Con un solo horario, el botón explica que hacen falta dos y ofrece duplicarlo.

### D236 — Contador de créditos

`CreditMeter` recibe el estado del servidor y muestra un texto y un color por cada uno, con los colores de la guía. Las materias sin grupo y las que no tienen créditos registrados van aparte. El número avanza en 200 ms. Para un lector de pantalla hay un texto oculto, que solo cambia al final.

### D237 — Filtros

- El estado de la búsqueda suma los siete filtros. `SearchBar` se divide: el campo se queda ahí, y los filtros pasan a su propio archivo.
- Días, franjas y tipos son botones que se marcan. Sede, plan y facultad usan `MultiSelect`, que ya existe. Docente y grupo son campos de texto, y esperan la misma pausa que la búsqueda.
- «Más filtros» se abre solo si uno de los de adentro ya está puesto.
- Quitar el último plan quita también el tipo y lo avisa, igual que hoy con las sedes.
- Con «que quepan en mi horario», un cambio del horario vuelve a pedir lo que ya estaba cargado y lo reemplaza de una vez, sin llevar la lista al comienzo.

### D238 — Grupos de una materia

- **Tarjeta:** pasa a ser un contenedor. Un botón la cubre completa y elige el grupo, y «Ver en mi horario» y «¿Algo está mal?» van por encima, como ya se hace en la ficha de la materia.
- **Orden:** elegido, disponibles y bloqueados. Se calcula cuando llegan los estados al abrirla, y se conserva hasta que se cierra.
- **Los que no cumplen los filtros:** la búsqueda devuelve los que cumplen, y la consulta de grupos los trae todos. Los que sobran van plegados. El elegido nunca se pliega.
- **Filtro rápido:** aparece con más de ocho grupos. Pide la misma búsqueda, limitada a esa materia (`subjectId`), con los días, la sede y el docente. Así usa las reglas de R030 sin repetirlas en la interfaz.
- **Clase en otra sede:** la consulta de grupos acepta `campusId` y marca cada clase con la función que ya usa la búsqueda.
- **Cruces:** cada grupo bloqueado trae con qué se cruza (D221). Con eso se resalta la clase en el calendario.

### D239 — Seguir cargando, y mantener las cantidades al día

- Un observador al final de la lista pide la página siguiente con `nextCursor`. También hay un botón «Mostrar más», para el teclado y para reintentar.
- Cada búsqueda tiene un número. Una página que llega tarde, de una búsqueda anterior, se descarta.
- Las fichas fuera de la pantalla no se dibujan (`content-visibility`), para que cientos de materias no hagan lenta la lista.
- Cuando cambia el horario se piden solo las cantidades de las fichas cargadas, de a 500. Mientras llegan se ven las de antes.
- Los títulos de semestre salen de `section`, cuando cambia de una materia a la siguiente.

### D240 — «¿Qué estudias?» y la carrera recordada

- La pregunta va encima de la búsqueda, con el `Combobox` que ya existe y solo las carreras completas.
- Sale si no hay carrera en la cuenta, en la dirección ni en el navegador, y si no se ha respondido antes.
- Con cuenta se guarda con `PUT /me/study-plan`, que ya existe. Esa ruta quita las materias aprobadas que no son del plan, pero solo se llama si la cuenta no tiene ninguno, así que no hay nada que perder.
- `localStorage` recuerda la carrera y si ya se preguntó. Es un número de plan, no un dato personal.

### D241 — Tres partes por debajo de 1024 px

- Un solo estado, `part`, dice qué se ve: `search`, `schedule` o `mine`. Desde 1024 px, el calendario está siempre y `part` decide la pestaña de la columna. Por eso, al girar el equipo no se pierde nada.
- Las tres partes siguen en la página, y se ocultan las que no se usan. La posición de cada una se guarda al salir y se devuelve al volver.
- Se desplaza la página, no un recuadro: así la barra del navegador se recoge y el pie de página sigue al alcance. `useFollow`, que mueve el campo de búsqueda, aprende a trabajar con la página.
- La barra inferior es una navegación con tres botones y la cantidad de materias. Los créditos van encima de ella, siempre a la vista. Respeta el borde inferior de los teléfonos sin botón.
- Los avisos salen por encima de la barra, y cada parte deja al final el espacio que ella ocupa.

### D242 — Semana en pantallas angostas

- Entre 768 y 1023 px se usa la semana completa de hoy.
- Por debajo de 768 px, `CompactWeek` dibuja columnas con el color y la sigla de cada clase. A 360 px con seis días, cada columna mide unos 50 px. Con siete, y márgenes de 8 px, unos 45. Cada hora mide 44 px o más.
- Cada clase es un botón, y su nombre completo se anuncia. Debajo va la lista de siglas.
- `format/initials.ts` forma las siglas: las iniciales sin «de», «la» o «y», y con los números. Si dos coinciden, suma letras de la primera palabra, y al final un número.
- «Día» o «Semana» se recuerda en el navegador.

### D243 — Ver un grupo en el horario, y los gestos

- «Ver en mi horario» pasa a la parte «Horario» con la vista previa que ya usa el cursor. Abajo queda un panel con «Elegir este grupo» y «Volver». Si se cruza, el panel dice con qué y no deja elegirlo.
- Mantener presionada la tarjeta 500 ms hace lo mismo. Si el dedo se mueve más de 10 px, es un desplazamiento. Al soltar no se elige el grupo, y no sale el menú del navegador.
- Deslizar entre días exige 50 px de lado y que el movimiento sea más horizontal que vertical. Si empieza sobre un bloque personal, mueve el bloque, como hoy.
- Los dos gestos tienen un botón que hace lo mismo.

### D244 — Movimiento

- `ui/crossfade.ts` envuelve la transición del navegador (`startViewTransition`). Si no existe, o si se pide menos movimiento, aplica el cambio de una vez. Mientras dura, la página recibe los clics, y la cabecera no se anima.
- **Cambio de horario:** primero llega el horario y después se funde. Dentro del mismo horario sigue el movimiento de siempre.
- **Cambio de vista:** la transición congela la pantalla mientras se prepara lo nuevo. Por eso la vista se descarga antes, y se funde cuando ya está lista. Las vistas aparte pasan a una pieza propia que recuerda lo descargado, porque la de React espera un instante aunque ya lo tenga.
- **Grupo que se cruza:** la tarjeta se mueve 3 px a cada lado por 200 ms, y la clase queda resaltada 1,5 s. Con movimiento reducido solo se resalta.

### D245 — Peso

- Se descargan al usarlos: la página de inicio, los diálogos de ingreso y registro, los del horario, la impresión, la imagen, la comparación y `CompactWeek`.
- Hoy eso baja la carga de 174,1 a 168,6 KB, y deja unos 31 KB para lo nuevo. Calculo que se usan entre 15 y 20.
- Una prueba de navegador mide lo que descarga `/planificador` sin la letra, y falla si pasa de 200 KB. Corre en la CI con las demás.

### D246 — Piezas de Radix

Se usan solo `Popover` sin `modal`, `DropdownMenu` con `modal={false}`, `ToggleGroup`, `Toast` y `Tabs`. Son las que ya hay en `develop`. Los diálogos y las hojas usan el `Dialog` de Nexo. Las demás insertan estilos en la página, y la política de seguridad de la feature 15 los bloquea.

### D247 — Convivencia con la feature 15

- Está terminada en su rama, sin fusionar. Si entra antes, se trae `develop` antes del siguiente bloque y se corren las pruebas otra vez.
- Su prueba de Radix no incluye `Tabs`, que la feature 16 ya usa. Hay que agregarla ahí, con esta feature o sin ella.
- `src/` se toca en `planner`, `offer-search` y `catalog`. La feature 15 no cambia ninguno de los tres.

## Comprobaciones

| Requisito | Prueba |
| --- | --- |
| R170, R171, R172 | Unitarias de `Schedule` y del estado de los créditos. `planner.e2e`: cada escenario, la migración con horarios que ya existían y la eliminación de la cuenta. Un horario excedido permite quitar, mover bloques y cambiar de grupo |
| D223 | `planner.e2e`: reemplazar conserva puestos, colores e ids de bloques; un rechazo no cambia nada; una versión vieja responde 409. `test:db`: dos reemplazos a la vez en PostgreSQL real, y solo entra uno |
| R173, R179 | `planner.e2e` y `catalog.e2e`: reporte abierto, cerrado y de otro semestre, sin datos de quien lo envió. Los prerrequisitos se comparan con los del plan completo |
| R174, R178 | `offer-search-compat.e2e`: para cada materia de varios horarios, la cantidad coincide con el estado de sus grupos |
| R030 | `offer-search.e2e`: varios tipos y facultades, `subjectId`, y todas las páginas sin repetir |
| R037 | En navegador: cada escenario, en los bordes, a 360 px, en un semestre anterior y con el teclado |
| R038 | Unitarias del historial. En navegador: cada escenario, con cuenta y sin ella, recargando, y con dos ventanas |
| R039, R040, R180 | En navegador: cinco horarios con nombres largos a 1024 px, teclado, duplicar, eliminar y comparar. Unitarias de las diferencias |
| R043, R081 | En navegador: 360, 800 y 1023 px, con toque simulado. Se comprueba la posición de cada parte, los 44 px y que la barra no tape nada. Unitarias de las siglas, con los nombres de la oferta de prueba |
| R163, R176, R177, R181, R182 | En navegador: cada escenario. Unitarias de leer y escribir la dirección, con valores inválidos |
| R175, R044 | Unitarias del horario de invitado, con datos guardados por la versión anterior. En navegador: agregar, sacar del calendario y pasar a la cuenta |
| R036 | `groups`: orden fijo, plegados, otra sede y las que ya existen |
| R058 | `motion`: las pruebas de hoy, más el contador, el cambio de horario y de vista, y el aviso de cruce, con movimiento reducido y con el procesador seis veces más lento |

Además, al final de cada bloque:

- Todas las pruebas del servidor y de la interfaz, y la política SDD. Al cerrar, también los tres navegadores y accesibilidad con axe en cada vista y modo.
- R061 por HTTP en PostgreSQL real, con el medidor que ya existe, más casos con `counts`, varios tipos y facultades, y el máximo de `selectable`.
- El peso de la carga inicial (D245).
- La documentación del código nuevo, las respuestas y rechazos en Swagger, y el mapa del README.

Si una prueba que ya existe falla, se busca la causa. Solo se cambia si comprueba algo que el funcional cambió, como el clic en una clase, y se anota cuál fue.

## Risks / Trade-offs

- **[Deshacer en dos ventanas]** Podría borrar lo que se hizo en la otra → la versión lo impide. A cambio, la ventana que se quedó atrás pierde su historial.
- **[Deshacer necesita conexión]** También como invitado, porque el servidor revisa las reglas → se explica, y el historial se conserva para intentarlo otra vez.
- **[Deshacer en un horario excedido]** Quitar una materia y devolverla subiría otra vez los créditos por encima de 21 → se rechaza y se explica, como al agregarla.
- **[Volver atrás la versión]** Con materias sin grupo guardadas, el código anterior no sabe leerlas → hay que quitarlas antes. Está en el plan de migración.
- **[Peso]** Quedan unos 31 KB, y la feature 15 también agrega código → la prueba de D245 lo dice en cada PR. Si no alcanza, lo siguiente en separarse es el formulario de bloques, unos 3 KB.
- **[La fila a 1024 px]** Es lo más apretado → se arma primero, con cinco nombres largos. Si no cabe, «Bloque personal» y «Exportar» también pasan a ser íconos en ese ancho.
- **[Letra pequeña en la semana del celular]** Solo hay siglas → la lista de abajo, el nombre anunciado y la vista por día tienen todo.
- **[El fundido entre vistas]** Puede fallar distinto en cada navegador → es lo último que se agrega, y sin él todo funciona igual.
- **[Gestos que chocan con los del teléfono]** iOS usa el borde para ir atrás → el gesto no empieza en los 24 px del borde, y siempre hay un botón.
- **[Feature muy grande]** → seis bloques, cada uno completo y revisable por separado.

## Migration Plan

1. **Datos y reglas del servidor:** migración `0005`, `Schedule`, rutas por materia, reemplazar, duplicar y créditos (D220 a D225).
2. **Búsqueda del servidor:** cantidades, filtros con varias opciones, secciones y prerrequisitos (D226 a D228).
3. **Planificador:** historial, invitado, materias sin grupo, ventana de la clase, pestañas, direcciones y contador (D229 a D234, D236).
4. **Buscador:** filtros, grupos, carga continua y bienvenida (D237 a D240).
5. **Pantallas angostas:** partes, semana y gestos (D241 a D243).
6. **Comparar, movimiento, peso y cierre** (D235, D244, D245).

Los bloques 1 y 2 no cambian lo que ya usa la interfaz, así que Nexo funciona completo al terminar cada uno.

- **En una base que ya existe:** `db:migrate`. No hace falta cargar nada otra vez. Antes, en local, conviene una copia: el ejecutor no arranca si la base tiene una migración que el código no trae.
- **En Neon:** la misma secuencia, con la copia previa de D066.
- **Volver atrás:** revertir la PR, borrar las filas sin grupo y devolver la llave anterior, o restaurar la copia.

## Open Questions

Ninguna detiene el trabajo. Queda pendiente el issue de reserva de R170 a R182 y D220 a D247 que pide el README.
