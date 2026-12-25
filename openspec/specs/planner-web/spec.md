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
La interfaz SHALL exportar el horario visible como imagen PNG o JPG y como PDF mediante el diálogo de impresión del navegador, y SHALL imprimirlo en papel carta horizontal. Fuentes: HOR-04 y RF-2.3.

#### Scenario: Export image
- **WHEN** una persona elige exportar el horario como imagen PNG
- **THEN** el navegador descarga un PNG con el calendario semanal y sus clases y bloques

#### Scenario: Exportar JPG
- **WHEN** una persona elige exportar el horario como imagen JPG
- **THEN** el navegador descarga un JPG con el mismo contenido que el PNG, sobre fondo blanco

#### Scenario: Exportar en modo oscuro
- **WHEN** se exporta un horario con la interfaz en modo oscuro
- **THEN** el archivo sale con fondo claro y texto legible

#### Scenario: Print
- **WHEN** una persona imprime el horario
- **THEN** la impresión usa papel carta horizontal y muestra solo el horario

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
El calendario SHALL mostrar de lunes a sábado sin desplazamiento horizontal desde 1024 píxeles de ancho, y SHALL mostrar el domingo solo si el horario tiene clases o bloques ese día. Las horas SHALL ajustarse al rango ocupado y cubrir al menos de 7 a 18. Fuentes: HOR-01, HOR-03, HOR-07 y RF-2.7.

#### Scenario: Sin actividades el domingo
- **WHEN** el horario no tiene nada el domingo
- **THEN** el calendario muestra seis días

#### Scenario: Domingo ocupado
- **WHEN** una persona crea un bloque personal en domingo o agrega un grupo con clase ese día
- **THEN** el domingo aparece en el calendario y en lo que se exporta o imprime

#### Scenario: Horas fuera del rango mínimo
- **WHEN** el horario tiene una clase de 6 a 8 y otra de 20 a 22
- **THEN** el calendario se extiende de 6 a 22

### Requirement: R036 - Elegir un grupo con vista previa
La interfaz SHALL listar los grupos de una materia desde la tabla del horario y desde la búsqueda, indicando cuál está elegido, cuáles se pueden elegir y por qué no los demás. SHALL mostrar la vista previa de un grupo en el calendario al pasar el cursor o al enfocarlo con el teclado, y SHALL cambiar de grupo con un clic, sin quitar la materia. Fuentes: HOR-02 y HOR-03.

#### Scenario: Abrir los grupos de una materia
- **WHEN** una persona abre una materia en la tabla del horario
- **THEN** ve todos sus grupos del semestre con horario, docente, sede, salón y estado

#### Scenario: Vista previa
- **WHEN** pasa el cursor sobre un grupo que se puede elegir
- **THEN** el calendario lo dibuja como vista previa y atenúa el grupo actual, y al retirar el cursor vuelve a quedar como estaba

#### Scenario: Cambiar con un clic
- **WHEN** elige otro grupo que se puede elegir, desde la tabla o desde la búsqueda
- **THEN** la materia queda con el grupo nuevo y el mismo color, sin pasos intermedios

#### Scenario: Grupo que se cruza
- **WHEN** un grupo se cruza con otra materia o con un bloque personal
- **THEN** se indica con qué se cruza, el día y las horas, la vista previa lo distingue y elegirlo no cambia el horario

#### Scenario: Grupos junto al calendario
- **WHEN** una persona abre cualquier materia de la tabla con una pantalla de 768 píxeles o más
- **THEN** sus grupos quedan justo debajo del calendario, y al desplazar la página el calendario no tapa la tabla ni las notas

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
Todas las funciones de la interfaz SHALL estar disponibles en una misma dirección, sin desplazamiento horizontal ni pérdida de contenido, en anchos de 360 a 1920 píxeles. Fuentes: INI-01, RF-2.7 y RNF-5.

#### Scenario: Pantalla angosta
- **WHEN** se abre cada vista a 360 píxeles de ancho
- **THEN** no hay desplazamiento horizontal y todas sus acciones se pueden usar

#### Scenario: Calendario en el móvil
- **WHEN** una persona abre el calendario a 360 píxeles
- **THEN** ve un día a la vez y puede elegir cualquiera de los días visibles del horario

#### Scenario: Pantalla ancha
- **WHEN** se abre el planificador entre 1024 y 1920 píxeles
- **THEN** la búsqueda y todos los días visibles del calendario se ven a la vez, sin desplazamiento horizontal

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
