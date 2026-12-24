# Spec Delta

## ADDED Requirements

### Requirement: R134 - Prerrequisitos informativos
La consulta de las materias de un plan SHALL incluir los prerrequisitos registrados de cada una, con código y nombre. MUST NOT impedir que se agregue una materia por ellos. (RF-2.5, HOR-02)

#### Scenario: Consultar
- **WHEN** se piden las materias de un plan con prerrequisitos cargados
- **THEN** cada materia trae los suyos, y una lista vacía si no hay datos

#### Scenario: No bloquean
- **WHEN** un estudiante agrega un grupo de una materia sin haber aprobado su prerrequisito
- **THEN** el grupo se agrega
