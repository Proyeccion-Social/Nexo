# Especificación funcional global

Índice generado de las capacidades funcionales consolidadas del proyecto. Los contratos normativos viven en las specs OpenSpec enlazadas; esta vista resume su alcance y origen.

## Capacidades

### application-runtime

Base local ejecutable de NestJS, con instalación reproducible, comandos documentados de desarrollo y compilación, y arranque de la aplicación compilada.

- Requisitos: R001 — inicio del servidor HTTP; R002 — preparación, compilación y arranque local reproducibles.
- Especificación: [application-runtime](../../../openspec/specs/application-runtime/spec.md).
- Feature de origen: [1-initial-scaffolding](../../features/1-initial-scaffolding/functional/functional.md).

### health-check

Comprobación pública de liveness mediante GET /ping, con respuesta HTTP 200 y cuerpo exacto pong en texto plano, sin servicios externos.

- Requisitos: R003 — respuesta pública; R004 — representación text/plain; R005 — liveness sin dependencias externas.
- Especificación: [health-check](../../../openspec/specs/health-check/spec.md).
- Feature de origen: [1-initial-scaffolding](../../features/1-initial-scaffolding/functional/functional.md).

### academic-catalog

Catálogo público de semestres, sedes, planes de estudio, asignaturas, grupos y sesiones, con búsqueda por palabras sin tildes y filtros por sede y plan.

- Requisitos: R011 — catálogo de referencia; R012 — búsqueda por palabras; R013 — filtros de oferta; R014 — códigos y tipo de electiva; R015 — sesiones de grupo.
- Especificación: [academic-catalog](../../../openspec/specs/academic-catalog/spec.md).
- Feature de origen: [5-academic-schedule-planner](../../features/5-academic-schedule-planner/functional/functional.md).

### schedule-planner

Horarios propios por semestre con límite de 5 en el semestre activo, sin cruces, con un máximo de 21 créditos y un grupo por asignatura. Incluye bloques personales movibles, colores, historial de solo lectura y validación pública para visitantes.

- Requisitos: R016 — límite de horarios; R017 — sin cruces; R018 — límite de créditos; R019 — un grupo por asignatura; R020 — solo bloques manuales movibles; R021 — colores; R022 — historial; R023 — propiedad; R024 — validación de visitantes; R025 — prerrequisitos verificados manualmente.
- Especificación: [schedule-planner](../../../openspec/specs/schedule-planner/spec.md).
- Feature de origen: [5-academic-schedule-planner](../../features/5-academic-schedule-planner/functional/functional.md).

### academic-progress

Plan de estudios del estudiante, asignaturas aprobadas y avance en créditos calculado frente al total del plan.

- Requisitos: R026 — progreso en créditos.
- Especificación: [academic-progress](../../../openspec/specs/academic-progress/spec.md).
- Feature de origen: [5-academic-schedule-planner](../../features/5-academic-schedule-planner/functional/functional.md).

### planner-web

Interfaz web navegable en /app/ para buscar, planear, mover bloques, consultar el historial y el progreso, y exportar a PNG, a PDF carta horizontal o a impresión.

- Requisitos: R027 — interfaz navegable; R028 — exportación e impresión.
- Especificación: [planner-web](../../../openspec/specs/planner-web/spec.md).
- Feature de origen: [5-academic-schedule-planner](../../features/5-academic-schedule-planner/functional/functional.md).
