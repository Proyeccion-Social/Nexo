# Spec Delta

## ADDED Requirements

### Requirement: R183 - Aspecto propio de las clases
Cada clase del horario SHALL tener la misma forma, con esquinas redondas y sin un borde grueso en un solo lado, en el calendario, la semana compacta, la comparación, la muestra de la página de inicio, la impresión y la imagen. Un bloque personal SHALL distinguirse de una materia por algo más que el color. El texto SHALL conservar un contraste de 4,5 a 1 en cada color, en claro y en oscuro. En oscuro, cada color de la paleta SHALL conservar su tono de forma evidente, y dos colores de la paleta SHALL distinguirse entre sí. Fuentes: HOR-01, HOR-04, RF-2.3 y RNF-4.

#### Scenario: La misma clase en todas partes
- **WHEN** una persona ve una clase en el calendario, la imprime y la exporta como imagen
- **THEN** tiene la misma forma, el mismo color y los mismos datos en las tres

#### Scenario: Semana compacta
- **WHEN** abre la semana a 360 píxeles
- **THEN** las clases tienen la misma forma, con su sigla

#### Scenario: Bloque personal en gris
- **WHEN** imprime en blanco y negro un horario con materias y un bloque personal
- **THEN** distingue cuál es el bloque personal

#### Scenario: Cualquier color
- **WHEN** se revisan todos los colores de materia, en claro y en oscuro
- **THEN** el texto de la clase se lee con un contraste de 4,5 a 1 o más

#### Scenario: Colores en modo oscuro
- **WHEN** abre en modo oscuro un horario con siete elementos, uno de cada color de la paleta
- **THEN** cada uno se ve de su color y no gris, y la diferencia entre dos cualesquiera es al menos el doble que antes de esta feature

### Requirement: R184 - Horario como panel
Desde 1024 píxeles, el horario SHALL verse como un panel separado de los bordes de la ventana y de la columna de materias, sin perder lo que exige R081. La columna SHALL conservar todas sus funciones. Fuentes: HOR-01, RF-2.7 y RNF-4.

#### Scenario: Panel con márgenes
- **WHEN** abre el planificador a 1366 y a 1920 píxeles
- **THEN** el horario tiene espacio a los cuatro lados y sus esquinas redondas se ven completas

#### Scenario: Legible en un portátil
- **WHEN** abre un horario de seis materias, de lunes a sábado, a 1366 por 650 píxeles
- **THEN** ve la semana completa sin desplazar nada, con letra de 12 píxeles o más y todos los datos de cada clase

#### Scenario: En el celular
- **WHEN** abre el horario a 360 píxeles
- **THEN** no hay desplazamiento horizontal y los días conservan el ancho para tocarlos

### Requirement: R185 - Barras de desplazamiento
Las zonas que se desplazan SHALL usar el desplazamiento del navegador y, donde este lo permita, barras con los colores de Nexo, verticales y horizontales, que se atenúan al dejar de usarlas. SHALL NOT reemplazar la rueda, el dedo, el teclado ni el arrastre de la barra. Donde el navegador no permita cambiarlas, SHALL quedar las suyas. Fuentes: RNF-4 y RNF-5.

#### Scenario: Dejar de desplazar
- **WHEN** desplaza la columna de materias en un navegador que permite dar color a la barra, y se detiene
- **THEN** la barra se ve más marcada mientras se mueve, y poco después se atenúa sin desaparecer

#### Scenario: Usar la barra
- **WHEN** pone el cursor sobre la zona que se desplaza
- **THEN** la barra vuelve a marcarse y se puede arrastrar

#### Scenario: Barra horizontal
- **WHEN** una zona se desplaza de lado
- **THEN** su barra tiene los mismos colores y se atenúa igual

#### Scenario: Navegador que no lo permite
- **WHEN** abre Nexo en un navegador que no deja cambiar las barras, o en un celular
- **THEN** ve las del sistema y todo se desplaza igual

#### Scenario: Contraste alto del sistema
- **WHEN** el sistema usa colores forzados
- **THEN** la barra usa los colores del sistema

