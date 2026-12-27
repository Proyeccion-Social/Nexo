# planner-web Specification

## Purpose

Ofrecer a los estudiantes una aplicación web, separada del servidor de la API, para consultar la oferta y armar sus horarios desde el navegador, con cuenta o sin ella.

## Requirements

### Requirement: R027 - Navigable planner interface
La interfaz SHALL ser una aplicación web propia que ofrece calendario semanal, búsqueda con filtros de sede y plan, tipo de electiva, contador de créditos, notas, colores, movimiento exclusivo de bloques personales, historial, modo oscuro, modo invitado, guía del SGA y avisos de que no es oficial. Cada vista SHALL tener su propia dirección. Progreso SHALL quedar oculto. Fuentes: INI-02, INI-03, HOR-01 a HOR-03 y HOR-07 a HOR-11.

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
La interfaz SHALL exportar el horario visible como imagen PNG o JPG y como PDF mediante el diálogo de impresión del navegador, en el modo claro u oscuro que se está usando. SHALL imprimirlo en papel carta horizontal, en claro o en oscuro según elija la persona, y SHALL proponer siempre el claro como recomendado por su menor gasto de tinta. Fuentes: HOR-04 y RF-2.3.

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

### Requirement: R083 - Página de inicio
La interfaz SHALL abrir en una página de inicio que presenta Nexo y ofrece ir al planificador, crear una cuenta e ingresar. El planificador SHALL quedar a un clic y sin exigir cuenta. La página SHALL NOT mostrar ni anunciar funciones que todavía no existen. Fuentes: INI-01, INI-02, INI-03, RF-1.1, RF-1.3 y RNF-4.

#### Scenario: Llegar al planificador
- **WHEN** una persona nueva abre Nexo y elige armar su horario
- **THEN** llega al planificador con ese único clic y sin iniciar sesión

#### Scenario: Opciones de cuenta
- **WHEN** una persona sin sesión abre la página de inicio
- **THEN** puede crear una cuenta o ingresar desde ella

#### Scenario: Con sesión iniciada
- **WHEN** un estudiante con sesión abre la página de inicio
- **THEN** ve accesos al planificador y a sus horarios, en lugar de crear cuenta e ingresar

#### Scenario: Sin funciones anunciadas
- **WHEN** se revisa la página de inicio
- **THEN** no hay secciones vacías, controles sin función ni textos sobre funciones futuras

#### Scenario: Catálogo no disponible
- **WHEN** la oferta no se puede consultar
- **THEN** la página de inicio se muestra igual, con sus opciones disponibles

### Requirement: R042 - Días y horas del calendario
El calendario SHALL mostrar desde el primer hasta el último día con clases o bloques personales, incluidos los días vacíos intermedios, y SHALL ocultar los días vacíos de los extremos. Con el horario vacío SHALL mostrar de lunes a viernes. Mientras estén a la vista los grupos de una materia, SHALL mostrar también los días de esos grupos, salvo en la vista de un día. Un bloque personal SHALL poder moverse a un día oculto, con el teclado y arrastrándolo. La imagen exportada y la impresión SHALL mostrar los días del horario según la misma regla. El calendario SHALL caber sin desplazamiento horizontal desde 1024 píxeles de ancho. Las horas SHALL ajustarse al rango ocupado y cubrir al menos de 7 a 18. Fuentes: HOR-01, HOR-03, HOR-04, HOR-07, RF-2.7 y RNF-4.

#### Scenario: Días vacíos en los extremos
- **WHEN** el horario solo tiene clases el martes y el jueves
- **THEN** el calendario muestra martes, miércoles y jueves

#### Scenario: Horario vacío
- **WHEN** el horario no tiene clases ni bloques personales
- **THEN** el calendario muestra de lunes a viernes

#### Scenario: Sin actividades el domingo
- **WHEN** el horario tiene clases de lunes a sábado y nada el domingo
- **THEN** el calendario muestra seis días

#### Scenario: Domingo ocupado
- **WHEN** el horario tiene clases el viernes y una persona crea un bloque personal en domingo
- **THEN** viernes, sábado y domingo aparecen en el calendario y en lo que se exporta o imprime, y al eliminar el bloque queda solo el viernes

#### Scenario: Vista previa en un día oculto
- **WHEN** una persona abre una materia que tiene un grupo en un día oculto y pasa el cursor por ese grupo
- **THEN** ve la vista previa en ese día, sin que el calendario cambie de tamaño al pasar de un grupo a otro, y al cerrar la materia el calendario se vuelve a ajustar

