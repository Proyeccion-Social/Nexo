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

Catálogo público de semestres, sedes, carreras con sus planes de estudio por número, asignaturas, grupos y sesiones, con búsqueda por palabras sin tildes, paginada con cursor y totales, y filtros combinables por una o varias sedes, uno o varios planes o carreras completas, días, franja, docente, grupo, facultad, tipo y compatibilidad con un horario. Cada carrera dice en qué sedes tiene clases. Cada grupo indica su proyecto curricular, las sesiones en otra sede y si tiene un reporte de horario abierto. La aplicación no trae datos inventados, salvo en las pruebas y en la demo local: los datos de referencia solo cargan sedes y planes, y la oferta sale de las cargas. Los prerrequisitos de un plan solo informan.

- Requisitos: R011 — catálogo de referencia; R012 — búsqueda por palabras; R013 — filtros de oferta; R014 — códigos y tipo de electiva; R015 — sesiones de grupo; R029 — búsqueda paginada; R030 — filtros combinados; R031 — búsqueda descrita por su URL; R033 — orden y proyecto curricular; R034 — sesiones en otra sede; R054 — grupos con reportes abiertos; R061 — tiempo de respuesta; R073 — catálogo sin datos inventados; R134 — prerrequisitos informativos; R165 — varias sedes y varios planes en la búsqueda; R166 — sedes de cada plan de estudios; R174 — grupos que se pueden elegir.
- Especificación: [academic-catalog](../../../openspec/specs/academic-catalog/spec.md).
- Features de origen: [5-academic-schedule-planner](../../features/5-academic-schedule-planner/functional/functional.md) (R011–R015), [6-official-offer-import](../../features/6-official-offer-import/functional/functional.md) (R073), [8-offer-search-pagination](../../features/8-offer-search-pagination/functional/functional.md) (R029–R031, R033, R034 y R061; R014 modificado), [10-feedback-reports](../../features/10-feedback-reports/functional/functional.md) (R054), [14-study-plan-and-offer-import](../../features/14-study-plan-and-offer-import/functional/functional.md) (R134), [15-release-readiness](../../features/15-release-readiness/functional/functional.md) (R073 modificado) y [16-calendar-visible-days](../../features/16-calendar-visible-days/functional/functional.md) (R165 y R166; R011 y R014 modificados) y [12-planner-experience](../../features/12-planner-experience/functional/functional.md) (R174; R030 modificado).

### schedule-planner

Horarios propios por semestre con límite de 5 en el semestre activo, sin cruces, con un máximo de 21 créditos y un grupo por asignatura. Permite cambiar el grupo de una asignatura en una sola operación e informa qué grupos se pueden elegir. Incluye bloques personales movibles, colores, historial de solo lectura y validación pública para visitantes. Las asignaturas sin créditos registrados (0) no cuentan para el tope y la interfaz lo advierte.

- Requisitos: R016 — límite de horarios; R017 — sin cruces; R018 — límite de créditos; R019 — un grupo por asignatura; R020 — solo bloques manuales movibles; R021 — colores; R022 — historial; R023 — propiedad; R024 — validación de visitantes; R025 — prerrequisitos verificados manualmente; R035 — cambiar el grupo de una asignatura; R072 — asignaturas sin créditos registrados; R170 — materias sin grupo; R171 — duplicar un horario; R172 — estado de los créditos; R173 — reportes abiertos en el horario.
- Especificación: [schedule-planner](../../../openspec/specs/schedule-planner/spec.md).
- Features de origen: [5-academic-schedule-planner](../../features/5-academic-schedule-planner/functional/functional.md) (R016–R025), [6-official-offer-import](../../features/6-official-offer-import/functional/functional.md) (R072) y [11-web-app-and-design-system](../../features/11-web-app-and-design-system/functional/functional.md) (R035) y [12-planner-experience](../../features/12-planner-experience/functional/functional.md) (R170–R173).

### academic-progress

Plan de estudios del estudiante, asignaturas aprobadas y avance en créditos calculado frente al total del plan.

- Requisitos: R026 — progreso en créditos.
- Especificación: [academic-progress](../../../openspec/specs/academic-progress/spec.md).
- Feature de origen: [5-academic-schedule-planner](../../features/5-academic-schedule-planner/functional/functional.md).

### planner-web

