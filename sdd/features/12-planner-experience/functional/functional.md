# Especificación funcional — 12-planner-experience

## Objetivo

Terminar el planificador para la 1.0. Hoy ya se puede buscar una materia, ver qué grupos se cruzan, elegir uno y cambiarlo con un clic. Falta lo que hace cómodo planear de verdad:

- Tocar una clase del calendario y ver ahí mismo todo sobre ella, con lo que se puede hacer.
- Anotar una materia antes de decidir su grupo.
- Deshacer cualquier cambio.
- Tener varios horarios a la mano, duplicar uno para probar una variante y ver dos lado a lado para decidir.
- Empezar diciendo qué se estudia, para ver de una vez las materias de esa carrera.
- Filtrar por día, franja, docente, grupo, facultad, tipo y «que quepan en mi horario», y ver todos los resultados, no solo los primeros 30.
- Planear bien desde el celular.

### Qué ya está y qué falta

| Tema | Hoy | Lo que agrega esta feature | Dónde queda |
| --- | --- | --- | --- |
| Clic en una clase del calendario | Abre su materia en «Mis materias» | Una ventana junto a la clase, con sus datos y acciones | 1 a 6 |
| Materias sin grupo | No existen: hay que elegir grupo para agregar | Se agregan y el grupo se elige después | 7 a 15 |
| Deshacer y rehacer | No existe | Botones, teclado y «Deshacer» en el aviso | 16 a 20 |
| Varios horarios | Un menú «Horarios» | Una pestaña por horario, dentro de Nexo, y «Duplicar» | 21 a 26 |
| Comparar | No existe | Dos horarios lado a lado, con sus diferencias señaladas | 27 a 31 |
| Créditos | «12 de 21» y una barra | Estados: normal, cerca, completo y excedido | 32 a 34 |
| Filtros | Sede y plan de estudios | Los siete que faltan | 35 a 40 |
| Grupos de una materia | En el orden del servidor, uno tras otro | Primero los que sirven, y un filtro rápido por sede, día y docente | 41 y 42 |
| Resultados | Los primeros 30, y se dice cuántos hay | Siguen apareciendo al bajar, separados por semestre | 43 a 45 |
| Dirección de la búsqueda | No guarda nada | Se puede recargar, compartir y volver atrás | 46 y 47 |
| Primera visita | Muestra toda la oferta | Pregunta «¿Qué estudias?» | 48 a 50 |
| Grupos que sirven | Hay que abrir la materia para saberlo | Se ve en la ficha, sin abrirla | 51 |
| Reportes y prerrequisitos | El servidor ya los sabe, la interfaz no los muestra | Aviso en el grupo, prerrequisitos y «¿Algo está mal?» | 52 a 54 |
| Celular | Calendario por día, con las materias debajo | Barra inferior con tres partes, vista de semana y gestos | 55 a 60 |
| Movimiento | Hecho en la feature 16 | Contador, cambio de horario y de vista, y aviso de cruce | 61 a 63 |

## Fuentes y precedencia

1. Pedidos del usuario.
2. Specs vigentes: `planner-web` (R027, R036, R042, R044, R057, R060, R081, R122, R160 a R163), `schedule-planner` (R016 a R024, R035 y R072), `academic-catalog` (R014, R029 a R034, R054, R061, R134 y R165) y `design-system` (R056, R058 y R164).
3. `documentacion/Modelo_Funcional_NexoUD.pdf`: HOR-01 a HOR-04, HOR-07, HOR-09, HOR-10, HOR-15, RF-2.1, RF-2.2, RF-2.4 a RF-2.7, RF-2.11, RF-2.12, RNF-4 y RNF-5.
4. `documentacion/nexo-1.0.md`: R029 a R040, R043, R054, R058, HOR-16, HOR-18, HOR-19, el flujo principal y la guía visual.

Donde no coinciden, así se resuelve aquí:

- **Clic en una clase:** R036, aprobado en la feature 16, dice que el clic abre la materia en «Mis materias». R037 de `nexo-1.0.md` pide una ventana con el detalle y las acciones. Se propone la ventana, y lo de hoy queda a un clic dentro de ella, en «Cambiar de grupo».
- **Celular:** R081 dice que en pantallas angostas va primero el calendario, luego las materias, y que la búsqueda se abre en una hoja. R043 de `nexo-1.0.md` pide navegación inferior. Se propone la navegación inferior.
- **Distribución:** `nexo-1.0.md` pone la oferta a la izquierda y las materias a la derecha. El usuario eligió una sola columna a la izquierda con dos pestañas, y así se queda.
- **Varias opciones por filtro:** la búsqueda recibe un solo tipo y una sola facultad. El usuario pidió en la feature 16 que los filtros no limiten a una opción, así que R030 cambia para recibir varios.

## Decisiones

Todas son propuestas, y quedan en firme al aprobar este documento. **Las más importantes por revisar son la 1, la 7, la 9, la 21, la 27, la 32, la 55 y la 57.**

### Ventana de una clase (R037)

1. **Al tocar una clase del calendario se abre una ventana junto a ella.** En el celular sale desde abajo. (propuesta)
2. Muestra el nombre, el código, el SNIES, los créditos, el tipo, el grupo, la carrera que lo ofrece, los prerrequisitos y **todas** las clases del grupo, cada una con día, horas, sede, salón y docente.
3. Tiene cinco acciones: **Cambiar de grupo**, **Sacar del calendario**, **Color**, **Quitar materia** y **¿Algo está mal?**.
4. «Cambiar de grupo» hace lo que hoy hace el clic: abre la materia en «Mis materias» con todos sus grupos a la vista.
5. «Quitar materia» la borra del horario y de la lista. No pide confirmación, porque se puede deshacer.
6. Un bloque personal sigue abriendo su formulario, como hoy. En un horario de otro semestre la ventana solo muestra los datos.

### Materias sin grupo (R170 y R175)

7. **Cada materia de la búsqueda tiene un botón «Agregar».** La deja en «Mis materias» sin grupo, para elegirlo después. Elegir un grupo directamente sigue funcionando igual que hoy. (propuesta)

   Ejemplo: Laura sabe que va a ver Física, pero todavía no sabe con quién. Toca «Agregar», y Física queda en su lista con el texto «Sin grupo» mientras revisa las demás.
8. Si al agregarla solo uno de sus grupos cabe en el horario, se elige ese y se avisa. Si no cabe ninguno, queda sin grupo y se dice.
9. **Una materia sin grupo no suma a los 21 créditos.** El contador lo dice aparte: «12 de 21 créditos · Física sin grupo (3)». El tope se revisa al elegir el grupo, como hoy. (propuesta)
10. No aparece en el calendario, ni en lo que se imprime o se exporta, porque no tiene horas.
11. **«Sacar del calendario»** es para cuando todavía no se sabe con cuál grupo quedarse: libera esas horas y esos créditos, y la materia sigue en «Mis materias» para elegir grupo después. El botón lo explica: «Sigue en Mis materias para elegir grupo después». Está en la ventana de la clase y en «Mis materias».
12. Conserva su color al elegir, cambiar o deshacer el grupo.
13. Una materia no puede estar dos veces en el mismo horario, con grupo o sin él.
14. Se guarda en la cuenta. Sin cuenta, queda en el navegador y pasa a la cuenta al ingresar, como el resto del horario.
15. En los horarios de semestres anteriores se ve, pero no se puede cambiar.

### Deshacer y rehacer (R038)

16. Se puede deshacer: agregar o quitar una materia, elegir o cambiar su grupo, cambiar un color, y crear, editar, mover o eliminar un bloque personal.
17. Se hace con dos botones junto al nombre del horario, con Ctrl+Z y Ctrl+Shift+Z (Cmd en Mac), o con «Deshacer» en el aviso que sale después de cada cambio.
18. Al escribir en un campo, Ctrl+Z deshace lo escrito y no toca el horario.
19. Cada horario tiene sus propios cambios. Se conservan mientras Nexo siga abierto en el navegador, también al recargar la página.
20. No se deshacen las notas, el nombre, ni crear, duplicar o eliminar un horario. Eliminar uno sigue pidiendo confirmación.

### Varios horarios (R039 y R171)

21. **Los horarios del semestre se ven como pestañas dentro de Nexo, encima del calendario:** «Horario 1», «Sin viernes», «Copia de Horario 1». No son pestañas del navegador. Con un clic, el mismo calendario pasa a mostrar el otro horario. Están en la misma fila donde hoy está el nombre, reemplazan el menú «Horarios» y el calendario no pierde alto. (propuesta)
22. Hay un botón para crear otro. Renombrar, duplicar y eliminar están en un menú de la pestaña abierta.
23. **Duplicar** crea una copia con materias, grupos, colores, bloques, notas y materias sin grupo, y la abre. Se llama «Copia de» y el nombre original.
24. Con cinco horarios, crear y duplicar explican que hay que eliminar uno.
25. En el celular, el horario se elige desde un menú, porque las pestañas no caben.
26. Sin cuenta hay un solo horario, como hoy. En lugar de las pestañas se ofrece guardarlo en una cuenta para poder comparar.

### Comparar dos horarios (R180)

