# Spec Delta

## MODIFIED Requirements

### Requirement: R073 - Catalog without invented data
The application SHALL NOT ship invented semesters, subjects, groups or sessions. Its reference data SHALL contain only campuses and study plans, and the course offer SHALL come only from loads. Invented data SHALL exist only for the automated tests and the local demo (R143), and MUST NOT be loadable into any other database.

#### Scenario: Fresh installation
- **WHEN** an operator applies the migrations and loads the reference data on an empty database
- **THEN** campuses and study plans exist, and there are no semesters, subjects or groups until an offer is loaded

#### Scenario: Demo local
- **WHEN** se usa la demo
- **THEN** sus materias, grupos y docentes ficticios existen solo en su base temporal, y los docentes se reconocen como de demostración
