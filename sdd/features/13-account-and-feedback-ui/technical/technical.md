# Técnico — 13-account-and-feedback-ui

## Context

- `GET /auth/me` ya entrega todos los datos propios, y `state/session.ts` los lee al recuperar la sesión.
- `AccountDialogs` muestra un solo diálogo a la vez y expone sus acciones con `useAccount()`.
- `Heading` toma el foco cuando cambia la dirección, también si solo cambian los parámetros.
- La carga principal lleva el inicio y el planificador; lo demás se descarga al abrirlo (D041).

## Goals / Non-Goals

**Goals:** los del funcional.

**Non-Goals:** tocar `views/planner`, `views/schedule`, `format/week.ts`, los tokens o los componentes base; dependencias nuevas.

## Decisions

### D140 — El formulario es un diálogo de la aplicación

`useAccount()` añade `report(target?)`. `AccountDialogs` guarda lo que se va a reportar y muestra `ReportDialog`, descargado al abrirlo. `target` es `{ subject, group?, session? }` con los mismos objetos que ya usan la búsqueda y los horarios (`Subject`, `Group`, `Session`), así la feature 12 los pasa sin convertirlos:

```tsx
const { report } = useAccount();
<Button onClick={() => report({ subject, group, session })}>¿Algo está mal?</Button>
```

El tipo exige grupo si hay sesión, como la API. Se envía `groupId`, con `session { day, startHour }` si la hay, o `subjectId`.

Se descartó una página `/reportar`: sacaría a la persona del horario que quiere reportar y obligaría a pasar los datos por la dirección.

### D141 — Sin sesión o sin verificar

El diálogo mira la sesión y muestra una de tres cosas: invitación a ingresar, cómo confirmar el correo o el formulario. Al elegir «Ingresar» se abre el ingreso sin olvidar lo que se iba a reportar; si se cierra con sesión, vuelve el formulario, y sin ella se descarta.

Quien confirma el correo en otra pestaña sigue sin verificar en esta. Al abrir el diálogo sin verificar se vuelve a leer la cuenta (`refreshUser`).

### D142 — Validación y contexto

`format/reports.ts` tiene, como funciones puras con pruebas, los nombres visibles de tipos y estados, el mensaje de lo que falta y la ruta que se envía. La API sigue siendo quien decide; la revisión previa solo evita mensajes técnicos. Las longitudes se cuentan en puntos de código, igual que el servidor.

La ruta es `location.pathname` sin los caracteres que la API no admite: una dirección mal escrita no debe impedir reportar. La versión sale de `web/package.json` al compilar.

### D143 — Listas por páginas

`usePages` (en `state/`) sirve a «Mis reportes» y a la bandeja: primera página, «Ver más» con el cursor, error con reintento, y descarta respuestas que llegan tarde. Enviar un reporte con «Mis reportes» abierta la vuelve a pedir.

### D144 — Bandeja

Página aparte en `/admin/reportes`; `/admin` conserva la oferta y ambas comparten una navegación. Los filtros son estado de la vista, no de la dirección: cambiar los parámetros movería el foco al encabezado mientras se escribe.

El detalle se pide al abrirlo y se muestra en una hoja con el contexto, el historial y el cambio de estado. Al guardar, la fila se actualiza en su sitio aunque ya no cumpla el filtro, para no perder el foco ni la posición. Con `409 REPORT_CHANGED` se vuelve a pedir el detalle y se conserva la nota.

### D145 — Eliminar la cuenta

`deleteAccount(password)` en `state/session.ts`: si la API acepta, borra el token y cierra la sesión en la vista sin llamar a `logout`, porque el servidor ya borró las sesiones y la cookie. Después navega al inicio.

### D146 — Pruebas

Navegador contra la API real de prueba. El formulario ya lleno se prueba desde `/_componentes`, que solo existe en desarrollo, con una clase real de la oferta de prueba y un envío completo: así se comprueba lo que usará la feature 12 sin tocar el calendario. Las vistas nuevas entran en el barrido de anchos (360 a 1920 px) y en axe, en claro y oscuro.

### D147 — Ajustes a lo que ya existía

La verificación encontró dos problemas anteriores que afectaban a lo nuevo:

- En el celular, la barra fija «Buscar materias» tapaba los enlaces del pie en `/planificador`. El pie deja ese espacio; el planificador no se toca.
- La hoja lateral medía `100vw`, que incluye la barra de desplazamiento, y perdía unos píxeles en ventanas angostas de computador. Ahora mide el 100 % del espacio disponible.

## Risks / Trade-offs

- Los reportes enviados desde el menú no quedan asociados a una materia hasta que la 12 abra el formulario desde el grupo. El texto de ayuda pide escribirla.
- La fila actualizada puede no cumplir el filtro activo hasta volver a filtrar.

## Migration Plan

Sin migraciones. Revertir es desplegar la versión anterior de `web/`.

## Open Questions

Ninguna.
