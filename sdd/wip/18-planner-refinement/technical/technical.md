# Design

## Context

Feature 18-planner-refinement. El funcional (revisión 2, aprobado) agrega R183 a R189 y cambia R027, R028, R033, R036 a R039, R058, R143, R161 a R163, R176, R177 y R182. El porqué está en `proposal.md`.

**Base:** la rama está en `f44fc93`, el mismo commit de `develop`, con la feature 12 ya fusionada.

**Numeración:** la feature 12 llega hasta D247. Esta empieza en **D248**. No hay migraciones.

Siguen vigentes las decisiones anteriores, salvo estas:

| Decisión | Qué cambia aquí |
| --- | --- |
| D188 (feature 15), la demo | Los planes de Sistemas salen de los CSV del repositorio (D252) |
| D234 (feature 12), búsqueda en la dirección | Una dirección escrita antes de cerrar una sesión ya no se aplica (D250) |
| D239 (feature 12), títulos por semestre | Se separa lo que solo está en planes anteriores (D251) |
| D240 (feature 12), carrera recordada | Se olvida al terminar una sesión (D250) |
| D233 (feature 12) y D199 (feature 16), fila de pestañas | Pestañas fundidas con el panel, y las opciones dentro de la abierta (D262) |
| Avisos de 4 y 9 segundos (feature 11) | Todos duran 6 y se desvanecen (D249) |

Estado que condiciona el diseño:

- `.face > svg` está encima del botón de la ficha, que se extiende con `.name::after`. El clic cae en el `svg`.
- `planMembers` ya distingue lo que está fuera del plan guía (300) de lo que no tiene semestre (200). La búsqueda junta los dos en `UNPLACED`. El 300 también incluye materias que ningún plan trae.
- `measure.ts` calcula cuánto alto necesita cada clase sin preguntarle al navegador. Todo lo que cambie el relleno, el borde o el texto de un bloque debe cambiar ahí también.
- `swatch()` es la única fuente de los colores de una materia: calendario, fichas, selector de color, semana compacta e imagen.
- Las opciones del horario y «Nuevo horario» ya están fuera de `Tabs.List`. El problema de accesibilidad era del prototipo, y hay que evitarlo al meter el botón dentro de la pestaña a la vista.
- La política de seguridad no admite estilos en el HTML. Los que se ponen desde el código con `element.style` sí.

### Pruebas previas

Se hicieron el 27-dic-2026, en memoria o fuera del repositorio.

| Prueba | Resultado |
| --- | --- |
| Peso de la carga inicial, comprimida y sin letra | 188,6 KB: programa 176,5, estilos 11,6 y página 0,5. Quedan 11,4 |
| Cargar los planes 205, 325 y 335 de los CSV en una base en memoria, con `importAllPlans` | 0,1 s, sin errores: 99, 99 y 98 materias. 84 solo están en los dos anteriores |
| Códigos inventados de la demo contra los reales | `2011` y `2012` chocan con «Cartografía Temática» y «Fotografía» |
| Colores oscuros del bloque: hoy, en el prototipo y propuestos | La tabla de D261 |
| Contraste sobre la Aurora del prototipo en su punto más intenso, en claro | Texto gris 4,27, enlaces 4,30 y errores 3,97: no alcanza. Con el tono de D268: 4,89, 4,92 y 4,55 |
| El mismo punto en oscuro | Texto gris 6,06, enlaces 5,32 y errores 5,04 |

Lo que **no** se ha probado y se mide al implementar: la fila de pestañas a 1024 px, la semana completa con los márgenes nuevos en los tamaños de R081, y la respuesta de R058 con todo junto.

## Goals / Non-Goals

**Goals**

- Que cada cambio visual use una sola fuente: un bloque, una paleta, una pestaña.
- Que ninguna acción responda más lento que hoy, y no pasar de 200 KB (D269 y D270).
- Que nada de una sesión cerrada pueda volver, en ninguna pestaña del navegador.
- No agregar dependencias, y no tocar la política de seguridad.

