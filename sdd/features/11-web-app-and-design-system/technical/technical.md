# Design

## Context

Feature 11-web-app-and-design-system. El funcional (revisión 7) define R035 (en parte), R036, R042, R056, R057, R059, R060 y R081 a R083, y modifica R027, R028, R074 y R079. Están en `functional/functional.md`, `proposal.md` y los delta specs `design-system`, `planner-web`, `schedule-planner` y `deployment-platform`.

Este documento es la revisión 6. Agrega Docker para local (D054), que amplía D031; las demás decisiones no cambian desde la revisión 5.

Base: `develop` en `6fd2377`. Este diseño **reemplaza D009** (interfaz servida en `/app/`) **y D022** (identidad de Atlas). También reemplaza la regla global «las reglas del planeador son funciones puras (`planner-rules.ts`)». Las demás decisiones siguen vigentes.

Estado que condiciona el diseño:

- La interfaz actual son 1.400 líneas de módulos ES en `public/app/`. `app.js` mezcla estado, reglas del invitado y vistas. `grid.js` y `export.js` fijan siete días.
- La API cubre lo que hace un estudiante con sesión. Para el invitado solo valida: el navegador arma el horario y suma los créditos.
- `PlannerService` (314 líneas) mezcla en cada método la transacción, el SQL y las reglas.
- Para cambiar de grupo hay que quitar y agregar: `POST /schedules/:id/groups` responde 409 `SUBJECT_ALREADY_IN_SCHEDULE` si la asignatura ya está.
- Las reglas del planificador están en cuatro sitios: `planner-rules.ts`, `PlannerService`, `planner.errors.ts` y `app.js`.
- Los horarios guardados tienen colores hexadecimales libres, incluidos los de dos paletas anteriores.
- El navegador guarda `nexo.token` (sesión), `nexo.guest`, `nexo.currentSchedule` y `nexo.theme`.
- La CI corre con Node 24. En local también se usa Node 26.
- `src/catalog` lo está cambiando otra persona (feature 8).

Hecho comprobado: `react-dialog` de Radix 1.9.1 y los menús en modo modal usan `react-remove-scroll`, que inserta una etiqueta `<style>` al abrirse. `react-select` también inserta una. Una CSP sin `unsafe-inline` las bloquea, y un sitio estático no puede dar un nonce por solicitud.

## Goals / Non-Goals

**Goals:**

- Una aplicación que se compila a archivos estáticos y habla con la API en su mismo origen, igual en local y en el despliegue futuro.
- Las reglas del horario juntas en el servidor, en clases que se prueban sin base de datos ni HTTP.
- Una interfaz sin lógica de negocio nueva.
- Cambiar de grupo en una sola operación, con vista previa inmediata.
- Un solo lugar para los valores visuales, para ajustarlos en la feature 15 sin tocar las vistas.
- Una base sobre la que la feature 12 agregue materias sin grupo, deshacer y pestañas sin rehacer el estado.

**Non-Goals:**

- Renderizado en servidor, PWA, traducciones o librería de componentes publicada.
- Cambios en la base de datos o en `src/catalog`.
- Reordenar catálogo, cuentas, oferta y progreso.
- Pasar al servidor la lógica de negocio que ya tiene la interfaz.
- Configurar Vercel, cabeceras o dominio (feature 15).

## Decisions

### D035 — `web/` como paquete del mismo repositorio

`pnpm-workspace.yaml` agrega `packages: ['web']`. Hay un solo `pnpm-lock.yaml` y una sola instalación. `web/` tiene su `package.json`, su `tsconfig.json` y su salida `web/dist/`. El `tsconfig` de Nest solo incluye `src/`, así que las dos compilaciones no se mezclan.

| Comando (raíz) | Qué hace |
| --- | --- |
| `pnpm run start:dev` | La API en `:3000`, como hoy |
| `pnpm run web:dev` | La interfaz en `http://localhost:5173`, con recarga |
| `pnpm run web:build` | Comprueba tipos y compila a `web/dist/` |
| `pnpm run web:test` | Pruebas unitarias de la interfaz |
| `pnpm run web:test:browser` | Pruebas en navegador |

