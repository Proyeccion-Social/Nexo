# deployment-platform Specification

## Purpose

Let Nexo run with a managed PostgreSQL database, ready for a later deployment, with validated configuration, a versioned API, controlled migrations and a reproducible local environment.

## Requirements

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

### Requirement: R075 - Validated configuration
The application SHALL validate its configuration at startup for the local, test and production profiles, and SHALL refuse to start when a required variable is missing or invalid, naming the variable without printing its value. DATABASE_URL SHALL be required in production and optional in local and test. JWT_SECRET SHALL be required in local and production.

#### Scenario: Missing database in production
- **WHEN** the application starts in the production profile without DATABASE_URL
- **THEN** it exits with a non-zero code and the message names DATABASE_URL

#### Scenario: Missing secret
- **WHEN** the application starts in the production profile without JWT_SECRET
- **THEN** it exits with a non-zero code and the message names JWT_SECRET

#### Scenario: Invalid value is not leaked
- **WHEN** the application starts with a JWT_SECRET shorter than 32 bytes
- **THEN** it exits with a non-zero code and the message does not contain the value

#### Scenario: Local or test profile without database
- **WHEN** the application starts in the local or test profile without DATABASE_URL
- **THEN** it starts, /ping responds and routes that need the database respond 503

### Requirement: R076 - Managed PostgreSQL connection
The application SHALL connect using DATABASE_URL, SHALL use verified TLS when the connection requires it, SHALL open at most 5 connections per instance, and SHALL work through a transaction-mode connection pooler as well as against a local PostgreSQL server.

#### Scenario: Pool limit
- **WHEN** more than 5 requests need the database at the same time
- **THEN** the instance holds at most 5 connections and the other requests wait

#### Scenario: Rules under the pooler
- **WHEN** concurrent requests try to exceed the schedule or credit limits through the pooled connection
- **THEN** the transactional rules hold as they do on a direct connection

#### Scenario: Local server without TLS
- **WHEN** DATABASE_URL points to a local server that does not offer TLS
- **THEN** the application connects and works

### Requirement: R077 - Controlled SQL migrations
The application SHALL provide a command that applies pending numbered SQL migrations in order, records each applied migration in a control table, applies each one only once and leaves no partial change when one fails. It SHALL NOT assume migrations are applied to a database without that record unless an operator says so explicitly.

#### Scenario: Empty database
- **WHEN** the command runs against an empty database
- **THEN** every migration is applied in order and recorded

#### Scenario: Run again
- **WHEN** the command runs a second time
- **THEN** nothing is applied and it exits successfully

#### Scenario: Failing migration
- **WHEN** a migration fails
- **THEN** its changes are not kept, it is not recorded, later migrations do not run and the command exits with a non-zero code

#### Scenario: Database created by hand
- **WHEN** the database already has the tables of 0001 and 0002 but no control table
- **THEN** the command stops with instructions until the operator marks them as applied

#### Scenario: Concurrent runs
- **WHEN** two runs happen at the same time
- **THEN** each migration is applied only once

### Requirement: R078 - Migrations from GitHub Actions
The repository SHALL include a GitHub Actions workflow that applies pending migrations to the configured database using the same command, without running on pull requests and without printing the connection string.

#### Scenario: Secret configured
- **WHEN** the workflow runs on the integration branch or is launched manually with the database secret configured
- **THEN** it applies the pending migrations

#### Scenario: Secret not configured
- **WHEN** the workflow runs without the database secret
- **THEN** it reports that nothing was applied and does not fail other checks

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

### Requirement: R088 - Dependencias sin avisos conocidos
El proyecto SHALL usar versiones para las que `pnpm audit` no informe avisos, sin cambiar la versión mayor de una dependencia directa sin autorización. (RNF-7)

#### Scenario: Auditar
- **WHEN** se ejecuta `pnpm audit` tras instalar con el lockfile
- **THEN** no informa vulnerabilidades y todas las pruebas pasan

### Requirement: R141 - Cabeceras de seguridad
La interfaz compilada y la API SHALL enviar una política de seguridad de contenido sin `unsafe-inline`, sin `unsafe-eval` y sin otros orígenes. SHALL impedir que otra página las muestre dentro de un marco y que el navegador adivine el tipo de un archivo, y MUST NOT anunciar la tecnología del servidor. HSTS SHALL enviarse solo en producción. (R062, RNF-7)

#### Scenario: Uso normal
- **WHEN** se recorren todas las vistas, diálogos, menús y exportaciones en Chromium, Firefox y WebKit
- **THEN** la política no bloquea nada y no hay errores en la consola

#### Scenario: Código insertado
- **WHEN** una página recibe un script en línea o de otro origen
- **THEN** el navegador no lo ejecuta

#### Scenario: Una sola política
- **WHEN** cambia la política de producción
- **THEN** las pruebas de navegador corren con ese cambio, sin copiarlo a mano

#### Scenario: Local
- **WHEN** Nexo corre en un equipo local
- **THEN** ninguna respuesta lleva HSTS