### Requirement: R186 - Cerrar la sesión sin dejar rastro
Al cerrar la sesión, al vencerse o al eliminar la cuenta, la interfaz SHALL borrar el texto de la búsqueda, los filtros, la carrera y las materias abiertas, de la pantalla, de lo guardado en el navegador y de la dirección. Al vencerse SHALL conservar solo qué horario estaba abierto, para volver a él (R044). SHALL NOT borrar el horario que un invitado armó en ese navegador. Fuentes: INI-03, HOR-02 y RNF-4.

#### Scenario: Cerrar la sesión
- **WHEN** una persona con una carrera, un texto y dos filtros puestos cierra la sesión
- **THEN** la búsqueda queda vacía, sin filtros ni carrera, y la dirección no los tiene

#### Scenario: La siguiente persona
- **WHEN** otra persona ingresa o usa Nexo como invitada después, en el mismo navegador
- **THEN** no ve la búsqueda, los filtros ni la carrera de la anterior, tampoco al recargar

#### Scenario: Botón Atrás después de cerrar
- **WHEN** cierra la sesión y usa el botón Atrás del navegador
- **THEN** no vuelven la búsqueda ni los filtros de la sesión cerrada

#### Scenario: Sesión que se vence
- **WHEN** la sesión se vence con una búsqueda y filtros puestos
- **THEN** se borran igual, y al ingresar de nuevo la misma persona llega a su horario, con la carrera de su cuenta

#### Scenario: Eliminar la cuenta
- **WHEN** elimina su cuenta con filtros puestos
- **THEN** no queda ninguno, en la pantalla ni en la dirección

#### Scenario: Otra pestaña abierta
- **WHEN** cierra la sesión con Nexo abierto en otra pestaña del navegador
- **THEN** la otra pestaña también queda sin sesión, sin búsqueda, sin filtros y sin carrera

#### Scenario: Horario de invitado
- **WHEN** había un horario de invitado en ese navegador antes de ingresar y no se pudo guardar en la cuenta
- **THEN** sigue ahí después de cerrar la sesión

### Requirement: R187 - Guía de inscripción
El menú SHALL llamar «Guía de inscripción» a la guía. En cada vista, la primera mención del SGA SHALL decir «Sistema de Gestión Académica (SGA)», y la guía SHALL explicar en pocas palabras qué es. La dirección de la guía SHALL seguir siendo la misma. Fuentes: INI-01 y RNF-4.

#### Scenario: Encontrar la guía
- **WHEN** alguien que no conoce la sigla mira el menú, en cualquier ancho
- **THEN** lee «Guía de inscripción»

#### Scenario: Primera mención
- **WHEN** abre cualquier vista, imprime el horario o lo exporta como imagen
- **THEN** la primera vez lee «Sistema de Gestión Académica (SGA)», y después puede leer solo «SGA»

#### Scenario: Qué es el SGA
- **WHEN** abre la guía
- **THEN** lee que es la plataforma oficial de la universidad donde se inscriben las materias, y que Nexo no es oficial

#### Scenario: Enlace guardado
- **WHEN** abre un enlace a la guía guardado antes del cambio
- **THEN** llega a la guía

## MODIFIED Requirements

### Requirement: R027 - Navigable planner interface
La interfaz SHALL ser una aplicación web propia que ofrece calendario semanal, búsqueda con filtros de sede y plan, tipo de electiva, contador de créditos, notas, colores, movimiento exclusivo de bloques personales, historial, modo oscuro, modo invitado, guía de inscripción y avisos de que no es oficial. Cada vista SHALL tener su propia dirección. Progreso SHALL quedar oculto. Fuentes: INI-02, INI-03, HOR-01 a HOR-03 y HOR-07 a HOR-11.

#### Scenario: Open the interface
- **WHEN** una persona sin sesión abre la dirección del planificador
- **THEN** ve la búsqueda del semestre vigente y el calendario, y puede empezar a armar su horario

#### Scenario: Guest planning
- **WHEN** un visitante sin sesión agrega grupos en la interfaz
- **THEN** el servidor comprueba las reglas y el horario se guarda solo en el navegador

