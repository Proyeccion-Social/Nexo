# Guía visual

Léela antes de crear o cambiar una vista de `web/`. Dice qué componente usar, con qué colores, medidas, textos y movimiento. Al final hay una lista para revisar el resultado.

Los valores viven en [`tokens.css`](src/ui/tokens.css) y aquí solo se repiten. Los de la letra del calendario viven en [`measure.ts`](src/views/schedule/measure.ts). Una prueba (`test/unit/guide.test.mjs`) compara unos y otros, y también revisa que cada componente de `src/ui/` esté descrito. Si cambias uno allá, cámbialo aquí.

La página `/_componentes` muestra todos los componentes en los dos modos. Solo existe en desarrollo: `pnpm run web:dev`.

## Colores

Los estilos usan siempre un rol, con `var(--rol)`, y nunca un color suelto. Cada rol ya trae su valor claro y su valor oscuro.

| Rol | Claro | Oscuro | Para qué |
| --- | --- | --- | --- |
| `--background` | `#ffffff` | `#121214` | Fondo de la página |
| `--sunken` | `#f8f7fb` | `#1a1a1a` | Zona de apoyo: el pie de un formulario, un campo que no se puede editar |
| `--surface` | `#ffffff` | `#1a1a1a` | Fichas, campos, diálogos y calendario |
| `--text` | `#1a1a1a` | `#f4f4f4` | Texto principal |
| `--text-soft` | `#3c3c3c` | `#dcdcdc` | Texto de apoyo |
| `--text-muted` | `#5f5f5f` | `#b4b4b4` | Datos secundarios y ayudas |
| `--line` | `#e8e8e8` | `#33333a` | Divisiones y borde de lo que no se opera |
| `--border` | `#8a8a8a` | `#7d7d86` | Borde de lo que se opera: campos, botones y opciones |
| `--primary` | `#8751ff` | `#9f74ff` | La acción principal, lo elegido y el foco |
| `--primary-hover` | `#6c41cc` | `#b797ff` | Lo anterior con el cursor encima |
| `--on-primary` | `#ffffff` | `#121214` | Texto sobre `--primary` |
| `--link` | `#6c41cc` | `#b797ff` | Enlaces y acciones escritas como texto |
| `--tint` | `#f3edff` | `#2a2338` | Fondo con el cursor encima, y avisos de la página |
| `--tint-strong` | `#e7dcff` | `#3a2d57` | Etiquetas y opciones activas |
| `--danger` | `#c0242e` | `#f68189` | Errores, cruces y lo que borra |
| `--notice` | `#f2c94c` | `#f2c94c` | Cerca de un límite. Solo como relleno: no se lee como texto |
| `--success` | `#25a35a` | `#4cc27f` | Completo. Solo como relleno |
| `--highlight` | `#cdff8e` | `#cdff8e` | Compatible, activo y recomendado. Solo como fondo |
| `--on-highlight` | `#1a1a1a` | `#1a1a1a` | Texto sobre `--highlight` |
| `--inverse` | `#1a1a1a` | `#f4f4f4` | Fondo de los avisos que aparecen y se van |
| `--on-inverse` | `#ffffff` | `#1a1a1a` | Texto sobre `--inverse` |
| `--sky-1` | `#e7dcff` | `#3a2768` | La Aurora, arriba a la izquierda. Solo como fondo del inicio y del planificador |
| `--sky-2` | `#f3edff` | `#241c3a` | La Aurora, abajo |
| `--sky-3` | `#e2f7c6` | `#22341a` | La Aurora, arriba a la derecha |
| `--scroll-thumb` | `#c9c3d6` | `#4a4a55` | Barra de desplazamiento quieta |
| `--scroll-track` | `#ffffff00` | `#ffffff00` | Su carril, que quieta no se ve |
| `--scroll-thumb-on` | `#8a7fa3` | `#8d8d9c` | La barra mientras se usa |
| `--scroll-track-on` | `#f3edff` | `#26262c` | Su carril mientras se usa |

- Un color nunca es la única señal: lo acompaña un texto o un icono. Un grupo que no se puede elegir dice «Se cruza» y con qué, o «No se puede» y por qué. De rojo va solo la marca, no la tarjeta.
- El morado principal va una sola vez por zona. Si dos botones compiten, uno es normal.
- Para fijar el modo de una parte de la página se le pone `data-mode="light"` o `data-mode="dark"`.
- Los colores de las materias y los bloques salen de `src/format/swatch.ts`, que calcula fondo, punto, rayas y texto para cada modo con contraste suficiente. En oscuro los de la paleta están escogidos a mano, para que no se vean todos grises. El color guardado no cambia.