#### Scenario: Producción
- **WHEN** la API corre con el perfil de producción o se revisa la configuración de la interfaz publicada
- **THEN** ambas llevan HSTS por un año o más, sin lista de precarga

### Requirement: R144 - Documentación de la API fuera de producción
La documentación interactiva de la API SHALL estar disponible en local y MUST NOT publicarse en producción. (RNF-7)

#### Scenario: Local
- **WHEN** se abre `/api` en local
- **THEN** la documentación se ve y se puede usar

#### Scenario: Producción
- **WHEN** se pide `/api` o su versión JSON con el perfil de producción
- **THEN** la respuesta es 404

### Requirement: R063 - Respaldo y restauración
El proyecto SHALL ofrecer un comando que guarde toda la base en un archivo y otro que la restaure en una base vacía y compruebe que quedó igual. Si la restauración falla, la base SHALL quedar vacía. MUST NOT escribir sobre una base con datos, mostrar la conexión ni incluir sesiones o enlaces de correo. (RNF-8)

#### Scenario: Ida y vuelta
- **WHEN** se respalda una base con cuentas, horarios, reportes y oferta, y se restaura en otra vacía
- **THEN** cada tabla incluida tiene las mismas filas y el mismo contenido, y el comando lo informa

#### Scenario: La aplicación funciona después
- **WHEN** Nexo arranca con la base restaurada
- **THEN** una persona ingresa con su contraseña de siempre, ve su horario y puede guardar datos nuevos

#### Scenario: Sesiones anteriores
- **WHEN** se restaura un respaldo hecho mientras alguien tenía la sesión abierta
- **THEN** esa sesión no sirve en la base restaurada

#### Scenario: Base con datos
- **WHEN** se intenta restaurar en una base que ya tiene tablas
- **THEN** el comando se niega y no cambia nada

#### Scenario: Archivo incompleto o alterado
- **WHEN** el archivo está dañado
- **THEN** el comando termina con error y la base queda vacía

#### Scenario: Datos personales
- **WHEN** se crea un respaldo dentro del repositorio
- **THEN** Git lo ignora

### Requirement: R142 - Guía de despliegue
El repositorio SHALL incluir una guía para quienes administran la infraestructura de Proyección Social, comprensible sin conocer el código, con las cuentas, permisos, variables y pasos en orden para publicar Nexo, cómo comprobar cada paso y cómo volver atrás. MUST NOT contener valores reales, y SHALL decir qué falta para poder desplegar. (RNF-7, RNF-8)

#### Scenario: Preparar la infraestructura
- **WHEN** un organizador sigue la guía
- **THEN** sabe qué crear en Vercel, Neon, AWS y el DNS, con qué permisos mínimos, quién guarda cada secreto y qué decisiones le corresponden

#### Scenario: Variables al día
- **WHEN** se agrega o se quita una variable que la API valida al arrancar
- **THEN** una prueba falla hasta que la guía la recoja

#### Scenario: Lo que falta
- **WHEN** alguien lee la guía antes de la feature del despliegue
- **THEN** encuentra que la carga de PDF en producción y el respaldo diario aún no están listos

### Requirement: R143 - Demo local
El proyecto SHALL dejar funcionando con un solo comando una demo con datos ficticios, una cuenta de estudiante y una de administrador, con horarios y reportes ya creados. SHALL usar una base propia, aunque haya otra configurada, SHALL atender solo al mismo equipo y MUST NOT enviar correos ni datos fuera de él.

#### Scenario: Primera vez
- **WHEN** alguien con Node y pnpm sigue la guía en un equipo sin PostgreSQL ni Docker
- **THEN** abre la interfaz, ingresa con las cuentas que indica la guía y encuentra oferta, un horario armado y reportes en varios estados

#### Scenario: Hay otra base configurada
- **WHEN** existe un `.env` o una variable `DATABASE_URL` que apunta a otra base
- **THEN** la demo no se conecta a ella

#### Scenario: Volver a empezar
- **WHEN** se cierra y se inicia otra vez
- **THEN** los datos vuelven al estado inicial

#### Scenario: Crear una cuenta en la demo
- **WHEN** alguien se registra
- **THEN** el enlace de confirmación aparece en la terminal y se puede usar

#### Scenario: No puede arrancar
- **WHEN** un puerto que necesita está ocupado
- **THEN** el comando lo explica y termina, sin cerrar programas ajenos

### Requirement: R145 - Seguimiento del proyecto
El repositorio SHALL tener un documento de seguimiento, enlazado desde el README, con el estado de cada feature, lo que falta para la 1.0 y una bitácora. Al archivar una feature SHALL actualizarse su estado y su bitácora, y las reglas de trabajo SHALL pedirlo. MUST coincidir con el repositorio y MUST NOT contener datos sensibles.

#### Scenario: Quien hereda el proyecto
- **WHEN** alguien abre el README
- **THEN** llega al seguimiento y ve qué está hecho, qué falta y de quién depende

#### Scenario: Archivar una feature
- **WHEN** se archiva una feature
- **THEN** su fila, lo que falta y la bitácora cambian en la misma rama