#### Scenario: Horarios guardados
- **WHEN** un estudiante con sesión crea, abre, renombra, modifica o elimina un horario
- **THEN** la operación funciona como antes de la migración, incluido el máximo de cinco horarios

#### Scenario: Regla incumplida
- **WHEN** el servidor rechaza un cambio por cruce, créditos, asignatura repetida o semestre cerrado
- **THEN** la interfaz explica el motivo y el horario no cambia

#### Scenario: Dirección directa
- **WHEN** una persona recarga la vista de un horario o usa el botón Atrás del navegador
- **THEN** llega a la vista correspondiente a esa dirección

#### Scenario: Progreso oculto
- **WHEN** un estudiante recorre la interfaz o escribe la antigua dirección de Progreso
- **THEN** no encuentra enlaces ni barras de avance, y esa dirección muestra la vista no encontrada

#### Scenario: Administración
- **WHEN** un administrador carga la oferta, activa un semestre o registra créditos
- **THEN** cada operación funciona como antes de la migración

### Requirement: R028 - Export and print
La interfaz SHALL exportar el horario visible como imagen PNG o JPG y como PDF mediante el diálogo de impresión del navegador, en el modo claro u oscuro que se está usando. SHALL imprimirlo en papel carta horizontal, en claro o en oscuro según elija la persona, y SHALL proponer siempre el claro como recomendado por su menor gasto de tinta. La lista de asignaturas que se imprime SHALL conservar el código y el SNIES de cada una, y SHALL ser la única lista de la interfaz del estudiante que los muestra. Fuentes: HOR-04 y RF-2.3.

#### Scenario: Export image
- **WHEN** una persona elige exportar el horario como imagen PNG
- **THEN** el navegador descarga un PNG con el calendario semanal y sus clases y bloques

#### Scenario: Exportar JPG
- **WHEN** una persona elige exportar el horario como imagen JPG
- **THEN** el navegador descarga un JPG con el mismo contenido y los mismos colores que el PNG

#### Scenario: Exportar en modo oscuro
- **WHEN** se exporta un horario como PNG, JPG o PDF con la interfaz en modo oscuro
- **THEN** el archivo sale con el fondo y los colores del modo oscuro, el texto legible y, en el PDF, sin marco blanco

#### Scenario: Exportar en modo claro
- **WHEN** se exporta un horario como PNG, JPG o PDF con la interfaz en modo claro
- **THEN** el archivo sale con fondo blanco y texto legible

#### Scenario: Print
- **WHEN** una persona elige «Imprimir», con la interfaz en cualquiera de los dos modos, y confirma sin cambiar nada
- **THEN** la impresión usa papel carta horizontal, muestra solo el horario y sale en claro, y al terminar la interfaz sigue en el modo que tenía

#### Scenario: Imprimir en oscuro
- **WHEN** una persona elige «Imprimir» y cambia la opción a oscuro
- **THEN** ve que gasta mucha tinta antes de confirmar, la impresión sale con los colores del modo oscuro, y la próxima vez el claro vuelve a estar elegido

#### Scenario: Códigos en la hoja impresa
- **WHEN** imprime un horario con dos materias, o lo guarda como PDF
- **THEN** la lista de asignaturas de la hoja trae el código y el SNIES de cada una

#### Scenario: La misma lista en pantalla
- **WHEN** abre un horario de otro semestre
- **THEN** la lista de asignaturas no muestra códigos, y al imprimirla sí