Aplicación web propia, separada del servidor de la API, para buscar, planear, elegir grupos con vista previa, mover bloques, consultar el historial y exportar a PNG, JPG, PDF carta horizontal o impresión. Abre en una página de inicio, se usa sin cuenta, funciona de 360 a 1920 píxeles y cumple WCAG 2.2 AA. En el computador, la semana se ve completa junto a la columna de materias. El calendario muestra del primer al último día ocupado, y el horario de invitado se guarda en la cuenta al entrar. Progreso queda oculto.

- Requisitos: R027 — interfaz navegable; R028 — exportación e impresión; R036 — elegir un grupo con vista previa; R042 — días y horas del calendario; R057 — accesibilidad; R059 — avisos legales y términos; R060 — carga de las páginas; R064 — flujos críticos en el navegador; R081 — adaptación a la pantalla; R082 — navegadores compatibles; R083 — página de inicio; R087 — la cuenta en la interfaz; R120 — mi cuenta; R121 — eliminar la cuenta desde la interfaz; R122 — formulario de reporte; R123 — mis reportes en la interfaz; R124 — bandeja de reportes en la interfaz; R044 — conservar el horario de invitado; R160 — color con vista previa; R161 — esperas, errores y notas; R162 — bloques personales en varios días; R163 — buscar y filtrar desde un solo campo; R037 — detalle de una clase; R038 — deshacer y rehacer; R039 — horarios en pestañas; R040 — contador de créditos; R043 — planear desde una pantalla angosta; R175 — materias sin grupo en la interfaz; R176 — búsqueda en la dirección; R177 — recorrer todos los resultados; R178 — cuántos grupos sirven; R179 — reportes y prerrequisitos a la vista; R180 — comparar dos horarios; R181 — encontrar un grupo dentro de una materia; R182 — preguntar qué se estudia.
- Especificación: [planner-web](../../../openspec/specs/planner-web/spec.md).
- Features de origen: [5-academic-schedule-planner](../../features/5-academic-schedule-planner/functional/functional.md) (R027 y R028), [11-web-app-and-design-system](../../features/11-web-app-and-design-system/functional/functional.md) (R027 y R028 modificados; R036, R042, R057, R059, R060 y R081–R083), [9-accounts-session-verification](../../features/9-accounts-session-verification/functional/functional.md) (R087), [13-account-and-feedback-ui](../../features/13-account-and-feedback-ui/functional/functional.md) (R120–R124), [15-release-readiness](../../features/15-release-readiness/functional/functional.md) (R064) y [16-calendar-visible-days](../../features/16-calendar-visible-days/functional/functional.md) (R044 y R160–R163; R028, R036, R042 y R081 modificados) y [12-planner-experience](../../features/12-planner-experience/functional/functional.md) (R037–R040, R043 y R175–R182; R036, R081 y R163 modificados).

### user-accounts

Cuentas con correo institucional verificado: sesión que sigue al cerrar el navegador, verificación y recuperación por enlaces de un solo uso, consulta y borrado de la propia cuenta, y límite de intentos. Ninguna respuesta revela si un correo tiene cuenta. Una cuenta nueva no entra hasta verificar y se borra a las 24 horas; las anteriores a la `0004` entran y ven, pero no guardan hasta verificar. El semestre de ingreso sale del código estudiantil.

- Requisitos: R045 — sesión persistente; R046 — verificación del correo; R047 — recuperación de contraseña; R048 — eliminar la cuenta; R062 — límite de intentos; R084 — envío de correos; R085 — no revelar qué correos existen; R086 — consultar los datos propios; R140 — semestre de ingreso.
- Especificación: [user-accounts](../../../openspec/specs/user-accounts/spec.md).
- Features de origen: [9-accounts-session-verification](../../features/9-accounts-session-verification/functional/functional.md) (R045–R048, R062 y R084–R086) y [15-release-readiness](../../features/15-release-readiness/functional/functional.md) (R140).

### feedback-reports

Reportes de estudiantes con el correo verificado sobre la oferta o la aplicación, con copia de lo reportado y contexto limitado; seguimiento por su autor y bandeja de administración con historial que no se edita. Sus pantallas están en `planner-web`.

