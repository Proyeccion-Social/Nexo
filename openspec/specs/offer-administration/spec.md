# offer-administration Specification

## Purpose

Let administrators load the official semester course offer from the published PDF schedules and study plans from CSV files, choose the active semester and register subject credits, keeping the data consistent when a load fails, is interrupted or is repeated.

## Requirements

### Requirement: R065 - Administration access
The application SHALL reserve the administration interface and every /api/v1/admin route to accounts whose current role in the database is ADMINISTRADOR.

#### Scenario: Request without token
- **WHEN** a caller requests an /api/v1/admin route without a bearer token
- **THEN** the response is 401

#### Scenario: Student account
- **WHEN** an authenticated account with role ESTUDIANTE requests an /api/v1/admin route
- **THEN** the response is 403 and the interface does not show the Administrar tab

#### Scenario: Administrator account
- **WHEN** an authenticated account with role ADMINISTRADOR opens the interface
- **THEN** the Administrar tab is visible and its routes respond

### Requirement: R066 - Upload of semester schedule PDF files
The application SHALL let an administrator upload from 1 to 10 PDF schedule files of up to 10 MB each for a semester code of the form YYYY-1 or YYYY-3, process them in the background, report the load status and finish with a summary of plans, subjects, groups, sessions, removed groups and subjects without credits. Only one load SHALL run at a time.

#### Scenario: Accepted upload
- **WHEN** an administrator uploads valid PDF files for semester 2026-1
- **THEN** the response is 202 with a load identifier in status processing, and querying it later returns done with the summary

#### Scenario: File that is not a PDF
- **WHEN** an administrator uploads a file whose content does not start as a PDF
- **THEN** the response is 400 and no load starts

#### Scenario: Concurrent load
- **WHEN** an administrator starts a load while another one is processing
- **THEN** the response is 409 and the running load continues

### Requirement: R067 - Atomic and repeatable load
A load SHALL either apply completely or leave the offer unchanged and report the error. Repeating a load with the same files SHALL produce the same groups and sessions without duplicates and SHALL keep the credits already registered. Consecutive hours of a group on the same day and room SHALL form a single session.

#### Scenario: Unreadable files
- **WHEN** the extraction of an uploaded file fails
- **THEN** the load ends as failed with a message and the semester offer is unchanged

#### Scenario: Repeated load
- **WHEN** an administrator loads the same files twice and registered 3 credits for a subject in between
- **THEN** the second load leaves the same number of groups and sessions and the subject keeps 3 credits

#### Scenario: Consecutive hours
- **WHEN** a PDF lists a group on Monday 6-7 and 7-8 in the same room
- **THEN** the group has one Monday session from 6 to 8

### Requirement: R068 - Optional removal of missing groups
Removing groups that no longer appear SHALL happen only when the administrator requests it for a load. It SHALL only affect groups of the subjects and curricular projects included in the loaded files for that semester, and SHALL never remove a group that belongs to any schedule.

#### Scenario: Partial reload without removal
- **WHEN** an administrator reloads only one faculty file without requesting removal
- **THEN** no group of the semester is removed

#### Scenario: Removal requested
- **WHEN** an administrator reloads with removal and a group of a loaded subject no longer appears
- **THEN** that group is removed unless a schedule contains it

### Requirement: R069 - Active semester management
The application SHALL let an administrator list the semesters with their number of offered subjects and groups, and make a semester active either when loading or afterwards, keeping exactly one active semester.

#### Scenario: Activate another semester
- **WHEN** an administrator activates semester 2026-3 while 2026-1 is active
- **THEN** 2026-3 is the only active semester and the schedules of 2026-1 become read-only history

#### Scenario: Activate while loading
- **WHEN** an administrator loads files for a new semester and asks to activate it
- **THEN** after the load that semester is the only active one

### Requirement: R070 - Subject credit registration
The application SHALL let an administrator list subjects without registered credits, searching by name or code, and register between 1 and 30 credits per subject, individually or in bulk, reporting the codes that do not exist.

#### Scenario: Bulk registration
- **WHEN** an administrator registers credits for an existing code and a nonexistent code
- **THEN** the existing subject is updated and the response lists the nonexistent code as not found

#### Scenario: Invalid credits
- **WHEN** an administrator sends 0 or 31 credits for a subject
- **THEN** the response is 400 and no subject changes

