# Spec Delta

## ADDED Requirements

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