#### Scenario: Mover un bloque con el teclado a un día oculto
- **WHEN** una persona lleva un bloque personal con las flechas más allá del último día visible
- **THEN** ese día aparece con el bloque, que conserva el foco, y puede volver de la misma forma

#### Scenario: Arrastrar un bloque a un día oculto
- **WHEN** una persona arrastra un bloque personal
- **THEN** ve los siete días hasta soltarlo, el bloque queda en el día elegido sin cambiar de hora si solo se movió de día, y el calendario se vuelve a ajustar

#### Scenario: Vista de un día
- **WHEN** se abre a 360 píxeles un horario con clases solo el martes y el jueves
- **THEN** se puede elegir martes, miércoles o jueves, y un bloque personal nuevo propone el día que se está viendo

#### Scenario: Exportar e imprimir
- **WHEN** se exporta o se imprime un horario con clases solo el martes y el jueves, con una materia abierta que tiene un grupo el sábado
- **THEN** el resultado muestra martes, miércoles y jueves

#### Scenario: Horas fuera del rango mínimo
- **WHEN** el horario tiene una clase de 6 a 8 y otra de 20 a 22
- **THEN** el calendario se extiende de 6 a 22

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

### Requirement: R057 - Accesibilidad
La interfaz SHALL cumplir WCAG 2.2 nivel AA en todas sus vistas y en ambos modos: contraste mínimo de 4.5:1 en el texto, uso completo con teclado, foco visible y anuncio de los cambios del horario a lectores de pantalla. Los bloques personales SHALL poder moverse con las flechas del teclado. Fuentes: INI-01 y RNF-4.

#### Scenario: Recorrido con teclado
- **WHEN** una persona busca una asignatura, agrega un grupo, cambia su color y lo quita usando solo el teclado
- **THEN** completa el recorrido con el foco siempre visible

#### Scenario: Mover un bloque personal
- **WHEN** una persona enfoca un bloque personal y lo mueve con las flechas
- **THEN** el bloque cambia de día o de hora con la misma validación que al arrastrarlo, y se anuncia su nueva posición

#### Scenario: Movimiento rechazado
- **WHEN** el destino de un bloque se cruza con otra clase
- **THEN** el bloque vuelve a su lugar y se anuncia con qué se cruza

#### Scenario: Diálogos
- **WHEN** se abre y se cierra un diálogo, una hoja o un popover
- **THEN** el foco entra en él y al cerrarlo vuelve al control que lo abrió

#### Scenario: Revisión automática
- **WHEN** se analiza cada vista en modo claro y oscuro con una herramienta de accesibilidad
- **THEN** no hay errores de nivel A ni AA

### Requirement: R059 - Avisos legales y términos
La interfaz SHALL informar, en una franja que se puede cerrar y en el pie de cada vista, que Nexo no es oficial y que la información puede tener errores. SHALL exigir la lectura y la aceptación de los términos antes de mostrar el formulario de registro. Fuentes: INI-01, INI-02 y RNF-9.

#### Scenario: Cerrar la franja
- **WHEN** una persona cierra la franja y vuelve a abrir Nexo en el mismo navegador
- **THEN** la franja no aparece y el aviso sigue en el pie

#### Scenario: Términos antes del registro
- **WHEN** una persona elige crear una cuenta
- **THEN** ve primero los términos y el descargo de responsabilidad, y no puede aceptarlos hasta llegar al final del texto

#### Scenario: Sin aceptación
- **WHEN** la persona no acepta los términos
- **THEN** no aparece el formulario y no se crea ninguna cuenta

#### Scenario: Consulta libre
- **WHEN** cualquier persona abre los términos desde el pie
- **THEN** puede leerlos completos sin iniciar sesión

### Requirement: R060 - Carga de las páginas
Cada página de la interfaz SHALL cargar por completo en 5 segundos o menos con una conexión móvil 3G y SHALL transferir como máximo 1 MB. Las fuentes SHALL servirse desde el mismo origen que la interfaz. Fuentes: INI-01 y RNF-3.

#### Scenario: Conexión 3G
- **WHEN** se abre la página de inicio o el planificador de la versión compilada con la red limitada a 3G y sin caché
- **THEN** la página termina de cargar en 5 segundos o menos

#### Scenario: Datos transferidos
- **WHEN** se mide lo que transfiere cada página, con fuentes, imágenes y datos incluidos
- **THEN** el total es de 1 MB o menos

#### Scenario: Sin servicios externos
- **WHEN** se registran las solicitudes de cualquier vista
- **THEN** ninguna sale hacia otro origen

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

