# Especificación funcional — 6-official-offer-import

## Objetivo

Formalizar el trabajo hecho después de archivar la feature 5, sin commit todavía, para que Nexo planee con la oferta oficial del semestre en lugar de un catálogo inventado. Un administrador carga los PDF de horarios que publica la universidad, deja activo el semestre y registra los créditos que esos PDF no traen. La feature también registra como provisional la identidad visual que se aplicó a la interfaz.

## Contexto observado

- **Feature 5:** está archivada en `16b4363`, rama `feature/5-academic-schedule-planner`, con la PR #6 todavía sin fusionar en `develop`. Su decisión D008 alimentaba la aplicación con un seed de demostración (`pnpm run db:seed`).
- **Trabajo sin commit:**
  - módulo `src/offer`, rutas `/admin/*`, pestaña **Administrar** y script `pnpm run db:import-offer`;
  - el extractor `extractor_horarios.py`, tomado de NEXO-UD (`nexo-backend/scripts/pdf-extractor`) con el mismo parser;
  - el catálogo inventado, movido a `test/fixtures/demo_catalog.sql`;
  - la hoja de estilos con la identidad de Atlas.
- **Resultado medido el 15-dic-2026** con los 8 PDF del semestre 2026-1:
  - 54 proyectos curriculares, 2.325 asignaturas, 6.043 grupos y 11.944 sesiones; la carga tardó unos 2 min 47 s;
  - repetir la carga deja los mismos conteos;
  - 1.905 sesiones (16 %) no tienen sede reconocible en el texto de ubicación del PDF.
- **Créditos:** los PDF no traen créditos; todas las asignaturas entraron con 0.
- **Modelo Funcional** (`documentacion/Modelo_Funcional_NexoUD.pdf`, 16-dic-2026):
  - RF-4.2 y RF-4.3 piden cargar planes y horarios.
  - ADMIN-01 muestra las opciones del administrador.
  - ADMIN-04 carga el plan con créditos, tipo y prerrequisitos.
  - ADMIN-05 carga los grupos del semestre. Su poscondición dice que, si el archivo no es válido, la oferta no cambia y se informa el error. Su precondición exige el plan ya cargado (ADMIN-04).
  - La sección 6 deja ADMIN-02, ADMIN-03 y ADMIN-06 fuera de la versión 1.0.
- **`nexo-1.0`** (`documentacion/Nexo 1.0 — Requerimientos, arquitectura y hoja de ruta.md`):
  - Reserva R029–R064.
  - Propone corregir ADMIN-05 para que el plan sea opcional: sin plan, las asignaturas entran con créditos sin registrar.
  - Asigna ADMIN-01, ADMIN-04 y ADMIN-05 a R041 y a una feature posterior de importación.
  - Su tabla «Pasos a seguir» todavía numera las features sin esta (6 = plataforma); con la 6 intercalada, plataforma pasa a ser la 7, web la 11 e importación en Vercel la 14.

## Alcance

| ID | Resultado esperado | Caso de uso | Origen |
| --- | --- | --- | --- |
| R065 | Solo una cuenta con rol `ADMINISTRADOR` ve la pestaña Administrar y usa las rutas `/admin/*`; el rol se lee de la base en cada solicitud. | ADMIN-01 | RF-4.2, RF-4.3 |
| R066 | El administrador sube de 1 a 10 PDF de horarios (hasta 10 MB cada uno) para un semestre `AAAA-1` o `AAAA-3`. La carga corre en segundo plano, informa su estado y termina con un resumen. Solo hay una carga a la vez. | ADMIN-05 | RF-4.3 |
| R067 | La carga es completa o no cambia nada. Repetirla con los mismos archivos deja la misma oferta sin duplicados y conserva los créditos ya registrados. Las horas seguidas en el mismo salón forman una sola sesión. | ADMIN-05 (poscondición) | RF-4.3 |
| R068 | Retirar los grupos que ya no aparecen es opcional. Solo afecta a las asignaturas y carreras de los archivos cargados y nunca toca un grupo que esté en un horario. | ADMIN-05 | RF-4.3 |
| R069 | El administrador ve los semestres con su número de asignaturas y grupos y elige cuál es el activo, al cargar o después. Siempre hay un solo semestre activo. | ADMIN-05 | RF-4.3 |
| R070 | El administrador consulta las asignaturas sin créditos y les registra de 1 a 30 créditos, una por una o en bloque. Esto adelanta solo la parte de créditos de ADMIN-04. | ADMIN-04 (parcial) | RF-4.2 |
| R071 | Un operador con acceso a la base carga los mismos PDF por consola, con las mismas reglas. | ADMIN-05 | RF-4.3 |
| R072 | Una asignatura sin créditos registrados (0) suma 0 al horario, así que no cuenta para el tope de 21. La aplicación la muestra como «créditos sin registrar» y advierte en el contador de créditos. | HOR-03, ADMIN-05 | RF-2.2; corrección de ADMIN-05 en `nexo-1.0` |
| R073 | La aplicación no trae asignaturas, grupos ni semestres inventados. Los datos de referencia solo cargan sedes y planes de estudio, y la oferta sale de las cargas. | ADMIN-05 | RF-4.3 |