**Non-Goals**

- Cambiar las reglas de cruces, créditos o búsqueda.
- Reemplazar piezas de Radix o el desplazamiento del navegador.
- Cambiar los datos de las pruebas que ya existen.

## Decisions

### Bloque 1: errores

### D248 — La flecha deja pasar el clic

`.face > svg` recibe `pointer-events: none`, y el clic llega al botón que está debajo. Se revisan todas las flechas: las de `Filters`, `PartsBar`, menús y «grupos que no cumplen» están dentro de su botón y responden; en `Combobox` ya se deja pasar; en `MultiSelect` se comprueba.

Las pruebas hacen clic en el centro del `svg` con el ratón, por coordenadas. `locator.click()` sobre el botón no sirve: pulsa el centro del botón, y por eso el error pasó.

**Alternativa:** mover el `svg` dentro del botón. Se descarta: cambiaría el nombre accesible y la medida de la ficha, sin ganar nada.

### D249 — El aviso lleva su propio reloj

Radix quita el aviso de golpe al cumplirse `duration`, y no tiene un estado intermedio. Se le pasa `duration={Infinity}` y el tiempo lo lleva un gancho en `ui/Toast.tsx`:

| Estado | Pasa a |
| --- | --- |
| Entero | A los `NOTICE_MS` (6000 ms), desvaneciéndose |
| Desvaneciéndose, `FADE_MS` (600 ms), con `opacity` | Al terminar, se quita |
| Detenido | Al retirarse, entero, con lo que le faltaba y al menos `LEAST_MS` (2000 ms) |

- Se detiene con `onPause` y continúa con `onResume`, de Radix. Ya cubren el cursor, el foco y cambiar de ventana.
- Si se estaba desvaneciendo, la animación se cancela y el aviso queda entero.
- Con movimiento reducido no hay desvanecido: a los 6 segundos se quita.
- `LONG_MS` desaparece. Un aviso nuevo sigue reemplazando al anterior.
- Mientras se desvanece sus botones funcionan, y su lugar en la columna se libera solo cuando se quita.

El reloj no usa estado de React, así que contar no redibuja nada.

### D250 — Una marca de visita separa a una persona de la siguiente

`state/visit.ts` guarda en `localStorage` un valor al azar, `nexo.visit`, que cambia **cada vez que termina una sesión**. No dice nada de la persona. Con esa marca se resuelven los cinco casos:

1. **Pantalla y navegador.** `endSession()` es el único camino para salir, vencer y eliminar la cuenta. Ahí se vacía la búsqueda, se descartan las respuestas que vienen en camino, se borra `nexo.career`, se olvida a quién ya se le puso la carrera y cambia la marca. Al salir o eliminar también se borra `nexo.currentSchedule`; al vencer se conserva (R044).
2. **Dirección y botón Atrás.** El planificador anota la marca en `history.state` de cada paso que escribe. Un paso con una marca distinta a la actual es de otra visita: se ignora su búsqueda y la dirección se limpia. Un enlace compartido llega sin marca y se aplica, como hoy.
3. **Otras pestañas.** Escuchan el cambio de `nexo.visit` con el evento `storage` y terminan su sesión igual, sin volver a cambiar la marca. Una pestaña que el navegador tenía congelada la compara al volver (`pageshow`).
4. **Lo que está en React.** Las materias abiertas, los filtros a medio escribir y los desplazamientos viven en `PlannerPage`. Su contenido lleva `key={visit}` y se vuelve a crear.

