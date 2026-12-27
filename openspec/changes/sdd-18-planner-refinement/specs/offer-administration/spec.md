# Spec Delta

## ADDED Requirements

### Requirement: R189 - Créditos por asignatura solo cuando faltan
La interfaz de administración SHALL mostrar «Créditos por asignatura» solo si alguna materia no tiene créditos registrados, y SHALL explicar que son materias nuevas que no están en los planes de estudio. SHALL retirarla al registrar los de la última. Fuentes: ADMIN-01, ADMIN-05, HOR-03 y RNF-4.

#### Scenario: Ninguna falta
- **WHEN** un administrador abre la administración y todas las materias tienen créditos
- **THEN** no ve la sección

#### Scenario: Faltan algunas
- **WHEN** una carga de horarios trae dos materias que no están en ningún plan
- **THEN** ve la sección con las dos, con su código, y por qué aparecen

#### Scenario: Registrar la última
- **WHEN** registra los créditos de la única que faltaba
- **THEN** se le confirma, la sección desaparece y el foco queda en un lugar visible

#### Scenario: Buscar sin resultados
- **WHEN** busca en la sección un nombre que no está entre las que faltan
- **THEN** la sección sigue ahí y dice que ninguna coincide

#### Scenario: No se pudo consultar
- **WHEN** falla la consulta de las materias sin créditos
- **THEN** se explica y se puede reintentar, en lugar de esconder la sección