### Requirement: R082 - Navegadores compatibles
Todas las funciones de la interfaz SHALL operar sin errores ni diferencias de comportamiento en las dos últimas versiones estables de Chrome, Firefox, Edge y Safari. Fuentes: INI-01 y RNF-6.

#### Scenario: Flujos principales
- **WHEN** se busca, se agrega, se cambia y se quita un grupo, se mueve un bloque, se ingresa y se exporta un horario en cada navegador
- **THEN** el resultado es el mismo y no hay errores en la consola

### Requirement: R087 - La cuenta en la interfaz
La interfaz SHALL mantener la sesión, permitir cerrarla, confirmar el enlace de verificación, reenviarlo y recuperar la contraseña, sin guardar tokens en un almacenamiento que lean los scripts, con los mismos requisitos de accesibilidad, ancho y navegadores del resto de la aplicación. (INI-03, INI-06, RF-1.1, RF-1.4)

#### Scenario: Ingreso rechazado
- **WHEN** el ingreso falla
- **THEN** la interfaz muestra el mensaje y ofrece reenviar el enlace y recuperar la contraseña

#### Scenario: Confirmar una cuenta nueva
- **WHEN** se abre el enlace de verificación de una cuenta nueva
- **THEN** la interfaz pide la contraseña y, al acertar, entra directamente

#### Scenario: Aviso de cuenta sin verificar
- **WHEN** ingresa una cuenta anterior sin verificar
- **THEN** ve un aviso con la opción de reenviar el enlace

#### Scenario: Confirmar el correo escrito
- **WHEN** alguien va a enviar el registro
- **THEN** la interfaz muestra el correo escrito y pide confirmarlo; si no se confirma, no se envía nada y puede corregirlo

#### Scenario: Después de registrarse
- **WHEN** alguien envía el registro
- **THEN** la interfaz le pide revisar su correo, sin decir si la cuenta ya existía

#### Scenario: Olvidé mi contraseña
- **WHEN** una persona elige recuperar la contraseña desde el ingreso
- **THEN** escribe su correo, recibe la confirmación genérica y, desde el enlace, define la contraseña nueva

#### Scenario: Sesión cerrada en otro lado
- **WHEN** la sesión deja de valer mientras la página está abierta
- **THEN** la interfaz lo dice y pide ingresar de nuevo

### Requirement: R120 - Mi cuenta
La interfaz SHALL mostrar a quien tiene sesión, en `/cuenta`, su apodo, correo, si está confirmado, código estudiantil, semestre de ingreso y fecha de registro, y SHALL ofrecer desde ahí ver sus reportes, reportar un problema, cambiar la contraseña con un enlace al correo y eliminar la cuenta. (ESTUD-01, ESTUD-02, RF-3.2)

#### Scenario: Consultar los datos propios
- **WHEN** una persona con sesión abre «Mi cuenta» desde el menú
- **THEN** ve sus datos y las opciones de su cuenta

#### Scenario: Sin sesión
- **WHEN** alguien sin sesión abre `/cuenta`
- **THEN** la vista lo invita a ingresar o a crear una cuenta, y no muestra datos

#### Scenario: Cambiar la contraseña
- **WHEN** la persona elige cambiar la contraseña
- **THEN** llega a la recuperación con su correo ya escrito

### Requirement: R121 - Eliminar la cuenta desde la interfaz
La interfaz SHALL explicar qué se borra y que no se puede deshacer, y SHALL pedir la contraseña antes de eliminar la cuenta. Al terminar SHALL cerrar la sesión en el navegador. (ESTUD-04, RF-3.1)

#### Scenario: Contraseña correcta
- **WHEN** la persona escribe su contraseña y confirma
- **THEN** la cuenta se elimina, la sesión se cierra, vuelve al inicio y se le avisa

#### Scenario: Contraseña incorrecta
- **WHEN** la contraseña no coincide
- **THEN** ve el motivo, la cuenta se conserva y la sesión sigue abierta

#### Scenario: No confirma
- **WHEN** cierra el diálogo o elige cancelar
- **THEN** la cuenta se conserva

#### Scenario: Cuenta sin verificar
- **WHEN** una cuenta anterior sin verificar pide eliminarse
- **THEN** puede hacerlo igual

### Requirement: R122 - Formulario de reporte
La interfaz SHALL permitir abrir el formulario de reporte desde cualquier vista, en el pie y en el menú, y SHALL poder abrirlo con una asignatura, un grupo o una sesión ya elegidos. SHALL decir qué datos de contexto se envían y MUST NOT enviar otros. (HOR-15, RF-2.12)