5. **Una pestaña vieja descubre tarde que su sesión terminó, y en otra ya se ingresó de nuevo.** Puede pasar si estaba congelada, o si otra persona ingresó encima. Esa pestaña **se limpia solo a sí misma**: su cuenta, su búsqueda y sus pasos del historial. No cambia `nexo.visit`, no borra la carrera ni el horario recordado, no quita la marca de sesión y no llama al servidor, así que las demás pestañas siguen igual. Lo sabe por dos señales: la marca guardada ya no es la que ella conocía, o la cookie devuelve la cuenta de otra persona. Si la sesión nueva es de la misma persona, sigue con ella sin avisar, como hoy.
   - Ingresar, confirmar el correo, renovar y cerrar usan el mismo turno entre pestañas (`navigator.locks`, que hoy solo usa la renovación). Así la respuesta tardía de una sesión vieja no puede borrar la cookie de la nueva.
   - Cada paso del historial lleva la marca de la visita y un número propio de la pestaña. Al limpiarse sola sube solo ese número.

El horario de invitado (`nexo.guest`) no se toca.

**Alternativa:** borrar cada cosa por separado. Se descarta: el historial del navegador no se puede recorrer ni borrar, y sin una marca el botón Atrás devolvería la búsqueda.

### D251 — `outsidePlan`: un dato nuevo, sin cambiar los que hay

- `planMembers` distingue dos casos que hoy comparten el 300: **300**, solo en otros planes con número de la carrera; **250**, en ningún plan con número. Con un plan elegido no cambia nada.
- Cada materia de la búsqueda suma `outsidePlan: boolean`. `section` sigue respondiendo `UNPLACED` en los tres casos (200, 250 y 300), así que quien no lea el dato nuevo ve la misma lista. Solo cambia el orden dentro de ese grupo: lo de planes anteriores va al final.
- La interfaz pone el título «De planes anteriores», con «No están en el plan vigente» debajo, cuando `outsidePlan` es cierto.
- El aviso de varios planes vigentes sale de la lista de planes que la interfaz ya tiene. Trae un botón por plan, que elige ese plan con `filterByPlan`.
- El cursor de la búsqueda no cambia de forma, porque ya lleva la posición.

**Alternativa:** un valor nuevo en `section`. Se descarta: una pestaña abierta con la versión anterior escribiría «Semestre OUTSIDE».

### D252 — La demo tiene su propio catálogo

`scripts/lib/demo-catalog.mjs` prepara la base de la demo:

1. Sedes y carreras de `migrations/seed/reference.sql`.
2. Los planes 205, 325 y 335 con `importAllPlans`, el mismo código que carga los de producción. Así los datos no se copian ni se transcriben.
3. Una oferta ficticia y determinista sobre esas materias: docentes «Docente demo», horarios y salones inventados, y grupos para las del 335 y para unas quince que solo están en los anteriores, con «Lógica» entre ellas.
4. Las materias de Industrial de hoy, inventadas, con códigos que no existen en ningún CSV.

`demo.mjs` arma el horario de ejemplo por código y no por nombre, porque hay nombres que solo cambian en una mayúscula.

`test/fixtures/demo_catalog.sql` **no cambia**: lo usan casi todas las pruebas, y rehacerlo obligaría a reescribirlas y a perder su valor como comparación.

La prueba de la demo compara cada semestre, materia por materia, con `plan-020-335.csv`: código, nombre, créditos y tipo.

### Bloque 2: tarjetas y textos

### D253 — La ficha: nombre, créditos y grupos

- `SubjectCard.tsx` deja una sola pieza, `Facts`, para «Buscar» y «Mis materias»: `3 créditos · 12 grupos` con los números en `--size-section` y peso 700. Debajo, en pequeño, cuántos sirven o el grupo elegido. Sin créditos registrados dice «Sin registrar».
- «Mis materias» no tiene hoy el total de grupos. Al cambiar el horario ya se piden las cantidades de las fichas de la búsqueda (`selectable`, hasta 500): las materias propias van en **esa misma petición**, de primeras. No hay rutas ni peticiones nuevas. Mientras llega, la línea reserva su lugar y nada salta.

### D254 — Los códigos, en tres sitios y con una regla