27. **El botón «Comparar» muestra dos horarios lado a lado**, cada uno con su calendario completo y sus créditos. Se elige cuáles dos, entre los del semestre. (propuesta)
28. Las diferencias se señalan: las materias que solo están en uno, y las que están en los dos con distinto grupo. También se dicen con texto, no solo con color.
29. Mientras se compara, la columna de materias se esconde para que quepan los dos calendarios. Se comparan sin modificarlos: al tocar una clase se ven sus datos, y «Seguir con este» abre ese horario para cambiarlo.
30. En el celular van uno debajo del otro, en la vista de semana, con la lista de diferencias.
31. Para comparar hacen falta dos horarios. Con uno solo, el botón ofrece duplicarlo.

### Créditos (R040 y R172)

32. **El contador tiene cuatro estados:** normal hasta 17, *cerca del límite* de 18 a 20, *completo* en 21, y *excedido* si pasa de 21. Siempre lo dice con texto, no solo con color. (propuesta: el 18)
33. «Excedido» solo puede ocurrir si un administrador registra después los créditos de una materia que no los tenía. El horario no pierde nada y se avisa.
34. El estado lo calcula el servidor. Se conserva el aviso de las materias sin créditos registrados.

### Filtros (R163 y R030)

35. A sede y plan se suman: **que quepan en mi horario**, **días**, **franja** (mañana, tarde, noche), **tipo**, **docente**, **grupo** y **facultad**. Los tres últimos los pide HOR-02.
36. Al abrir los filtros se ven sede, plan y «que quepan en mi horario». Los demás están en «Más filtros», para que la pieza no ocupe toda la columna.
37. En días, franja, tipo y facultad se pueden marcar varias opciones. Docente y grupo se escriben.
38. Con días o franjas marcados, sirven los grupos que tienen **todas** sus clases ahí. Ejemplo: con martes y jueves marcados no sale un grupo de martes y viernes.
39. El tipo depende del plan de estudios, así que sin un plan elegido se explica que hay que marcarlo primero. Los tipos son obligatoria, electiva intrínseca, electiva extrínseca y propedéutica.
40. Al abrir una materia, primero están los grupos que cumplen los filtros. Los demás quedan debajo, plegados, con su cantidad. Con una sede marcada, se señala la clase que sea en otra: «Lunes en Bosa». El servidor ya lo sabe y hoy no se muestra.

### Grupos de una materia (R181)

41. Primero va el grupo elegido, luego los que se pueden elegir y al final los que se cruzan. El orden no cambia mientras la materia está abierta, para que nada se mueva bajo el cursor.
42. Una materia con muchos grupos trae su propio filtro rápido por **sede, día y docente**, en la búsqueda y en «Mis materias». Usa las mismas reglas de los filtros de la búsqueda. Ejemplo: Cálculo Diferencial tiene 70 grupos, y así se ven solo los de martes y jueves con un docente.

### Resultados (R177)

43. Al llegar cerca del final de la lista se cargan más materias solas, hasta la última.
44. Se dice cuántas materias y cuántos grupos hay en total.
45. Con un solo plan elegido, o una carrera que tiene un único plan vigente, las materias salen separadas por semestre: «Semestre 1», «Semestre 2», y al final las electivas y las que no tienen semestre registrado.

### Dirección de la búsqueda (R176)

46. Lo que se busca y los filtros quedan en la dirección de la página: se puede recargar, usar el botón Atrás o mandarle el enlace a otra persona. «Que quepan en mi horario» también va, pero cada quien lo ve con **su** horario. Ningún dato de la cuenta ni del horario va en la dirección.
47. Sin cuenta, la carrera elegida se recuerda en ese navegador. Si la dirección trae filtros, mandan los de la dirección.

### Bienvenida: «¿Qué estudias?» (R182)

48. La primera vez que alguien abre el planificador y no se sabe su carrera, encima de la búsqueda se le pregunta «¿Qué estudias?», con un buscador de carreras.
49. Al elegirla, la búsqueda muestra las materias de esa carrera. Con «Ahora no» se cierra, y no se vuelve a preguntar en ese navegador.
50. No tapa ni bloquea nada: se puede buscar sin responder. Con cuenta, la carrera elegida ahí queda guardada en la cuenta.

### Cuántos grupos sirven (R174 y R178)

51. Cada materia de la búsqueda dice cuántos de sus grupos se pueden elegir, por ejemplo «3 de 12 grupos te sirven», sin tener que abrirla. Cuenta lo mismo que se ve al abrirla. Lo calcula el servidor.

### Reportes y prerrequisitos (R173 y R179)

52. Un grupo con un reporte de horario sin resolver dice «Hay un reporte en revisión», en su tarjeta y en la ventana de la clase. No bloquea nada.
53. «¿Algo está mal?» está en la ventana de la clase y en la tarjeta de cada grupo. Abre el formulario de reporte que ya existe, con la materia, el grupo y la clase llenos.
54. Los prerrequisitos se muestran al abrir una materia y en la ventana de la clase, si el plan elegido los tiene registrados. Solo informan.

### Celular y tableta (R043 y R081)

55. **Por debajo de 1024 píxeles, el planificador tiene una barra inferior con tres partes: «Buscar», «Horario» y «Mis materias».** Se ve una a la vez, y los créditos siempre están a la vista. (propuesta)
56. El calendario se puede ver por día, como hoy, o por semana. En una tableta la semana se ve completa, con todos los datos.
57. **En la semana del celular no caben los nombres ni los salones:** cada columna mide unos 50 píxeles. Cada clase se ve con su color y una sigla, y debajo una lista dice a qué materia corresponde. Al tocarla se abre su ventana con el salón y todo lo demás. La vista por día sigue mostrando todo completo. (propuesta)
58. Como al elegir un grupo no se ve el calendario, cada tarjeta tiene «Ver en mi horario»: muestra el grupo punteado sobre el horario, con las opciones de elegirlo o volver. Mantener presionada la tarjeta hace lo mismo.
59. En la vista por día, deslizar el dedo pasa al día siguiente o al anterior. Los botones de los días siguen ahí.
60. La barra no tapa contenido, y sus botones miden al menos 44 píxeles.

### Movimiento (R058)

61. El número de créditos cuenta hasta el nuevo valor, y cambiar de horario o de vista usa un fundido.
62. Al intentar elegir un grupo que se cruza, su tarjeta tiembla apenas y se resalta en el calendario la clase con la que se cruza.
63. Con movimiento reducido, todo es inmediato, y la clase se resalta sin moverse.

## Suposiciones registradas

- **Reglas en el servidor:** qué se cruza, cuántos grupos sirven y el estado de los créditos los dice siempre el servidor, con cuenta y sin ella.
- **Base de datos:** guardar materias sin grupo exige una migración. La `0005` está reservada para esta feature.
- **Peso:** la interfaz pesa hoy 174 KB comprimidos sin fuentes, y `nexo-1.0.md` pide no pasar de 200. Queda poco margen, y en el técnico se define cómo cumplirlo.
- **Trabajo en paralelo:** la feature 15 está terminada en su rama, sin fusionar. Si entra antes a `develop`, se actualiza esta rama y se revisan los puntos en común. No cambia nada de este documento.
- **Numeración:** se usan los requisitos desde R170 y las decisiones técnicas desde D220. Falta el issue de reserva que pide el README.
- **Tamaño:** es la feature más grande que queda. Las tareas se dividirán en bloques que se puedan revisar por separado.

## Exclusiones

Solo queda por fuera lo que `nexo-1.0.md` asigna a otra versión o a otra feature:

- Rutas entre sedes, recomendaciones, progreso y avisos (HOR-05, HOR-06, HOR-12 a HOR-14): después de la 1.0.
- Adjuntar fotos a un reporte (R055): versión 1.1.
- Preparar el lanzamiento y publicar la aplicación: feature 15 y la del despliegue.
- Corregir `documentacion/`, que va aparte.

## Propuesta OpenSpec

Contenido de `proposal.md` (cambio `sdd-12-planner-experience`):

<!-- proposal:start -->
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
<!-- proposal:end -->

## Contratos por capacidad

Cada bloque es el contenido de `openspec/changes/sdd-12-planner-experience/specs/<capacidad>/spec.md`. En los requisitos modificados se repite el texto vigente completo, con los cambios ya aplicados.

### planner-web