### Requirement: R071 - Command-line load
The application SHALL offer an operator command that loads PDF files or folders for a semester into the configured database with the same rules, including optional activation and optional removal.

#### Scenario: Load from a folder
- **WHEN** an operator runs the load command with semester 2026-1, activation and a folder of PDF files
- **THEN** the offer of 2026-1 is loaded, 2026-1 is active and the command prints the summary

#### Scenario: Missing arguments
- **WHEN** the command runs without a database URL, a valid semester or any file
- **THEN** it prints its usage and exits with a non-zero code without changing data

### Requirement: R041 - Plan de estudios desde un CSV
El sistema SHALL permitir a un administrador cargar uno o varios planes de estudio, cada uno desde su CSV e identificado por el código de su carrera y su número: SNIES, créditos, semestre, tipo y prerrequisitos de cada materia. Un campo vacío SHALL conservar el dato que hubiera, y una materia sin tipo SHALL NOT registrarse como obligatoria. En cada plan SHALL quedar solo lo que trae su CSV, salvo lo que el administrador elija dejar, sin quitar materias de la carrera, grupos ni horarios guardados. Esta carga SHALL NOT cambiar cuál es el plan vigente. (ADMIN-04, RF-2.4, RF-4.2)

#### Scenario: Plan completo
- **WHEN** el administrador carga y confirma un CSV válido
- **THEN** las materias quedan en el plan con sus créditos, semestre, tipo, SNIES y prerrequisitos

#### Scenario: Efecto en la búsqueda y en los horarios
- **WHEN** se busca con ese plan o se agrega un grupo que lleva el horario a más de 21 créditos
- **THEN** la búsqueda ordena por semestre, el filtro por tipo encuentra las materias y el grupo se rechaza con `CREDIT_LIMIT_EXCEEDED`

#### Scenario: Campos vacíos
- **WHEN** una fila no trae créditos y Nexo ya los tenía
- **THEN** los créditos se conservan y la vista previa no los anuncia como cambio

#### Scenario: Versión que no existe
- **WHEN** la carrera 020 no tiene un plan 335 y se carga con ese número
- **THEN** la vista previa dice que se creará, y al confirmar queda creado con el nombre y la facultad de la carrera, sin marcarlo como vigente

#### Scenario: Sin permiso
- **WHEN** un estudiante o alguien sin sesión usa estas rutas
- **THEN** la respuesta es 403 o 401

#### Scenario: Otro plan de la misma carrera
- **WHEN** se carga el plan 205 de la carrera 020 con el 335 ya cargado
- **THEN** buscar por el 205 trae sus materias ofrecidas en el semestre, y el 335 no cambia

#### Scenario: Materia que el CSV no trae
- **WHEN** los horarios traen para la carrera 020 una materia que no está en el CSV del plan 335
- **THEN** sigue saliendo al buscar por la carrera y no sale al buscar por el plan 335

#### Scenario: Materia propedéutica
- **WHEN** el CSV de una tecnología trae una materia con el tipo `PROPEDEUTICA`
- **THEN** se muestra como «Propedéutica», con la aclaración de que es opcional para el título de tecnólogo y necesaria para seguir a la ingeniería, y no cuenta como obligatoria ni como electiva

#### Scenario: Materia sin tipo
- **WHEN** el CSV trae una materia con el tipo vacío y Nexo tampoco lo tenía
- **THEN** no se registra como obligatoria ni como electiva

#### Scenario: Materia que no se ofrece
- **WHEN** el CSV trae una materia sin grupos en el semestre
- **THEN** queda registrada en el plan, y si un semestre posterior la ofrece ya tiene sus créditos

#### Scenario: Planes cargados antes de este cambio
- **WHEN** una carrera tenía cargadas las versiones `NUEVO` y `ANTIGUO`, y una cuenta usaba la antigua
- **THEN** las materias de las dos, con sus prerrequisitos, quedan en la carrera completa, y la cuenta queda con esa carrera

### Requirement: R135 - Formato del archivo
El archivo SHALL ser UTF-8, con o sin BOM, separado por coma o punto y coma, con las columnas `codigo`, `nombre`, `snies`, `creditos` (1 a 30), `semestre` (1 a 12), `tipo` (`NINGUNA`, `INTRINSECA`, `EXTRINSECA` o `PROPEDEUTICA`) y `prerrequisitos`, separados por punto y coma. Los códigos SHALL conservar sus ceros a la izquierda. (ADMIN-04)