- Se quitan de las fichas, de los prerrequisitos y de la lista en pantalla de `SchedulePage`.
- Quedan en `ClassDetails`, en `ScheduleTable` cuando lleva `compact` (la hoja impresa) y en «Administrar».
- `format/homonyms.ts` es una función pura: recibe las materias de una lista y devuelve, solo para las que se llaman igual sin contar mayúsculas ni tildes, qué mostrar: la carrera, y también el código si la carrera se repite. Se calcula sobre todo lo cargado, y se rehace al llegar otra página.
- La búsqueda por código y por SNIES es del servidor y no cambia. El campo lo sigue diciendo: «Nombre, código o SNIES».

### D255 — Los cruces, un renglón por materia

`format/crossings.ts`, función pura, agrupa los `conflicts` que ya trae cada grupo:

- El otro elemento es el que no es la materia que se está comparando. Se agrupa por tipo e id, no por nombre.
- Los días con las mismas horas se juntan: «Mar y Jue, 16:00 a 18:00». Con horas distintas, cada una se dice una vez: «Mar, 16:00 a 18:00 · Jue, 14:00 a 16:00».
- El renglón lleva el punto del color de la materia, su nombre y el tramo. Es una lista (`ul`) con un título para el lector de pantalla, «Se cruza con».
- Un grupo que no se puede elegir por créditos no trae cruces: conserva su texto, en el color normal.
- Solo la marca «Se cruza», con su ícono, usa `--danger`.

### D256 — Cursor del campo y ventana de la clase

- `CareerQuestion` marca su `Combobox` con una clase propia, y el estilo pone `cursor: pointer` mientras `aria-expanded` es `false`. Los demás campos usan el mismo componente y no cambian.
- «Sacar del calendario» lleva la explicación adentro, en una segunda línea más pequeña, unida con `aria-describedby`. El nombre del botón no cambia, para que se pueda pedir por voz. Los cuatro botones quedan en un solo contenedor.

### D257 — El SGA, con su nombre completo la primera vez

- El texto completo vive en una constante, `SGA`, para no escribirlo de varias maneras.
- El aviso de arriba está en todas las vistas y suele ser la primera mención. Donde se puede cerrar o no sale, la primera es la del contenido. Por eso no se decide a mano: una prueba recorre cada vista, con el aviso y sin él, y comprueba que la primera vez que aparece «SGA» sea dentro de «Sistema de Gestión Académica (SGA)».
- La guía suma una frase: qué es el SGA, y que Nexo no es oficial. La dirección `/guia` no cambia.

### D258 — «Créditos por asignatura» depende del total, no de la búsqueda

`Credits` pide primero el total sin texto, y ese total decide si la sección existe. La lista filtrada va aparte, así que buscar algo que no está no la esconde. Mientras llega la primera respuesta no se muestra nada. Si falla, se ve el error con «Reintentar». Al registrar la última, sale el aviso y el foco va al título de la página.

### Bloque 3: planificador

### D259 — El horario es un panel, sin quitarle espacio a la semana

- Desde 1024 px, `.work` tiene margen a la derecha y abajo, y el calendario va en `.panel`: fondo `--surface`, esquinas de 14 px, borde de 1 px y una sombra suave.
- **El alto se compensa:** la pestaña se une al panel y desaparecen los 10 px que las separaban. El margen de abajo y el relleno del panel salen de ahí y de los 12 px que hoy hay arriba. A 1366 por 650, el calendario debe quedar con un alto igual al de hoy, con 4 px de diferencia a lo sumo.
- **El ancho** pierde cerca de 5 px por día a 1366. Lo decide `WeekFit`, que ya acomoda la letra.
- Si R081 no se cumple en alguno de sus tamaños, se reduce el margen, nunca la letra ni los datos.
- La columna pierde `--sunken` y su borde. La barra del buscador es transparente arriba del todo y toma `--background` y su línea solo cuando hay fichas debajo: sin eso se leerían encima. `useFollow` ya sabe cuándo pasa, y lo anota en un atributo sin redibujar.

### D260 — El bloque Nodo es una sola pieza

