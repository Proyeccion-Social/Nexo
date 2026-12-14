# Especificación funcional — 5-academic-schedule-planner

## Objetivo

Llevar el planeador académico de NEXO-UD a la nueva arquitectura NestJS + PostgreSQL de forma que un estudiante pueda construir, validar y guardar horarios efectivos para el semestre activo, y que la aplicación sea navegable desde un navegador sin desplegar un frontend aparte.

## Contexto observado

- La rama base `develop` ya contiene registro institucional, login JWT, guard global y PostgreSQL (`users`). El resto de NEXO-UD (Java + React) no se migró.
- La revisión de modelos entidad-relación del 15-oct-2026 (`documentacion/Revision_modelos_entidad_relacion.pdf`) fija para el MVP: sede por bloque horario (RF-48), código SNIES y tipo de electiva por plan (RF-28, RF-30), versión de plan ANTIGUO/NUEVO con unicidad `(código, versión)` (RF-31), total de créditos del plan calculado (RF-40) y borrado en cascada de horarios con la cuenta (RF-06).
- La misma revisión descarta RF-26 (regla del 70 %), RF-33 (sede diferente), RF-46 y RF-47 (desplazamiento) y deja RF-35 (ciclos propedéuticos) pendiente.
- La oferta oficial extraída de los PDF (NEXO-UD `scripts/data.json`) no trae créditos; los créditos viven en el plan de estudios.

## Alcance

| ID | Resultado esperado | Origen |
| --- | --- | --- |
| R011 | Catálogo público de semestres (con el activo), sedes y planes de estudio con facultad y versión ANTIGUO/NUEVO; los datos semilla incluyen las licenciaturas. | RF-31, RF-34, RF-45 |
| R012 | Búsqueda pública de asignaturas ofertadas en un semestre por palabras clave sobre nombre, código interno o SNIES, sin distinguir mayúsculas ni tildes. | RF-39 |
| R013 | La oferta puede filtrarse por sede (de las sesiones de clase) y por plan de estudios. | RF-48 |
| R014 | Cada asignatura expone código interno, código SNIES, créditos y, respecto de un plan, su tipo de electiva (INTRINSECA, EXTRINSECA o NINGUNA). | RF-28, RF-30 |
| R015 | Cada grupo ofertado expone código, docente y sesiones con día (lunes a domingo), hora de inicio y fin, sede y salón. | RF-48, RF-50 |
| R016 | Un estudiante autenticado crea horarios del semestre activo con nombre y notas generales; máximo cinco horarios por estudiante en ese semestre. | RF-38, RF-54 |
| R017 | Agregar un grupo o un bloque manual que se cruce con cualquier sesión o bloque del mismo horario se rechaza indicando el choque. | RF-29 |
| R018 | Agregar un grupo que lleve los créditos del horario por encima de 21 se rechaza. | RF-25 |
| R019 | Una asignatura aparece como máximo una vez por horario; se permiten asignaturas de distintos proyectos curriculares en el mismo horario. | RF-32 |
| R020 | El estudiante crea bloques manuales (etiqueta, día, horas) y solo estos pueden moverse de día u hora; los grupos ofertados conservan su horario oficial. | RF-36 |
| R021 | El estudiante asigna un color a cada asignatura y a cada bloque manual del horario. | RF-52 |
| R022 | Los horarios se conservan por semestre; los de semestres no activos se consultan como histórico de solo lectura. | RF-37 |
| R023 | Cada estudiante solo puede ver o modificar sus propios horarios; al eliminarse la cuenta se eliminan sus horarios. | RF-06, RF-07 |
| R024 | Sin sesión, un visitante valida una combinación de grupos y bloques manuales con las mismas reglas, sin guardar nada en el servidor. | RF-44 |
| R025 | El planeador no bloquea por prerrequisitos; muestra que su verificación es manual frente al plan oficial. | RF-27 |
| R026 | El estudiante elige su plan de estudios, marca asignaturas aprobadas y consulta su progreso: créditos aprobados frente al total del plan, calculado como la suma de los créditos de su pensum. | RF-40 |
| R027 | La aplicación sirve una interfaz web navegable en `/app/` con planeador semanal de 7 días, buscador, filtros, diferenciación visual de electivas, contador de créditos, notas, colores, arrastre de bloques manuales, histórico, progreso, modo oscuro, modo invitado, guía de inscripción SGA y avisos de plataforma no oficial. | RF-36, RF-41, RF-44, RF-50, RF-51, RF-52, RF-53, RF-54, RF-59, RF-60 |
| R028 | Desde la interfaz, el horario se exporta como imagen PNG, como PDF mediante el diálogo de impresión del navegador y se imprime en carta horizontal. | RF-42, RF-43 |