### Requirement: R036 - Elegir un grupo con vista previa
La interfaz SHALL mostrar cada materia del horario y cada resultado de la búsqueda con la misma ficha, que SHALL abrir y cerrar sus grupos con un clic en cualquier parte, salvo en sus botones; la flecha SHALL responder igual que el resto. La ficha SHALL destacar el nombre, los créditos y el número de grupos, y SHALL NOT mostrar el código ni el SNIES, salvo el código cuando dos materias se llaman igual y la carrera no alcanza para distinguirlas. Los grupos SHALL indicar cuál está elegido, cuáles se pueden elegir y por qué no los demás. Un grupo que se cruza SHALL decir con qué materia o bloque, qué días y a qué hora, una sola vez por cada uno, y SHALL NOT pintar toda la tarjeta con el color de error. Cada grupo SHALL ser una tarjeta con el docente, la sede y una línea por clase con el día, las horas y el salón. Con filtros puestos, SHALL mostrar primero los grupos que los cumplen y SHALL dejar los demás plegados debajo, con su cantidad. SHALL mostrar la vista previa de un grupo en el calendario al pasar el cursor o al enfocarlo con el teclado, y SHALL cambiar de grupo con un clic, sin quitar la materia. Fuentes: HOR-02, HOR-03 y HOR-16.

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
- **THEN** se indica con qué se cruza, los días y las horas, la vista previa lo distingue y elegirlo no cambia el horario

#### Scenario: Grupos junto al calendario
- **WHEN** una persona con seis materias entre las 7 y las 18 horas, con los salones como los trae el PDF oficial, abre la última de ellas en una pantalla de 1280 por 800 píxeles
- **THEN** ve sin desplazar la página el calendario completo y el primer grupo de esa materia, y el calendario no cambia de lugar

#### Scenario: Clic en la flecha
- **WHEN** hace clic sobre la flecha de una ficha, y luego otra vez
- **THEN** la ficha se abre y se cierra, igual que al hacer clic en el nombre

#### Scenario: Sin códigos en la ficha
- **WHEN** busca una materia por su código o su SNIES
- **THEN** la encuentra, y su ficha muestra el nombre, los créditos y cuántos grupos tiene, sin el código ni el SNIES

#### Scenario: Dos materias que se llaman igual
- **WHEN** la búsqueda trae dos materias con el mismo nombre
- **THEN** cada ficha dice qué carrera la ofrece, y si también es la misma, su código

#### Scenario: El mismo nombre con otra ortografía
- **WHEN** la búsqueda trae «Cálculo Diferencial» y «Cálculo diferencial», las dos de Ingeniería de Sistemas
- **THEN** cada ficha dice su código

#### Scenario: Un grupo se cruza varios días con la misma materia
- **WHEN** un grupo se cruza el martes y el jueves, de 16 a 18, con Matemáticas discretas
- **THEN** su tarjeta nombra la materia una sola vez, con los dos días y las horas juntos

#### Scenario: Se cruza con dos
- **WHEN** un grupo se cruza con una materia el lunes y con un bloque personal el viernes
- **THEN** la tarjeta muestra los dos, cada uno con su día, sus horas y su color, y se entiende sin ver el color

### Requirement: R037 - Detalle de una clase
La interfaz SHALL abrir, al activar una clase del calendario, una ventana con todos los datos de la materia, del grupo elegido y de cada una de sus clases, y con las acciones de cambiar de grupo, sacar del calendario, cambiar el color, quitar la materia y reportar. En pantallas angostas SHALL abrirla como hoja. En un horario de solo lectura SHALL mostrar los datos sin las acciones que lo cambian. Las acciones SHALL formar un solo grupo, sin textos entre ellas. La ventana SHALL mostrar el código y el SNIES. Fuera de ella, la interfaz del estudiante SHALL mostrarlos solo en la lista que se imprime (R028) y en las materias que se llaman igual (R036). Fuentes: HOR-03, HOR-10, HOR-15, RF-2.1 y RF-2.7.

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

#### Scenario: Explicación de sacar del calendario
- **WHEN** abre la ventana de una clase, con el cursor, el teclado o un lector de pantalla
- **THEN** la explicación de «Sacar del calendario» está dentro de ese botón, se anuncia con él, y los cuatro botones quedan juntos

### Requirement: R038 - Deshacer y rehacer
La interfaz SHALL deshacer y rehacer, en orden, agregar y quitar una materia, elegir, cambiar y quitar su grupo, cambiar un color, y crear, editar, mover y eliminar un bloque personal. SHALL ofrecerlo con botones, con el teclado y en el aviso de cada cambio. Desde 1024 píxeles, los botones SHALL ocupar solo su ícono y SHALL mostrar su nombre al pasar el cursor o enfocarlos, sin mover ni bloquear lo que está al lado. Cada horario SHALL tener sus propios cambios, que SHALL conservarse mientras Nexo siga abierto en esa pestaña del navegador, también al recargar. Funciona con cuenta y sin ella. Fuentes: HOR-03, HOR-10 y RNF-4.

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