#### Scenario: Enviar un reporte
- **WHEN** una persona verificada elige el tipo, escribe la descripción y envía
- **THEN** el reporte queda registrado, el diálogo se cierra y se le dice dónde seguirlo

#### Scenario: Formulario ya lleno
- **WHEN** el formulario se abre con una asignatura, un grupo y una sesión
- **THEN** los muestra y los envía sin que la persona los vuelva a escribir

#### Scenario: Sin sesión
- **WHEN** alguien sin sesión lo abre
- **THEN** ve por qué debe ingresar, y al ingresar el formulario sigue abierto con lo que se iba a reportar

#### Scenario: Correo sin verificar
- **WHEN** lo abre una cuenta sin verificar
- **THEN** ve cómo confirmar el correo y puede pedir otro enlace

#### Scenario: Datos incompletos
- **WHEN** falta el tipo o la descripción no llega a 10 caracteres o pasa de 2000
- **THEN** ve qué corregir y no se envía nada

#### Scenario: Rechazado por el servidor
- **WHEN** ya envió 10 reportes en 24 horas o lo reportado ya no está en la oferta
- **THEN** ve el motivo y conserva lo que escribió

### Requirement: R123 - Mis reportes en la interfaz
La interfaz SHALL mostrar en `/mis-reportes` los reportes propios, del más reciente al más antiguo, con su tipo, estado, fecha, descripción, lo reportado y la nota del administrador. (ESTUD-06)

#### Scenario: Reporte atendido
- **WHEN** un administrador cambió el estado del reporte
- **THEN** la persona ve el estado nuevo, la nota y su fecha

#### Scenario: Sin reportes
- **WHEN** la persona no ha enviado ninguno
- **THEN** la vista explica para qué sirven y permite enviar el primero

#### Scenario: Muchos reportes
- **WHEN** hay más de los que caben en una página
- **THEN** ve el total y puede cargar los siguientes

### Requirement: R124 - Bandeja de reportes en la interfaz
La interfaz SHALL ofrecer a un administrador, en `/admin/reportes`, la lista de reportes con filtros por estado, tipo y asignatura, el detalle con su contexto e historial, y el cambio de estado con una nota obligatoria. A quien no es administrador SHALL responderle como a una dirección que no existe. (ADMIN-07)

#### Scenario: Filtrar
- **WHEN** el administrador elige un estado, un tipo o escribe una asignatura
- **THEN** la lista y el total cambian, y se anuncia el total

#### Scenario: Cambiar el estado
- **WHEN** elige un estado distinto, escribe la nota y guarda
- **THEN** la lista muestra el estado nuevo y el historial registra el cambio

#### Scenario: Otro administrador se adelantó
- **WHEN** el reporte cambió mientras lo tenía abierto
- **THEN** ve el aviso y el reporte actualizado, y conserva la nota que había escrito

#### Scenario: Sin permiso
- **WHEN** un estudiante abre `/admin/reportes`
- **THEN** ve que la página no existe y no se pide ningún reporte

### Requirement: R064 - Flujos críticos en el navegador
Las pruebas de navegador SHALL recorrer por la interfaz, en Chromium, Firefox y WebKit, los flujos críticos que ya existen: buscar, filtrar, agregar, cambiar de grupo, choque, guardar, reportar, atender un reporte, recuperar la contraseña y eliminar la cuenta. SHALL fallar si hay errores en la consola o bloqueos de la política de seguridad. (INI-02, INI-06, HOR-02, HOR-15, ESTUD-04, ESTUD-06, ADMIN-07)

#### Scenario: Recorrido completo con dos personas
- **WHEN** un estudiante crea su cuenta, la confirma, arma un horario y envía un reporte, y un administrador lo responde
- **THEN** el estudiante lee la respuesta en «Mis reportes» y, al eliminar su cuenta, ya no puede ingresar

#### Scenario: Choque
- **WHEN** se elige un grupo que se cruza con otro del horario
- **THEN** se ve con cuál choca y el horario no cambia

#### Scenario: Filtrar
- **WHEN** se filtra por sede y por plan, y luego se quitan los filtros
- **THEN** los resultados corresponden a cada filtro y después vuelven a ser todos

#### Scenario: Contraseña olvidada
- **WHEN** alguien usa el enlace para definir una contraseña nueva
- **THEN** ingresa con la nueva y la anterior deja de servir