- `Calendar.module.css` define el bloque una vez: esquinas de `--radius`, sin borde, y el punto de 8 px como `::before` del nombre. No agrega elementos a la página.
- `measure.ts` cambia con él: `SIDE_BORDERS` pasa a 0, y la primera línea del nombre reserva el ancho del punto y su espacio. Una prueba compara el alto calculado con el que da el navegador.
- **Bloque personal:** trama diagonal suave, borde punteado de 1 px y sin punto. Se distingue en gris.
- La semana compacta usa la misma forma sin punto, porque solo cabe la sigla. La lista de siglas sí lo lleva.
- `image.ts` lo dibuja con las mismas medidas: rectángulo redondeado, punto y trama. La hoja impresa y la muestra del inicio usan el mismo estilo.
- La trama es una excepción al «sin degradados dentro de un bloque» de R188 solo en la técnica (`repeating-linear-gradient`): son rayas planas. La guía lo aclara.

### D261 — En oscuro, una tabla de colores medida

Hoy el fondo oscuro sale de mezclar el tono con gris, y por eso se apaga. Se reemplaza por valores elegidos en OKLCH, un espacio donde la claridad y la viveza se pueden fijar por separado:

| Color | Fondo oscuro | Punto | Texto | Contraste del texto | Viveza hoy → nueva |
| --- | --- | --- | --- | --- | --- |
| Morado | `#703899` | `#D5A6FE` | `#E9E0FF` | 6,1 | 0,073 → 0,156 |
| Verde | `#116543` | `#7ED3A7` | `#D9F6E5` | 6,2 | 0,059 → 0,095 |
| Amarillo | `#815C0A` | `#E3B667` | `#FDF5DF` | 5,6 | 0,055 → 0,100 |
| Violeta | `#3B3E9C` | `#ACB8FE` | `#EDEAFF` | 7,6 | 0,071 → 0,150 |
| Lima | `#5C771B` | `#BDE07E` | `#EEFFD9` | 4,9 | 0,044 → 0,120 |
| Rosado | `#923141` | `#FE9FA7` | `#FEECED` | 6,7 | 0,061 → 0,130 |
| Gris | `#484848` | `#BEBEBE` | `#F5F5F5` | 8,4 | 0 → 0 |

- **Distancia entre materias**, en OKLab por 100: el par más parecido pasa de 3,0 (Verde y Lima) a 9,0 (Amarillo y Lima). En el prototipo era 1,6.
- El punto contrasta 3 a 1 o más con su fondo, en los dos modos.
- Morado y Violeta, que en claro son vecinos, se separan: uno va hacia el púrpura y el otro hacia el azul.
- **Colores propios:** una función conserva el tono, fija la claridad en 0,46 y limita la viveza a 0,14. En las diez muestras probadas el texto queda entre 6,1 y 7,0. Un gris sigue siendo gris.
- En claro, el fondo es el color guardado al 72 % sobre blanco, y el punto es el borde de hoy. Tres se oscurecen un poco, porque no llegaban a 3 a 1: Verde `#1F8E4D`, Amarillo `#A17E10` y Gris `#858585`.
- `swatch()` devuelve además `dot`. El color guardado y el que se elige no cambian.
- `colors.test.mjs` comprueba el contraste, la distancia mínima de 8 y que cada color tenga más viveza que el gris.

La conversión a OKLCH solo se usa con colores propios y pesa menos de 0,5 KB.

### D262 — Pestañas fundidas, con las opciones fuera del grupo

**A la vista,** el botón de opciones está dentro de la pestaña abierta. **En la página,** sigue siendo hermano de `Tabs.List`, después de ella, como hoy. Un `tablist` solo puede contener pestañas, y un botón dentro de otro botón no es HTML válido.