#### Scenario: Nombre de los botones
- **WHEN** pasa el cursor por «Deshacer», o lo enfoca con el teclado, en una pantalla de 1024 píxeles o más
- **THEN** el botón se extiende y muestra su nombre, los demás botones no cambian de lugar, y se puede pasar a cualquiera de ellos

#### Scenario: Botones en el celular
- **WHEN** abre el horario a 360 píxeles
- **THEN** «Deshacer» y «Rehacer» muestran siempre su nombre

### Requirement: R039 - Horarios en pestañas
La interfaz SHALL mostrar los horarios guardados del semestre activo como pestañas dentro del planificador, encima del calendario y con su nombre, SHALL marcar el que está abierto y SHALL cambiar a otro con un clic. SHALL permitir crear, renombrar, duplicar y eliminar desde ahí. Las pestañas SHALL distinguirse a la vista de «Buscar» y «Mis materias». Crear otro horario SHALL verse con su nombre, o con su ícono y ayuda si no cabe, y las opciones SHALL tener un botón visible con ayuda. Desde 1024 píxeles las pestañas SHALL estar en la misma fila que los botones del horario, y en pantallas angostas SHALL ofrecerse como menú. Fuentes: HOR-09, HOR-11, HOR-18 y RF-2.11.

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

#### Scenario: Crear otro horario
- **WHEN** abre el planificador con sesión en una pantalla de 1280 píxeles o más
- **THEN** lee «Nuevo horario» junto a las pestañas, y entre 1024 y 1279 píxeles ve su ícono y el nombre aparece al pasar el cursor o enfocarlo

#### Scenario: Opciones del horario
- **WHEN** pasa el cursor por el botón de opciones de la pestaña abierta, o lo enfoca
- **THEN** ve qué es, y al activarlo puede renombrar, duplicar y eliminar

#### Scenario: Pestañas con un lector de pantalla
- **WHEN** recorre las pestañas de sus tres horarios con un lector de pantalla o con el teclado
- **THEN** cuenta tres pestañas, y las opciones de la abierta son un botón aparte, al que se llega después de ellas

#### Scenario: Crear desde el celular
- **WHEN** abre el menú de horarios a 360 píxeles
- **THEN** ve sus horarios, «Nuevo horario» y cuántos lleva de cinco

### Requirement: R161 - Esperas, errores y notas
La interfaz SHALL indicar cuándo está buscando o abriendo una vista, SHALL retirar un mensaje de error cuando la acción se vuelve a intentar y SHALL conservar las notas escritas sin exigir un botón para guardarlas. Los avisos SHALL NOT tapar la columna de materias ni las clases del calendario. Todo aviso SHALL durar 6 segundos y luego desvanecerse. SHALL detenerse mientras tenga el cursor o el foco encima y, si ya se estaba desvaneciendo, SHALL volver a verse entero. Fuentes: HOR-02, HOR-10, RNF-1 y RNF-4.

#### Scenario: Búsqueda lenta
- **WHEN** una búsqueda tarda más de 300 milisegundos
- **THEN** se indica que está buscando, sin borrar los resultados anteriores hasta que lleguen los nuevos

#### Scenario: Vista que tarda en abrir
- **WHEN** una vista tarda más de 300 milisegundos en descargarse
- **THEN** se indica que está cargando

#### Scenario: Notas sin guardar
- **WHEN** una persona escribe una nota y cambia de vista o deja de escribir
- **THEN** la nota queda guardada, se indica que se guardó y sigue ahí al volver

#### Scenario: Nota que no se pudo guardar
- **WHEN** el servidor no guarda la nota
- **THEN** se explica el motivo y el texto escrito no se pierde

#### Scenario: Error resuelto
- **WHEN** un administrador vuelve a intentar una acción que había fallado y ahora funciona
- **THEN** el mensaje de error ya no aparece

