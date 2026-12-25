# Spec Delta

## ADDED Requirements

### Requirement: R088 - Dependencias sin avisos conocidos
El proyecto SHALL usar versiones para las que `pnpm audit` no informe avisos, sin cambiar la versión mayor de una dependencia directa sin autorización. (RNF-7)

#### Scenario: Auditar
- **WHEN** se ejecuta `pnpm audit` tras instalar con el lockfile
- **THEN** no informa vulnerabilidades y todas las pruebas pasan
