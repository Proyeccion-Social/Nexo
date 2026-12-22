# Proposal

## Why

Nexo migró de Java + React a NestJS + PostgreSQL, pero hoy solo ofrece registro y login. El valor central de NEXO-UD es el planeador de horarios y debe existir en la nueva arquitectura, con sus reglas académicas validadas en el servidor y una interfaz navegable servida por la misma aplicación para simplificar el despliegue.

## What Changes

- Catálogo académico público: semestres, sedes, planes con versión, asignaturas con SNIES, créditos y tipo de electiva, y oferta de grupos con sesiones por sede.
- Horarios persistentes por estudiante con reglas de máximo cinco horarios, 21 créditos, sin cruces, asignatura única, bloques manuales movibles, colores, notas e histórico por semestre.
- Validación pública de horarios para visitantes sin sesión.
- Progreso académico por plan elegido.
- Interfaz web navegable en /app/ con exportación e impresión del horario.
- Migración PostgreSQL del modelo académico y seed de demostración.

## Capabilities

### New Capabilities

- `academic-catalog`: consulta pública del catálogo académico y la oferta del semestre.
- `schedule-planner`: construcción, validación y conservación de horarios con sus reglas académicas.
- `academic-progress`: plan de estudios del estudiante y progreso de créditos.
- `planner-web`: interfaz web navegable del planeador servida por la aplicación.

### Modified Capabilities

Ninguna; las capacidades de runtime, health y autenticación conservan sus requisitos.

## Impact

- Nuevos módulos NestJS, migración `0002`, seed de demostración y archivos estáticos en `public/`.
- Nuevas rutas HTTP públicas (`/catalog/*`, `/planner/validate`, `/app/`) y protegidas (`/schedules*`, `/me/*`).
- Fuera de alcance: importación de la oferta oficial, administración del catálogo, RF-26, RF-33, RF-35, RF-46 y RF-47.
