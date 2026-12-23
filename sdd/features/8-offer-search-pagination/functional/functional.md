# Especificación funcional — 8-offer-search-pagination

## Objetivo

Que la búsqueda de la oferta (HOR-02, RF-2.1) permita recorrer todos los resultados, diga cuántos hay y combine filtros que se cumplan de verdad en un mismo grupo. Esta feature entrega la API y sus pruebas; la interfaz de filtros llega en la feature 12.

## Fuentes

- **Fuente funcional:** `documentacion/Modelo_Funcional_NexoUD.pdf`. Se citan sus códigos: RF-2.1 (búsqueda), RF-2.2 (horario sin cruces), RF-2.4 (tipo de electiva), RF-2.5 (prerrequisitos), RF-2.6 (asignaturas de otros proyectos), RNF-1 (rendimiento) y HOR-02.
- **Requerimientos de la versión:** R029–R034 y R061 de `documentacion/nexo-1.0.md`. Su columna Origen cita el Modelo Funcional desde la versión del 22-dic-2026, incluida en esta feature. Los códigos sin punto (RF-01 a RF-62) que quedan en otras secciones son del documento anterior y no se citan.
- **Base:** `develop` en `d0332e2`, con las features 7 y 11 fusionadas.

## Contexto observado

### La búsqueda actual

- `GET /api/v1/catalog/subjects` acepta texto, sede, plan, semestre y `limit` (máximo 50), y devuelve una lista. No hay cursor ni total: con más de 50 resultados, el resto no se puede alcanzar.
- La interfaz (`web/`, feature 11) consume esa lista directamente (`web/src/api/client.ts`).

### Los datos de la oferta 2026-1

Medido el 21-dic-2026 en la base local `nexo_oferta`, cargada con los 8 PDF: 2325 materias, 6043 grupos y 11944 sesiones.

| Dato | Estado | Consecuencia |
| --- | --- | --- |
| Proyecto curricular y facultad | **Disponible.** El código de los 6043 grupos empieza por el código del proyecto que lo ofrece, y ese proyecto siempre es uno de los de la materia. | Se puede mostrar el proyecto y filtrar por facultad, grupo a grupo. |
| Tipo (obligatoria o electiva) | **Falta.** Las 2625 relaciones materia–plan tienen `NINGUNA`, que es el valor por defecto de la carga: los PDF no traen el tipo. | Hoy no se distingue «obligatoria» de «sin dato». |
| Semestre del plan | **Falta.** 0 de 2625 relaciones lo tienen. | El orden por semestre no tiene efecto con la oferta real. |
| Código SNIES | **Falta.** 0 de 2325 materias lo tienen. | Se devuelve vacío. |
| Prerrequisitos | **Faltan**, y no hay dónde guardarlos. | No se pueden mostrar. |
| Sede de la sesión | **Parcial.** 1905 sesiones (16 %) no tienen sede: 1375 por asignar, 58 virtuales y 472 en lugares que la carga no reconoce (Casa Autónoma, Estación de la Sabana, Sótanos y otros). | Una sesión sin sede no se puede señalar como «en otra sede». |
| Macarena B | **Mal cargada.** 374 sesiones de «MACARENA - B» quedaron en «Sede Macarena A». | El filtro por Macarena B no devuelve nada y el de Macarena A mezcla las dos. |
| Número de grupo | **Parcial.** 1303 grupos (22 %) no traen número en el PDF y tienen un código generado. | Solo se encuentran por su código completo. |

Otros datos que condicionan las reglas:

- 168 nombres se repiten entre 470 materias («TRABAJO DE GRADO I» aparece 19 veces). En 12 casos las homónimas son del mismo proyecto y solo las distingue el código.
- 698 grupos tienen alguna sesión después de las 18:00, pero solo 411 están completos en esa franja.
- 659 sesiones cruzan el límite entre dos franjas (por ejemplo, de 11 a 13).

## Alcance

| ID | Resultado esperado | Fuente |
| --- | --- | --- |
| R029 | La búsqueda se recorre por páginas con un cursor y devuelve el total de materias y de grupos de toda la búsqueda. | HOR-02, RF-2.1 |
| R030 | Filtros combinables, aplicados en el servidor: sede, plan, días, franja, docente, **grupo**, **facultad**, tipo y compatibilidad con un horario. Los de grupo se cumplen todos en un mismo grupo. | HOR-02, RF-2.1, RF-2.2, RF-2.4 |
| R031 (parte de API) | Una búsqueda queda descrita por completo en su URL. | HOR-02 |
| R033 (parte de API) | Con un plan, las materias salen ordenadas por semestre y luego las electivas; sin plan, por nombre. Cada grupo dice qué proyecto lo ofrece. | HOR-02, RF-2.4, RF-2.6 |
| R034 | Al filtrar por sede, cada sesión en otra sede queda señalada. | HOR-02 |
| R061 | La búsqueda responde en 300 ms o menos (p95) con la oferta completa. | RNF-1 |
| R014 (modificado) | El tipo de una materia sin dato se informa como «sin registrar», no como obligatoria. | RF-2.4 |

