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
El sistema SHALL permitir a un administrador cargar desde un CSV el plan de un proyecto curricular en su versión `NUEVO` o `ANTIGUO`: SNIES, créditos, semestre, tipo y prerrequisitos de cada materia. Un campo vacío SHALL conservar el dato que hubiera. (ADMIN-04, RF-4.2)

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
- **WHEN** el proyecto solo tiene la versión nueva y se carga la antigua
- **THEN** la vista previa dice que se creará, y al confirmar queda creada con el mismo nombre y facultad

#### Scenario: Sin permiso
- **WHEN** un estudiante o alguien sin sesión usa estas rutas
- **THEN** la respuesta es 403 o 401

### Requirement: R135 - Formato del archivo
El archivo SHALL ser UTF-8, con o sin BOM, separado por coma o punto y coma, con las columnas `codigo`, `nombre`, `snies`, `creditos` (1 a 30), `semestre` (1 a 12), `tipo` (`NINGUNA`, `INTRINSECA` o `EXTRINSECA`) y `prerrequisitos`, separados por punto y coma. Los códigos SHALL conservar sus ceros a la izquierda. (ADMIN-04)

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
El sistema SHALL mostrar, sin guardar nada, las materias que entran al plan, los datos que cambian con su valor anterior y los errores con su número de línea. MUST NOT permitir confirmar un archivo con errores. Al confirmar SHALL aplicar exactamente lo mostrado, todo o nada, y repetir la carga MUST NOT cambiar nada. (ADMIN-04)

#### Scenario: Errores por línea
- **WHEN** el archivo tiene créditos de 45 en la línea 3 y un código repetido en la 8
- **THEN** la vista previa señala las dos líneas y no se puede confirmar

#### Scenario: Algo cambió desde la vista previa
- **WHEN** otro administrador modifica el plan o sus materias entre la vista previa y la confirmación
- **THEN** la respuesta es 409 `PLAN_PREVIEW_CHANGED`, no se guarda nada y hay que volver a revisar

#### Scenario: Falla a la mitad
- **WHEN** ocurre un error mientras se aplica
- **THEN** el plan, las materias y sus créditos quedan como estaban

#### Scenario: Repetir
- **WHEN** se carga otra vez el mismo archivo
- **THEN** la vista previa no anuncia cambios

### Requirement: R131 - Créditos que se contradicen
Los créditos SHALL ser de la materia y no del plan. Cuando el archivo traiga unos créditos distintos de los ya registrados, el sistema SHALL mostrarlo con los planes que comparten la materia y SHALL exigir que el administrador elija cuál vale antes de confirmar. MUST NOT sobrescribirlos en silencio. (ADMIN-04, R070)

#### Scenario: Sin decidir
- **WHEN** se confirma sin elegir entre los créditos del archivo y los de Nexo
- **THEN** la respuesta es 409 `CREDITS_DECISION_REQUIRED` y no se guarda nada

#### Scenario: Conservar los de Nexo
- **WHEN** el administrador elige los de Nexo
- **THEN** se aplica el resto del archivo y los créditos no cambian

### Requirement: R132 - Avisos y ciclos
La vista previa SHALL avisar, sin impedir la carga, cuando el nombre no coincida con el de Nexo sin contar tildes, mayúsculas ni espacios, cuando la materia no esté en la oferta del semestre activo y cuando un prerrequisito no exista ni en Nexo ni en el archivo; ese prerrequisito no se guarda. SHALL rechazar los códigos que solo se diferencien de uno de Nexo en los ceros a la izquierda y los prerrequisitos que formen un ciclo, contando los que ya tenía el plan. (ADMIN-04, RF-2.5)

#### Scenario: Ciclo
- **WHEN** el archivo dice que A requiere B y el plan ya decía que B requiere A
- **THEN** la vista previa lo muestra como error con el recorrido completo

#### Scenario: Materia nueva
- **WHEN** el código no existe en Nexo, ni otro que solo se diferencie en los ceros a la izquierda
- **THEN** la vista previa avisa que se creará; si no trae nombre, es un error

#### Scenario: Ceros que quitó Excel
- **WHEN** el archivo trae `913`, como código o como prerrequisito, y Nexo solo tiene `0913`
- **THEN** la línea es un error que muestra los dos códigos y explica que Excel suele quitar los ceros, y no se puede aplicar

#### Scenario: Código exacto con otro parecido
- **WHEN** Nexo tiene `913` y `0913`, y el archivo trae `913`
- **THEN** se usa `913`, sin error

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