#### Scenario: Excel en español
- **WHEN** el archivo trae BOM, punto y coma como separador, saltos de Windows y filas vacías al final
- **THEN** se lee igual que uno separado por comas

#### Scenario: Ceros a la izquierda
- **WHEN** el código es `0913`
- **THEN** se guarda `0913`

#### Scenario: Otra codificación
- **WHEN** el archivo no está en UTF-8
- **THEN** se rechaza y se explica cómo guardarlo, en lugar de leer nombres dañados

#### Scenario: Prerrequisitos sin comillas
- **WHEN** el separador es punto y coma y una fila tiene varios prerrequisitos sin comillas
- **THEN** la vista previa señala la línea y pide escribir la celda entre comillas

### Requirement: R130 - Vista previa y confirmación
El sistema SHALL permitir revisar uno o varios archivos a la vez, cada uno de un plan, y SHALL mostrar por cada plan, sin guardar nada, las materias que entran, las que salen, los datos que cambian con su valor anterior y los errores con su número de línea. En cada caso de R131 y R132 que se pueda resolver de más de una forma SHALL sugerir lo que dice la regla, ya marcado, y SHALL permitir que el administrador elija otra opción. MUST NOT cargar un archivo con errores, y SHALL permitir cargar los demás. Al confirmar SHALL aplicar exactamente lo mostrado, todo o nada, y repetir la carga MUST NOT cambiar nada. (ADMIN-04)

#### Scenario: Errores por línea
- **WHEN** el archivo tiene créditos de 45 en la línea 3 y un código repetido en la 8
- **THEN** la vista previa señala las dos líneas y ese archivo no se puede cargar

#### Scenario: Algo cambió desde la vista previa
- **WHEN** otro administrador modifica un plan o sus materias entre la vista previa y la confirmación
- **THEN** la respuesta es 409 `PLAN_PREVIEW_CHANGED`, no se guarda nada y hay que volver a revisar

#### Scenario: Falla a la mitad
- **WHEN** ocurre un error mientras se aplican uno o varios planes
- **THEN** todos los planes, las materias y sus créditos quedan como estaban

#### Scenario: Repetir
- **WHEN** se carga otra vez el mismo archivo
- **THEN** la vista previa no anuncia cambios, y un caso que ya se había decidido vuelve a salir con su sugerencia

#### Scenario: Materias que salen del plan
- **WHEN** el plan 335 tiene una materia que el archivo nuevo ya no trae
- **THEN** la vista previa sugiere sacarla de ese plan y permite dejarla; si sale y los horarios la traen, sigue en la carrera

#### Scenario: Varios archivos
- **WHEN** el administrador elige `plan-020-205.csv`, `plan-020-325.csv` y `plan-020-335.csv` a la vez
- **THEN** ve una sola revisión con los tres planes, y con una confirmación quedan cargados los tres

#### Scenario: Un archivo con errores entre varios
- **WHEN** elige tres archivos y uno tiene errores
- **THEN** la revisión muestra cuál no se cargará y por qué, y puede confirmar los otros dos

#### Scenario: Materia compartida entre archivos
- **WHEN** un archivo exige una materia que solo trae otro de los archivos elegidos
- **THEN** el prerrequisito queda registrado, sin importar en qué orden se eligieron

#### Scenario: El nombre no dice el plan
- **WHEN** elige un archivo llamado `sistemas.csv`
- **THEN** la pantalla pide la carrera y el número de ese archivo antes de revisarlo

#### Scenario: Dos archivos del mismo plan
- **WHEN** elige dos archivos del plan 335 de la carrera 020
- **THEN** se señalan los dos y no se cargan hasta que quite uno

#### Scenario: Aceptar las sugerencias
- **WHEN** la revisión encuentra casos y el administrador confirma sin cambiar ninguno
- **THEN** cada caso se resuelve como dice su sugerencia

#### Scenario: Cambiar una sugerencia
- **WHEN** elige otra opción en uno de los casos
- **THEN** la revisión se actualiza con lo que implica, también en los demás archivos, antes de confirmar

### Requirement: R131 - Créditos que se contradicen
Los créditos SHALL ser de la materia y no del plan. Cuando el archivo traiga unos créditos distintos de los ya registrados, el sistema SHALL mostrar los dos valores con los planes que comparten la materia, SHALL sugerir conservar los registrados y SHALL permitir elegir los del archivo. MUST NOT sobrescribirlos en silencio. (ADMIN-04, R070)