#### Scenario: Aviso en el planificador
- **WHEN** aparece un aviso en el planificador con una pantalla de 1024 píxeles o más
- **THEN** no tapa la columna de materias ni las clases del calendario

#### Scenario: Duración de un aviso
- **WHEN** aparece un aviso, de información, de un problema o con «Deshacer», y nadie lo toca
- **THEN** a los 6 segundos se desvanece y se quita

#### Scenario: Leer un aviso con calma
- **WHEN** pone el cursor sobre el aviso, o lleva el foco a su botón, durante 10 segundos
- **THEN** el aviso sigue entero, y al retirarse le queda el tiempo que le faltaba, y al menos 2 segundos

#### Scenario: Recuperar un aviso
- **WHEN** pone el cursor o el foco en un aviso que ya se está desvaneciendo
- **THEN** vuelve a verse entero y sus botones funcionan

#### Scenario: Aviso con movimiento reducido
- **WHEN** el sistema pide reducir el movimiento
- **THEN** el aviso dura lo mismo y se quita de una vez

### Requirement: R162 - Bloques personales en varios días
La interfaz SHALL crear y editar en un solo formulario un bloque personal que se repite en varios días de la semana, con un nombre, un color y horas propias para cada día, y SHALL permitir más de una hora en el mismo día. SHALL indicar en cada hora si se cruza y con qué, y SHALL agregar todas las horas o ninguna. SHALL tratar los bloques con el mismo nombre y color como una sola actividad en «Mis materias», al editarla, al cambiar su color y al eliminarla. SHALL ofrecer crearlos al inicio de «Mis materias», junto a la cantidad de actividades, aunque no haya ninguna. Fuentes: HOR-03, HOR-17, R017, R020 y RNF-4.

#### Scenario: Varios días con horas distintas
- **WHEN** una persona crea «Gym» el lunes de 6 a 8, el martes de 20 a 22 y el miércoles de 14 a 16, y esas horas están libres
- **THEN** los tres bloques aparecen en el calendario con el mismo nombre y color, y «Mis materias» los muestra en una sola ficha con sus tres horarios

#### Scenario: Un solo día
- **WHEN** abre el formulario, escribe el nombre y confirma sin cambiar el día ni las horas propuestas
- **THEN** se crea un solo bloque en ese día

#### Scenario: Mismas horas todos los días
- **WHEN** marca varios días, o pide usar las mismas horas en todos
- **THEN** cada día nuevo toma las últimas horas puestas, o todos quedan con las mismas, y se pueden cambiar por separado

#### Scenario: Dos horas el mismo día
- **WHEN** agrega otra hora a un día que ya tiene una
- **THEN** ese día queda con las dos, y si se cruzan entre sí se indica antes de agregar

#### Scenario: Ver el bloque mientras se arma
- **WHEN** marca días o cambia horas en una pantalla de 1024 píxeles o más
- **THEN** el calendario sigue a la vista y muestra cada hora elegida, también en un día que estaba oculto, y si cancela vuelve a quedar como estaba

#### Scenario: Una hora se cruza
- **WHEN** una de las horas elegidas se cruza con una materia o con otro bloque y la persona confirma
- **THEN** no se agrega ninguna, se indica el día y con qué se cruza, y lo que escribió se conserva para corregirlo

#### Scenario: Falla al guardar varios días
- **WHEN** el servidor falla después de guardar una parte
- **THEN** se deshace lo guardado y se explica el motivo, y si no se pudo deshacer se indica qué días quedaron

#### Scenario: Editar la actividad
- **WHEN** abre un bloque de «Gym» y cambia el nombre, desmarca un día y agrega otro
- **THEN** al guardar, todos sus días tienen el nombre nuevo, el día desmarcado desaparece y el agregado aparece

#### Scenario: Eliminar la actividad
- **WHEN** elimina «Gym» desde el formulario de edición
- **THEN** desaparecen todos sus días, y las materias y los demás bloques no cambian

#### Scenario: Mover un solo día
- **WHEN** arrastra uno de los bloques de «Gym» o lo mueve con las flechas
- **THEN** cambia solo ese bloque, y los demás días conservan su lugar