Se descartó un repositorio aparte: obligaría a coordinar dos PR por cada cambio de la API. El despliegue como proyecto propio de Vercel, con Root Directory `web/`, sigue siendo posible.

### D036 — Dependencias

Versiones exactas, consultadas el 22-dic-2026:

| Paquete | Versión | Para qué |
| --- | --- | --- |
| `react`, `react-dom` | 19.3.1 | Vistas |
| `react-router` | 8.5.5 | Direcciones con historial real |
| `radix-ui` | 1.9.1 | Popover, menú, toast y grupo de opciones |
| `lucide-react` | 1.94.0 | Iconos (se empaquetan solo los usados) |
| `@fontsource-variable/geist` | 5.3.1 | Tipografía (OFL-1.1) |
| `vite`, `@vitejs/plugin-react` | 8.4.5, 6.3.1 | Compilación (desarrollo) |
| `typescript` | 6.0.3 | La misma versión de la API (desarrollo) |
| `@types/react`, `@types/react-dom` | 19.3.4, 19.3.0 | Tipos (desarrollo) |
| `@playwright/test`, `@axe-core/playwright` | 1.66.1, 4.14.1 | Pruebas en navegador (desarrollo) |

No entran Tailwind, un gestor de estado, un cliente de caché ni `motion`. La animación del calendario es de la feature 12, y para las transiciones cortas de esta basta CSS.

### D037 — Mismo origen en local

Vite escucha en `5173` con `strictPort` y reenvía `/api` a `http://localhost:3000` (`NEXO_API_URL` lo cambia). La interfaz siempre pide rutas relativas `/api/v1/...`: no hay CORS ni una dirección de API en el código. En producción la reescritura de Vercel hará lo mismo (feature 15).

`web/src/api/client.ts` conserva el contrato de `api.js`: un solo `fetch`, un solo lugar con el prefijo, `ApiError` con `code` y `conflicts`, y cierre de sesión ante un 401.

### D038 — Nest deja de servir la interfaz

`src/app.ts` pierde `WEB_ROOT` y `useStaticAssets`. `/app/` y `/` responden 404. `public/app/` se elimina en el **último** paso, cuando las vistas nuevas ya pasan las pruebas, para poder comparar mientras tanto.

### D039 — Estructura de `web/src`

| Carpeta | Contenido | Puede importar |
| --- | --- | --- |
| `api/` | Cliente HTTP y tipos de las respuestas | Nada de fuera |
| `state/` | Sesión, tema, oferta y horario actual | `api`, `guest` |
| `guest/` | Horario del invitado y los topes de 21 créditos y cinco horarios, como hoy (D052) | `api` |
| `format/` | Presentación en funciones puras: horas, plurales, nombres de los días, días y horas visibles, color sugerido, tonos del modo oscuro | Tipos de `api` |
| `ui/` | Tokens y componentes base | `format` |
| `views/` | Una carpeta por dirección | Todas |

Fuera de `guest/`, si una vista necesita un dato que depende de una regla, se agrega a la respuesta de la API.

### D040 — Estado del horario

La interfaz guarda en memoria el horario actual y lo reemplaza completo con cada cambio. Hay un solo punto de salida, `send(operation)`:

- **Con sesión** llama a la ruta del horario guardado.
- **Como invitado** llama a `guest/`, que aplica el cambio y lo guarda en `nexo.guest` (D052). Las dos vías devuelven un horario con la misma forma, así que las vistas no las distinguen.

No hay cambios optimistas: lo que el servidor debe revisar cambia en pantalla cuando responde. Si lo rechaza, el horario no cambia y se muestra su mensaje.

Se lee con contexto de React y `useSyncExternalStore`.

### D041 — Direcciones y carga por partes

Las direcciones son las del funcional. Inicio y planificador van en la carga principal. Administrar, guía, términos, horarios y la página de muestra se cargan al abrirlos. La página de muestra (`/_componentes`) solo se registra en desarrollo (`import.meta.env.DEV`) y no llega a la compilación.