#### Scenario: Sin decidir
- **WHEN** se confirma sin cambiar la sugerencia en una materia con créditos distintos
- **THEN** se aplica el resto del archivo y quedan los créditos de Nexo

#### Scenario: Conservar los de Nexo
- **WHEN** el administrador elige los de Nexo
- **THEN** se aplica el resto del archivo y los créditos no cambian

#### Scenario: Elegir los del archivo
- **WHEN** el administrador elige los del archivo y confirma
- **THEN** la materia queda con esos créditos en todos los planes que la incluyen

### Requirement: R132 - Avisos y ciclos
El sistema SHALL avisar, sin impedir la carga ni pedir una decisión, cuando el nombre esté escrito de otra forma en Nexo, cuando la materia no exista o no esté en la oferta del semestre activo, y cuando un prerrequisito no exista ni en Nexo ni en los archivos; ese prerrequisito no se guarda. SHALL sugerir una solución, y ofrecer la otra, cuando un código solo se diferencie de uno de Nexo o del archivo en los ceros a la izquierda, cuando el nombre no comparta ninguna palabra importante con el que Nexo tiene para ese código, cuando una materia se exija a sí misma y cuando los prerrequisitos formen un ciclo, contando los que ya tenía el plan. MUST NOT crear una materia que solo se diferencie de otra en los ceros a la izquierda. (ADMIN-04, RF-2.5)

#### Scenario: Ciclo
- **WHEN** el archivo dice que A requiere B y el plan ya decía que B requiere A
- **THEN** la vista previa muestra el recorrido completo, sugiere guardarlos como vienen y permite cargar las materias sin esos prerrequisitos

#### Scenario: Materia nueva
- **WHEN** el código no existe en Nexo, ni otro que solo se diferencie en los ceros a la izquierda
- **THEN** la vista previa avisa que se creará; si no trae nombre, es un error

#### Scenario: Ceros que quitó Excel
- **WHEN** el archivo trae `913`, como código o como prerrequisito, y Nexo solo tiene `0913`
- **THEN** la vista previa muestra los dos códigos, sugiere tomarlo como la materia `0913` y permite no cargar esa fila o ese prerrequisito

#### Scenario: Código exacto con otro parecido
- **WHEN** Nexo tiene `913` y `0913`, y el archivo trae `913`
- **THEN** se usa `913`, sin error

#### Scenario: Varios códigos parecidos
- **WHEN** el archivo trae `913` y Nexo tiene `0913` y `00913`, pero no `913`
- **THEN** se sugiere la única cuyo nombre comparte una palabra importante, y si no hay una sola se sugiere no cargar la fila; en los dos casos se puede elegir cuál es

#### Scenario: La misma materia dos veces
- **WHEN** el archivo trae `913` en una línea y `0913` en otra
- **THEN** se sugiere cargar la que tiene el código igual al de Nexo, o la primera si Nexo no tiene ninguna, y nunca quedan las dos

#### Scenario: Nombre escrito de otra forma
- **WHEN** el archivo dice «Física II: Electromagnetismo» y Nexo tiene «FISICA II» para ese código
- **THEN** es la misma materia, se carga y conserva el nombre de Nexo

#### Scenario: Código de otra materia
- **WHEN** el nombre de una fila y el que Nexo tiene para ese código no comparten ninguna palabra importante, sin contar tildes, mayúsculas ni lo que va entre paréntesis
- **THEN** se muestran los dos nombres, se sugiere no cargar esa fila y se permite cargarla si es la misma materia; las demás del plan sí se cargan

#### Scenario: Materia que se exige a sí misma
- **WHEN** una fila trae su propio código entre los prerrequisitos
- **THEN** se sugiere cargarla sin ese prerrequisito y se permite no cargarla

### Requirement: R133 - Cargas de oferta que sobreviven a un reinicio
El estado de cada carga de oferta SHALL guardarse en PostgreSQL. SHALL haber una sola carga a la vez aunque haya varios procesos de la API. Si el proceso que la atiende se interrumpe, la carga SHALL quedar como fallida en menos de un minuto, sin cambios en la oferta, y SHALL poder repetirse. (ADMIN-05, R066, R067)