```markdown
# Spec Delta

## MODIFIED Requirements

### Requirement: R036 - Elegir un grupo con vista previa
La interfaz SHALL mostrar cada materia del horario y cada resultado de la búsqueda con la misma ficha, que SHALL abrir y cerrar sus grupos con un clic en cualquier parte, salvo en sus botones. Los grupos SHALL indicar cuál está elegido, cuáles se pueden elegir y por qué no los demás. Cada grupo SHALL ser una tarjeta con el docente, la sede y una línea por clase con el día, las horas y el salón. Con filtros puestos, SHALL mostrar primero los grupos que los cumplen y SHALL dejar los demás plegados debajo, con su cantidad. SHALL mostrar la vista previa de un grupo en el calendario al pasar el cursor o al enfocarlo con el teclado, y SHALL cambiar de grupo con un clic, sin quitar la materia. Fuentes: HOR-02, HOR-03 y HOR-16.

#### Scenario: Abrir los grupos de una materia
- **WHEN** una persona hace clic en cualquier parte de una ficha, en «Mis materias» o en la búsqueda, y luego otra vez
- **THEN** con el primer clic ve todos los grupos del semestre de esa materia, con su docente, sede, horarios, salones y estado, y con el segundo se cierran

#### Scenario: Color y quitar
- **WHEN** hace clic en el cuadro de color o en «Quitar» de una ficha
- **THEN** se abre el selector de color o se quita la materia, y la ficha no se abre

#### Scenario: Ficha con el teclado
- **WHEN** enfoca una ficha con el teclado y pulsa Enter
- **THEN** se abre, se anuncia que está abierta y el foco se conserva en ella

#### Scenario: Varias materias abiertas
- **WHEN** abre dos materias en una pantalla de 1024 píxeles o más, y luego hace lo mismo a 800 píxeles
- **THEN** en la primera quedan abiertas las dos, y en la segunda solo la última, que pasa al primer puesto

#### Scenario: Clase del calendario
- **WHEN** hace clic en una clase del calendario y elige «Cambiar de grupo» en su ventana (R037)
- **THEN** su materia queda abierta y a la vista en «Mis materias»

#### Scenario: Grupos que no cumplen los filtros
- **WHEN** abre en la búsqueda una materia con 12 grupos y solo 3 cumplen los filtros puestos
- **THEN** ve esos 3 primero y puede desplegar los otros 9, que se eligen igual

#### Scenario: Grupo elegido fuera de los filtros
- **WHEN** el grupo que ya tiene en el horario no cumple los filtros puestos
- **THEN** sigue a la vista y marcado como elegido

#### Scenario: Clase en otra sede
- **WHEN** filtra por una sede y un grupo tiene una de sus clases en otra
- **THEN** la tarjeta señala esa clase y dice en cuál sede es, y no señala las que no tienen sede conocida (R034)

#### Scenario: Tarjeta con varias clases
- **WHEN** un grupo tiene tres clases a la semana, cada una en un salón distinto
- **THEN** la sede y el docente compartidos aparecen una sola vez, cada clase tiene su línea con su salón, y ningún texto se corta ni se sale de la tarjeta, aunque los nombres sean largos

#### Scenario: Tarjeta en el celular
- **WHEN** una persona abre los grupos de una materia a 360 píxeles
- **THEN** la materia conserva su puesto y las tarjetas aparecen debajo de ella, una por renglón

#### Scenario: Vista previa
- **WHEN** pasa el cursor sobre un grupo que se puede elegir
- **THEN** el calendario lo dibuja con el color de la materia, como vista previa, con el nombre de la materia, el grupo, la sede y el salón completos y dentro de sus horas, sin tapar otras clases, y atenúa el grupo actual, y al retirar el cursor vuelve a quedar como estaba

#### Scenario: Cambiar con un clic
- **WHEN** elige otro grupo que se puede elegir, desde «Mis materias» o desde la búsqueda
- **THEN** la materia queda con el grupo nuevo y el mismo color, sin pasos intermedios

#### Scenario: Grupo que se cruza
- **WHEN** un grupo se cruza con otra materia o con un bloque personal
- **THEN** se indica con qué se cruza, el día y las horas, la vista previa lo distingue y elegirlo no cambia el horario

#### Scenario: Grupos junto al calendario
- **WHEN** una persona con seis materias entre las 7 y las 18 horas, con los salones como los trae el PDF oficial, abre la última de ellas en una pantalla de 1280 por 800 píxeles
- **THEN** ve sin desplazar la página el calendario completo y el primer grupo de esa materia, y el calendario no cambia de lugar

### Requirement: R081 - Adaptación a la pantalla
Todas las funciones de la interfaz SHALL estar disponibles en una misma dirección, sin desplazamiento horizontal ni pérdida de contenido, en anchos de 360 a 1920 píxeles. Desde 1024 píxeles, el planificador SHALL mostrar el calendario siempre a la vista y, a su izquierda, una columna con las pestañas «Buscar materias» y «Mis materias», que se desplaza por su cuenta. La semana SHALL verse completa, sin desplazar la página ni el calendario, con materias abiertas o sin ellas. Para lograrlo, el calendario SHALL dar a cada hora el alto que necesita y, solo si no alcanza, SHALL reducir la letra poco a poco hasta 9 píxeles, sin cortar ni omitir ningún texto; solo si ni así cabe SHALL desplazarse por dentro. En anchos menores SHALL dividir el planificador en «Buscar», «Horario» y «Mis materias» (R043). Fuentes: INI-01, RF-2.7 y RNF-5.

#### Scenario: Pantalla angosta
- **WHEN** se abre cada vista a 360 píxeles de ancho
- **THEN** no hay desplazamiento horizontal y todas sus acciones se pueden usar

#### Scenario: Calendario en el móvil
- **WHEN** una persona abre el calendario a 360 píxeles
- **THEN** ve un día a la vez, puede elegir cualquiera de los días visibles del horario y puede pasar a la semana (R043)

#### Scenario: Pantalla ancha
- **WHEN** se abre el planificador entre 1024 y 1920 píxeles, en cualquiera de las dos pestañas
- **THEN** la columna y todos los días visibles del calendario se ven a la vez, sin desplazamiento horizontal

#### Scenario: Semana completa con salones reales
- **WHEN** una persona con seis materias de lunes a sábado, entre las 7 y las 18 horas y con los salones como los trae el PDF oficial, abre el planificador en una pantalla de 1280 por 800 o de 1366 por 650 píxeles
- **THEN** ve la semana completa sin desplazar nada, con letra de 12 píxeles o más, y cada clase muestra entero su nombre, su grupo, su sede y su salón, sin partir una palabra que quepa en su columna

#### Scenario: Semana completa con una materia abierta
- **WHEN** abre cualquiera de sus materias en esas pantallas, aunque tenga grupos desde las 6 o hasta las 22 horas
- **THEN** sigue viendo la semana completa, con esas horas incluidas y sin desplazar nada

#### Scenario: Horario muy cargado
- **WHEN** una persona con siete materias entre las 6 y las 22 horas abre el planificador en una pantalla de 1366 por 650 píxeles
- **THEN** ve la semana completa sin desplazar nada y sin textos cortados, aunque la letra sea más pequeña

#### Scenario: Semana que ya cabe
- **WHEN** la semana cabe con la letra normal
- **THEN** el calendario usa la letra normal

#### Scenario: Clases seguidas de un mismo grupo
- **WHEN** un grupo tiene clase de 6 a 7 en un salón y de 7 a 8 en otro, o por asignar, el mismo día
- **THEN** el calendario muestra un solo cuadro de 6 a 8, con el nombre una vez y cada hora con su salón

#### Scenario: Botones junto al nombre
- **WHEN** se abre el planificador en una pantalla de 1024 píxeles o más, como invitado o con una cuenta
- **THEN** el nombre del horario y sus botones están en la misma fila

#### Scenario: Recorrer la columna
- **WHEN** una persona baja hasta el final de cualquiera de las dos pestañas en una pantalla de 1024 píxeles o más
- **THEN** el calendario no se mueve ni cambia de tamaño

#### Scenario: Pestaña inicial
- **WHEN** se abre el planificador en una pantalla de 1024 píxeles o más con el horario vacío, y luego con uno que ya tiene materias
- **THEN** la primera vez se ve «Buscar materias» y la segunda «Mis materias», con su cantidad

#### Scenario: Cabecera centrada
- **WHEN** se abre cualquier vista con una pantalla de 1024 píxeles o más
- **THEN** los enlaces a las vistas principales quedan en el centro de la cabecera, con sesión o sin ella

### Requirement: R163 - Buscar y filtrar desde un solo campo
La interfaz SHALL ofrecer la búsqueda y sus filtros en una sola pieza: un campo con un botón que borra el texto y otro que despliega debajo los filtros: sede, plan de estudios, los grupos que caben en el horario, días, franja, tipo, docente, grupo y facultad. Al desplegarlos SHALL mostrar los tres primeros y SHALL dejar los demás en «Más filtros». Al desplegarse SHALL correr las materias hacia abajo, sin taparlas. Los filtros de sede, plan, días, franja, tipo y facultad SHALL permitir elegir varias opciones a la vez. Los de sede, plan y facultad SHALL mostrar lo elegido y SHALL abrir una lista en la que se puede buscar, y el tamaño de los filtros SHALL NOT depender de cuántas opciones existan. SHALL traer las materias que cumplan cualquiera de las opciones de un mismo filtro y, a la vez, todos los filtros puestos, con las reglas de R030. Con uno o varios planes elegidos, el filtro de sede SHALL ofrecer solo las sedes de esas carreras (R166) y SHALL decir de cuáles son. SHALL aplicar cada cambio al hacerlo, SHALL mostrar cuáles están puestos y SHALL permitir quitarlos uno por uno o todos. SHALL decir cuántas materias se encontraron en total y, si no se muestran todas, cuántas se ven. Con los filtros cerrados, la pieza SHALL desplazarse junto con la lista y SHALL reaparecer al subir, sin mostrarse ni ocultarse de golpe. Con los filtros abiertos, SHALL quedarse en la parte de arriba hasta que se cierren, y si no cabe entera SHALL desplazarse por dentro sin esconder sus botones. Fuentes: HOR-02, RF-2.1 y RNF-4.

#### Scenario: Abrir los filtros
- **WHEN** una persona abre los filtros, al comienzo o en la mitad de los resultados
- **THEN** aparecen de a poco debajo del campo y las materias bajan al mismo tiempo, pegadas a su borde, sin que ninguna quede tapada

#### Scenario: Bajar con los filtros abiertos
- **WHEN** baja o sube por los resultados con los filtros abiertos
- **THEN** el campo y los filtros se quedan juntos en la parte de arriba, y si había una lista de opciones desplegada, se recoge

#### Scenario: Cerrar los filtros sin subir
- **WHEN** los cierra desde la mitad de los resultados
- **THEN** las materias suben a ocupar su lugar, el campo sigue a la vista y la lista no vuelve al comienzo

#### Scenario: Bajar por la lista
- **WHEN** una persona baja por los resultados con los filtros cerrados, poco a poco o rápido
- **THEN** el campo sale de la vista a la misma velocidad que la lista, sin saltos

#### Scenario: Subir un poco
- **WHEN** sube un poco desde la mitad de los resultados
- **THEN** el campo vuelve a verse al mismo paso que la lista, sin tener que llegar arriba

#### Scenario: Escribir con el campo escondido
- **WHEN** enfoca el campo con el teclado, o escribe en él, mientras está fuera de la vista
- **THEN** el campo se ve de inmediato y la lista no cambia de lugar hasta que llegan los resultados nuevos

#### Scenario: Elegir una sede
- **WHEN** abre los filtros, toca «Sede», escribe parte del nombre sin tildes y marca una, con el cursor o con el teclado
- **THEN** los resultados cambian al momento, la lista de sedes sigue abierta, y los filtros muestran la sede elegida y cuántas materias quedan

#### Scenario: Varias sedes
- **WHEN** marca Macarena A y Vivero
- **THEN** ve las materias con algún grupo en cualquiera de las dos, cada materia una sola vez, y al desmarcar una quedan solo las de la otra

#### Scenario: Varios planes con una sede
- **WHEN** marca dos planes y una de sus sedes
- **THEN** ve las materias que están en alguno de esos planes y además tienen un grupo en esa sede

#### Scenario: Sedes de la carrera
- **WHEN** elige un plan de estudios y abre la lista de sedes
- **THEN** ve solo las sedes donde esa carrera tiene clases en el semestre, se dice de qué carrera son, y al buscar por nombre no aparecen otras

#### Scenario: Sedes de varias carreras
- **WHEN** marca un segundo plan
- **THEN** la lista suma las sedes de esa carrera, sin repetir ninguna, y al quitar los dos planes vuelven todas

#### Scenario: Carrera guardada en la cuenta
- **WHEN** una persona con su carrera guardada en la cuenta abre la búsqueda
- **THEN** su carrera ya está marcada, la lista de sedes es la de su carrera, y puede quitarlo

#### Scenario: Sede que no es de la carrera
- **WHEN** hay una sede marcada y elige un plan que no tiene clases ahí
- **THEN** la marca se quita, se avisa cuál fue y por qué, y los resultados son los del plan elegido

#### Scenario: Carrera sin sedes conocidas
- **WHEN** elige un plan del que no se conoce ninguna sede en el semestre
- **THEN** la lista muestra todas las sedes y dice que las de esa carrera aún no se conocen

#### Scenario: Volver a todas
- **WHEN** elige «Todas» en la lista de sedes con alguna marcada
- **THEN** se quitan las marcas de sede y los planes marcados se conservan

#### Scenario: Muchos filtros puestos
- **WHEN** quedan marcadas tres o más opciones de un mismo filtro
- **THEN** debajo del campo aparece una sola etiqueta con la cantidad, y al quitarla se quitan todas las de ese filtro

#### Scenario: Muchas sedes
- **WHEN** la oferta tiene sesenta sedes y se abre su lista
- **THEN** los filtros miden lo mismo que con diez, y las demás se alcanzan bajando por la lista o escribiendo

#### Scenario: Que quepan en mi horario
- **WHEN** marca «que quepan en mi horario», con cuenta o sin ella
- **THEN** solo salen materias con algún grupo que no se cruza con sus materias ni con sus bloques personales, y los resultados cambian cuando cambia el horario

#### Scenario: Días y franja
- **WHEN** marca martes y jueves, y la franja de la mañana
- **THEN** solo salen materias con un grupo que tiene todas sus clases en esos días y entre las 6 y las 12, y se explica que deben ser todas

#### Scenario: Docente, grupo y facultad
- **WHEN** abre «Más filtros», escribe parte del nombre de un docente sin tildes, o un número de grupo, o marca dos facultades
- **THEN** los resultados se limitan a los grupos que lo cumplen, y cada filtro puesto aparece debajo del campo

#### Scenario: Varios tipos
- **WHEN** elige un plan y marca electiva intrínseca y electiva extrínseca
- **THEN** ve las materias de cualquiera de los dos tipos en ese plan

#### Scenario: Tipo sin plan
- **WHEN** no hay un plan elegido
- **THEN** el filtro de tipo explica que primero hay que elegir uno, y no se puede marcar

#### Scenario: Quitar el plan con un tipo marcado
- **WHEN** quita el único plan elegido y hay un tipo marcado
- **THEN** el tipo también se quita y se avisa

#### Scenario: Una lista a la vez
- **WHEN** abre la lista de planes con la de sedes abierta
- **THEN** la de sedes se cierra y conserva lo elegido

#### Scenario: Encontrar un plan de estudios
- **WHEN** abre la lista de planes y escribe parte del nombre de una carrera, sin tildes, o su código
- **THEN** ve solo los planes que coinciden, agrupados por facultad y carrera, distingue la carrera completa de cada uno de sus planes, ve cuál es el vigente y puede marcar una o varias opciones con el cursor o con el teclado

#### Scenario: Plan incompleto
- **WHEN** la lista muestra un plan que la universidad todavía no tiene completo, como el 350 de Biología
- **THEN** dice que está incompleto y hasta qué semestre llega, y se puede elegir igual que los demás

#### Scenario: Quitar un filtro
- **WHEN** hace clic en uno de los filtros que aparecen debajo del campo, o en «Limpiar»
- **THEN** se quita ese filtro, o todos, los resultados se actualizan y el foco no se pierde

#### Scenario: Sin resultados por los filtros
- **WHEN** ninguna materia cumple la búsqueda y hay filtros puestos
- **THEN** se explica y se ofrece quitar los filtros ahí mismo

#### Scenario: Más resultados de los que se muestran
- **WHEN** la búsqueda encuentra 69 materias y la lista muestra 30
- **THEN** se dice que son 69 y que se muestran 30, y al bajar se cargan las demás (R177)

#### Scenario: Filtros en cualquier pantalla
- **WHEN** se abren los filtros, y luego «Más filtros», a 360, 800 y 1366 píxeles de ancho
- **THEN** se puede llegar a todos sin desplazamiento horizontal, con sus botones a la vista, y se cierran con Escape, con su botón de cerrar o con el mismo que los abrió

## ADDED Requirements

### Requirement: R037 - Detalle de una clase
La interfaz SHALL abrir, al activar una clase del calendario, una ventana con todos los datos de la materia, del grupo elegido y de cada una de sus clases, y con las acciones de cambiar de grupo, sacar del calendario, cambiar el color, quitar la materia y reportar. En pantallas angostas SHALL abrirla como hoja. En un horario de solo lectura SHALL mostrar los datos sin las acciones que lo cambian. Fuentes: HOR-03, HOR-10, HOR-15, RF-2.1 y RF-2.7.

#### Scenario: Ver una clase
- **WHEN** una persona hace clic en una clase del calendario, o la enfoca y pulsa Enter
- **THEN** ve el nombre, el código, el SNIES si lo tiene, los créditos, el tipo si se conoce, el grupo, la carrera que lo ofrece y todas las clases del grupo con día, horas, sede, salón y docente, sin textos cortados

#### Scenario: Cambiar de grupo
- **WHEN** elige «Cambiar de grupo» en la ventana
- **THEN** la ventana se cierra y la materia queda abierta y a la vista en «Mis materias», con todos sus grupos

#### Scenario: Sacar del calendario
- **WHEN** elige «Sacar del calendario» en la ventana, que explica que la materia sigue en «Mis materias»
- **THEN** sus clases salen del calendario, la materia sigue en «Mis materias» como «Sin grupo» y el aviso ofrece deshacer

#### Scenario: Cambiar el color
- **WHEN** elige «Color» y pasa por los colores
- **THEN** el calendario los muestra antes de aplicarlos, igual que desde «Mis materias»

#### Scenario: Quitar
- **WHEN** elige «Quitar materia»
- **THEN** la materia sale del horario sin pedir confirmación, y el aviso ofrece deshacer

#### Scenario: Reportar
- **WHEN** elige «¿Algo está mal?»
- **THEN** se abre el formulario de reporte con esa materia, ese grupo y esa clase ya llenos

#### Scenario: Cerrar la ventana
- **WHEN** pulsa Escape, hace clic afuera o usa su botón de cerrar
- **THEN** la ventana se cierra, el horario no cambia y el foco vuelve a la clase

#### Scenario: Cerca de un borde
- **WHEN** abre la última clase del último día a 1024 píxeles de ancho
- **THEN** la ventana queda completa dentro de la pantalla

#### Scenario: En el celular
- **WHEN** toca una clase a 360 píxeles
- **THEN** los mismos datos y acciones aparecen en una hoja, sin desplazamiento horizontal

#### Scenario: Semestre anterior
- **WHEN** abre una clase de un horario de otro semestre
- **THEN** ve los datos y no hay acciones que cambien el horario

#### Scenario: Bloque personal
- **WHEN** abre un bloque personal
- **THEN** se abre su formulario de edición, como en R162

### Requirement: R038 - Deshacer y rehacer
La interfaz SHALL deshacer y rehacer, en orden, agregar y quitar una materia, elegir, cambiar y quitar su grupo, cambiar un color, y crear, editar, mover y eliminar un bloque personal. SHALL ofrecerlo con botones, con el teclado y en el aviso de cada cambio. Cada horario SHALL tener sus propios cambios, que SHALL conservarse mientras Nexo siga abierto en esa pestaña del navegador, también al recargar. Funciona con cuenta y sin ella. Fuentes: HOR-03, HOR-10 y RNF-4.

#### Scenario: Deshacer desde el aviso
- **WHEN** una persona quita una materia y elige «Deshacer» en el aviso
- **THEN** la materia vuelve con el mismo grupo, el mismo color y el mismo puesto

#### Scenario: Varios cambios
- **WHEN** agrega una materia, cambia su grupo y mueve un bloque, y luego deshace tres veces y rehace tres veces
- **THEN** el horario pasa por cada estado en orden y termina igual que antes de deshacer

#### Scenario: Con el teclado
- **WHEN** pulsa Ctrl+Z y luego Ctrl+Shift+Z, o Cmd en lugar de Ctrl en un Mac
- **THEN** se deshace y se rehace el último cambio, y cada uno se anuncia

#### Scenario: Escribiendo en un campo
- **WHEN** pulsa Ctrl+Z mientras escribe en la búsqueda o en las notas
- **THEN** se deshace lo escrito y el horario no cambia

#### Scenario: Cambio nuevo después de deshacer
- **WHEN** deshace un cambio y luego hace otro distinto
- **THEN** ya no se puede rehacer el que se había deshecho

#### Scenario: Una actividad de varios días
- **WHEN** crea un bloque personal en tres días y deshace una vez
- **THEN** desaparecen los tres

#### Scenario: Otro horario
- **WHEN** cambia algo en un horario, abre otro y deshace
- **THEN** solo se deshace lo hecho en el horario abierto

#### Scenario: Después de recargar
- **WHEN** quita una materia, recarga la página y deshace
- **THEN** la materia vuelve al horario

#### Scenario: No se puede deshacer
- **WHEN** el servidor rechaza el cambio, por ejemplo porque el horario se modificó en otra ventana
- **THEN** se explica el motivo y el horario queda como estaba

#### Scenario: Nada por deshacer
- **WHEN** abre el planificador y no ha cambiado nada
- **THEN** los botones de deshacer y rehacer se ven inactivos

### Requirement: R039 - Horarios en pestañas
La interfaz SHALL mostrar los horarios guardados del semestre activo como pestañas dentro del planificador, encima del calendario y con su nombre, SHALL marcar el que está abierto y SHALL cambiar a otro con un clic. SHALL permitir crear, renombrar, duplicar y eliminar desde ahí. Desde 1024 píxeles las pestañas SHALL estar en la misma fila que los botones del horario, y en pantallas angostas SHALL ofrecerse como menú. Fuentes: HOR-09, HOR-11, HOR-18 y RF-2.11.

#### Scenario: Cambiar de horario
- **WHEN** una persona con tres horarios elige otra pestaña
- **THEN** el calendario, las materias, los créditos y las notas pasan a ser los de ese horario, y su dirección también

#### Scenario: Duplicar
- **WHEN** duplica un horario
- **THEN** se abre la copia en una pestaña nueva, y lo que cambie en ella no cambia el original

#### Scenario: Cinco horarios
- **WHEN** tiene cinco horarios e intenta crear o duplicar
- **THEN** se explica que cinco es el máximo y que debe eliminar uno, y no se crea nada

#### Scenario: Nombres largos
- **WHEN** tiene cinco horarios con nombres largos en una pantalla de 1024 píxeles
- **THEN** la pestaña abierta y todos los botones se ven, las demás pestañas se pueden alcanzar, la página no se desplaza de lado y el calendario no pierde alto

#### Scenario: Con el teclado
- **WHEN** recorre las pestañas con el teclado
- **THEN** puede pasar de una a otra con las flechas y se anuncia cuál está abierta

#### Scenario: Eliminar el que está abierto
- **WHEN** elimina el horario abierto y confirma
- **THEN** se abre otro de los que quedan, o se ofrece crear uno si era el último

#### Scenario: Sin cuenta
- **WHEN** una persona sin sesión usa el planificador
- **THEN** no ve pestañas, y se le ofrece guardar su horario en una cuenta para tener varios

#### Scenario: En el celular
- **WHEN** abre el planificador a 360 píxeles con tres horarios
- **THEN** ve el nombre del que está abierto y un menú con los demás y sus acciones

### Requirement: R040 - Contador de créditos
La interfaz SHALL mostrar siempre los créditos del horario y el máximo, con un texto y un color según el estado que informa el servidor: normal, cerca del límite, completo o excedido. SHALL decir aparte cuántas materias están sin grupo y cuántos créditos sumarían, y cuántas no tienen los créditos registrados. SHALL NOT depender solo del color. Fuentes: HOR-03 y RF-2.2.

#### Scenario: Cerca del límite
- **WHEN** el horario llega a 18 créditos
- **THEN** el contador dice que está cerca del límite

#### Scenario: Completo
- **WHEN** el horario suma exactamente 21 créditos
- **THEN** el contador dice que llegó al máximo, sin tratarlo como un error

#### Scenario: Excedido
- **WHEN** un administrador registra los créditos de una materia y el horario pasa a 23
- **THEN** el contador dice que se pasó del máximo, y las materias siguen en el horario

#### Scenario: Materias sin grupo
- **WHEN** el horario tiene 12 créditos con grupo y una materia de 3 créditos sin grupo
- **THEN** el contador dice 12 de 21, y aparte que hay una materia sin grupo que sumaría 3

#### Scenario: Siempre a la vista
- **WHEN** una persona recorre la búsqueda o sus materias, en cualquier ancho
- **THEN** los créditos siguen a la vista

### Requirement: R043 - Planear desde una pantalla angosta
Por debajo de 1024 píxeles, el planificador SHALL tener una barra inferior fija con «Buscar», «Horario» y «Mis materias», y SHALL mostrar una parte a la vez, conservando cómo quedó cada una. El calendario SHALL poder verse por día o por semana. Cada grupo SHALL poder verse en el horario antes de elegirlo. Los controles SHALL medir al menos 44 por 44 píxeles. Fuentes: HOR-01, HOR-07 y RNF-5.

#### Scenario: Cambiar de parte
- **WHEN** una persona busca una materia a 360 píxeles, pasa a «Horario» y vuelve a «Buscar»
- **THEN** encuentra la misma búsqueda, en el mismo punto de la lista y con las mismas materias abiertas

#### Scenario: Parte inicial
- **WHEN** abre el planificador con el horario vacío, y luego con uno que ya tiene materias
- **THEN** la primera vez ve «Buscar» y la segunda «Horario»

#### Scenario: Semana en el celular
- **WHEN** elige la semana a 360 píxeles, con clases de lunes a sábado
- **THEN** ve los seis días sin desplazamiento horizontal, cada clase con el color y la sigla de su materia, y una lista que dice a qué materia corresponde cada sigla

#### Scenario: Dos materias con la misma sigla
- **WHEN** dos materias del horario tendrían la misma sigla
- **THEN** cada una recibe una distinta

#### Scenario: Detalle desde la semana
- **WHEN** toca una clase en la semana del celular
- **THEN** ve su sede, su salón, su docente y todo lo demás en la hoja de R037

#### Scenario: Semana en una tableta
- **WHEN** elige la semana a 800 píxeles
- **THEN** cada clase muestra su nombre, su grupo, su sede y su salón completos

#### Scenario: Ver un grupo en el horario
- **WHEN** elige «Ver en mi horario» en un grupo que se puede elegir
- **THEN** ve ese grupo punteado sobre su horario, puede elegirlo ahí mismo, y si vuelve encuentra la lista donde la dejó y el horario sin cambios

#### Scenario: Grupo que se cruza
- **WHEN** elige «Ver en mi horario» en un grupo que se cruza
- **THEN** ve con qué se cruza y no puede elegirlo

#### Scenario: La barra no tapa nada
- **WHEN** baja hasta el final de cualquiera de las tres partes, o aparece un aviso
- **THEN** el último contenido y el aviso se ven completos, sin que la barra los tape

#### Scenario: Mantener presionado un grupo
- **WHEN** mantiene presionada la tarjeta de un grupo con el dedo
- **THEN** lo ve en su horario igual que con «Ver en mi horario», y el grupo no se elige

#### Scenario: Deslizar entre días
- **WHEN** desliza el dedo hacia un lado en la vista por día
- **THEN** pasa al día siguiente o al anterior de los visibles, y también puede hacerlo con los botones de los días

#### Scenario: Cambiar el ancho
- **WHEN** gira el dispositivo o cambia el ancho de la ventana entre 800 y 1280 píxeles
- **THEN** conserva la búsqueda, las materias abiertas y el horario

### Requirement: R175 - Materias sin grupo en la interfaz
La interfaz SHALL permitir agregar una materia desde la búsqueda sin elegir su grupo, y SHALL mostrarla en «Mis materias» como «Sin grupo», con los mismos grupos y acciones que las demás. Si al agregarla solo uno de sus grupos se puede elegir, SHALL elegirlo y decirlo. SHALL conservar estas materias en el horario de invitado y al pasarlo a la cuenta. Fuentes: HOR-02, HOR-03, HOR-16 y HOR-19.

#### Scenario: Agregar sin grupo
- **WHEN** una persona elige «Agregar» en una materia con varios grupos que caben
- **THEN** la materia aparece en «Mis materias» como «Sin grupo», con un color, y el calendario no cambia

#### Scenario: Elegir el grupo después
- **WHEN** abre esa materia y elige un grupo que se puede elegir
- **THEN** sus clases aparecen en el calendario con el mismo color, con un solo clic

#### Scenario: Sacar del calendario
- **WHEN** elige «Sacar del calendario» en una materia que ya tiene grupo
- **THEN** sus clases salen del calendario, sus créditos dejan de contar y la materia conserva su color y su puesto en la lista

#### Scenario: Un solo grupo posible
- **WHEN** agrega una materia y solo uno de sus grupos se puede elegir
- **THEN** queda con ese grupo, el aviso lo dice y ofrece deshacer

#### Scenario: Ningún grupo posible
- **WHEN** agrega una materia y todos sus grupos se cruzan
- **THEN** queda sin grupo y se dice que ninguno cabe todavía

#### Scenario: Materia que ya está
- **WHEN** busca una materia que ya está en el horario, con grupo o sin él
- **THEN** su ficha dice que ya está y no ofrece agregarla otra vez

#### Scenario: Sin cuenta
- **WHEN** un invitado con dos materias sin grupo recarga la página, y después ingresa a su cuenta
- **THEN** en los dos casos siguen ahí, con su color

#### Scenario: Exportar e imprimir
- **WHEN** exporta o imprime un horario con materias sin grupo
- **THEN** el calendario sale con las clases y los bloques, sin esas materias

### Requirement: R176 - Búsqueda en la dirección
La interfaz SHALL reflejar el texto y los filtros de la búsqueda en la dirección de la página, y SHALL aplicarlos al abrirla. SHALL NOT incluir en ella datos de la cuenta, del horario ni de los bloques personales. Sin cuenta, SHALL recordar en el navegador la última carrera o los planes elegidos. Los filtros de la dirección SHALL tener prioridad sobre los recordados. Fuentes: HOR-02 y RNF-4.

#### Scenario: Recargar
- **WHEN** una persona busca «calculo» con una sede y dos días marcados, y recarga la página
- **THEN** ve el mismo texto, los mismos filtros y los mismos resultados

#### Scenario: Compartir
- **WHEN** otra persona abre ese enlace, con o sin sesión
- **THEN** ve la misma búsqueda, y «que quepan en mi horario» se calcula con el horario de quien lo abre

#### Scenario: Botón Atrás
- **WHEN** pone un filtro, abre la guía del SGA y usa el botón Atrás
- **THEN** vuelve al planificador con ese filtro puesto

#### Scenario: Carrera recordada
- **WHEN** alguien sin cuenta elige su carrera, cierra el navegador y vuelve
- **THEN** su carrera sigue marcada y puede quitarla

#### Scenario: Dirección con datos que ya no existen
- **WHEN** abre un enlace con una sede o un plan que ya no existe, o con valores inválidos
- **THEN** se ignora lo que no sirve, se avisa, y el resto de la búsqueda funciona

### Requirement: R177 - Recorrer todos los resultados
La interfaz SHALL cargar más materias al acercarse al final de la lista, hasta mostrarlas todas, sin repetir ninguna ni mover las que ya se ven. SHALL decir cuántas materias y cuántos grupos hay en total. Con un solo plan, o una carrera de un único plan vigente, SHALL separar las materias por semestre, con las electivas y las que no tienen semestre registrado al final. Fuentes: HOR-02, RF-2.1, RF-2.4 y RF-2.6.

#### Scenario: Llegar a la última
- **WHEN** una búsqueda encuentra 69 materias y la persona baja hasta el final
- **THEN** ve las 69, cada una una sola vez, y al terminar se dice que son todas

#### Scenario: Con el teclado
- **WHEN** recorre los resultados solo con el teclado
- **THEN** también llega a la última materia, y se anuncia cuando aparecen más

#### Scenario: Falla al cargar más
- **WHEN** se pierde la conexión mientras se cargan más
- **THEN** las que ya estaban se conservan y se ofrece reintentar

#### Scenario: Cambiar la búsqueda
- **WHEN** cambia el texto o un filtro después de haber cargado varias veces
- **THEN** la lista empieza de nuevo con los resultados nuevos, sin mezclar los anteriores

#### Scenario: Separadas por semestre
- **WHEN** elige un solo plan de estudios, o una carrera con un único plan vigente, que tiene los semestres registrados
- **THEN** las materias salen bajo el título de su semestre, en orden, y al final las electivas y las que no tienen semestre

#### Scenario: Sin semestres que mostrar
- **WHEN** no hay plan elegido, hay varios, la carrera tiene varios vigentes, o el plan no tiene semestres registrados
- **THEN** la lista sale por nombre y sin títulos vacíos

### Requirement: R178 - Cuántos grupos sirven
La interfaz SHALL mostrar en cada materia de la búsqueda, sin abrirla, cuántos de sus grupos se pueden elegir en el horario actual, según lo que informa el servidor (R174). SHALL actualizarlo cuando el horario cambia y SHALL coincidir con lo que se ve al abrir la materia. Fuentes: HOR-02, HOR-03 y HOR-16.

#### Scenario: Algunos grupos sirven
- **WHEN** 3 de los 12 grupos de una materia se pueden elegir
- **THEN** su ficha lo dice, y al abrirla son 3 los que se pueden elegir

#### Scenario: Ninguno sirve
- **WHEN** todos los grupos se cruzan o la materia pasaría de 21 créditos
- **THEN** la ficha dice que ninguno se puede elegir y por cuál de las dos razones

#### Scenario: Cambia el horario
- **WHEN** agrega una materia que ocupa las horas de otras
- **THEN** la cantidad de cada ficha se actualiza sin volver a buscar ni mover la lista

#### Scenario: Horario vacío
- **WHEN** el horario no tiene nada
- **THEN** la ficha solo dice cuántos grupos tiene la materia

### Requirement: R179 - Reportes y prerrequisitos a la vista
La interfaz SHALL avisar en cada grupo si tiene un reporte de horario abierto (R054) y SHALL permitir reportarlo desde su tarjeta. SHALL mostrar los prerrequisitos registrados de una materia en los planes elegidos (R134), al abrirla y en el detalle de su clase. Nada de esto SHALL impedir elegir un grupo. Fuentes: HOR-02, HOR-15, RF-2.5, RF-2.12 y RNF-9.

#### Scenario: Grupo con un reporte abierto
- **WHEN** un grupo tiene un reporte de horario sin resolver
- **THEN** su tarjeta y el detalle de sus clases dicen «Hay un reporte en revisión», sin decir quién lo envió ni qué dice, y el grupo se puede elegir igual

#### Scenario: Reportar un grupo
- **WHEN** elige «¿Algo está mal?» en la tarjeta de un grupo
- **THEN** se abre el formulario de reporte con la materia y el grupo llenos, y la tarjeta no se elige

#### Scenario: Prerrequisitos
- **WHEN** abre una materia que tiene prerrequisitos en el plan elegido
- **THEN** ve el código y el nombre de cada uno, y que Nexo no comprueba si ya los aprobó

#### Scenario: Prerrequisitos en varios planes
- **WHEN** hay dos planes elegidos y los prerrequisitos son distintos en cada uno
- **THEN** se dice a qué plan corresponde cada lista

#### Scenario: Sin datos
- **WHEN** no hay un plan elegido, o el plan no tiene prerrequisitos registrados para esa materia
- **THEN** no se afirma que la materia no los tenga

### Requirement: R180 - Comparar dos horarios
La interfaz SHALL mostrar lado a lado dos horarios guardados del semestre activo, elegidos por la persona, cada uno con su calendario completo y sus créditos. SHALL señalar, también con texto, las materias que están solo en uno y las que tienen distinto grupo. SHALL NOT modificar ninguno mientras se comparan, y SHALL permitir abrir cualquiera de los dos para cambiarlo. En pantallas angostas SHALL mostrarlos uno debajo del otro. Fuentes: HOR-09, HOR-18 y RF-2.11.

#### Scenario: Ver los dos
- **WHEN** una persona con dos o más horarios elige «Comparar» en una pantalla de 1024 píxeles o más
- **THEN** ve dos calendarios completos a la vez, con el nombre y los créditos de cada horario, y puede cambiar cuáles compara

#### Scenario: Mismos días y horas
- **WHEN** los dos horarios usan días u horas distintos
- **THEN** los dos calendarios muestran los mismos días y las mismas horas, para que se puedan comparar

#### Scenario: Diferencias
- **WHEN** los horarios comparten una materia con distinto grupo y uno tiene una materia que el otro no
- **THEN** las dos diferencias se señalan en los calendarios y aparecen en una lista con sus nombres y grupos

#### Scenario: Horarios iguales
- **WHEN** compara un horario con una copia que no ha cambiado
- **THEN** se dice que no hay diferencias

#### Scenario: Quedarse con uno
- **WHEN** elige «Seguir con este» en uno de los dos
- **THEN** ese horario queda abierto en el planificador, y el otro no cambia ni se elimina

#### Scenario: Ver una clase mientras compara
- **WHEN** abre una clase de cualquiera de los dos
- **THEN** ve sus datos, sin acciones que cambien el horario

#### Scenario: Un solo horario
- **WHEN** elige «Comparar» y solo tiene un horario
- **THEN** se explica que hacen falta dos y se ofrece duplicarlo

#### Scenario: Comparar en el celular
- **WHEN** compara dos horarios a 360 píxeles
- **THEN** ve la semana de los dos, una debajo de la otra, y la lista de diferencias, sin desplazamiento horizontal

#### Scenario: Volver
- **WHEN** termina de comparar o usa el botón Atrás del navegador
- **THEN** vuelve al planificador con el horario que tenía abierto

### Requirement: R181 - Encontrar un grupo dentro de una materia
Al abrir una materia, la interfaz SHALL ordenar sus grupos así: el elegido, los que se pueden elegir y los que no. SHALL NOT cambiar ese orden mientras la materia siga abierta. Si tiene más de ocho grupos, SHALL ofrecer un filtro rápido por sede, día y docente, con las reglas de R030, que solo afecta a esa materia, y SHALL decir cuántos grupos quedan. Fuentes: HOR-02, HOR-16 y RNF-4.

#### Scenario: Orden de los grupos
- **WHEN** abre una materia con un grupo elegido, cinco que se pueden elegir y seis que se cruzan
- **THEN** los ve en ese orden

#### Scenario: Elegir otro
- **WHEN** elige otro grupo con la materia abierta
- **THEN** las tarjetas no cambian de lugar, y el orden se actualiza la próxima vez que la abre

#### Scenario: Filtro rápido
- **WHEN** abre una materia de 70 grupos y marca martes, jueves y una sede
- **THEN** ve solo los grupos que tienen todas sus clases en esos días y alguna en esa sede, se dice cuántos son, y la búsqueda y las demás materias no cambian

#### Scenario: Filtro sin grupos
- **WHEN** ningún grupo cumple el filtro rápido
- **THEN** se dice y se ofrece quitarlo ahí mismo

#### Scenario: Pocos grupos
- **WHEN** abre una materia de tres grupos
- **THEN** no aparece el filtro rápido

### Requirement: R182 - Preguntar qué se estudia
En la primera visita al planificador, si no se conoce la carrera de la persona, la interfaz SHALL preguntar «¿Qué estudias?» con un buscador de carreras, y SHALL usar la respuesta como filtro de la búsqueda. SHALL poder omitirse, SHALL NOT impedir buscar ni agregar materias, y SHALL NOT volver a preguntar en ese navegador después de responder u omitir. Con cuenta, SHALL guardar la carrera en ella. Fuentes: HOR-01, HOR-02, HOR-07 y RNF-4.

#### Scenario: Responder
- **WHEN** alguien nuevo escribe parte del nombre de su carrera, sin tildes, y la elige
- **THEN** la pregunta desaparece, la búsqueda muestra las materias de esa carrera y el filtro aparece como puesto

#### Scenario: Omitir
- **WHEN** elige «Ahora no» y vuelve otro día en el mismo navegador
- **THEN** ve la búsqueda sin filtro y no se le pregunta otra vez

#### Scenario: Buscar sin responder
- **WHEN** ignora la pregunta y busca una materia
- **THEN** ve los resultados y puede agregarla

#### Scenario: Con cuenta
- **WHEN** una persona con sesión y sin carrera guardada responde
- **THEN** la carrera queda guardada en su cuenta y se le dice, y la ve marcada al entrar desde otro equipo

#### Scenario: Carrera ya conocida
- **WHEN** la cuenta ya tiene una carrera, o la dirección trae un plan
- **THEN** no se le pregunta
```