### Requirement: R044 - Conservar el horario de invitado
Al entrar a una cuenta, sea al ingresar o al confirmar el correo de una cuenta nueva, la interfaz SHALL guardar en ella el horario que la persona armó como invitada en el semestre activo, como un horario nuevo, y SHALL dejarlo abierto. SHALL NOT modificar los horarios que la cuenta ya tenía ni borrar la copia del navegador antes de que todo quede guardado. Fuentes: INI-02, INI-03, HOR-08 y HOR-19.

#### Scenario: Crear la cuenta
- **WHEN** un invitado con materias, colores, un bloque personal y notas crea su cuenta, confirma su correo y entra
- **THEN** el planificador muestra ese mismo horario, ya guardado en la cuenta, y sigue ahí al recargar la página

#### Scenario: Correo por confirmar
- **WHEN** un invitado pide su cuenta y todavía no confirma el correo
- **THEN** sigue viendo su horario en ese navegador y puede cambiarlo

#### Scenario: Cuenta anterior sin confirmar
- **WHEN** un invitado con materias ingresa a una cuenta que aún no ha confirmado su correo
- **THEN** se explica que falta confirmarlo para guardar, el horario sigue en el navegador, y se guarda en cuanto lo confirma

#### Scenario: Ingresar a una cuenta con horarios
- **WHEN** un invitado con materias ingresa a una cuenta que ya tiene un horario
- **THEN** se abre el que armó como invitado, como un horario nuevo, y el que ya existía no cambia

#### Scenario: Invitado sin nada armado
- **WHEN** un invitado con el horario vacío entra a su cuenta
- **THEN** no se crea ningún horario

#### Scenario: Cuenta con cinco horarios
- **WHEN** la cuenta ya tiene cinco horarios en el semestre
- **THEN** se explica que no se pudo guardar, el horario de invitado sigue en el navegador y los cinco no cambian

#### Scenario: Falla al guardar
- **WHEN** el servidor falla o rechaza una parte mientras se guarda el horario de invitado
- **THEN** se explica el motivo, no queda un horario incompleto en la cuenta, la copia del navegador se conserva y se puede reintentar

#### Scenario: Sesión vencida
- **WHEN** la sesión vence mientras una persona usa un horario guardado
- **THEN** llega a la vista de ingreso con el motivo, y al ingresar se abre ese mismo horario

### Requirement: R160 - Color con vista previa
La interfaz SHALL mostrar en el calendario el color de una materia o de un bloque personal antes de aplicarlo, y SHALL ofrecer un selector de color propio que se confirma o se cancela con un botón. Todo el recorrido SHALL poder hacerse con el teclado. Fuentes: HOR-03, HOR-10 y RNF-4.

#### Scenario: Ver un color de la paleta
- **WHEN** una persona pasa el cursor por un color de la paleta o lo enfoca con el teclado
- **THEN** todas las clases de esa materia lo muestran en el calendario, y al retirar el cursor o el foco vuelven a su color

#### Scenario: Aplicar un color de la paleta
- **WHEN** hace clic en un color de la paleta
- **THEN** el color queda aplicado y un aviso lo confirma

#### Scenario: Elegir otro color
- **WHEN** abre «Otro color» y ajusta el tono o la intensidad
- **THEN** el calendario cambia mientras elige, ve el color anterior junto al nuevo, y el cambio queda al confirmarlo

#### Scenario: Cancelar
- **WHEN** cancela, pulsa Escape o hace clic afuera sin confirmar
- **THEN** el calendario vuelve al color anterior y no se guarda nada

### Requirement: R161 - Esperas, errores y notas
La interfaz SHALL indicar cuándo está buscando o abriendo una vista, SHALL retirar un mensaje de error cuando la acción se vuelve a intentar y SHALL conservar las notas escritas sin exigir un botón para guardarlas. Los avisos SHALL NOT tapar la columna de materias ni las clases del calendario. Fuentes: HOR-02, HOR-10, RNF-1 y RNF-4.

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

### Requirement: R162 - Bloques personales en varios días
La interfaz SHALL crear y editar en un solo formulario un bloque personal que se repite en varios días de la semana, con un nombre, un color y horas propias para cada día, y SHALL permitir más de una hora en el mismo día. SHALL indicar en cada hora si se cruza y con qué, y SHALL agregar todas las horas o ninguna. SHALL tratar los bloques con el mismo nombre y color como una sola actividad en «Mis materias», al editarla, al cambiar su color y al eliminarla. Fuentes: HOR-03, HOR-17, R017, R020 y RNF-4.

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