R032 (selector de plan) no necesita cambios de API: el listado de planes ya devuelve nombre, código, facultad y versión. Queda completo para la feature 12, igual que los chips de R031 y la agrupación visual de R033.

## Reglas de los filtros

1. **Un mismo grupo.** Un grupo aparece solo si cumple a la vez todos los filtros de grupo: sede, días, franja, docente, grupo, facultad y compatibilidad. Una materia aparece si le queda al menos un grupo, y solo muestra los que cumplen.
2. **Sede:** al menos una sesión del grupo es en esa sede (R013, sin cambios). Las demás se señalan (R034).
3. **Días:** todas las sesiones del grupo caen en los días elegidos.
4. **Franja:** mañana 6–12, tarde 12–18 y noche 18–22. Todas las sesiones caben en las franjas elegidas. Con mañana y tarde, una sesión de 11 a 13 cabe.
   - Un grupo **sin sesiones** no cumple los filtros de días ni de franja.
5. **Docente:** las palabras buscadas aparecen en el nombre, en cualquier orden, sin distinguir tildes ni mayúsculas.
6. **Grupo:** el código completo (`020-81`) o solo su número (`81`).
7. **Facultad:** la del proyecto que ofrece el grupo, no la de la sede.
8. **Plan:** la materia pertenece al plan (R013, sin cambios). Se muestran también sus grupos de otros proyectos, como pide RF-2.6.
9. **Tipo:** obligatoria, electiva intrínseca o electiva extrínseca, siempre respecto de un plan. Sin plan, la búsqueda se rechaza, porque una misma materia puede ser obligatoria en un plan y electiva en otro. Una materia sin tipo registrado no cumple ninguno de los tres.
10. **Compatibilidad:** ninguna sesión del grupo se cruza con el horario indicado, contando sus grupos y sus bloques personales, con la misma regla de cruces del planeador.
    - **Invitado:** envía los grupos y bloques de su horario.
    - **Horario guardado:** envía el identificador de un horario propio y su sesión.
    - Si la materia ya está en el horario, su grupo actual no cuenta como cruce, para poder cambiar de grupo.
    - Solo mira cruces de hora. No aplica el tope de 21 créditos.

## Privacidad

- Un horario guardado solo lo puede usar su dueño. Uno ajeno responde igual que uno inexistente (404), para no revelar que existe.
- La respuesta no incluye el contenido del horario ni con qué choca cada grupo descartado.
- Una URL compartida con el identificador de un horario no le sirve a otra persona.

## Decisiones confirmadas

Confirmadas por el usuario el 22-dic-2026, con las precisiones que se incorporan en esta revisión.

1. **Tipo sin inventar.** Lo que hoy figura como `NINGUNA` por defecto pasa a «sin registrar». El filtro por tipo queda construido y probado con datos de prueba, pero con la oferta real devolverá 0 resultados hasta que se carguen los planes de estudio (R041, feature 14).
2. **Días y franja exigen todas las sesiones.** Así «noche» muestra grupos que de verdad se pueden tomar de noche (411) y no los que tienen una sola clase nocturna (698).
3. **Cambia la forma de la respuesta.** De una lista pasa a un objeto con los resultados, los totales y el cursor siguiente. Para que la interfaz actual no se rompa, se adapta **una sola función**, `searchSubjects` de `web/src/api/client.ts`, sin cambios visuales. Es la única excepción a «solo API y pruebas».
4. **Macarena B.** Se corrige el reconocimiento de la sede en la carga, porque sin eso el filtro por sede y R034 dan resultados falsos. Requiere volver a importar la oferta en cada base. La nueva importación corrige los grupos existentes sin cambiar sus identificadores ni sacarlos de los horarios guardados, y eso se prueba.
5. **Prerrequisitos fuera.** HOR-02 y RF-2.5 los piden, pero no hay datos ni dónde guardarlos. Van con la carga de planes (feature 14).
6. **Dónde se mide R061.** El requisito se da por cumplido con la medición por HTTP en PostgreSQL local con la oferta completa. En Neon se autorizó una medición de solo lectura, que se informa aparte porque incluye la red y no bloquea R061. También se autorizó volver a importar allí la oferta, solo cuando la feature esté verificada.

