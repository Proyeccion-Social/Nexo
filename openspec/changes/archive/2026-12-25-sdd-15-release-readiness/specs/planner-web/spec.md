# Spec Delta

## ADDED Requirements

### Requirement: R064 - Flujos críticos en el navegador
Las pruebas de navegador SHALL recorrer por la interfaz, en Chromium, Firefox y WebKit, los flujos críticos que ya existen: buscar, filtrar, agregar, cambiar de grupo, choque, guardar, reportar, atender un reporte, recuperar la contraseña y eliminar la cuenta. SHALL fallar si hay errores en la consola o bloqueos de la política de seguridad. (INI-02, INI-06, HOR-02, HOR-15, ESTUD-04, ESTUD-06, ADMIN-07)

#### Scenario: Recorrido completo con dos personas
- **WHEN** un estudiante crea su cuenta, la confirma, arma un horario y envía un reporte, y un administrador lo responde
- **THEN** el estudiante lee la respuesta en «Mis reportes» y, al eliminar su cuenta, ya no puede ingresar

#### Scenario: Choque
- **WHEN** se elige un grupo que se cruza con otro del horario
- **THEN** se ve con cuál choca y el horario no cambia

#### Scenario: Filtrar
- **WHEN** se filtra por sede y por plan, y luego se quitan los filtros
- **THEN** los resultados corresponden a cada filtro y después vuelven a ser todos

#### Scenario: Contraseña olvidada
- **WHEN** alguien usa el enlace para definir una contraseña nueva
- **THEN** ingresa con la nueva y la anterior deja de servir
