# Spec Delta

## ADDED Requirements

### Requirement: R140 - Semestre de ingreso
El semestre de ingreso SHALL salir del código estudiantil y escribirse como los de la oferta: el año y `1` o `3`. SHALL valer para todas las cuentas, también las creadas antes de este cambio. (ESTUD-02)

#### Scenario: Cuenta nueva del segundo semestre
- **WHEN** alguien se registra con un código que empieza por `20243`
- **THEN** «Mi cuenta» y la API muestran `2024-3`

#### Scenario: Cuenta nueva del primer semestre
- **WHEN** el código empieza por `20241`
- **THEN** se muestra `2024-1`

#### Scenario: Cuentas existentes
- **WHEN** se aplica la migración en una base con cuentas en `2024-2`
- **THEN** pasan a `2024-3`, las de `2024-1` no cambian y ningún otro dato de las cuentas se modifica

#### Scenario: Registro durante la publicación
- **WHEN** la migración ya se aplicó y la versión anterior de la API todavía registra una cuenta
- **THEN** con la versión nueva esa cuenta también muestra `2024-3`