- La pestaña abierta reserva 36 px a la derecha.
- `ScheduleTabs` ya mide la pestaña abierta para dejarla a la vista. En el mismo cálculo pone la posición del botón en `.schedules`, con `element.style.setProperty`, y el estilo lo ubica con `transform`. Se recalcula al cambiar de pestaña, de nombre o de ancho, y al desplazar la tira.
- Si la persona desplaza la tira y la pestaña abierta deja de verse, el botón se oculta a la vista pero conserva su parada de teclado. Al enfocarlo, la tira vuelve a la pestaña abierta.
- Con el teclado: `Tab` llega a la pestaña abierta, las flechas recorren las pestañas, y el siguiente `Tab` llega a las opciones y luego a «Nuevo horario».
- Los nombres largos se cortan antes del botón, y el nombre completo sigue en la ayuda.
- La pestaña abierta y el panel comparten `--surface`, y dos esquinas curvas hacia afuera las unen. Las de la izquierda («Buscar» y «Mis materias») pasan a un control de dos partes, para que no se parezcan.
- «Nuevo horario» se lee completo desde 1280 px. Entre 1024 y 1279 es su ícono con ayuda.

**Alternativas:** poner el botón dentro del `tablist` con `role="presentation"` alrededor: el lector de pantalla lo sigue contando como hijo, y es la falta que marcó axe en el prototipo. Ubicarlo con `anchor-name` de CSS: no está en todos los navegadores de R082.

**Comprobación:** axe con `aria-required-children`, el árbol de accesibilidad con exactamente tantas pestañas como horarios, y el recorrido con teclado, en los tres motores.

### D263 — Deshacer y rehacer se extienden por encima

El botón mide siempre 40 px. Su nombre es una etiqueta ubicada a la izquierda con `position: absolute`, que aparece con `opacity` y `clip-path`. No ocupa lugar en la fila y lleva `pointer-events: none`: lo que queda debajo se puede pulsar. El nombre accesible va en el botón, y se quita la ayuda del navegador para que no salga dos veces. Por debajo de 1024 px la etiqueta queda fija bajo el ícono.

### D264 — «Bloques personales» en «Mis materias»

Una franja al inicio de `MySubjects`: título, cantidad de actividades (`activities(schedule.blocks).length`) y un botón «+» con nombre accesible «Agregar bloque personal». Llama al mismo `onBuild` de hoy. El botón sale de `CalendarPane`. Al cerrar el formulario, el foco vuelve al «+». Como la franja está siempre, el mensaje de lista vacía pasa a hablar solo de materias.

### D265 — La casilla circular es la casilla del navegador

Un `input type="checkbox"` con `appearance: none`: borde de `--border`, relleno que crece con `transform: scale` y visto que se descubre con `clip-path`. Conserva el teclado, el nombre y el estado. Con colores forzados vuelve a `appearance: auto`. Solo la usa «Que quepan en mi horario»; las demás casillas quedan igual.

### D266 — Barras de desplazamiento con lo que permite el estándar

- `scrollbar-width: thin` y `scrollbar-color` en `base.css`, con cuatro roles nuevos en `tokens.css` para reposo y uso.
- Un solo oyente de `scroll` en el documento, en captura y pasivo, marca la zona con `data-scrolling` y la desmarca 900 ms después. No redibuja React. El cursor sobre la zona también la marca, con `:hover`.
- El cambio es de un paso: `scrollbar-color` no está entre las propiedades que se pueden animar según la guía.
- Con colores forzados, `scrollbar-color: auto`.

| Navegador | Qué se ve | Qué no permite |
| --- | --- | --- |
| Chrome y Edge 121 o más | Colores y grosor delgado | Radio y grosor exacto |
| Firefox | Colores y grosor delgado | Lo mismo. En algunos sistemas la barra se esconde sola |
| Safari 26.2 o más | Colores | El grosor exacto y el radio |
| Safari anterior y celulares | La barra del sistema | Todo lo demás |

**Alternativa:** `::-webkit-scrollbar`. Se descarta: no es estándar, anula las propiedades que sí lo son y no existe en Firefox.

### Bloque 4: movimiento y fondo

### D267 — La respuesta al cursor no pasa por React