#### Scenario: Reinicio a mitad
- **WHEN** el servidor se detiene mientras procesa los PDF y vuelve a arrancar
- **THEN** la carga aparece como fallida con el motivo, la oferta no cambió y se puede iniciar otra

#### Scenario: Dos cargas simultáneas
- **WHEN** dos administradores inician una carga al mismo tiempo
- **THEN** una empieza y la otra recibe 409 `IMPORT_IN_PROGRESS`

#### Scenario: Un proceso que se creía muerto
- **WHEN** el proceso original vuelve después de que su carga se dio por fallida
- **THEN** no aplica nada

#### Scenario: Volver a la vista
- **WHEN** el administrador recarga la página durante una carga
- **THEN** vuelve a ver su avance

### Requirement: R167 - Armar los CSV desde el reporte oficial
La aplicación SHALL tener un módulo que arme un CSV por cada plan de estudios, con el formato de R135, y uno con los electivos extrínsecos, a partir de las páginas ya guardadas del reporte de planes de estudio del Sistema de Gestión Académica de la universidad. SHALL NOT entrar a ese sistema, pedir credenciales ni modificar la base de datos. SHALL resolver cada caso con reglas, sin que una persona corrija, complete ni confirme datos: lo que una regla no resuelva SHALL quedar por fuera con su motivo, y SHALL NOT detener lo demás. SHALL terminar con una lista de carreras y una lista de planes que diga el número, el nombre, el estado y la fecha de consulta de cada uno, y cuáles son vigentes. SHALL dar por vigente el plan completo de número más alto de cada carrera, o el de cada énfasis si la carrera se divide en ellos. SHALL tratar como incompleto un plan cuyas materias sumen menos del 90 % de los créditos que el reporte declara para él, y SHALL NOT darlo por vigente. Un dato que no aparezca SHALL quedar vacío, y un tipo deducido SHALL quedar anotado. SHALL NOT conservar datos de la persona que obtuvo las páginas. Los scripts con los que se guardan SHALL estar en el repositorio, SHALL NOT pedir, leer ni guardar una clave y SHALL NOT enviar datos a otro sitio. Con las mismas páginas SHALL dar siempre el mismo resultado. Fuentes: ADMIN-04 y RF-4.2.

#### Scenario: Reporte de la universidad
- **WHEN** se le entrega la página guardada del plan 345, que dice 18 créditos en el primer semestre
- **THEN** arma su CSV con todas las materias, y las del primer semestre suman 18 créditos

#### Scenario: Créditos que no cuadran
- **WHEN** las materias leídas de un semestre no suman el total que dice el reporte
- **THEN** ese plan no se da por listo, la lista dice el semestre y los dos valores, y los demás planes se arman

#### Scenario: Requisitos
- **WHEN** se le entrega también la página de requisitos de ese plan
- **THEN** el CSV trae los códigos de los prerrequisitos de cada materia

#### Scenario: Datos personales
- **WHEN** la página guardada trae datos o enlaces de la sesión de quien la abrió
- **THEN** ninguno de los archivos que produce los contiene

#### Scenario: Varios planes de una carrera
- **WHEN** se le entregan los planes 205, 325 y 335 de la carrera 020, los tres completos
- **THEN** arma un archivo para cada uno, con el número del plan en su nombre, y el vigente es el 335

#### Scenario: Carrera con énfasis
- **WHEN** se le entregan los planes 317 y 318 de Artes Escénicas, uno por énfasis, y los anteriores 311 y 312 de los mismos énfasis
- **THEN** los vigentes son el 317 y el 318

#### Scenario: Plan incompleto
- **WHEN** el reporte trae 16 créditos del plan 350 y declara que tiene 136
- **THEN** arma su CSV con esas materias, y en la lista de planes queda incompleto, hasta el semestre 1 y sin marcar como vigente

#### Scenario: Plan que se completa
- **WHEN** se repite el proceso y las páginas nuevas ya traen completo el plan 367, que estaba incompleto
- **THEN** pasa a ser el vigente de su carrera, y el 327 deja de serlo, sin ningún paso adicional

#### Scenario: Oficina que no es una carrera
- **WHEN** el reporte trae el plan 292 del ILUD, que no declara un total de créditos
- **THEN** arma su CSV con todas sus materias, y no lo trata como incompleto

#### Scenario: Plan vacío
- **WHEN** el reporte trae un plan sin ninguna materia
- **THEN** no arma un CSV, y la lista de planes dice que no trae materias