## Diferencias entre el Modelo Funcional y nexo-1.0

| Tema | Modelo Funcional | nexo-1.0 | Qué se hace |
| --- | --- | --- | --- |
| Filtros por grupo y facultad | RF-2.1 y HOR-02 los piden | R030 los incluye desde la versión del 22-dic-2026 | Coinciden: entran |
| Prerrequisitos en la búsqueda | HOR-02 los muestra por asignatura | R029–R034 no los mencionan | Manda el Modelo, pero faltan los datos: quedan pendientes (decisión 5) |
| Código SNIES | RF-2.1 y HOR-02 lo piden | No hay requisito para cargarlo | La API lo devuelve vacío hasta que exista el dato |
| Rendimiento | RNF-1: 2 s en promedio con 10.000 usuarios a la vez | R061: 300 ms p95 | No se contradicen. Aquí se comprueba R061; la prueba con 10.000 usuarios queda fuera |

## Suposiciones registradas

- La búsqueda sigue siendo pública y usa el semestre activo si no se indica otro.
- El tamaño de página es de 1 a 50 materias, 30 por defecto. Los grupos de cada materia van completos: el máximo real es 70.
- Si la oferta se vuelve a cargar mientras alguien la recorre, los totales pueden cambiar entre páginas.
- Un horario de otro semestre no sirve para comparar: la búsqueda se rechaza.
- **Medición de referencia, antes de cambiar nada:** p95 de 11 ms por HTTP en 300 solicitudes seguidas de 6 búsquedas, con PostgreSQL 18 local (`nexo_oferta`) en este equipo. No incluye los filtros ni los totales nuevos.

## Exclusiones

- Interfaz de filtros, chips, selector de plan y agrupación visual (feature 12).
- Marcar cada grupo con su choque (R036): lo entregó la feature 11 y no cambia.
- Carga de tipo, semestre, SNIES y prerrequisitos (feature 14).
- Reconocer las otras 472 sesiones en lugares sin sede: no están en la lista de sedes de referencia.
- Prueba de carga con usuarios concurrentes (RNF-1).

## Propuesta OpenSpec

El siguiente bloque es la fuente de la proyección proposal.md:

```markdown
# Proposal

## Why

La búsqueda de la oferta corta los resultados en 50 materias sin decir cuántas hay, y solo filtra por texto, sede y plan. Un estudiante no puede recorrer su plan completo ni encontrar grupos que le sirvan por horario, docente, grupo o facultad, como piden HOR-02 y RF-2.1.

## What Changes

- **BREAKING:** la búsqueda devuelve un objeto con resultados, totales y cursor, en lugar de una lista.
- Paginación con cursor y total de materias y grupos.
- Filtros combinables por sede, plan, días, franja, docente, grupo, facultad, tipo y compatibilidad con un horario, cumplidos en un mismo grupo.
- Compatibilidad para invitados y para horarios guardados propios.
- Proyecto curricular de cada grupo y sesiones en otra sede señaladas.
- El tipo sin dato se informa como sin registrar.
- La carga distingue Macarena A de Macarena B.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `academic-catalog`: paginación, filtros combinables, orden, proyecto por grupo, señal de sede y tiempo de respuesta de la búsqueda; tipo de electiva sin registrar.

## Impact

- src/catalog, reglas de cruce de src/planner, reconocimiento de sedes de src/offer, una migración SQL, una función de web/src/api/client.ts y pruebas.
- Hay que volver a importar la oferta para corregir Macarena B.
- Fuera de alcance: interfaz de filtros, carga de planes, prerrequisitos y prueba de carga.
```

## Contratos por capacidad

### academic-catalog