- Fichas y clases llevan `data-subject`. Un gancho escucha `pointerover`, `pointerout`, `focusin` y `focusout` **una sola vez**, en el contenedor del planificador, y pone `data-lit` en los elementos de esa materia. Ningún componente se redibuja.
- Solo responde a ratón y lápiz. Con el dedo no se activa, y así no queda nada resaltado.
- El bloque se alza 2 px. Lo que se mueve es su cara (`::before` y el texto), no el botón: `Moving`, `WeekFit` y el arrastre miden el botón, y moverlo dañaría sus cuentas.
- La ficha no se mueve: cambia su tinte con la opacidad de una capa, y su punto crece con `transform`.
- La sombra es una capa quieta que solo cambia de opacidad.
- Con movimiento reducido, la respuesta es de una vez y sin alzarse.

**Alternativa:** guardar la materia en `shown` y dibujar con ella. Se descarta: redibujaría el calendario cada vez que el cursor cruza una ficha.

### D268 — La Aurora es una capa quieta

- `body[data-sky]::before`, fija, detrás de todo, con tres `radial-gradient`. Sin `filter`, sin `blur`, sin imágenes y sin animación. El navegador la pinta una vez y la reutiliza al desplazar.
- El inicio y el planificador ponen `data-sky` al montarse y lo quitan al salir. La cabecera es transparente solo en esas dos vistas.
- **Tonos**, en `tokens.css`: en claro `#e7dcff`, `#f3edff` y `#e2f7c6`; en oscuro `#3a2768`, `#241c3a` y `#22341a`.
- **El contraste se prueba con los tonos puros**, no con lo que se vea en una captura: si el texto se lee sobre el centro del degradado, se lee en cualquier otro punto y en cualquier tamaño de pantalla. Lo comprueba `colors.test.mjs`.
- Un campo o botón con borde lleva siempre fondo `--surface`: el borde contrasta con él. Un enlace sobre la Aurora no se aclara al pasar el cursor, porque quedaría en 3,5 a 1.
- No sale al imprimir, con colores forzados ni en la imagen, que se dibuja aparte.

### D269 — Cómo se cuidan los 200 ms de R058

**Punto de partida, dicho con claridad.** La prueba frena el procesador seis veces y exige 200 ms. En este equipo **ya falla en `develop`**, con 255 a 298 ms: el límite se decide en el CI, como lo pidió el usuario en la feature 15. No se cambian la prueba ni el límite. Por eso aquí se comprueban dos cosas:

1. **Contra la base, en este equipo.** T001 mide `develop` tres veces, sin nada más corriendo. Al cerrar cada bloque se vuelve a medir, alternando la base y la rama. Ninguna de las cuatro acciones (agregar, abrir, cambiar de grupo, cerrar) puede tener una mediana más de 10 ms peor que la base. Si pasa, se corrige antes de empezar el bloque siguiente.
2. **Contra el límite, en el CI.** Los 200 ms y las tareas de 50 ms como máximo, tal como están.

**Reglas de diseño que lo sostienen:**

| Riesgo | Cómo se evita |
| --- | --- |
| Redibujar al pasar el cursor | `data-lit` por fuera de React (D267) |
| Redibujar al contar el tiempo o al desplazar | El reloj del aviso y las barras tampoco usan estado (D249, D266) |
| Más elementos en la página | El punto, la trama, la sombra y las esquinas son `::before` y `::after`. Los cruces pasan de un párrafo por día a un renglón por materia |
| Repintar el fondo | Una capa fija, sin filtros ni animación (D268) |
| Medir y escribir por turnos | La posición de las opciones sale de la medida que ya existe (D262) |
| Más peticiones al hacer clic | Los conteos van en la que ya se hace, y después de mostrar el resultado (D253) |
| Agrupar en cada dibujo | `homonyms` y `crossings` se calculan solo al cambiar sus datos |
| Cambiar variables en la raíz | Ninguna: obliga a recalcular toda la página. Van en el elemento que las usa |

