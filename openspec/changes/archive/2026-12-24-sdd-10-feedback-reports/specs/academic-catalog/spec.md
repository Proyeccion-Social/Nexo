# Spec Delta

## ADDED Requirements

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
