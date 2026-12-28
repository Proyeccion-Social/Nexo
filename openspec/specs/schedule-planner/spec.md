# schedule-planner Specification

## Purpose

Let authenticated students build, validate and keep weekly schedules for the active semester while enforcing the academic planning rules, and let visitors validate a schedule without saving it.

## Requirements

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

### Requirement: R072 - Subjects without registered credits
A subject whose credits are not registered (0) SHALL add 0 credits to a schedule and therefore SHALL NOT count toward the 21-credit limit. The interface SHALL show it as credits not registered and warn in the credit counter how many subjects of the schedule are in that situation.

#### Scenario: Add a subject without credits
- **WHEN** a student adds a group of a subject with 0 credits to a schedule with 21 credits
- **THEN** the group is added, the schedule keeps 21 credits and the counter warns that one subject has no registered credits

#### Scenario: Credits registered later
- **WHEN** an administrator registers 3 credits for that subject
- **THEN** the schedule total includes those 3 credits from then on

### Requirement: R035 - Cambiar el grupo de una asignatura
La API SHALL cambiar en una sola operación el grupo de una asignatura que ya está en el horario, con las mismas reglas de agregar un grupo y conservando el color. SHALL informar, para cada grupo de una asignatura en el semestre, si está elegido, si se puede elegir o por qué no, sin modificar el horario. Fuentes: HOR-02 y HOR-03.

#### Scenario: Cambio aceptado
- **WHEN** un estudiante cambia una asignatura a otro grupo que no se cruza
- **THEN** la respuesta es 200 con el grupo nuevo, el mismo color y los mismos créditos

#### Scenario: Cambio rechazado
- **WHEN** el grupo nuevo se cruza con otra asignatura o con un bloque personal
- **THEN** la respuesta es 409 con código SCHEDULE_CONFLICT y el horario conserva el grupo anterior

#### Scenario: El grupo actual no cuenta como cruce
- **WHEN** el grupo nuevo coincide en horas solo con el grupo que reemplaza
- **THEN** el cambio se acepta

#### Scenario: Asignatura que no está
- **WHEN** se pide cambiar el grupo de una asignatura que no está en el horario
- **THEN** la respuesta es 404 y el horario no cambia

#### Scenario: Estado de los grupos
- **WHEN** se consultan los grupos de una asignatura para un horario
- **THEN** cada uno indica si está elegido, si se puede elegir o el motivo por el que no, y el horario no cambia

#### Scenario: Estado de los grupos sin sesión
- **WHEN** un visitante envía los grupos y bloques de su horario y una asignatura
- **THEN** recibe el mismo estado de cada grupo y no se guarda nada en la base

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