Cada cambio de dirección actualiza el título del documento y lleva el foco al encabezado principal.

El inicio es una lista de secciones (`views/home/sections/`), cada una un componente sin dependencia de las otras. No lee un catálogo de funciones futuras ni tiene marcas de posición. Si la oferta no responde, la presentación omite el semestre y lo demás se ve igual.

### D042 — Tokens y estilos

- `ui/tokens.css` define variables CSS en dos niveles: la paleta (`--morado-500`) y los roles (`--primary`, `--surface`, `--text`, `--border`, `--danger`...). Los componentes solo usan roles. El modo oscuro redefine los roles en `:root[data-theme='dark']`.
- Cada componente tiene su CSS Module. Los estilos dinámicos se pasan por la propiedad `style` de React, que una CSP estricta permite.
- Texto de enlace `#6c41cc` y de error `#c0242e` en claro; `#b797ff` y `#f68189` en oscuro. El verde, el amarillo y el rojo base se usan en bordes, iconos y fondos, no en texto pequeño.
- Bordes de campos y botones con contraste de 3:1 o más.
- Escala de texto 28/20/16/14/12 px. **Se agrega un tamaño de presentación** (40 a 60 px) solo para el título del inicio.
- Colores de los horarios: `format/swatch.ts` conserva las equivalencias de paletas anteriores. En oscuro calcula un fondo oscuro del mismo tono con texto claro. El color guardado no cambia.
- Logotipo en SVG propio, como componente y como `favicon.svg`.

Se descartó Tailwind: añade una convención más para un sistema pequeño y no evita definir los tokens.

### D043 — Modo claro y oscuro sin parpadeo

Un archivo propio, `public/theme.js`, se carga en el `<head>` antes que los estilos. Lee `nexo.theme` o, si no existe, `prefers-color-scheme`, y pone `data-theme`. Es un archivo y no código en línea, por la CSP. Mientras la persona no elija, el tema sigue los cambios del sistema.

### D044 — Componentes base

| Componente | Base |
| --- | --- |
| Botón, chip | HTML nativo |
| Popover, combobox | `Popover` de Radix. El combobox añade el patrón ARIA de lista con filtro |
| Menú Exportar | `DropdownMenu` de Radix con `modal={false}` |
| Toast | `Toast` de Radix, con región anunciada |
| Días en el celular | `ToggleGroup` de Radix |
| **Diálogo y hoja** | Elemento nativo `<dialog>` con `showModal()` |

El diálogo y la hoja **no usan Radix** por el hecho comprobado en Context. `<dialog>` da foco contenido, cierre con Escape y fondo, y funciona en todos los navegadores de R082. El componente devuelve el foco al control que lo abrió y bloquea el desplazamiento con una clase propia. Los errores de un diálogo se muestran dentro de él, porque un toast quedaría detrás.

No se usa `Select` de Radix por la misma razón. Sede y plan usan el combobox propio.

### D045 — Calendario

Los días y las horas visibles salen de `visibleWeek(items)`, en `web/src/format/`: de lunes a sábado, el domingo si algo lo usa, y al menos de 7 a 18. La usan el calendario, la vista de un día, la imagen exportada y la impresión.

| Ancho | Búsqueda | Calendario |
| --- | --- | --- |
| 1024 px o más | Panel a la izquierda | Semana |
| 768 a 1023 px | Hoja lateral | Semana |
| Menos de 768 px | Hoja inferior | Un día, con selector |

