# Spec Delta

## ADDED Requirements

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
