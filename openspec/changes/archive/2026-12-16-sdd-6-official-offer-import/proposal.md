# Proposal

## Why

Nexo planea hoy sobre un catálogo inventado. La oferta real del semestre se publica en PDF, sin créditos, y el sistema anterior (NEXO-UD) ya tenía un extractor para ella. Hace falta que un administrador cargue esa oferta, elija el semestre activo y registre los créditos, sin dejar la oferta a medias si algo falla.

## What Changes

- Administración restringida al rol ADMINISTRADOR: pestaña Administrar y rutas /admin.
- Carga de los PDF de horarios del semestre en segundo plano, atómica y repetible, con retiro opcional de grupos que no estén en ningún horario.
- Gestión del semestre activo y registro de créditos por asignatura, uno por uno o en bloque.
- Carga equivalente por consola para operadores.
- Las asignaturas sin créditos registrados no cuentan para el tope de 21 y la interfaz lo advierte.
- **BREAKING:** `pnpm run db:seed` ya no carga asignaturas, grupos ni semestres de demostración; solo sedes y planes. El catálogo inventado queda solo para las pruebas.
- Identidad visual provisional de la interfaz, sin cambio de requisitos (decisión técnica).

## Capabilities

### New Capabilities

- `offer-administration`: carga de la oferta oficial del semestre, semestre activo y créditos por asignatura, reservada a administradores.

### Modified Capabilities

- `academic-catalog`: la oferta proviene solo de cargas; la aplicación no incluye datos inventados.
- `schedule-planner`: tratamiento de asignaturas sin créditos registrados.

## Impact

- Nuevo módulo de oferta y rutas `/admin/*`, pestaña Administrar, script `db:import-offer` y extractor Python (`pdfplumber`).
- `db:seed` cambia de contenido; los datos de demostración pasan a los fixtures de las pruebas.
- Fuera de alcance: carga de planes por CSV (ADMIN-04 completo), despliegue en Vercel, ADMIN-02, ADMIN-03 y ADMIN-06.