### schedule-planner

```markdown
# Spec Delta

## ADDED Requirements

### Requirement: R170 - Materias sin grupo
Un horario SHALL admitir materias del semestre sin grupo elegido, cada una con su color. SHALL NOT sumarlas al total de créditos ni al tope de 21, y SHALL informar aparte cuántas son y cuántos créditos sumarían. SHALL permitir agregarlas, quitarlas, cambiar su color, elegirles un grupo con las reglas de R017 y R018, y devolverlas a sin grupo. La validación sin sesión (R024) SHALL aceptarlas con las mismas reglas. Fuentes: HOR-02, HOR-03, HOR-10 y RF-2.2.

#### Scenario: Agregar una materia sin grupo
- **WHEN** un estudiante agrega sin grupo una materia que se ofrece en el semestre del horario
- **THEN** el horario la devuelve sin grupo, con su color, y el total de créditos no cambia

#### Scenario: Con 21 créditos
- **WHEN** el horario ya suma 21 créditos y se agrega una materia sin grupo
- **THEN** se acepta, y elegirle después un grupo responde 409 con código CREDIT_LIMIT_EXCEEDED sin cambiar el horario

#### Scenario: Elegir su grupo
- **WHEN** se elige un grupo que no se cruza y respeta el tope
- **THEN** la materia queda con ese grupo, el mismo color y sus créditos sumados

#### Scenario: Grupo que se cruza
- **WHEN** el grupo elegido se cruza con otra materia o con un bloque personal
- **THEN** la respuesta es 409 con código SCHEDULE_CONFLICT y la materia sigue sin grupo

#### Scenario: Materia repetida
- **WHEN** se agrega una materia que ya está en el horario, con grupo o sin él
- **THEN** la respuesta es 409 con código SUBJECT_ALREADY_IN_SCHEDULE

#### Scenario: Materia que no se ofrece
- **WHEN** se agrega una materia que no existe o que no tiene grupos en el semestre del horario
- **THEN** la petición se rechaza y el horario no cambia

#### Scenario: Semestre anterior
- **WHEN** se intenta agregar, cambiar o quitar una materia sin grupo en un horario de otro semestre
- **THEN** la respuesta es 409 con código SEMESTER_CLOSED

#### Scenario: Horarios que ya existían
- **WHEN** se aplica el cambio a una base con horarios guardados
- **THEN** cada uno conserva sus materias, grupos, colores, bloques y notas

#### Scenario: Eliminar la cuenta
- **WHEN** un estudiante elimina su cuenta
- **THEN** no queda ninguna de sus materias sin grupo

### Requirement: R171 - Duplicar un horario
La API SHALL crear, en una sola operación, una copia de un horario propio del semestre activo, con sus materias, grupos, colores, bloques personales, notas y materias sin grupo. La copia SHALL ser independiente del original y SHALL contar para el máximo de cinco (R016). Fuentes: HOR-18 y RF-2.11.

#### Scenario: Copia completa
- **WHEN** un estudiante duplica un horario con materias, bloques, notas y una materia sin grupo
- **THEN** la respuesta es 201 con un horario nuevo que tiene lo mismo, y el original no cambia

#### Scenario: Copia independiente
- **WHEN** quita una materia de la copia
- **THEN** el original la conserva

#### Scenario: Máximo de horarios
- **WHEN** ya tiene cinco horarios en el semestre activo
- **THEN** la respuesta es 409 con código SCHEDULE_LIMIT_REACHED y no se crea nada

#### Scenario: Semestre anterior
- **WHEN** duplica un horario de un semestre que no está activo
- **THEN** la respuesta es 409 con código SEMESTER_CLOSED

#### Scenario: Horario ajeno
- **WHEN** duplica un horario de otra persona o que no existe
- **THEN** la respuesta es 404

### Requirement: R172 - Estado de los créditos
La API SHALL informar, en cada horario y en la validación sin sesión, el estado de sus créditos: normal hasta 17, cerca del límite de 18 a 20, completo en 21 y excedido por encima de 21. Un horario excedido SHALL conservarse y SHALL poder reducirse. Fuentes: HOR-03 y RF-2.2.

#### Scenario: Cada estado
- **WHEN** se consultan horarios de 17, 18, 20, 21 y 23 créditos
- **THEN** sus estados son normal, cerca del límite, cerca del límite, completo y excedido

#### Scenario: Quitar de un horario excedido
- **WHEN** un estudiante quita una materia de un horario de 26 créditos y queda en 23
- **THEN** la materia se quita y el estado sigue siendo excedido

#### Scenario: Sin sesión
- **WHEN** un visitante valida un horario de 18 créditos
- **THEN** recibe el mismo estado que tendría guardado

### Requirement: R173 - Reportes abiertos en el horario
La API SHALL indicar si un grupo tiene un reporte de horario abierto, con el mismo criterio y la misma reserva de R054, también en los grupos de un horario del semestre activo y al consultar los grupos de una materia (R035). Fuentes: HOR-03, HOR-15 y RNF-9.

#### Scenario: Grupo elegido con un reporte abierto
- **WHEN** un estudiante abre un horario que tiene un grupo con un reporte de horario sin resolver
- **THEN** ese grupo está marcado, sin decir cuántos reportes hay, quién los envió ni qué dicen

#### Scenario: Reporte cerrado
- **WHEN** todos los reportes de horario de ese grupo se cierran y se vuelve a abrir el horario
- **THEN** el grupo ya no está marcado
```