## Decisiones confirmadas

- Rama base `develop`, para reutilizar autenticación y PostgreSQL (confirmado por el usuario el 14-dic-2026).
- El límite de cinco horarios (RF-38) cuenta los horarios del estudiante en el semestre activo; el histórico de semestres anteriores no cuenta.
- El total de créditos del plan (RF-40) se calcula como suma de los créditos de sus asignaturas; no se almacena.
- Las violaciones de reglas de negocio responden `409 Conflict` con un código estable (`SCHEDULE_LIMIT_REACHED`, `CREDIT_LIMIT_EXCEEDED`, `SCHEDULE_CONFLICT`, `SUBJECT_ALREADY_IN_SCHEDULE`, `SEMESTER_CLOSED`, `GROUP_NOT_IN_SEMESTER`).
- Las horas de clase y de los bloques manuales son horas enteras entre 0 y 24, con inicio menor que fin, igual que la oferta oficial.

## Suposiciones registradas

- La carga administrativa de la oferta y del pensum queda fuera de esta feature: el catálogo se alimenta con migraciones y un seed de demostración identificado como tal.
- RF-36 se interpreta como arrastre en la interfaz respaldado por una actualización del bloque manual en la API.
- La exportación PDF usa el diálogo de impresión del navegador, sin generar PDF en el servidor.

## Exclusiones

RF-26, RF-33, RF-46 y RF-47 (descartados en la revisión ER); RF-35 (pendiente de consulta); importación de la oferta oficial y gestión administrativa del catálogo; verificación de correo (RF-02); módulos de avisos, bienestar, sedes con fotos y reportes; tutoriales en video (RF-55); despliegue en un proveedor.

## Propuesta OpenSpec

El siguiente bloque es la fuente de la proyección proposal.md:

```markdown
# Proposal

## Why

Nexo migró de Java + React a NestJS + PostgreSQL, pero hoy solo ofrece registro y login. El valor central de NEXO-UD es el planeador de horarios y debe existir en la nueva arquitectura, con sus reglas académicas validadas en el servidor y una interfaz navegable servida por la misma aplicación para simplificar el despliegue.

## What Changes

- Catálogo académico público: semestres, sedes, planes con versión, asignaturas con SNIES, créditos y tipo de electiva, y oferta de grupos con sesiones por sede.
- Horarios persistentes por estudiante con reglas de máximo cinco horarios, 21 créditos, sin cruces, asignatura única, bloques manuales movibles, colores, notas e histórico por semestre.
- Validación pública de horarios para visitantes sin sesión.
- Progreso académico por plan elegido.
- Interfaz web navegable en /app/ con exportación e impresión del horario.
- Migración PostgreSQL del modelo académico y seed de demostración.

## Capabilities

### New Capabilities

- `academic-catalog`: consulta pública del catálogo académico y la oferta del semestre.
- `schedule-planner`: construcción, validación y conservación de horarios con sus reglas académicas.
- `academic-progress`: plan de estudios del estudiante y progreso de créditos.
- `planner-web`: interfaz web navegable del planeador servida por la aplicación.

### Modified Capabilities

Ninguna; las capacidades de runtime, health y autenticación conservan sus requisitos.

## Impact

- Nuevos módulos NestJS, migración `0002`, seed de demostración y archivos estáticos en `public/`.
- Nuevas rutas HTTP públicas (`/catalog/*`, `/planner/validate`, `/app/`) y protegidas (`/schedules*`, `/me/*`).
- Fuera de alcance: importación de la oferta oficial, administración del catálogo, RF-26, RF-33, RF-35, RF-46 y RF-47.
```

## Contratos por capacidad

Los bloques normativos se expresan en inglés con SHALL y WHEN/THEN para conservar el formato de OpenSpec. Sus IDs corresponden a la tabla de alcance. Todos los requisitos son ADDED.

### academic-catalog

```markdown
# Spec Delta

## Purpose

Expose the academic catalog and the semester course offer publicly so students and visitors can find subjects, groups and class sessions before planning a schedule.

## ADDED Requirements

### Requirement: R011 - Public reference catalog
The application SHALL publicly list semesters marking the single active one, campuses, and study plans with code, name, faculty and version ANTIGUO or NUEVO; a plan code SHALL be unique per version.

#### Scenario: List reference data without credentials
- **WHEN** a caller requests the semesters, campuses and study plans without authentication
- **THEN** the response lists them, exactly one semester is marked active and every study plan includes its version

#### Scenario: Same plan code in two versions
- **WHEN** the catalog contains plan code 020 in versions ANTIGUO and NUEVO
- **THEN** both plans are listed as distinct entries

### Requirement: R012 - Keyword subject search
The application SHALL publicly search the subjects offered in a semester, defaulting to the active one, by keywords matched against name, internal code or SNIES code, ignoring letter case and accents.

#### Scenario: Search ignoring accents and case
- **WHEN** a caller searches calculo in the active semester
- **THEN** subjects named Cálculo Diferencial and CÁLCULO INTEGRAL that have groups in that semester are returned

#### Scenario: Search by code
- **WHEN** a caller searches an internal or SNIES code
- **THEN** the subject with that code is returned

### Requirement: R013 - Offer filters
The subject search SHALL accept a campus filter, returning only groups having at least one session at that campus, and a study plan filter, returning only subjects of that plan.

#### Scenario: Filter by campus
- **WHEN** a caller searches with a campus identifier
- **THEN** every returned group has at least one session at that campus and subjects without such groups are omitted

#### Scenario: Filter by study plan
- **WHEN** a caller searches with a study plan identifier
- **THEN** only subjects that belong to that plan are returned

### Requirement: R014 - Subject identification and elective type
Every returned subject SHALL include its internal code, SNIES code, credits and, when a study plan is given, its elective type INTRINSECA, EXTRINSECA or NINGUNA for that plan.

#### Scenario: Subject fields with a plan
- **WHEN** a caller searches with a study plan identifier
- **THEN** each subject includes internal code, SNIES code, credits and its elective type in that plan

### Requirement: R015 - Group sessions
Every offered group SHALL include its code, teacher and sessions with day from Monday to Sunday, integer start and end hours, campus and room.

#### Scenario: Read group sessions
- **WHEN** a caller reads an offered subject
- **THEN** each group lists its sessions with day, start hour lower than end hour, campus and room
```

### schedule-planner

```markdown
# Spec Delta

## Purpose

Let authenticated students build, validate and keep weekly schedules for the active semester while enforcing the academic planning rules, and let visitors validate a schedule without saving it.

## ADDED Requirements

### Requirement: R016 - Owned schedules with a limit
An authenticated student SHALL create named schedules with optional general notes for the active semester, with at most five schedules per student in that semester.

#### Scenario: Create a schedule
- **WHEN** an authenticated student creates a schedule with a name and notes
- **THEN** the response is 201 with the schedule of the active semester, its notes, zero credits and no entries

#### Scenario: Sixth schedule rejected
- **WHEN** a student who already has five schedules in the active semester creates another one
- **THEN** the response is 409 with code SCHEDULE_LIMIT_REACHED and no schedule is created

### Requirement: R017 - No time conflicts
Adding a group or a manual block, or moving a manual block, SHALL be rejected when any of its sessions overlaps a session or manual block already in the same schedule on the same day.

#### Scenario: Overlapping group
- **WHEN** a student adds a group with a Monday 7-9 session to a schedule having a Monday 8-10 session
- **THEN** the response is 409 with code SCHEDULE_CONFLICT describing both sides and the schedule is unchanged

#### Scenario: Adjacent sessions
- **WHEN** a student adds a group with a Monday 9-11 session to a schedule having a Monday 7-9 session
- **THEN** the group is added

### Requirement: R018 - Credit limit
Adding a group SHALL be rejected when the credits of the subjects in the schedule would exceed 21.

#### Scenario: Exceed 21 credits
- **WHEN** a schedule has 19 credits and a student adds a group of a 3-credit subject
- **THEN** the response is 409 with code CREDIT_LIMIT_EXCEEDED and the schedule keeps 19 credits

#### Scenario: Exactly 21 credits
- **WHEN** a schedule has 18 credits and a student adds a group of a 3-credit subject without conflicts
- **THEN** the group is added and the schedule reports 21 credits

### Requirement: R019 - One group per subject across curricular projects
A schedule SHALL contain at most one group of each subject, and SHALL accept subjects of different study plans.

#### Scenario: Second group of the same subject
- **WHEN** a student adds a group of a subject already present in the schedule
- **THEN** the response is 409 with code SUBJECT_ALREADY_IN_SCHEDULE

#### Scenario: Subjects of two plans
- **WHEN** a student adds groups of subjects that belong to different study plans and respect the other rules
- **THEN** both groups are kept in the schedule

### Requirement: R020 - Movable manual blocks only
A student SHALL add manual blocks with label, day and integer hours, and SHALL change the day and hours only of manual blocks; offered group sessions SHALL keep their official times.

#### Scenario: Move a manual block
- **WHEN** a student moves a manual block to a free day and time
- **THEN** the block keeps its identifier with the new day and hours

#### Scenario: Group sessions are fixed
- **WHEN** a student updates a group in a schedule
- **THEN** only its color can change

### Requirement: R021 - Custom colors
A student SHALL assign a hexadecimal color to each subject group and manual block in a schedule.

#### Scenario: Change a group color
- **WHEN** a student sets color #1E88E5 on a group of the schedule
- **THEN** the schedule returns that color for the group

### Requirement: R022 - Semester history
Schedules SHALL remain stored per semester; schedules of non-active semesters SHALL be listed as read-only history and any change to them SHALL be rejected.

#### Scenario: List history
- **WHEN** a student lists schedules
- **THEN** schedules of every semester are returned with their semester and a read-only flag for non-active semesters

#### Scenario: Change a past schedule
- **WHEN** a student modifies a schedule of a non-active semester
- **THEN** the response is 409 with code SEMESTER_CLOSED

### Requirement: R023 - Schedule ownership
Schedule operations SHALL require authentication and only reach schedules of the authenticated student; schedules SHALL be deleted with their owner account.

#### Scenario: Another student's schedule
- **WHEN** a student requests a schedule owned by another student
- **THEN** the response is 404

#### Scenario: No token
- **WHEN** a caller without a valid token requests the schedules
- **THEN** the response is 401

### Requirement: R024 - Guest validation
The application SHALL publicly validate a set of groups and manual blocks with the conflict, credit, duplicate-subject and semester rules, returning credits and every violation without storing anything.

#### Scenario: Validate an invalid combination
- **WHEN** a visitor validates two overlapping groups whose credits exceed 21
- **THEN** the response is 200 with valid false, the total credits, the conflicts and a CREDIT_LIMIT_EXCEEDED violation

### Requirement: R025 - Manual prerequisite verification
Adding a group SHALL NOT be rejected because of prerequisites; prerequisite verification remains manual against the official study plan.

#### Scenario: Subject without approved prerequisites
- **WHEN** a student adds a group of an advanced subject without having approved its prerequisites
- **THEN** the group is added if the other rules are satisfied
```

### academic-progress

```markdown
# Spec Delta

## Purpose

Let a student declare a study plan and the subjects already approved so the planner can show the credit progress toward that plan.

## ADDED Requirements

### Requirement: R026 - Credit progress
An authenticated student SHALL select a study plan, mark subjects of that plan as approved and obtain approved credits, the plan total computed as the sum of its subject credits, and the percentage.

#### Scenario: Progress after approving subjects
- **WHEN** a student whose plan totals 160 credits marks subjects totaling 40 credits as approved
- **THEN** the progress reports 40 approved credits, 160 total credits and 25 percent

#### Scenario: Subject outside the plan
- **WHEN** a student marks as approved a subject that does not belong to the selected plan
- **THEN** the response is 400 and the approved subjects are unchanged
```

### planner-web

```markdown
# Spec Delta

## Purpose

Serve a navigable web interface for the planner from the same application, so students can use the catalog, rules and schedules from a browser without a separate frontend deployment.

## ADDED Requirements

### Requirement: R027 - Navigable planner interface
The application SHALL serve under /app/ a web interface offering a seven-day weekly grid, subject search with campus and plan filters, visual elective differentiation, credit counter, notes, colors, dragging of manual blocks only, history, progress, dark mode, guest mode, an SGA enrollment guide and notices that the platform is not official.

#### Scenario: Open the interface
- **WHEN** a browser requests /app/
- **THEN** the application returns the HTML interface while GET / keeps its previous behavior

#### Scenario: Guest planning
- **WHEN** a visitor without a session adds groups in the interface
- **THEN** the schedule is validated with the public validation and kept only in the browser

### Requirement: R028 - Export and print
The interface SHALL export the visible schedule as a PNG image, as PDF through the browser print dialog, and print it on landscape letter paper.

#### Scenario: Export image
- **WHEN** a student chooses to export the schedule as an image
- **THEN** the browser downloads a PNG with the weekly grid and its entries

#### Scenario: Print
- **WHEN** a student prints the schedule
- **THEN** the print layout uses landscape letter paper and shows only the schedule
```

## Revisión requerida

Revisar alcance, decisiones, suposiciones y criterios. La aprobación funcional habilita el documento técnico mediante `sdd_kit.approve_functional 5-academic-schedule-planner`.