- Los bloques se ubican con CSS Grid y son botones cuyo nombre dice materia, grupo, día, horas y lugar. La tabla de materias da la misma información como texto.
- **Nada cortado:** la tabla se acomoda al ancho de su contenedor, no al de la ventana (`@container`). Si mide menos de 800 px, cada materia ocupa tres líneas con sus acciones a la derecha. Entre 1024 y 1279 px el panel de búsqueda baja de 380 a 300 px, para que los nombres quepan en el calendario.
- **Arrastre** con Pointer Events, como hoy. En la vista de un día solo cambia la hora.
- **Teclado:** izquierda y derecha cambian de día, arriba y abajo de hora, entre los días visibles. Las pulsaciones seguidas se agrupan y se envía el destino final 400 ms después de la última. El servidor decide si vale. Enter abre el formulario. Al domingo se llega por el formulario.
- Un destino rechazado devuelve el bloque a su lugar. El resultado se anuncia en una región `aria-live`.
- El doble clic en una celda vacía crea un bloque, como hoy. El botón «Bloque personal» hace lo mismo con teclado o en pantalla táctil.

### D046 — Exportación

`drawSchedule(model)` dibuja en un canvas con los días y las horas visibles, siempre en claro y con Geist ya cargada. `canvas.toBlob` da PNG o JPG (`image/jpeg`, calidad 0,92) sobre fondo blanco. PDF e impresión usan `window.print()` con `@page { size: letter landscape }` y los colores claros. Los tres botones actuales pasan a un menú «Exportar» con cuatro opciones: PDF, PNG, JPG e Imprimir.

### D047 — Registro en dos pasos

El primer paso muestra los términos en una región con foco y desplazamiento. Un `IntersectionObserver` sobre el final del texto habilita la casilla. Si el texto cabe completo, se habilita de una vez. El segundo paso es el formulario actual, con los mismos campos. La API de registro no cambia. Los mensajes de error son los de la API: el formulario no repite patrones ni longitudes. Cerrar el diálogo descarta la aceptación. El texto vive en un solo archivo, que también usa `/terminos`.

### D048 — Pruebas de la interfaz

- **Unitarias:** `node:test` directo sobre `web/src/format/` y `web/src/guest/`. Node 24 ejecuta TypeScript sin compilar si la sintaxis se puede borrar, y `erasableSyntaxOnly` lo garantiza. No hace falta Vitest.
- **Navegador:** Playwright contra `web/dist` y la **API real sobre PGlite**. Un servidor de prueba (`web/test/server.mjs`) entrega los archivos comprimidos, devuelve `index.html` en las direcciones de la aplicación, reenvía `/api` y pone una **CSP estricta** (`default-src 'self'`, más `blob:` y `data:` para imágenes). Así se comprueba desde ahora lo que pedirá R062.
- **Navegadores:** Chromium, Firefox y WebKit en cada PR. Chrome y Edge estables comparten motor con Chromium. La versión anterior de cada motor se prueba **una vez antes de archivar**, con los navegadores de una versión previa de Playwright, y el resultado queda como evidencia.
- **Carga (R060):** Chromium con 1,6 Mbps de bajada, 768 kbps de subida y 300 ms de latencia, el perfil 3G de WebPageTest. A esa velocidad 1 MB ya tarda 5 segundos, así que el límite de tiempo es el más exigente de los dos.
- **CI:** un trabajo nuevo, «Web», en paralelo con el actual: compila, corre las unitarias y las de navegador. El trabajo actual no se alarga.

### D049 — Dónde va la lógica

- **Servidor:** la lógica de negocio, es decir, todo lo que decide si un cambio vale o calcula un dato que depende de una regla.
- **Interfaz:** la lógica de cómo se dispone y se muestra la información. Conserva además la lógica de negocio que ya tenía, toda en `guest/` y en el diálogo de registro.

Dentro del servidor, las reglas van en los objetos que representan el negocio, y no en los servicios. Los servicios cargan, llaman al objeto y guardan. Esta feature lo aplica en `src/planner`; los demás módulos quedan como están.

### D050 — Reglas del horario

`src/planner/domain/` no importa Nest ni SQL. `Schedule` guarda los grupos y los bloques, y es la única forma de cambiarlos:

| Regla | Dónde vive |
| --- | --- |
| Semestre cerrado (R022) | `Schedule`, antes de cualquier cambio |
| Cruces (R017) | `TimeSlot.overlaps`, usado por `Schedule` |
| Tope de 21 créditos (R018, R072) | `Schedule.addGroup` |
| Una vez cada asignatura, y del semestre del horario (R019) | `Schedule.addGroup` |
| Cambio de grupo y estado de cada grupo (R035, R036) | `Schedule.changeGroup` y `Schedule.optionsFor` |
| Solo se mueven los bloques (R020) | Los grupos no tienen método para cambiar de hora |
| Máximo de cinco horarios (R016) | `SemesterPlan.open` |

`Schedule.evaluate()` devuelve **todas** las violaciones, para `POST /planner/validate` (R024). Los métodos que cambian el horario usan esa misma evaluación y lanzan la primera, con el orden y los mensajes de hoy.

### D051 — Servicio y persistencia

- `PlannerService` conserva su nombre y sus métodos públicos. Cada uno abre la transacción, carga el horario, llama a un método de `Schedule` y guarda.
- El SQL pasa a `ScheduleRepository`. Al guardar escribe solo lo que cambió, para conservar el id de cada bloque y el orden de los grupos.
- La oferta se lee con `CatalogRepository.findGroups`, **sin modificar `src/catalog`**.
- Se mantienen los bloqueos: `FOR UPDATE` sobre el horario al modificarlo, y sobre el usuario al crear uno. La restricción única de la base sigue como segunda barrera.
- `planner.errors.ts` traduce las violaciones a 409 con `code`. El cuerpo de los errores no cambia.
- `planner-rules.ts` desaparece: su contenido pasa a las clases y sus pruebas se trasladan.

### D052 — Invitado en el navegador, como hoy

`web/src/guest/` recoge lo que hoy hace `app.js`: arma el horario, suma los créditos y lo guarda en `nexo.guest` con el mismo formato.

- Agregar un grupo, cambiarlo, y crear o mover un bloque se valida antes con `POST /api/v1/planner/validate`, que no cambia.
- Quitar, recolorear y escribir notas no llama a la API.
- Cambiar de grupo reemplaza el grupo de la materia en su lugar y conserva el color.
- Los números 21 y 5 quedan en un solo archivo de esa carpeta. Con sesión, el tope de créditos sale de `maxCredits`, que la API ya entrega.

Tener todo en una carpeta permite pasarlo después al servidor sin tocar las vistas.

### D053 — Cambiar de grupo con vista previa

| Ruta | Para qué |
| --- | --- |
| `PUT /api/v1/schedules/:id/subjects/:subjectId/group` con `{ groupId }` | Cambia el grupo y devuelve el horario |
| `GET /api/v1/schedules/:id/subjects/:subjectId/groups` | Grupos de la asignatura en el semestre, con `status` y `reason` |
| `POST /api/v1/planner/options` con `{ subjectId, groupIds, blocks }` | Lo mismo para el invitado, sin sesión y sin guardar nada. Mismos límites que `validate` |

**En el servidor**

- `status` es `CHOSEN`, `AVAILABLE` o `BLOCKED`. `reason` es el mensaje de la regla que lo impide, el mismo que daría el cambio.
- `changeGroup` revisa el grupo nuevo contra todo el horario menos el que reemplaza. Un cambio rechazado no toca nada.
- Se guarda con un `UPDATE` de `group_id` sobre la misma fila de `schedule_groups`, así que conserva el color y el lugar en la lista. No necesita migración.
- Si la asignatura no está en el horario, el `PUT` responde 404; si el grupo es de otra asignatura, 400. El `GET` también sirve para una que no está: dice si cada grupo se puede agregar.
- Los identificadores de los grupos se leen con una consulta propia del planificador y su detalle con `findGroups`.
- `POST /schedules/:id/groups` con una asignatura repetida sigue dando 409 (R019).

**En la interfaz**

