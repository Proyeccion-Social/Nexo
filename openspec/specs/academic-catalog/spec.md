# academic-catalog Specification

## Purpose

Expose the academic catalog and the semester course offer publicly so students and visitors can find subjects, groups and class sessions before planning a schedule.

## Requirements

### Requirement: R011 - Public reference catalog
La aplicación SHALL listar, sin pedir una cuenta, los semestres con el único activo señalado, las sedes, y las carreras con su código, su nombre, su facultad y sus planes de estudio. El código de una carrera SHALL ser el que la universidad usa para abrir sus grupos, y su nombre, el que la universidad le da a ese código. De cada plan SHALL decir su número, si es vigente y, si está incompleto, hasta qué semestre llega. SHALL NOT haber dos carreras con el mismo código, ni dos planes con el mismo número en una carrera. Fuentes: HOR-02, ADMIN-04 y RF-4.2.

#### Scenario: List reference data without credentials
- **WHEN** alguien pide los semestres, las sedes y las carreras sin haber ingresado
- **THEN** la respuesta los trae, exactamente un semestre está activo, y cada plan dice su número y si es vigente

#### Scenario: Same plan code in two versions
- **WHEN** la carrera 020 tiene los planes 205, 325 y 335
- **THEN** salen los tres por separado, y la carrera sale una sola vez

#### Scenario: Código y nombre de una carrera
- **WHEN** se piden las carreras después de cargar la lista de planes
- **THEN** la 573 es Tecnología en Electrónica, la 678 es Ingeniería en Telemática, y la carrera de Química sale solo con el código 108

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
Cada materia que devuelve la búsqueda SHALL traer su código, su código SNIES, sus créditos y, si se pide un plan de estudios, su tipo en ese plan: INTRINSECA, EXTRINSECA, PROPEDEUTICA o NINGUNA. Un tipo que nunca se registró SHALL ser null y SHALL NOT informarse como NINGUNA. Fuentes: HOR-02, RF-2.4 y RF-4.2.

#### Scenario: Subject fields with a plan
- **WHEN** se busca con un plan de estudios
- **THEN** cada materia trae su código, su código SNIES, sus créditos y su tipo en ese plan

#### Scenario: Type not registered
- **WHEN** una materia se cargó de los horarios, que no dicen su tipo
- **THEN** su tipo es null

#### Scenario: Materia propedéutica
- **WHEN** se busca con el plan 239, y una materia es de su componente propedéutico
- **THEN** su tipo es PROPEDEUTICA

### Requirement: R015 - Group sessions
Every offered group SHALL include its code, teacher and sessions with day from Monday to Sunday, integer start and end hours, campus and room.

#### Scenario: Read group sessions
- **WHEN** a caller reads an offered subject
- **THEN** each group lists its sessions with day, start hour lower than end hour, campus and room

### Requirement: R073 - Catalog without invented data
The application SHALL NOT ship invented semesters, subjects, groups or sessions. Its reference data SHALL contain only campuses and study plans, and the course offer SHALL come only from loads. Invented data SHALL exist only for the automated tests and the local demo (R143), and MUST NOT be loadable into any other database.

#### Scenario: Fresh installation
- **WHEN** an operator applies the migrations and loads the reference data on an empty database
- **THEN** campuses and study plans exist, and there are no semesters, subjects or groups until an offer is loaded

#### Scenario: Demo local
- **WHEN** se usa la demo
- **THEN** sus materias, grupos y docentes ficticios existen solo en su base temporal, y los docentes se reconocen como de demostración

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

### Requirement: R054 - Grupos con reportes abiertos
La búsqueda de la oferta SHALL indicar en cada grupo si tiene al menos un reporte de horario abierto (`ERROR_HORARIO` o `CAMBIO_SALON`, en `PENDIENTE` o `EN_REVISION`). MUST NOT revelar cuántos hay, quién los envió ni qué dicen, y SHALL seguir cumpliendo el tiempo de R061. (HOR-02, HOR-15, RNF-9)

#### Scenario: Grupo reportado
- **WHEN** un grupo tiene un reporte de horario abierto y alguien busca su asignatura
- **THEN** ese grupo aparece marcado y los demás no

#### Scenario: Reporte cerrado
- **WHEN** todos los reportes de horario del grupo quedan `RESUELTO` o `DESCARTADO`
- **THEN** el grupo deja de estar marcado

#### Scenario: Reporte de otro tipo
- **WHEN** un grupo solo tiene una sugerencia abierta
- **THEN** no aparece marcado

### Requirement: R134 - Prerrequisitos informativos
La consulta de las materias de un plan SHALL incluir los prerrequisitos registrados de cada una, con código y nombre. MUST NOT impedir que se agregue una materia por ellos. (RF-2.5, HOR-02)

#### Scenario: Consultar
- **WHEN** se piden las materias de un plan con prerrequisitos cargados
- **THEN** cada materia trae los suyos, y una lista vacía si no hay datos