#### Scenario: Carrera con otro código
- **WHEN** el reporte trae Ingeniería en Telemática con el código 378, que no está en Nexo, y Nexo tiene una sola carrera con ese nombre en esa facultad, la 678, que no está en el reporte
- **THEN** sus planes quedan en la carrera 678, y la lista de carreras conserva el código del reporte

#### Scenario: Carrera nueva
- **WHEN** el reporte trae la carrera 097, y en Nexo no hay ninguna con ese nombre y esa facultad que falte en el reporte
- **THEN** la lista de carreras la agrega con el nombre del reporte y su facultad

#### Scenario: Carrera repetida
- **WHEN** Nexo tiene Química con el código 168, que no está en el reporte, y también con el 108, que sí está
- **THEN** la lista de carreras dice que el 168 repite al 108

#### Scenario: Electiva sin aclarar
- **WHEN** el reporte clasifica como «Electivo», sin más, una materia del plan 335
- **THEN** su tipo en el CSV es `INTRINSECA`, y queda anotado que se dedujo

#### Scenario: Electiva que también está en la lista común
- **WHEN** esa materia aparece además en la lista de electivos extrínsecos
- **THEN** en ese plan queda como `INTRINSECA`, y en la lista común sigue estando

#### Scenario: Propedéutico de una tecnología
- **WHEN** el reporte trae «Bases de Datos Avanzadas» en el componente propedéutico del plan 239, que es de una tecnología
- **THEN** su tipo en el CSV es `PROPEDEUTICA`

#### Scenario: Propedéutico de una ingeniería
- **WHEN** esa materia está en el componente propedéutico del plan 231, que es de una ingeniería
- **THEN** su tipo en el CSV es `NINGUNA`

#### Scenario: Guardar las páginas
- **WHEN** una persona con su sesión del SGA abierta usa los dos scripts y elige una carpeta
- **THEN** las páginas de los planes, sus requisitos y los electivos extrínsecos quedan en esa carpeta de su equipo, y no se envían a ningún otro sitio

#### Scenario: Dato que no aparece
- **WHEN** el reporte no dice el semestre o los prerrequisitos de una materia
- **THEN** ese campo queda vacío

#### Scenario: Repetirlo
- **WHEN** se usa otra vez con las mismas páginas
- **THEN** los archivos quedan idénticos

### Requirement: R168 - Cargar todos los planes con un comando
La aplicación SHALL ofrecer un comando que cargue todos los CSV de R167, o solo los que se le indiquen, con las reglas de R041, R130 a R132 y R135, y SHALL aplicar todas las sugerencias sin preguntar. SHALL registrar cuáles planes son vigentes y cuáles están incompletos según la lista de planes. SHALL dejar las carreras con el código, el nombre y la facultad de la lista de carreras: SHALL agregar las que falten y SHALL quitar las repetidas, salvo que un grupo o una cuenta las use. SHALL cargar los electivos extrínsecos. SHALL revisar cada archivo completo antes de guardarlo: si uno tiene errores, SHALL NOT cambiar nada de ese plan y SHALL cargar los demás. SHALL terminar con un resumen, SHALL NOT exigir que una persona corrija ni confirme datos, y repetirlo SHALL dejar el mismo resultado. (ADMIN-04, RF-4.2)

#### Scenario: Cargar un plan
- **WHEN** un operador carga `plan-020-335.csv` sobre una base con la oferta del semestre
- **THEN** las materias del plan 335 de la carrera 020 quedan con sus créditos, semestre y tipo, y el resumen dice cuántas se cargaron

#### Scenario: Plan vigente
- **WHEN** la lista de planes marca el 335 como vigente de la carrera 020
- **THEN** el catálogo lo señala como vigente y no señala el 205 ni el 325

#### Scenario: Plan incompleto
- **WHEN** se carga el plan 350, que la lista de planes marca como incompleto hasta el semestre 1
- **THEN** quedan sus materias, el catálogo dice hasta qué semestre llega, y no queda como vigente

#### Scenario: Nombre de una carrera
- **WHEN** la lista de carreras dice que la 573 es Tecnología en Electrónica, y en el catálogo tiene otro nombre
- **THEN** queda con el nombre de la lista, y sus grupos no cambian

#### Scenario: Carrera que falta
- **WHEN** la lista de carreras trae la 097, que no está en el catálogo
- **THEN** se agrega con su nombre y su facultad

