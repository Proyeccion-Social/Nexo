# Proposal

## Why

Nexo debe desplegarse como Atlas, en Vercel con PostgreSQL en Neon, para que el mismo equipo lo opere bajo proysocial.org. Hoy lee variables sin validarlas, expone la API en la raíz, aplica las migraciones a mano y no tiene un entorno local reproducible.

## What Changes

- **BREAKING:** todas las rutas de la API pasan a /api/v1; /ping queda en la raíz.
- **BREAKING:** el arranque exige la configuración completa; en producción ya no arranca sin base de datos.
- Validación de configuración con perfiles local, test y production.
- Conexión a Neon con TLS y un pool de máximo 5 conexiones.
- Migraciones con tabla de control, aplicables desde GitHub Actions.
- PostgreSQL 16 con docker-compose para desarrollo.
- Preparación para Vercel sobre Node 24.
- documentacion/ y CLAUDE.md quedan versionados y se corrige la prueba intermitente del PORT.

## Capabilities

### New Capabilities

- `deployment-platform`: configuración validada, API versionada, conexión a PostgreSQL gestionado, migraciones controladas, entorno local y despliegue.

### Modified Capabilities

- `offer-administration`: las rutas de administración pasan a /api/v1/admin.

## Impact

- src/ (arranque, configuración, base de datos), public/app/api.js, pruebas HTTP, scripts de migración, .github/workflows, docker-compose.yml, package.json y README.
- Fuera de alcance: separar la interfaz, correo y SQS, extractor como función, dominio de producción, despliegue en Vercel (R080), R062 y R063.