Los movimientos nuevos usan las duraciones que existen y solo `transform`, `opacity` y `clip-path`. Una prueba lee los estilos y falla si una `transition` nombra otra propiedad que no sea esas o un color.

### D270 — Cómo se cuidan los 200 KB de R060

Hoy son 188,6 KB. Cada bloque tiene un cupo, y se mide al cerrarlo con la prueba que ya existe:

| Bloque | Cupo | Acumulado |
| --- | --- | --- |
| 1. Errores | 1,0 KB | 189,6 |
| 2. Tarjetas y textos | 1,5 KB | 191,1 |
| 3. Planificador | 3,0 KB | 194,1 |
| 4. Movimiento y fondo | 1,2 KB | 195,3 |

- Quedan 4,7 KB libres al final. **Si un bloque pasa de su cupo, se recorta antes de seguir.** Si el acumulado pasa de 196 KB, se saca algo de la carga inicial, en este orden: el formulario de bloque personal (cerca de 3 KB), que solo se abre con un botón, y el panel de filtros (cerca de 3 KB).
- Sin librerías nuevas, sin imágenes de fondo y sin letra nueva. Los íconos nuevos se importan uno a uno.
- Los textos de la guía, los créditos, la impresión y la imagen ya se descargan aparte y no cuentan.
- Lo que se reemplaza se borra: `LONG_MS`, el borde lateral, `.reason`, los estilos de `.step` y las mezclas de `swatch()`.

### D271 — Guía visual y pruebas

- `web/GUIA-VISUAL.md` cambia **en la misma tarea que el código**, porque `guide.test.mjs` los compara. La frase «El movimiento explica qué cambió. No adorna.» pasa a permitir una respuesta ligera al cursor y al foco, con sus límites. «Degradados de adorno» pasa a permitir solo la Aurora, en dos páginas y con los límites de R188.
- Las pruebas de textos, colores y tiempos que cambian por este funcional se actualizan, y cada una se anota en la evidencia de su tarea con el requisito que la cambia. Ninguna otra se toca ni se afloja.
- Lo que en el navegador necesita una materia de planes anteriores se prueba con la demo y con la API. La base compartida de Playwright no cambia.
- Cada escenario del funcional tiene su prueba, o una comprobación anotada si no se puede automatizar, como el cursor del sistema.

## Risks / Trade-offs

- **[R058 ya falla en este equipo]** → Se compara con la base y decide el CI (D269). Un resultado mejor o peor se informa con sus números.
- **[Los márgenes le quitan espacio a la semana]** → El alto se compensa, y R081 se mide en sus tamaños. Si no cabe, cede el margen.
- **[El alto calculado no coincide con el bloque nuevo]** → Una prueba compara las dos medidas con nombres largos, salones largos y letra pequeña.
- **[La posición del botón de opciones queda desfasada un instante]** → Se calcula antes de pintar, en el mismo paso que la pestaña.
- **[Cerrar la sesión en una pestaña la cierra en las otras]** → Es lo que pide R186. Un cambio ya enviado se guarda; uno que no alcanzó a salir se pierde, como hoy al cerrar la sesión.
- **[Una dirección guardada en el historial del navegador se puede abrir a mano]** → Límite aceptado en la decisión 9 del funcional.
- **[Colores más fuertes en oscuro cansan más]** → El bloque es lo único que los usa, con claridad baja (0,40 a 0,53). El resto de la página no cambia.
- **[En claro, Rosado y Gris son los más parecidos, con 3,5]** → El 72 % es el aspecto aprobado. El nombre siempre está, y el punto usa el tono fuerte.
- **[Cambia el orden dentro de «sin semestre» para quien use la API]** → Son las mismas materias, y se documenta en el README.

## Migration Plan

- Sin migraciones ni variables de entorno nuevas. Neon no interviene.
- La API solo suma un dato, así que la interfaz y el servidor se pueden desplegar en cualquier orden.
- Para volver atrás basta con la versión anterior. `nexo.visit` queda en el navegador sin efecto.
