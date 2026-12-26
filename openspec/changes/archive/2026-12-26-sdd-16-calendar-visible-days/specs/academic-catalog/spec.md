# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