- Requisitos: R049 — enviar un reporte; R050 — contexto del reporte; R051 — límite de reportes; R052 — mis reportes; R053 — atender reportes; R110 — administradores simultáneos; R111 — reportes al borrar la cuenta.
- Especificación: [feedback-reports](../../../openspec/specs/feedback-reports/spec.md).
- Feature de origen: [10-feedback-reports](../../features/10-feedback-reports/functional/functional.md).

### design-system

Identidad visual propia de Nexo, con modos claro y oscuro, componentes base que todas las vistas reutilizan, movimiento que se puede interrumpir y una guía visual comprobada contra el código. De Atlas conserva solo la paleta.

- Requisitos: R056 — sistema de diseño propio; R058 — movimiento; R164 — guía visual.
- Especificación: [design-system](../../../openspec/specs/design-system/spec.md).
- Features de origen: [11-web-app-and-design-system](../../features/11-web-app-and-design-system/functional/functional.md) (R056) y [16-calendar-visible-days](../../features/16-calendar-visible-days/functional/functional.md) (R058 y R164; R056 modificado) y [12-planner-experience](../../features/12-planner-experience/functional/functional.md) (R058 modificado).

### offer-administration

Carga de la oferta oficial del semestre desde los PDF de horarios, gestión del semestre activo, registro de créditos por asignatura y carga de uno o varios planes de estudio desde CSV, con vista previa y una sugerencia para cada caso, reservada a cuentas con rol ADMINISTRADOR (ADMIN-01, ADMIN-04 y ADMIN-05). Los CSV de todas las carreras se arman con un módulo desde el reporte oficial y se cargan con un comando. La carga es atómica y repetible, y el retiro de grupos es opcional y nunca toca grupos que estén en un horario.

- Requisitos: R065 — acceso de administración; R066 — carga de PDF de horarios; R067 — carga atómica y repetible; R068 — retiro opcional de grupos ausentes; R069 — semestre activo; R070 — registro de créditos; R071 — carga por consola; R041 — plan de estudios desde un CSV; R130 — vista previa y confirmación; R131 — créditos que se contradicen; R132 — avisos y ciclos; R133 — cargas que sobreviven a un reinicio; R135 — formato del archivo; R167 — armar los CSV desde el reporte oficial; R168 — cargar todos los planes con un comando; R169 — sede, salón y docente de cada clase.
- Especificación: [offer-administration](../../../openspec/specs/offer-administration/spec.md).
- Features de origen: [6-official-offer-import](../../features/6-official-offer-import/functional/functional.md) (R065–R071), [14-study-plan-and-offer-import](../../features/14-study-plan-and-offer-import/functional/functional.md) (R041, R130–R133 y R135) y [16-calendar-visible-days](../../features/16-calendar-visible-days/functional/functional.md) (R167–R169; R041, R130–R132 y R135 modificados).

### deployment-platform

Base de despliegue: API bajo `/api/v1` con `/ping` en la raíz, configuración validada por perfil, conexión a PostgreSQL gestionado (Neon), migraciones SQL controladas y aplicables desde GitHub Actions, y PostgreSQL o la aplicación completa en local con Docker. El servidor de la API no sirve la interfaz. Incluye las cabeceras de seguridad, los comandos de respaldo y restauración, una demo local con datos ficticios, la guía para los organizadores y el seguimiento del proyecto. El despliegue en Vercel (R080) queda para la feature 17.

- Requisitos: R074 — prefijo de la API; R075 — configuración validada; R076 — conexión gestionada; R077 — migraciones controladas; R078 — migraciones desde GitHub Actions; R063 — respaldo y restauración; R079 — base local de desarrollo; R088 — dependencias sin avisos conocidos; R141 — cabeceras de seguridad; R142 — guía de despliegue; R143 — demo local; R144 — documentación de la API fuera de producción; R145 — seguimiento del proyecto.
- Especificación: [deployment-platform](../../../openspec/specs/deployment-platform/spec.md).
- Features de origen: [7-platform-atlas-alignment](../../features/7-platform-atlas-alignment/functional/functional.md) (R074–R079), [11-web-app-and-design-system](../../features/11-web-app-and-design-system/functional/functional.md) (R074 y R079 modificados), [9-accounts-session-verification](../../features/9-accounts-session-verification/functional/functional.md) (R088) y [15-release-readiness](../../features/15-release-readiness/functional/functional.md) (R063 y R141–R145).