- Los estados se piden al abrir una materia, en la tabla o en la búsqueda, y se vuelven a pedir después de cada cambio. La vista previa usa esos datos, así que **pasar el cursor no hace solicitudes**.
- La vista previa redibuja solo el calendario. Mientras una materia está abierta, el calendario abarca las horas de todos sus grupos, para que no cambie de tamaño bajo el cursor.
- La fila abierta es un botón con `aria-expanded`. Cada grupo es un botón con `aria-pressed`; los que no se pueden elegir usan `aria-disabled`, para poder enfocarlos y leer el motivo.
- La vista previa sale con el cursor o con el foco del teclado. Con toque no hay vista previa.
- El calendario se desplaza con la página: nada va fijo sobre la tabla. Desde 768 px, la materia abierta se ordena de primera y la página se ajusta para mostrar el calendario y sus grupos. El foco se queda en esa fila.
- El panel de búsqueda tiene su propio desplazamiento, para que el calendario siga a la vista al recorrer los resultados.

### D054 — Nexo completo en Docker, solo para local

`docker-compose.yml` conserva el servicio `db` de D031 y suma dos:

| Servicio | Qué hace | Dirección |
| --- | --- | --- |
| `api` | Aplica las migraciones pendientes, carga sedes y planes, y sirve la API | `http://localhost:3000` |
| `web` | Sirve `web/dist` y reenvía `/api` a `api` con `vite preview` | `http://localhost:5173` |

- Los dos usan una sola imagen (`Dockerfile`): Node 24, pnpm, Python con `pdfplumber` y las dos compilaciones. No corre como root.
- `api` espera a que la base responda, y `web` a que responda la API. `docker compose up --wait` termina cuando todo está listo.
- `JWT_SECRET` se genera en cada arranque de `api`, así que no hay ninguna clave en el repositorio. Reiniciar `api` cierra las sesiones abiertas.
- `.dockerignore` excluye todo y admite solo lo necesario, de modo que un `.env` nunca entra en la imagen.
- Los puertos 3000 y 5173 solo se abren en el propio equipo. El de la base sigue igual que en D031.
- Corre la versión compilada: un cambio en el código se ve al reconstruir con `--build`. Para programar con recarga siguen `start:dev` y `web:dev`, con `docker compose up -d db` para la base.

No es la imagen de producción: el despliegue sigue siendo Vercel (feature 15).

## Comprobaciones

1. **R027:** en navegador, cada función de la tabla de vistas del funcional, como invitado y con cuenta. Recargar cada dirección conserva la vista. No existe Progreso en la interfaz y su API responde igual.
2. **R028:** el PNG y el JPG descargados tienen la firma de su formato, las mismas medidas y fondo blanco, también desde el modo oscuro. La hoja de impresión declara carta horizontal y oculta lo demás.
3. **R042:** unitarias de `visibleWeek`; en navegador, seis días, y el domingo aparece al crear un bloque.
4. **R056:** unitarias de contraste sobre los pares de tokens y sobre los colores de los horarios en ambos modos. Búsqueda de tipografías de Atlas, firma y nombre registrado en `web/`. Tema correcto en la primera pintura.
5. **R057:** axe en cada vista y modo; recorrido solo con teclado; movimiento con flechas, aceptado y rechazado; retorno del foco.
6. **R059:** la franja no vuelve tras cerrarla, el formulario no existe antes de aceptar y `/terminos` abre sin sesión.
7. **R060:** tiempo y bytes del inicio y del planificador con el perfil 3G, y ninguna solicitud a otro origen.
8. **R074:** `/app/` y `/` dan 404; `/ping`, `/api` y `/api/v1` no cambian.
9. **R081:** cada vista a 360, 390, 768, 1024, 1200, 1280, 1440 y 1920 px, sin desplazamiento horizontal y sin botones ni palabras cortados. La prueba mide cada botón contra su contenedor, porque un contenido recortado no produce desplazamiento.
10. **R082:** el flujo principal en los tres motores, sin errores en la consola.
11. **R083:** del inicio al planificador con un clic; opciones con y sin sesión; con la oferta caída el inicio se ve; sin enlaces ni botones sin destino.
12. **Invitado:** unitarias de `guest/` con los casos de hoy: agregar, cambiar, quitar, color, bloques, notas, suma de créditos y descarte de otro semestre. En navegador, con la página abierta y la API caída se puede quitar, recolorear y escribir notas.
13. **Arquitectura:** una prueba lee los `import` y falla si `src/planner/domain/` depende de Nest, SQL u otra capa, o si `web/src` importa algo de `src/`.
14. **Sin cambios de reglas:** las pruebas de `planner.e2e` (R016 a R025 y R072) pasan **sin editarse**, y `test:db` confirma los bloqueos con PostgreSQL real.
15. **R035:** cambio aceptado y rechazado, mismo color y orden, horas que solo coinciden con el grupo reemplazado, asignatura ausente, grupo de otra asignatura, semestre cerrado y horario ajeno. `planner/options` da los mismos estados sin sesión y no escribe en la base. `test:db` prueba dos cambios simultáneos.
16. **R036:** en navegador, estados y motivos, vista previa con cursor y con teclado, cambio desde la tabla, la búsqueda y el detalle, ninguna solicitud al pasar el cursor, grupos debajo del calendario al abrir cualquier materia desde 768 px, y ningún contenido tapado al desplazar la página.
17. `sdd-policy`, `test:unit`, `test:e2e` y `web:build` al final. `git diff` sin cambios en `src/catalog`.
18. **R079:** con una base vacía, un comando deja los tres servicios listos. Desde la interfaz se crea una cuenta, un administrador carga un PDF y la búsqueda muestra sus materias. Al detener e iniciar de nuevo, los datos siguen. La imagen no contiene ningún `.env`. `docker compose up -d db` sigue levantando solo la base.