#### Scenario: Carrera repetida
- **WHEN** la lista de carreras dice que el código 168 repite al 108
- **THEN** se quita del catálogo si ningún grupo ni cuenta lo usa, y si alguno lo usa se conserva y aparece en el resumen

#### Scenario: Electivos extrínsecos
- **WHEN** se carga el archivo de electivos extrínsecos
- **THEN** esas materias quedan con sus créditos y se muestran como electivas extrínsecas, salvo en los planes cuyo CSV diga otra cosa

#### Scenario: Créditos distintos en dos planes
- **WHEN** dos planes traen el mismo código con créditos distintos
- **THEN** se conservan los créditos ya registrados, y el resumen dice qué planes no coinciden

#### Scenario: Archivo con errores
- **WHEN** un archivo trae una materia con 31 créditos, un código repetido y un tipo desconocido
- **THEN** no cambia nada de ese plan, y se informan los tres errores con su línea

#### Scenario: Varios archivos
- **WHEN** se cargan tres archivos y uno tiene errores
- **THEN** los otros dos quedan cargados, y el resumen dice cuál no y por qué

#### Scenario: Prerrequisito que se carga después
- **WHEN** un plan exige una materia que solo está en otro archivo que se carga más tarde
- **THEN** al terminar, el prerrequisito queda registrado

#### Scenario: Qué dice el resumen
- **WHEN** hay filas que no se cargaron, materias sin tipo, materias que no se ofrecen en el semestre o materias de la carrera que no están en ningún plan
- **THEN** el resumen las lista, sin pedir ninguna respuesta

#### Scenario: Repetir la carga
- **WHEN** se carga dos veces lo mismo
- **THEN** la segunda no duplica ni cambia nada

#### Scenario: Horarios que llegan después
- **WHEN** un plan creó la materia `913` y luego los horarios la traen como `0913`
- **THEN** es la misma materia, queda con el código de los horarios y conserva sus créditos y sus planes

### Requirement: R169 - Sede, salón y docente de cada clase
La carga de horarios SHALL tomar la sede, el edificio, el salón y el docente de cada clase de su propia columna del PDF, completos aunque ocupen varios renglones. El salón SHALL decir el edificio solo cuando es distinto de la sede, y SHALL conservar el nombre de una sede que Nexo no conoce. Volver a cargar un semestre SHALL corregir lo ya guardado sin cambiar los grupos. Fuentes: ADMIN-05, HOR-02 y RF-4.3.

#### Scenario: Sede y edificio iguales
- **WHEN** el PDF trae una clase en la sede EDIFICIO CRISANTO LUQUE, edificio EDIFICIO CRISANTO LUQUE y salón AULA 809
- **THEN** la clase queda en la sede Edificio Crisanto Luque, con el salón «AULA 809»

#### Scenario: Edificio distinto de la sede
- **WHEN** el PDF trae una clase en la sede CALLE 40, edificio SABIO CALDAS y salón AULA 206
- **THEN** la clase queda en la Sede Ingeniería (Calle 40), con el salón «SABIO CALDAS AULA 206»

#### Scenario: Celda de varios renglones
- **WHEN** el salón de una clase es LABORATORIO DE INSTRUMENTACION ELECTRONICA y en el PDF ocupa dos renglones
- **THEN** el salón queda completo, y el docente lleva solo su nombre

#### Scenario: Sede que Nexo no conoce
- **WHEN** el PDF trae una clase en la sede CALLE 42, edificio CALLE 42 y salón AULA 101
- **THEN** la clase queda sin sede conocida, con el salón «CALLE 42 AULA 101»

#### Scenario: Clase por asignar
- **WHEN** la sede, el edificio y el salón dicen POR ASIGNAR
- **THEN** la clase queda sin sede y su salón dice «POR ASIGNAR» una sola vez

#### Scenario: Corregir una oferta ya cargada
- **WHEN** se vuelve a cargar el PDF de un semestre cuyos salones se guardaron con palabras repetidas, y hay horarios guardados con grupos que el PDF trae sin código
- **THEN** los salones y los docentes quedan corregidos, no aparecen grupos repetidos y cada horario conserva sus grupos

#### Scenario: PDF sin esas columnas
- **WHEN** el PDF no trae los títulos de las columnas de sede, edificio, salón y docente
- **THEN** la carga termina con un mensaje de error y la oferta no cambia