## Letra

Archivo, servida por la aplicación. No se agregan otras familias.

| Tamaño | Valor | Dónde |
| --- | --- | --- |
| `--size-title` | `28px` | Título de la vista. Uno por vista |
| `--size-section` | `20px` | Títulos de sección y de diálogo |
| `--size-field` | `16px` | Texto base y campos. En celular un campo nunca baja de aquí, porque el navegador acercaría la página |
| `--size-name` | `15px` | Nombre de una materia o de un grupo en su ficha |
| `--size-text` | `14px` | Botones, menús y casi todo el texto de la aplicación |
| `--size-small` | `13px` | Datos de una ficha |
| `--size-tiny` | `12px` | Horas del calendario y etiquetas pequeñas. Es el mínimo en pantalla, salvo dentro de las clases del [calendario](#la-letra-del-calendario) |

- Tres grosores: normal, seminegrita para nombres y acciones, y negrita solo en títulos.
- Los números que se comparan en columna llevan `font-variant-numeric: tabular-nums`.
- La letra solo se angosta en el calendario. Nunca en el resto de la aplicación.
- La hoja impresa, la imagen que se descarga y la portada tienen además medidas propias, en `PrintSheet.module.css`, `Calendar.module.css`, `image.ts` y `home.module.css`.

#### La letra del calendario

Es la única que cambia sola. Desde 1024 px de ancho, el calendario le da a cada hora el alto que necesita y usa la letra más grande con la que cabe la semana completa. Todas las clases usan la misma, y el nombre va medio píxel más grande y más grueso.

| Texto de cada clase | Letra, en px | Cuándo |
| --- | --- | --- |
| Cada dato en su línea, con los márgenes normales | `13` | Siempre que quepa |
| Cada dato en su línea, con márgenes pequeños | `12.5` `12` | Si con la anterior no cabe |
| Todo seguido, como un párrafo | `12` `11.5` `11` `10.5` `10` `9.5` `9` | Si tampoco cabe con las de arriba |

El ancho de la letra depende de lo que mida la columna de un día:

| Columna | Cada dato en su línea | Todo seguido |
| --- | --- | --- |
| 140 px o más | `87.5%` | `75%` |
| De 95 a 139 px | `75%` | `75%` |
| Menos de 95 px | `62.5%` | `62.5%` |

La hoja de estilo le pone a cada clase las medidas de `measure.ts`, y ese archivo calcula el alto que ocupará. Una prueba los compara, así que un cambio en el bloque se hace en los dos.

- Una palabra que no cabe sola en su columna usa el ancho de 62,5 %. Si ni así cabe, se separa por sílabas.
- Una palabra que sí cabe pasa entera a la línea siguiente. Los salones usan `Words` para eso, también en las tarjetas de grupo: `hyphens: auto` en todo un texto parte las que caben.
- La vista previa de un grupo puede usar una letra más pequeña que la del resto, pero nunca menos de 9 px.
- Si la semana no cabe ni con 9 px, se queda en 9 y se desplaza solo el calendario.
- Si la persona fijó una letra mínima en su navegador, se respeta: no se usa ninguna más pequeña.
- Por debajo de 1024 px la letra no se achica: las horas crecen con el texto y se desplaza la página.

## Espacios y bordes

Los espacios van de 4 en 4 px: 4 y 8 dentro de un componente, 12 y 16 entre componentes, 24 y 32 entre secciones. En las fichas se admite 10 para que quepan más.

| Borde | Valor | Dónde |
| --- | --- | --- |
| `--radius` | `10px` | Fichas, paneles, diálogos y las clases del calendario |
| `--radius-small` | `6px` | Botones, campos y etiquetas |
| `--radius-tiny` | `4px` | Etiquetas pequeñas, casillas y barras |
| `--radius-sheet` | `14px` | Las esquinas de arriba de una hoja en el celular, y el panel del calendario |

Solo flota con sombra lo que va encima de la página: menús, diálogos y avisos. Las fichas se separan con su borde. El panel del calendario también: una sombra difusa de ese tamaño frena los fundidos donde el navegador repinta todo. `--shadow-soft` es solo para la clase que se alza al pasar el cursor.

## La Aurora

El degradado de fondo del inicio y del planificador. Es el único fondo con degradado de la aplicación, y tiene estos límites:

- La pone `useSky`, de `src/ui/useSky.ts`, y solo la usan esas dos vistas. En las demás el fondo es liso.
- Va detrás de todo. Una ficha, un botón, una clase o un texto nunca llevan degradado.
- Está quieta: sin animación, sin `filter`, sin desenfoque y sin imágenes, para que el navegador la pinte una vez.
- Lo que se lea directamente encima contrasta 4,5 a 1 con cada uno de sus tres tonos, y no solo con el que le toca. Lo comprueba `test/unit/colors.test.mjs`.
- Un campo o un botón con borde que vaya encima lleva fondo `--surface`. Un enlace no se aclara con el cursor.
- No sale al imprimir, en la imagen exportada ni con los colores forzados del sistema.

## Componentes

Antes de escribir uno nuevo, busca aquí. Todos están en `src/ui/`.

### Button

Acción. Estados: normal, con el cursor, con el foco y deshabilitado.

- `Button`: `primary` para la acción principal, normal para las demás, `quiet` para las que acompañan y `danger` para borrar. Mide `large` en la portada y `wide` al pie de una hoja.
- `ButtonLink`: lo mismo, cuando lleva a otra dirección.
- `IconButton`: solo icono. `label` es obligatorio porque es su nombre.
- `TextButton`: dentro de una frase o al pie de una ficha.
- Mientras se envía algo se usa `aria-disabled` y no `disabled`, para no perder el foco.

### Chip

Etiqueta que informa y no se oprime. Tonos: `neutral`, `highlight` (compatible, activo), `chosen` (elegido), `danger` (no se puede) y `plain` (sin fondo). `small` es para dentro de una ficha.

### Field

Campos de formulario. `Field` pone la etiqueta y la ayuda alrededor de `Input`, `PasswordInput`, `Textarea` o `Select`. `PasswordInput` lleva «Mostrar» y «Ocultar» para revisar la contraseña. `Checkbox` y `Radio` llevan su texto al lado. `Checkbox` con `round` es un círculo que se rellena y muestra un visto; es para un filtro que se prende solo, como «Que quepan en mi horario», y sigue siendo una casilla. `FormError` anuncia el error y se queda vacío mientras no hay. Estados: normal, con el foco, deshabilitado y con error.

### Combobox

Elegir **una** opción de una lista larga, escribiendo para encontrarla. Con menos de unas diez opciones fijas basta `Select`. Estados: cerrado, abierto, sin coincidencias. Un segundo clic lo cierra.

### Toggles

Pocas opciones, todas a la vista, de las que se pueden marcar **varias**: los días, las franjas y los tipos de los filtros. Cada una es un botón con `aria-pressed`, y marcada lleva un visto además del color. Con muchas opciones se usa `MultiSelect`. Estados: normal, marcada y deshabilitada, con el texto de abajo que dice por qué.

### MultiSelect

Elegir **varias** opciones de una lista, con buscador. Lo usan los filtros. La lista mide lo mismo con diez opciones que con sesenta y sigue abierta al marcar. Estados: sin elegir, con una o varias elegidas, abierto, sin coincidencias y con un aviso.

### ColorPicker

Elegir color con vista previa. `ColorButton` es el cuadro que lo abre, `ColorDot` solo muestra el color y `ColorPicker` es la paleta, para ponerla dentro de un formulario. Un color de la paleta se aplica con un clic. «Otro color» se confirma o se cancela. Un punto señala los que ya están en uso.

### DayPicker

Los días como botones, para el celular. Estados: normal y elegido.

### Menu

Acciones de un botón, como «Exportar». Cada opción puede llevar icono y una nota corta. `separated` separa un grupo de opciones. No sirve para elegir un valor: para eso están `Select` y `Combobox`.

### Popover

Panel pegado al botón que lo abre, con controles adentro. Se cierra con Escape, con un clic afuera o con un segundo clic en su botón, y el foco vuelve a él.

### SidePanel

Panel con título al lado de algo de la página que no es un botón, como una clase del calendario. No bloquea lo demás. Se cierra con Escape, con un clic afuera o con su botón, y el foco vuelve a lo que lo abrió. Por debajo de 1024 px se usa `Dialog` con `sheet`.

### Dialog

Pide atención completa: confirmar, ingresar, un formulario. Con `sheet`, en el celular sube desde abajo y ocupa casi toda la pantalla. El foco empieza donde diga `data-autofocus`: si la acción borra algo, en «Cancelar». Al cerrarlo, el foco vuelve a lo que lo abrió.

### Toast

Aviso de lo que acaba de pasar. Se llama con `toast('Materia agregada.')`, y con `{ problem: true }` si algo no se pudo. Con `action` ofrece una sola cosa, como «Deshacer», que también tiene que poder hacerse desde otra parte. No es el único lugar donde queda un error que haya que corregir. En el computador va al pie de la columna, que se acorta para no quedar tapada.

### Moving

Lo que cambia de lugar llega con movimiento en vez de saltar. Se envuelve la lista y cada elemento lleva `data-motion`: `card` si puede aparecer o irse, `class` en el calendario y `box` si solo se corre.

### piece

Separa de la carga inicial algo que no se ve al abrir el planificador: una vista, un diálogo, la hoja impresa. Mientras llega no se ve nada, o lo que diga `waiting`. Para un diálogo se usa `dialogPiece`, que avisa si no se pudo descargar.

### Logo y EmailText

`Logo` es el símbolo de Nexo, y va siempre junto al nombre. `EmailText` escribe un correo que puede partirse en la arroba.

## Piezas del planificador

Se arman con los componentes de arriba. Si otra vista muestra una materia, un grupo o una semana, usa estas y no otras parecidas.

| Pieza | Dónde está | Estados |
| --- | --- | --- |
| Ficha de una materia | `src/views/planner/SubjectCard.tsx` | Cerrada, con el cursor y abierta, con sus grupos debajo. Lleva el nombre, los créditos y los grupos, con los números en grande, y debajo cuántos sirven o el elegido. No lleva códigos, salvo que dos se llamen igual y sean de la misma carrera. En la búsqueda dice además si ya está en el horario |
| Ficha de una actividad personal | `src/views/planner/SubjectCard.tsx` | Normal y con el cursor. Pulsarla la edita |
| Tarjeta de grupo | `src/views/planner/GroupCards.tsx` | «Compatible», «Elegido», «Se cruza», con un renglón por materia (color, nombre, días y horas), y «No se puede», con la razón. Señala la clase que es en otra sede y si hay un reporte en revisión. Toda la tarjeta elige, menos «¿Algo está mal?». Las que no cumplen los filtros van plegadas con su cantidad. Mientras carga, «Cargando grupos…»; si falla, «Reintentar» |
| Filtro rápido de grupos | `src/views/planner/QuickFilter.tsx` | Solo con más de ocho grupos. Cerrado, abierto, con cuántos quedan, sin ninguno y si falla |
| Buscador | `src/views/planner/SearchBar.tsx` | Vacío, con texto y su botón para borrarlo, y con el foco. El botón de los filtros dice cuántos hay puestos. Se esconde al bajar por la lista y vuelve al subir |
| Filtros | `src/views/planner/Filters.tsx` | Los tres primeros, y los demás en «Más filtros», que se abre solo si uno de ellos está puesto. Si no caben se desplazan por dentro, con los botones de abajo siempre a la vista. Cada filtro puesto es una etiqueta bajo el campo; con tres opciones o más del mismo, una sola |
| «¿Qué estudias?» | `src/views/planner/CareerQuestion.tsx` | Solo en la primera visita y si no se conoce la carrera. Desaparece al responder o con «Ahora no» |
| Final de los resultados | `src/views/planner/MoreResults.tsx` | «Mostrar más», cargando, si falla y «Eso es todo» |
| Bloque del calendario | `src/views/schedule/CalendarGrid.tsx` | Clase, de esquinas redondas, sin borde y con un punto de su color antes del nombre; bloque personal, con rayas, borde punteado y sin punto; atenuada, si se está comparando otro grupo de esa materia; con borde y un texto, si es distinta en el otro horario; y resaltada en rojo segundo y medio, si se cruza con lo que se quiso elegir |
| Vista previa de un grupo | `src/views/schedule/CalendarGrid.tsx` | Punteada donde cabe, y rayada en rojo con «Se cruza» en las horas que choca |
| Semana de un celular | `src/views/schedule/CompactWeek.tsx` | Color y sigla de cada clase, y debajo una lista con sus nombres. Dos materias nunca tienen la misma sigla |
| Ventana de una clase | `src/views/schedule/ClassDetails.tsx` | Con acciones, eligiendo un color y de consulta en un horario de solo lectura. Va al lado de la clase desde 1024 px, y es una hoja por debajo |
| Pestañas de los horarios | `src/views/planner/ScheduleTabs.tsx` | Abierta, unida al panel del calendario y con sus opciones adentro; con el cursor y con el foco. Un nombre largo termina en «…», y si no caben todas la tira se desplaza por dentro. Al lado, «Nuevo horario». Por debajo de 1024 px son un menú |
| Deshacer y rehacer | `src/views/planner/HistoryButtons.tsx` | Solo el icono. Con el cursor o el foco sale su nombre encima de lo de al lado, sin moverlo |
| Bloques personales | `src/views/planner/MySubjects.tsx` | Primera fila de «Mis materias», con cuántos hay y el botón para agregar otro. También en cero |
| Barra de las partes | `src/views/planner/PartsBar.tsx` | Solo por debajo de 1024 px: «Buscar», «Horario» y «Mis materias», con la actual marcada, y encima los créditos. Mientras se ve un grupo en el horario, en su lugar van «Volver» y «Elegir este grupo» |
| Comparar horarios | `src/views/planner/ComparePage.tsx` | Dos calendarios de consulta con los mismos días y horas, cada hora a la misma altura en los dos, y la lista de diferencias; o que no hay ninguna |
| Contador de créditos | `src/views/schedule/CreditMeter.tsx` | Los de la tabla de abajo, y sin estado si no hay conexión |

| Créditos | Texto | Relleno de la barra |
| --- | --- | --- |
| Hasta 17 | «Dentro del límite» | `--primary` |
| De 18 a 20 | «Cerca del límite» | `--notice` |
| 21 | «Llegaste al máximo» | `--success` |
| Más de 21 | «Te pasaste del máximo» | `--danger` |

- El estado de los créditos se lee siempre: el color solo lo acompaña. El número cambia por pasos, y a un lector de pantalla se le anuncia el valor final.
- Toda la ficha se puede pulsar, no solo el nombre. Los botones que lleva adentro van por encima.
- La vista previa sale al mover el cursor sobre un grupo o al llegar con el teclado, y nunca cambia el alto de las horas. Con el dedo no sale sola: «Ver en mi horario», o mantener presionado el grupo, lo muestra en el calendario sin elegirlo.
- «Se cruza» se corre de lugar si taparía un texto.
- Las clases seguidas de un mismo grupo son un solo bloque. Si cambia el salón, cada hora dice el suyo.

## Movimiento

El movimiento explica qué cambió. La excepción es la respuesta al cursor o al foco, de una materia o de un control: es corta, no mueve lo demás y no se repite sola.

| Duración | Valor | Para qué |
| --- | --- | --- |
| `--time-fade` | `150ms` | Lo que aparece o se va, y los cambios de color |
| `--time-move` | `200ms` | Lo que cambia de lugar o se despliega |
| `--time-sheet` | `240ms` | Las hojas que suben |

- Todas usan la misma curva, `--ease`.
- Solo se animan `transform`, `opacity` y `clip-path`. Animar el alto o el margen obliga a recalcular la página en cada cuadro.
- Al pasar por la ficha de una materia o por una de sus clases responden las dos, con `useLit`, de `src/views/planner/useLit.ts`: la ficha toma `--tint` y la clase se alza 2 px con `--shadow-soft`. Se mueve la cara de la clase y no su botón, que es lo que se mide. Con el dedo no pasa nada.
- Al pasar a otro horario, lo anterior se desvanece encima de lo nuevo con `crossfade`, de `src/ui/crossfade.ts`. Lo nuevo ya se puede usar, y la cabecera no se mueve.
- Al pasar a otra vista no hay fundido: dos pantallas distintas encimadas parecen un error.
- Un diálogo no puede quitar ni poner la barra de desplazamiento de la página: después de un fundido, WebKit se cierra. `Dialog` detiene la rueda y el dedo sobre lo de atrás. Si haces otra ventana modal, usa `Dialog`.
- Lo que no se puede hacer tiembla 3 px a cada lado con `shake`, de `src/ui/motion.ts`, y siempre lo dice también un texto.
- Nunca se espera a que termine una animación para poder seguir: un clic en la mitad vale.
- Con `prefers-reduced-motion` no se mueve nada, y todo queda en su sitio de una vez.

| Espera | Valor | Para qué |
| --- | --- | --- |
| `PATIENCE_MS` | `300ms` | Lo que tarda en salir «Cargando…» o «Buscando…», para que lo rápido no parpadee |
| `PAUSE_MS` | `800ms` | Pausa al escribir una nota antes de guardarla |
| `NOTICE_MS` | `6000ms` | Lo que dura entero un aviso, sea cual sea |
| `FADE_MS` | `600ms` | Lo que tarda en desvanecerse después. Con movimiento reducido se quita de una vez |
| `SCROLL_MS` | `900ms` | Lo que una barra de desplazamiento sigue marcada después de usarla |
| `LEAST_MS` | `2000ms` | Lo mínimo que le queda al retirar el cursor o el foco. Mientras están encima no avanza |

## Redacción

- Se tutea, en español de Colombia, con frases cortas y palabras de estudiante: «materia», «salón», «cupo».
- Un botón dice lo que hace: «Agregar», «Crear cuenta». No «Aceptar» ni «OK».
- Un error dice qué pasó y qué se puede hacer: «No se pudo buscar. Reintentar».
- Las horas van en formato de 24 horas, «7:00 a 9:00». Los códigos, completos: «Grupo 020-81».
- Un dato que falta se dice: «Sin salón», «Sin registrar». Nunca se deja el espacio en blanco.
- Las comillas son «estas».

## Acomodo

| Ancho | Cómo se acomoda |
| --- | --- |
| Hasta 1023 px | Tres partes, una a la vez: «Buscar», «Horario» y «Mis materias», en una barra fija abajo. Cada una conserva su posición. Los formularios son hojas. Lo que se toca mide al menos 44 px |
| Hasta 767 px | El calendario muestra un día, o la semana con siglas si se escoge. De lado se pasa de día |
| De 768 a 1023 px | El calendario muestra la semana completa, o un día si se escoge |
| Desde 1024 px | Una columna a la izquierda, que se desplaza por su cuenta, y la semana completa a la derecha, siempre a la vista. Los botones van en la misma fila que el nombre del horario |
| Desde 1440 px | Lo mismo, con la columna más ancha |

- El calendario no se mueve al abrir una materia, buscar o cambiar de pestaña.
- El calendario muestra siempre de lunes a sábado, y el domingo solo si tiene algo.
- Desde 360 px de ancho nada obliga a desplazarse hacia los lados.
- Un texto largo pasa a otra línea. No se corta con puntos suspensivos si es el nombre de una materia, un grupo, un docente o un salón. El nombre del horario sí, para que los botones quepan a su lado.

## Accesibilidad

- Contraste AA: 4,5 a 1 en el texto y 3 a 1 en bordes e iconos que se operan. `test/unit/colors.test.mjs` comprueba los colores.
- Todo se puede hacer con el teclado, en el mismo orden en que se ve, y el foco siempre se nota.
- Cada control tiene un nombre. Un icono que acompaña un texto lleva `aria-hidden="true"`.
- Si el nombre dice más de lo que se ve, empieza por lo que se ve: el botón «Lun» se llama «Lun, lunes». Así también se puede manejar con la voz.
- Lo que cambia sin que la persona lo haya pedido ahí se anuncia: `role="status"` si informa y `role="alert"` si es un problema.
- Lo que se arrastra también se puede hacer sin arrastrar.
- El desplazamiento es siempre el del navegador. Solo se cambian sus colores y su grosor, con `scrollbar-color` y `scrollbar-width`. No se dibuja una barra propia.

## No se hace

- Colores, tamaños de letra o duraciones escritos a mano en un estilo.
- Escudo, nombre registrado o colores institucionales de la universidad. Nexo no es oficial.
- «By: Proyección Social» en la cabecera.
- Píldoras flotantes, collages, texturas de papel, degradados fuera de [la Aurora](#la-aurora) o letras decorativas.
- Texto dentro de una imagen, ni un icono solo para algo que no se entiende sin su nombre.
- Datos del servidor puestos con `innerHTML`.

## Lista para revisar

1. ¿Usa los componentes de arriba, y solo roles y tamaños de `tokens.css`?
2. ¿Hay una sola acción principal por zona?
3. ¿Se ve bien a 360, 768, 1024, 1280 y 1440 px, en claro y en oscuro?
4. ¿Caben un nombre muy largo, varios salones y una lista vacía?
5. ¿Dice qué pasa mientras carga, cuando falla y cuando no hay nada?
6. ¿Se puede usar completa con el teclado, y el foco queda en un lugar lógico al cerrar algo?
7. ¿Funciona igual con el movimiento reducido?
8. ¿Los textos dicen lo que hace cada cosa, con las palabras de esta guía?