#### Scenario: Bloques en el celular
- **WHEN** crea un bloque en varios días a 360 píxeles
- **THEN** puede marcar los siete días, ajustar cada hora y confirmar, sin desplazamiento horizontal

#### Scenario: Sin bloques todavía
- **WHEN** abre «Mis materias» sin bloques personales, en cualquier ancho
- **THEN** lo primero que ve es «Bloques personales», la cantidad 0 y un botón para agregar uno, y no hay otro botón para eso en la barra del horario

#### Scenario: Contar actividades
- **WHEN** tiene «Gym» tres días y «Trabajo» uno
- **THEN** la cantidad es 2

### Requirement: R163 - Buscar y filtrar desde un solo campo
La interfaz SHALL ofrecer la búsqueda y sus filtros en una sola pieza: un campo con un botón que borra el texto y otro que despliega debajo los filtros: sede, plan de estudios, los grupos que caben en el horario, días, franja, tipo, docente, grupo y facultad. Al desplegarlos SHALL mostrar los tres primeros y SHALL dejar los demás en «Más filtros». Al desplegarse SHALL correr las materias hacia abajo, sin taparlas. Los filtros de sede, plan, días, franja, tipo y facultad SHALL permitir elegir varias opciones a la vez. Los de sede, plan y facultad SHALL mostrar lo elegido y SHALL abrir una lista en la que se puede buscar, y el tamaño de los filtros SHALL NOT depender de cuántas opciones existan. SHALL traer las materias que cumplan cualquiera de las opciones de un mismo filtro y, a la vez, todos los filtros puestos, con las reglas de R030. El filtro de los grupos que caben SHALL ser una casilla de verificación propia, circular, con marca visible, manejable con el teclado y con un contraste de 3 a 1 o más. Con uno o varios planes elegidos, el filtro de sede SHALL ofrecer solo las sedes de esas carreras (R166) y SHALL decir de cuáles son. SHALL aplicar cada cambio al hacerlo, SHALL mostrar cuáles están puestos y SHALL permitir quitarlos uno por uno o todos. SHALL decir cuántas materias se encontraron en total y, si no se muestran todas, cuántas se ven. Con los filtros cerrados, la pieza SHALL desplazarse junto con la lista y SHALL reaparecer al subir, sin mostrarse ni ocultarse de golpe. Con los filtros abiertos, SHALL quedarse en la parte de arriba hasta que se cierren, y si no cabe entera SHALL desplazarse por dentro sin esconder sus botones. Fuentes: HOR-02, RF-2.1 y RNF-4.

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

#### Scenario: Casilla de los que caben
- **WHEN** llega con el teclado a «Que quepan en mi horario» y pulsa la barra espaciadora
- **THEN** la casilla se rellena y muestra su marca, un lector de pantalla la anuncia como casilla marcada, y con movimiento reducido cambia de una vez

#### Scenario: Todos los filtros siguen ahí
- **WHEN** abre el planificador en cualquier ancho
- **THEN** ve el botón de los filtros junto al campo de búsqueda, y al abrirlo están los nueve de la feature 12, con sus etiquetas al ponerlos

#### Scenario: Flechas de los filtros
- **WHEN** hace clic sobre la flecha de cualquier lista de los filtros o de «Más filtros»
- **THEN** se abre o se cierra, igual que al hacer clic en su nombre

### Requirement: R176 - Búsqueda en la dirección
La interfaz SHALL reflejar el texto y los filtros de la búsqueda en la dirección de la página, y SHALL aplicarlos al abrirla. SHALL NOT incluir en ella datos de la cuenta, del horario ni de los bloques personales. Sin cuenta, SHALL recordar en el navegador la última carrera o los planes elegidos, hasta que se cierre una sesión (R186). Los filtros de la dirección SHALL tener prioridad sobre los recordados. Fuentes: HOR-02 y RNF-4.

#### Scenario: Recargar
- **WHEN** una persona busca «calculo» con una sede y dos días marcados, y recarga la página
- **THEN** ve el mismo texto, los mismos filtros y los mismos resultados

