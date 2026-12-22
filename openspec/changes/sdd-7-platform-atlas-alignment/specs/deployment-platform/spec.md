# Spec Delta

## Purpose

Let Nexo run on Vercel with a managed PostgreSQL database, with validated configuration, a versioned API, controlled migrations and a reproducible local environment.

## ADDED Requirements

### Requirement: R074 - Versioned API prefix
The application SHALL serve every API route under /api/v1 and SHALL keep GET /ping at the root as the health check. The web interface SHALL keep being served under /app/ and SHALL call the versioned routes.

#### Scenario: Versioned route
- **WHEN** a caller requests GET /api/v1/catalog/semesters
- **THEN** the catalog responds as it did before under its former path

#### Scenario: Former route
- **WHEN** a caller requests GET /catalog/semesters
- **THEN** the response is 404

#### Scenario: Health check
- **WHEN** a caller requests GET /ping
- **THEN** the response is 200 with body pong

#### Scenario: Web interface
- **WHEN** a student signs in and plans a schedule in /app/
- **THEN** every request of the interface reaches a route under /api/v1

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
The repository SHALL include a docker-compose file that starts a PostgreSQL 16 server for development, with data kept between restarts.

#### Scenario: Start the database
- **WHEN** a developer starts the compose file and runs the migration command with its connection string
- **THEN** the application works against that server

### Requirement: R080 - Deployment as a Vercel function
The application SHALL start as a single Vercel function on Node 24 without changing its local start commands.

#### Scenario: Preview health check
- **WHEN** a Preview deployment with its environment variables configured receives GET /ping
- **THEN** the response is 200 with body pong