Fuera de la tabla de requisitos, la feature registra un cambio de presentación sin requisito funcional nuevo. La identidad visual de Atlas aplicada a `/app/` (paleta, tipografías y formas) se formaliza en el técnico como decisión **provisional**. R027 y R028 siguen vigentes sin cambios, y la feature 11 la sustituirá conforme a R056 y R060 de `nexo-1.0`.

## Decisiones confirmadas

- **Requisitos:** los IDs empiezan en R065, porque `nexo-1.0` reserva R029–R064 (usuario, 16-dic-2026).
- **Base de la rama:** `feature/6-official-offer-import` sale de `feature/5-academic-schedule-planner` (`16b4363`), porque `develop` todavía no tiene la feature 5. Se rebasa sobre `develop` cuando se fusione la PR #6 (usuario, 16-dic-2026).
- **Créditos en 0:** una asignatura con 0 créditos no cuenta para el tope de 21 y la aplicación lo avisa (R072). Esto aplica la corrección de ADMIN-05 que propone `nexo-1.0`: el plan cargado (ADMIN-04) deja de ser precondición de la carga de horarios.
- **Retiro de grupos:** es opcional y nunca toca grupos que estén en un horario (R068).
- **Catálogo inventado:** deja de ser parte de la aplicación y queda solo como fixture de pruebas (R073). Esto reemplaza lo que D008 decidía sobre los datos de la feature 5.
- **Pantalla de administración:** ADMIN-01 muestra en esta feature solo lo que existe (cargar horarios, semestres y créditos). Consultar estudiantes (ADMIN-02) y reportar errores (ADMIN-06) quedan fuera de la 1.0 según la sección 6 del Modelo Funcional.
- **Archivos fuera de esta feature:** `documentacion/` y `CLAUDE.md` entran en la feature 7 (`7-platform-atlas-alignment`). Esta feature no los agrega a `.gitignore`.

## Suposiciones registradas

- El extractor conserva el parser de NEXO-UD. La calidad de lo que extrae (nombres, docentes y ubicaciones tal como vienen en el PDF) es la del original; esta feature no corrige el texto de los PDF.
- La sede de cada sesión se deduce del inicio del texto de ubicación y se asocia a las sedes de referencia. Si no se reconoce, la sesión queda sin sede y no aparece al filtrar por sede (R013).
- Un grupo sin número en el PDF recibe un código estable, derivado de su horario, para que recargar lo reconozca.
- Las cargas que corren en ese momento se pierden si el servidor se reinicia; la oferta ya cargada no se pierde.
- El proyecto curricular de cada asignatura es el que trae el PDF; si no existía, se crea como plan versión NUEVO.

## Exclusiones

- **ADMIN-04 completo:** la carga de planes por CSV con créditos, semestre, tipo y prerrequisitos (R041 de `nexo-1.0`).
- **Despliegue en Vercel:** incluye el extractor como función aparte, los límites de 4,5 MB por solicitud y el estado de carga en Postgres (features 7 y 14).
- **Casos de uso fuera de la 1.0:** ADMIN-02, ADMIN-03 y ADMIN-06.
- **Corrección manual de la oferta:** edición de grupos o sesiones uno por uno.
- **Diseño definitivo:** el sistema de diseño propio (R056, R060; feature 11) y el aviso completo del contador de créditos (R040; feature 11).

## Propuesta OpenSpec

El siguiente bloque es la fuente de la proyección proposal.md:

```markdown
# Proposal

## Why

Nexo planea hoy sobre un catálogo inventado. La oferta real del semestre se publica en PDF, sin créditos, y el sistema anterior (NEXO-UD) ya tenía un extractor para ella. Hace falta que un administrador cargue esa oferta, elija el semestre activo y registre los créditos, sin dejar la oferta a medias si algo falla.

## What Changes

- Administración restringida al rol ADMINISTRADOR: pestaña Administrar y rutas /admin.
- Carga de los PDF de horarios del semestre en segundo plano, atómica y repetible, con retiro opcional de grupos que no estén en ningún horario.
- Gestión del semestre activo y registro de créditos por asignatura, uno por uno o en bloque.
- Carga equivalente por consola para operadores.
- Las asignaturas sin créditos registrados no cuentan para el tope de 21 y la interfaz lo advierte.
- **BREAKING:** `pnpm run db:seed` ya no carga asignaturas, grupos ni semestres de demostración; solo sedes y planes. El catálogo inventado queda solo para las pruebas.
- Identidad visual provisional de la interfaz, sin cambio de requisitos (decisión técnica).

## Capabilities

### New Capabilities

- `offer-administration`: carga de la oferta oficial del semestre, semestre activo y créditos por asignatura, reservada a administradores.

### Modified Capabilities

- `academic-catalog`: la oferta proviene solo de cargas; la aplicación no incluye datos inventados.
- `schedule-planner`: tratamiento de asignaturas sin créditos registrados.

## Impact

- Nuevo módulo de oferta y rutas `/admin/*`, pestaña Administrar, script `db:import-offer` y extractor Python (`pdfplumber`).
- `db:seed` cambia de contenido; los datos de demostración pasan a los fixtures de las pruebas.
- Fuera de alcance: carga de planes por CSV (ADMIN-04 completo), despliegue en Vercel, ADMIN-02, ADMIN-03 y ADMIN-06.
```

## Contratos por capacidad

Los bloques normativos se expresan en inglés con SHALL y WHEN/THEN para conservar el formato de OpenSpec. Sus IDs corresponden a la tabla de alcance. Todos los requisitos son ADDED: no se modifica ningún requisito archivado.

### offer-administration

```markdown
# Spec Delta

## Purpose

Let administrators load the official semester course offer from the published PDF schedules, choose the active semester and register subject credits, keeping the offer consistent when a load fails or is repeated.

## ADDED Requirements

### Requirement: R065 - Administration access
The application SHALL reserve the administration interface and every /admin route to accounts whose current role in the database is ADMINISTRADOR.

#### Scenario: Request without token
- **WHEN** a caller requests an /admin route without a bearer token
- **THEN** the response is 401

#### Scenario: Student account
- **WHEN** an authenticated account with role ESTUDIANTE requests an /admin route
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
```

### academic-catalog

```markdown
# Spec Delta

## ADDED Requirements

### Requirement: R073 - Catalog without invented data
The application SHALL NOT ship invented semesters, subjects, groups or sessions. Its reference data SHALL contain only campuses and study plans, and the course offer SHALL come only from loads.

#### Scenario: Fresh installation
- **WHEN** an operator applies the migrations and loads the reference data on an empty database
- **THEN** campuses and study plans exist, and there are no semesters, subjects or groups until an offer is loaded
```

### schedule-planner

```markdown
# Spec Delta

## ADDED Requirements

### Requirement: R072 - Subjects without registered credits
A subject whose credits are not registered (0) SHALL add 0 credits to a schedule and therefore SHALL NOT count toward the 21-credit limit. The interface SHALL show it as credits not registered and warn in the credit counter how many subjects of the schedule are in that situation.

#### Scenario: Add a subject without credits
- **WHEN** a student adds a group of a subject with 0 credits to a schedule with 21 credits
- **THEN** the group is added, the schedule keeps 21 credits and the counter warns that one subject has no registered credits

#### Scenario: Credits registered later
- **WHEN** an administrator registers 3 credits for that subject
- **THEN** the schedule total includes those 3 credits from then on
```

## Revisión requerida

Revisa alcance, decisiones, suposiciones, exclusiones y escenarios. Dos puntos piden atención especial:

- **R072 y la precondición de ADMIN-05:** R072 aplica una corrección que todavía no está en el PDF del Modelo Funcional, que sigue exigiendo el plan cargado (ADMIN-04) antes de cargar horarios.
- **R069, escenario «Activate another semester»:** activar otro semestre deja en solo lectura los horarios del anterior, según R022.

La aprobación funcional habilita el documento técnico mediante `sdd_kit.approve_functional 6-official-offer-import`.
