# Spec Delta

## MODIFIED Requirements

### Requirement: R074 - Versioned API prefix
La aplicación del servidor SHALL servir todas las rutas de la API bajo /api/v1 y SHALL mantener GET /ping en la raíz como comprobación de salud. SHALL NOT servir la interfaz web, que es una aplicación aparte. La interfaz SHALL llamar a las rutas versionadas desde su mismo origen, también en desarrollo local.

#### Scenario: Versioned route
- **WHEN** se solicita GET /api/v1/catalog/semesters
- **THEN** el catálogo responde como lo hacía en su ruta anterior

#### Scenario: Former route
- **WHEN** se solicita GET /catalog/semesters
- **THEN** la respuesta es 404

#### Scenario: Health check
- **WHEN** se solicita GET /ping
- **THEN** la respuesta es 200 con el cuerpo pong

#### Scenario: Web interface
- **WHEN** un estudiante ingresa y arma un horario en la interfaz, en local
- **THEN** todas sus solicitudes a la API van a /api/v1 en el mismo origen de la interfaz

#### Scenario: Antigua dirección de la interfaz
- **WHEN** se solicita GET /app/ al servidor de la API
- **THEN** la respuesta es 404

### Requirement: R079 - Local development database
The repository SHALL include a docker-compose file that starts a PostgreSQL 16 server for development, with data kept between restarts. The same file SHALL be able to start the complete application, with its API and web interface, without other tools installed and without secrets stored in the repository.

#### Scenario: Start the database
- **WHEN** a developer starts only the database service and runs the migration command with its connection string
- **THEN** the application works against that server

#### Scenario: Iniciar la aplicación completa
- **WHEN** alguien que solo tiene Docker inicia todos los servicios con una base vacía
- **THEN** las migraciones y los datos de referencia quedan aplicados, y la interfaz abre y consulta la API

#### Scenario: Volver a iniciar
- **WHEN** se detienen los servicios y se inician de nuevo
- **THEN** las cuentas y los horarios guardados siguen ahí