Cambian estas pruebas existentes: `web.e2e` y `api-prefix.e2e` pasan a exigir 404 en `/app/`; `web-ui.unit` se traslada a `web/`; y `planner-rules.unit` pasa a probar las clases del dominio con los mismos casos.

## Risks / Trade-offs

- **[Radix inserta estilos en otro componente]** → todas las pruebas de navegador corren con la CSP estricta y fallan si algo se bloquea.
- **[Cambiar una regla sin querer al reescribir el planificador]** → primero se convierte el servidor, con sus pruebas de extremo a extremo intactas, y después se construye la interfaz.
- **[Lógica de negocio en el navegador]** Los topes quedan escritos en dos sitios, y un registro hecho directo a la API no acepta términos → aceptado por el usuario. El servidor sigue revisando los topes de los horarios guardados.
- **[Feature más grande]** Suma ordenar las reglas del planificador y el cambio de grupo → son dos bloques de trabajo separados, y el primero se puede revisar solo.
- **[Perder una función en la migración]** → `public/app/` se conserva hasta que pase la lista completa de R027.
- **[5 segundos en 3G]** React, el enrutador y Radix pesan más que la interfaz actual → carga por partes, una sola fuente precargada (29 KB) y medición en cada PR.
- **[Conflicto con la feature 8]** Si cambia `public/app/`, esos cambios se pierden → avisar a quien la hace. Al integrar `develop` se revisa y se traslada a `web/`.
- **[Safari real]** WebKit en Windows y Linux no es idéntico → la comprobación en un equipo de Apple queda pendiente antes de la 1.0, como dice el funcional.
- **[Datos de invitado]** Cambia el puerto local, y con él el almacenamiento del navegador → aceptado en el funcional.
- **[Pruebas de navegador lentas]** → solo el flujo principal corre en los tres motores. Lo demás corre en Chromium.

## Migration Plan

1. `pnpm install` instala también `web/`.
2. En local se abren dos terminales: `start:dev` y `web:dev`. La interfaz pasa de `localhost:3000/app/` a `localhost:5173`.
3. El README documenta los comandos, las direcciones y la instalación de los navegadores de prueba.
4. Orden del trabajo: reglas del horario y API, luego `web/`, y al final retirar `public/app/`. Mientras tanto la interfaz actual sigue funcionando, porque la API conserva sus rutas.
5. **Rollback:** revertir la PR. No hay migraciones ni datos que deshacer.

## Open Questions

- Ajustes de tipografía, logotipo y tonos cuando existan las imágenes del diseño (feature 15).