#### Scenario: Compartir
- **WHEN** otra persona abre ese enlace, con o sin sesión
- **THEN** ve la misma búsqueda, y «que quepan en mi horario» se calcula con el horario de quien lo abre

#### Scenario: Botón Atrás
- **WHEN** pone un filtro, abre la guía de inscripción y usa el botón Atrás
- **THEN** vuelve al planificador con ese filtro puesto

#### Scenario: Carrera recordada
- **WHEN** alguien sin cuenta elige su carrera, cierra el navegador y vuelve
- **THEN** su carrera sigue marcada y puede quitarla

#### Scenario: Dirección con datos que ya no existen
- **WHEN** abre un enlace con una sede o un plan que ya no existe, o con valores inválidos
- **THEN** se ignora lo que no sirve, se avisa, y el resto de la búsqueda funciona

### Requirement: R177 - Recorrer todos los resultados
La interfaz SHALL cargar más materias al acercarse al final de la lista, hasta mostrarlas todas, sin repetir ninguna ni mover las que ya se ven. SHALL decir cuántas materias y cuántos grupos hay en total. Con un solo plan, o una carrera de un único plan vigente, SHALL separar las materias por semestre, con las electivas y las que no tienen semestre registrado al final. Los semestres SHALL salir solo de ese plan. Las materias de la carrera que solo están en sus planes anteriores SHALL poder encontrarse, en una sección propia al final que diga que no están en el plan vigente. Las que no están en ningún plan SHALL seguir entre las que no tienen semestre registrado. Con una carrera de varios planes vigentes SHALL explicarlo y ofrecer elegir uno. Fuentes: HOR-02, RF-2.1, RF-2.4 y RF-2.6.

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

#### Scenario: Materia de un plan anterior
- **WHEN** elige Ingeniería de Sistemas, con el plan 335 vigente, y busca una materia que solo está en los planes 205 y 325
- **THEN** la encuentra en «De planes anteriores», y no aparece en ningún semestre

#### Scenario: Materia que no está en ningún plan
- **WHEN** la carrera ofrece una materia nueva que ningún plan trae
- **THEN** sale en «Sin semestre registrado», y no en «De planes anteriores»

#### Scenario: Elegir un plan anterior
- **WHEN** elige el plan 325 en lugar de la carrera
- **THEN** esa materia sale en el semestre que tiene en el 325

#### Scenario: Varios planes vigentes
- **WHEN** elige Artes Musicales, que tiene tres planes vigentes
- **THEN** la lista sale por nombre y sin semestres, se explica por qué, y al elegir uno de los tres las materias salen por semestre

#### Scenario: Sin plan vigente
- **WHEN** la búsqueda se limita a una oficina que ofrece materias y no tiene plan propio
- **THEN** la lista sale por nombre, sin semestres y sin pedir un plan

### Requirement: R182 - Preguntar qué se estudia
En la primera visita al planificador, si no se conoce la carrera de la persona, la interfaz SHALL preguntar «¿Qué estudias?» con un buscador de carreras, y SHALL usar la respuesta como filtro de la búsqueda. SHALL poder omitirse, SHALL NOT impedir buscar ni agregar materias, y SHALL NOT volver a preguntar en ese navegador después de responder u omitir, salvo que se cierre una sesión (R186). El campo SHALL mostrar el cursor de mano mientras su lista está cerrada y el de texto mientras se escribe. Con cuenta, SHALL guardar la carrera en ella. Fuentes: HOR-01, HOR-02, HOR-07 y RNF-4.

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

#### Scenario: Cursor del campo
- **WHEN** pasa el cursor por «Escribe tu carrera» con la lista cerrada, y luego la abre
- **THEN** ve la mano, y al abrirla el cursor de texto; los demás campos de texto no cambian

#### Scenario: Clic en la flecha del campo
- **WHEN** hace clic sobre la flecha de «Escribe tu carrera»
- **THEN** la lista se abre

#### Scenario: Otra persona en el mismo equipo
- **WHEN** alguien cierra su sesión y otra persona abre el planificador en ese navegador
- **THEN** se le pregunta qué estudia, sin la respuesta anterior
