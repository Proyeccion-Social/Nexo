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