#### Scenario: No bloquean
- **WHEN** un estudiante agrega un grupo de una materia sin haber aprobado su prerrequisito
- **THEN** el grupo se agrega

### Requirement: R165 - Varias sedes y varios planes en la búsqueda
La búsqueda de materias SHALL recibir una o varias sedes y uno o varios planes de estudio, y como plan SHALL aceptar también una carrera completa. Una carrera completa SHALL traer las materias que los horarios le asignan y las de todos sus planes, y un plan SHALL traer solo las suyas. Con una carrera completa que tenga un único plan vigente SHALL ordenar las materias por su semestre en ese plan, con las que no están en él al final, y sin un único plan vigente SHALL ordenarlas por nombre. Con varias sedes SHALL traer los grupos que tengan al menos una clase en cualquiera de ellas. Con varios planes SHALL traer las materias que estén en cualquiera de ellos. SHALL combinar estos filtros con todos los demás, y SHALL NOT repetir una materia ni contarla más de una vez en los totales. Con varios planes SHALL ordenar las materias por nombre, y su tipo de electiva y su semestre SHALL ser los que tengan en esos planes si coinciden en todos los que la incluyen, o null si no coinciden. El filtro por tipo SHALL traer las materias que tengan ese tipo en al menos uno de los planes pedidos. Con una sola sede y un solo plan, la respuesta SHALL ser la misma que antes de este cambio. Fuentes: HOR-02 y RF-2.1.

#### Scenario: Varias sedes
- **WHEN** se busca con las sedes Macarena A y Vivero
- **THEN** cada grupo devuelto tiene al menos una clase en alguna de las dos, y no falta ninguno que la tenga

#### Scenario: Materia que está en dos planes
- **WHEN** se busca con dos planes que comparten una materia
- **THEN** la materia sale una sola vez, con todos sus grupos, y los totales la cuentan una vez

#### Scenario: Carrera completa
- **WHEN** se busca por la carrera 020, que tiene los planes 205, 325 y 335
- **THEN** salen las materias ofrecidas de los tres y las que los horarios le asignan a la carrera, sin repetir ninguna

#### Scenario: Un plan por su número
- **WHEN** se busca por el plan 335 de la carrera 020
- **THEN** salen solo las materias ofrecidas de ese plan, y ninguna que sea solo del 205

#### Scenario: Tipo distinto en cada plan
- **WHEN** una materia es obligatoria en uno de los planes pedidos y electiva en el otro
- **THEN** su tipo es null, y la materia aparece al filtrar por cualquiera de los dos tipos

#### Scenario: Recorrer todas las páginas
- **WHEN** se busca con varias sedes y varios planes y se sigue el cursor hasta el final
- **THEN** cada materia que cumple sale exactamente una vez y la cantidad coincide con el total

#### Scenario: Clases en otra sede
- **WHEN** se busca con dos sedes y un grupo tiene clases en las dos y en una tercera
- **THEN** solo la clase de la tercera se marca como en otra sede

#### Scenario: Una sola opción
- **WHEN** se repite una búsqueda anterior con una sola sede y un solo plan
- **THEN** los resultados, su orden y los totales son los mismos de antes

### Requirement: R166 - Sedes de cada plan de estudios
El catálogo SHALL decir, sin pedir una cuenta, en qué sedes tiene clases cada plan de estudios en un semestre, por defecto el activo. SHALL obtenerlas de las clases de los grupos que abre el proyecto curricular del plan, sin contar los que abren otros proyectos, y SHALL reflejar siempre la oferta cargada, sin que nadie las registre a mano. Todos los planes de una carrera SHALL tener las mismas sedes. Una clase sin sede conocida SHALL NOT aportar ninguna. Fuentes: HOR-02, RF-2.1 y RF-2.6.

#### Scenario: Carrera con clases en dos sedes
- **WHEN** los grupos que abre una carrera tienen clases en Calle 40 y una sola en Macarena A
- **THEN** sus sedes son esas dos

#### Scenario: Materia compartida con otra carrera
- **WHEN** otra carrera abre en Bosa Porvenir un grupo de una materia que las dos comparten
- **THEN** Bosa Porvenir es sede de la carrera que abrió el grupo y no de la otra

#### Scenario: Horarios nuevos
- **WHEN** se carga de nuevo la oferta y una carrera pasa todas sus clases de una sede a otra
- **THEN** sus sedes cambian sin ningún paso adicional

#### Scenario: Otro semestre
- **WHEN** se activa un semestre en el que la carrera tiene clases en otras sedes
- **THEN** sus sedes son las del semestre activo

#### Scenario: Varios planes de una carrera
- **WHEN** la carrera 020 tiene los planes 205, 325 y 335
- **THEN** los tres tienen las mismas sedes

#### Scenario: Plan sin sedes conocidas
- **WHEN** una carrera no tiene grupos en el semestre, o todas sus clases están por asignar o son virtuales
- **THEN** su lista de sedes está vacía y no se inventa ninguna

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