### academic-catalog

```markdown
# Spec Delta

## MODIFIED Requirements

### Requirement: R030 - Combined offer filters
The subject search SHALL accept, in any combination, filters by campus, study plan, days, time bands, teacher, group, one or more faculties, one or more subject types and compatibility with a schedule. The server SHALL apply them, and every returned group SHALL satisfy all the group filters by itself. Subjects without such a group SHALL be omitted. (HOR-02, RF-2.1, RF-2.2, RF-2.4)

#### Scenario: Filters hold in the same group
- **WHEN** a subject has one group with the requested teacher and a different group on the requested day
- **THEN** the subject is not returned for a search that combines both filters

#### Scenario: Days
- **WHEN** a caller filters by Tuesday and Thursday
- **THEN** every session of every returned group is on Tuesday or Thursday

#### Scenario: Time bands
- **WHEN** a caller filters by one or more of morning 6-12, afternoon 12-18 and evening 18-22
- **THEN** every session of every returned group fits within the selected bands, and a session from 11 to 13 fits only when both morning and afternoon are selected

#### Scenario: Group without sessions
- **WHEN** a caller filters by days or time bands and a group has no sessions
- **THEN** that group is not returned

#### Scenario: Teacher
- **WHEN** a caller filters by words of a teacher name in any order, without accents or in another letter case
- **THEN** only groups whose teacher name contains all those words are returned

#### Scenario: Group
- **WHEN** a caller filters by group 020-81 or by group 81
- **THEN** only groups with that full code, or with that number in any curricular project, are returned

#### Scenario: Faculty
- **WHEN** a caller filters by faculty
- **THEN** only groups offered by a curricular project of that faculty are returned

#### Scenario: Several faculties
- **WHEN** a caller filters by two faculties
- **THEN** groups offered by a curricular project of either faculty are returned, and no others

#### Scenario: Several subject types
- **WHEN** a caller filters by intrinsic and extrinsic elective together with a study plan
- **THEN** subjects registered with either type in that plan are returned, each one once, and the totals count them once

#### Scenario: Subject type
- **WHEN** a caller filters by mandatory, intrinsic elective, extrinsic elective or propaedeutic together with a study plan
- **THEN** only subjects registered with that type in that plan are returned, and subjects without a registered type are not

#### Scenario: Subject type without a study plan
- **WHEN** a caller filters by type without a study plan
- **THEN** the response is 400

#### Scenario: Compatibility for a visitor
- **WHEN** a caller without credentials sends the groups and personal blocks of a schedule
- **THEN** no returned group overlaps any of them, where a session ending at the hour another starts does not overlap

#### Scenario: Compatibility with a saved schedule
- **WHEN** an authenticated student sends the identifier of an own schedule
- **THEN** no returned group overlaps the groups or personal blocks of that schedule

#### Scenario: Change the group of a planned subject
- **WHEN** a subject is already in the schedule used for compatibility
- **THEN** its other groups are compared with the rest of the schedule and not with its current group

#### Scenario: Schedule of another user
- **WHEN** a caller sends the identifier of a schedule that belongs to another user or does not exist
- **THEN** the response is 404 in both cases and does not reveal which one happened

#### Scenario: Saved schedule without credentials
- **WHEN** a caller without a valid token sends a schedule identifier
- **THEN** the response is 401

#### Scenario: Schedule of another semester
- **WHEN** the schedule or the groups used for compatibility do not belong to the searched semester
- **THEN** the response is 400

## ADDED Requirements

### Requirement: R174 - Grupos que se pueden elegir
La búsqueda SHALL informar, cuando recibe un horario guardado propio o el de un visitante y se le pide, cuántos grupos de cada materia se pueden elegir en él, sobre todos los que la materia tiene en el semestre y con las mismas reglas de R035. SHALL informarlo también sin filtrar por compatibilidad, y SHALL seguir cumpliendo el tiempo de R061. Fuentes: HOR-02, HOR-16 y RNF-1.

#### Scenario: Contar sin filtrar
- **WHEN** se busca con un horario, sin pedir solo los grupos compatibles
- **THEN** salen las mismas materias que sin el horario, y cada una dice cuántos grupos tiene y cuántos se pueden elegir

#### Scenario: Coincide con el estado de los grupos
- **WHEN** se consulta el estado de los grupos de cualquiera de esas materias con el mismo horario
- **THEN** la cantidad de grupos que se pueden elegir es la misma, contando el que ya está elegido

#### Scenario: Tope de créditos
- **WHEN** ningún grupo de una materia se cruza, pero la materia pasaría de 21 créditos
- **THEN** la cantidad es 0 y se distingue de una materia cuyos grupos se cruzan todos

#### Scenario: Horario ajeno
- **WHEN** se pide la cuenta con el horario de otra persona, o con uno guardado sin haber ingresado
- **THEN** la respuesta es 404 o 401, como en R030
```