```markdown
# Spec Delta

## ADDED Requirements

### Requirement: R029 - Paginated offer search
The subject search SHALL return at most the requested number of subjects, between 1 and 50 and 30 by default, together with the total number of subjects and groups that match the whole search and a cursor for the next page, which SHALL be null on the last page. Following the cursor SHALL visit every matching subject exactly once while the offer does not change. (HOR-02, RF-2.1)

#### Scenario: Walk a whole study plan
- **WHEN** a caller searches with study plan 020 and no keywords and follows the cursor until it is null
- **THEN** every offered subject of the plan is returned exactly once and their number equals the reported total

#### Scenario: Totals cover the whole search
- **WHEN** a search matches more subjects than one page holds
- **THEN** every page reports the same totals of matching subjects and matching groups

#### Scenario: No results
- **WHEN** no group matches the search
- **THEN** the response is 200 with no subjects, both totals are 0 and the cursor is null

#### Scenario: Invalid cursor
- **WHEN** a caller sends a malformed cursor or a cursor obtained with different filters
- **THEN** the response is 400

### Requirement: R030 - Combined offer filters
The subject search SHALL accept, in any combination, filters by campus, study plan, days, time bands, teacher, group, faculty, subject type and compatibility with a schedule. The server SHALL apply them, and every returned group SHALL satisfy all the group filters by itself. Subjects without such a group SHALL be omitted. (HOR-02, RF-2.1, RF-2.2, RF-2.4)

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

#### Scenario: Subject type
- **WHEN** a caller filters by mandatory, intrinsic elective or extrinsic elective together with a study plan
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

### Requirement: R031 - Search described by its URL
Every filter of the subject search SHALL be expressed in the query string, so that repeating the same URL repeats the same search. A URL carrying a saved schedule SHALL only work for its owner. (HOR-02)

#### Scenario: Repeat a search
- **WHEN** a caller requests the same search URL twice while the offer does not change
- **THEN** both responses are equal

### Requirement: R033 - Search order and curricular project
With a study plan, the search SHALL order subjects by their semester in the plan, then electives, then subjects without a registered semester, and by name within each. Without a study plan it SHALL order them by name. Every group SHALL include the code, name and faculty of the curricular project that offers it. (HOR-02, RF-2.4, RF-2.6)

#### Scenario: Tell apart subjects with the same name
- **WHEN** a search returns several subjects with the same name
- **THEN** each one shows its internal code and its groups show the curricular project that offers them

#### Scenario: Order within a plan
- **WHEN** a caller searches with a study plan whose subjects have registered semesters and types
- **THEN** subjects are ordered by semester and the electives come after them

#### Scenario: Plan without registered semesters
- **WHEN** the subjects of the plan have no registered semester
- **THEN** they are ordered by name and their semester is null

### Requirement: R034 - Sessions at another campus
When filtering by campus, every session of a returned group SHALL state whether it is at the requested campus, at another campus or without a known campus. (HOR-02)

#### Scenario: Group with sessions at two campuses
- **WHEN** a caller filters by a campus and a returned group has a session at a different campus
- **THEN** that session is marked as being at another campus

#### Scenario: Session without a known campus
- **WHEN** a returned group has a session whose campus is unknown, unassigned or virtual
- **THEN** that session is marked as without a known campus and not as being at another campus

#### Scenario: Macarena A and Macarena B
- **WHEN** the offer is loaded with sessions at MACARENA - A and MACARENA - B
- **THEN** each session belongs to its own campus and the campus filter tells them apart

#### Scenario: Reload an offer stored with the wrong campus
- **WHEN** an offer whose MACARENA - B sessions were stored as Macarena A is imported again
- **THEN** those sessions change to Macarena B, every existing group keeps its identifier and the saved schedules keep their groups

### Requirement: R061 - Search response time
The subject search SHALL respond within 300 ms at the 95th percentile with the complete offer of a semester loaded, including every filter, the totals and pages reached through the cursor. The measurement SHALL state the database where it was taken. (RNF-1)

#### Scenario: Measure with the 2026-1 offer
- **WHEN** a set of searches covering every filter, their combinations and advanced pages is measured over HTTP with the complete 2026-1 offer
- **THEN** the 95th percentile is at most 300 ms and the report names the database, the number of requests and the slowest search

## MODIFIED Requirements

### Requirement: R014 - Subject identification and elective type
Every returned subject SHALL include its internal code, SNIES code, credits and, when a study plan is given, its elective type INTRINSECA, EXTRINSECA or NINGUNA for that plan. A type that was never registered SHALL be null and SHALL NOT be reported as NINGUNA.

#### Scenario: Subject fields with a plan
- **WHEN** a caller searches with a study plan identifier
- **THEN** each subject includes internal code, SNIES code, credits and its elective type in that plan

#### Scenario: Type not registered
- **WHEN** a subject was loaded from the schedule files, which do not state its type
- **THEN** its elective type is null
```

## Revisión requerida

**Revisión 2, aprobada** con `sdd_kit.approve_functional 8-offer-search-pagination` el 22-dic-2026. Incorpora las precisiones del usuario: grupos sin sesiones, nueva importación sin perder grupos y permisos sobre Neon.

**Revisión 4 (pendiente de aprobación):** actualiza las referencias al código tras la feature 11. Los requisitos, escenarios y reglas de filtros no cambian.

**Revisión 3:** solo corrige las frases sobre los códigos y sobre R030, según la versión nueva de `documentacion/nexo-1.0.md`. La aprobación cubre este texto.