### design-system

```markdown
# Spec Delta

## MODIFIED Requirements

### Requirement: R058 - Movimiento
La interfaz SHALL mostrar de forma gradual, entre 150 y 300 milisegundos, los cambios de tamaño y de posición que causa una acción de la persona: agregar o quitar una materia o un bloque, cambiar de grupo, abrir o cerrar los grupos, deshacer o rehacer, cambiar de horario o de vista, y abrir o cerrar diálogos, hojas y popovers. El número de créditos SHALL llegar gradualmente a su nuevo valor. El movimiento SHALL NOT impedir la acción siguiente ni agregar esperas, y SHALL desactivarse cuando el sistema pide reducirlo. Fuentes: HOR-03, RNF-1 y RNF-4.

#### Scenario: Agregar una materia
- **WHEN** una persona agrega una materia
- **THEN** sus clases aparecen gradualmente en el calendario y la lista crece sin saltos

#### Scenario: Abrir y cerrar los grupos
- **WHEN** abre o cierra los grupos de cualquier materia, esté arriba o abajo en la lista
- **THEN** la materia y las demás fichas llegan juntas a su lugar, pasando por posiciones intermedias, y desde 1024 píxeles el calendario no se mueve

#### Scenario: Cambiar de grupo
- **WHEN** elige otro grupo
- **THEN** las clases pasan gradualmente a su nuevo lugar

#### Scenario: Contador de créditos
- **WHEN** agrega una materia de 3 créditos a un horario de 12
- **THEN** el número pasa de 12 a 15 gradualmente, y a un lector de pantalla se le anuncia solo el valor final

#### Scenario: Cambiar de horario o de vista
- **WHEN** abre otra pestaña de horario u otra vista
- **THEN** la anterior y la nueva se funden, sin parpadeo, sin que la cabecera se mueva y sin retrasar el uso de la nueva

#### Scenario: Elegir un grupo que se cruza
- **WHEN** intenta elegir un grupo que se cruza con una clase
- **THEN** su tarjeta tiembla apenas y esa clase se resalta en el calendario, y con movimiento reducido solo se resalta

#### Scenario: Navegador sin esa transición
- **WHEN** el navegador no admite el fundido entre vistas
- **THEN** la vista cambia de una vez y todo funciona igual

#### Scenario: Cerrar un diálogo
- **WHEN** cierra un diálogo, una hoja o un popover
- **THEN** desaparece gradualmente y el foco vuelve de inmediato al control que lo abrió

#### Scenario: Acción durante el movimiento
- **WHEN** la persona hace otra acción antes de que termine el movimiento
- **THEN** la interfaz la atiende y llega al estado correcto

#### Scenario: Equipo lento
- **WHEN** se agregan materias, se abren grupos y se cambia de grupo con el procesador seis veces más lento
- **THEN** la interfaz responde en 200 milisegundos o menos, y una vez iniciado el movimiento ninguna tarea la detiene más de 50 milisegundos

#### Scenario: Preferencia de movimiento reducido
- **WHEN** el sistema pide reducir el movimiento
- **THEN** cada cambio se aplica de una vez, con el mismo resultado
```

## Historial del documento

**Revisión 1** (26-dic-2026): versión inicial.

**Revisión 2** (26-dic-2026): el usuario pidió incluir todo lo relacionado con la feature. Se agregan comparar dos horarios lado a lado (R180), el orden y el filtro rápido de los grupos (R181), la pregunta «¿Qué estudias?» (R182), sacar una materia del calendario sin quitarla, deshacer después de recargar, el aviso de cruce y los gestos del celular. Se aclara que las pestañas son dentro de Nexo.

**Revisión 3** (26-dic-2026): el usuario pidió un nombre que dijera la intención de «Dejar sin grupo». Pasa a llamarse «Sacar del calendario», y en la ventana de la clase «Quitar» pasa a «Quitar materia», para que no se confundan.
