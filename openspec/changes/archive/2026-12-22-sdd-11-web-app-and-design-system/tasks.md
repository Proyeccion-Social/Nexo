# Tasks

Proyección de `sdd/wip/11-web-app-and-design-system/tasks/tasks.json`; el JSON es la fuente de verdad.

## 1. T001 — Reglas del horario en un solo lugar (D049, D050)

- [x] 1.1 T001: Crear src/planner/domain/ con TimeSlot, Schedule y SemesterPlan, sin importar Nest ni SQL. Pasan ahí las reglas de planner-rules.ts y las de PlannerService: semestre cerrado, cruces, tope de créditos, asignatura única y del semestre, solo se mueven los bloques y máximo de cinco horarios. Schedule.evaluate() devuelve todas las violaciones; los métodos que cambian el horario lanzan la primera, con el orden, los códigos y los mensajes de hoy. Se agregan changeGroup y optionsFor. planner-rules.ts sigue en uso hasta T002. Requisitos: R035, R036. Verificación: Las pruebas de planner-rules.unit pasan contra las clases nuevas con los mismos casos y los mismos mensajes. Unitarias de changeGroup: cambio aceptado con el mismo color y posición, cruce con otra asignatura y con un bloque, horas que solo coinciden con el grupo reemplazado, asignatura ausente y semestre cerrado. Un cambio rechazado deja el horario idéntico. Unitarias de optionsFor: CHOSEN, AVAILABLE y BLOCKED con el motivo, también para una asignatura que no está en el horario, sin modificarlo. Una prueba lee los import y falla si src/planner/domain/ depende de Nest, SQL u otra capa.

## 2. T002 — El servicio y la persistencia usan esas reglas (D051)

- [x] 2.1 T002: Llevar el SQL de PlannerService a ScheduleRepository, que guarda solo lo que cambió. Cada método del servicio abre la transacción, carga el horario, llama a un método de Schedule y guarda. Se conservan los métodos públicos, los bloqueos FOR UPDATE, planner.errors.ts y el cuerpo de los errores. Se elimina planner-rules.ts. La oferta se lee con CatalogRepository.findGroups, sin modificar src/catalog. Requisitos: R035. Depende de: T001. Verificación: test/planner.e2e.test.mjs pasa completo sin editarlo (git diff vacío en ese archivo). pnpm run test:unit y pnpm run test:e2e pasan. pnpm run test:db pasa contra una base aislada nexo_integration_test: cinco horarios, 21 créditos y cruces con peticiones concurrentes. git diff --stat -- src/catalog migrations no muestra cambios.

## 3. T003 — API para cambiar de grupo y ver el estado de cada uno (D053)

- [x] 3.1 T003: Agregar PUT /schedules/:id/subjects/:subjectId/group, GET /schedules/:id/subjects/:subjectId/groups y POST /planner/options (pública, con los límites de validate). El cambio se guarda con un UPDATE de group_id sobre la misma fila. Los identificadores de los grupos se leen con una consulta propia del planificador. Documentar las tres en Swagger. Requisitos: R035, R036. Depende de: T002. Verificación: E2E con PGlite: 200 con el grupo nuevo, el mismo color, el mismo orden y los mismos créditos; 409 SCHEDULE_CONFLICT sin cambios; 404 si la asignatura no está; 400 si el grupo es de otra; 409 en semestre cerrado; 404 en un horario ajeno; 401 sin sesión. El GET y planner/options dan los mismos estados y motivos para el mismo horario, y ninguna tabla cambia. POST /schedules/:id/groups con una asignatura repetida sigue dando 409 SUBJECT_ALREADY_IN_SCHEDULE. test:db: dos cambios de grupo simultáneos dejan un solo grupo de la asignatura y ningún cruce.

## 4. T004 — Paquete web/ con Vite, React y TypeScript (D035, D036, D037, D039)

- [x] 4.1 T004: Agregar web/ al workspace con las versiones exactas de D036 y un solo pnpm-lock.yaml. Carpetas api, state, guest, format, ui y views. Vite en el puerto 5173 con strictPort y reenvío de /api a la API local. Comandos web:dev, web:build, web:test y web:test:browser en la raíz. index.html sin código ni estilos en línea. Requisitos: R027, R074. Verificación: pnpm install --frozen-lockfile --strict-peer-dependencies y pnpm run web:build terminan con código 0; la salida queda en web/dist/. pnpm run build sigue compilando solo src/ y pnpm run test:e2e no cambia. Con start:dev y web:dev activos, http://localhost:5173/api/v1/catalog/semesters responde lo mismo que la API en el puerto 3000. Una prueba falla si web/src importa algo de src/ o si una carpeta importa otra que D039 no permite.

## 5. T005 — Pruebas en navegador (D048)

- [x] 5.1 T005: web/test/server.mjs sirve web/dist comprimido, devuelve index.html en las direcciones de la aplicación, reenvía /api a la API real sobre PGlite y aplica la CSP estricta. Configurar Playwright con Chromium, Firefox y WebKit, axe, datos de prueba y captura de errores de consola. Requisitos: R060, R082. Depende de: T004. Verificación: Una prueba mínima abre la aplicación en los tres motores, sin errores de consola ni violaciones de la CSP. Una prueba falla a propósito si se agrega un estilo en línea bloqueado por la CSP (comprobado una vez y revertido). Las pruebas corren en paralelo y cada una parte de datos propios.

## 6. T006 — Colores, modo claro y oscuro, tipografía y logotipo (D042, D043)

- [x] 6.1 T006: Crear ui/tokens.css con paleta y roles, el modo oscuro, la escala de texto, los radios y los espacios. Geist servida por la propia aplicación. public/theme.js aplica el tema antes de los estilos. Logotipo propio en SVG y favicon. format/swatch.ts conserva las equivalencias de paletas anteriores y calcula los colores del horario en modo oscuro. Requisitos: R056, R060. Depende de: T005. Verificación: Unitarias de contraste: texto 4,5:1 y bordes de controles 3:1 en ambos modos, y texto legible sobre todos los colores de horario. Buscar Caveat, Open Sauce, Cabinet Grotesk, «By: Proyección Social» o «Universidad Distrital» en web/ no da resultados fuera de la prueba. En navegador, con el tema oscuro guardado, la primera pintura ya es oscura y ninguna fuente sale de otro origen.

## 7. T007 — Componentes base y página de muestra (D044)

- [x] 7.1 T007: Botón, chip, combobox, popover, hoja, diálogo y toast, más el menú y el selector de días. Diálogo y hoja usan <dialog> nativo; popover, menú, toast y selector usan Radix. Cada uno con su CSS Module. La página /_componentes los muestra en todos sus estados y solo existe en desarrollo. Requisitos: R056, R057. Depende de: T006. Verificación: En navegador: foco contenido en el diálogo, cierre con Escape, foco de vuelta al control que lo abrió, combobox completo con teclado y toast anunciado. Con la CSP estricta no hay ninguna violación al abrir y cerrar cada componente. axe no reporta errores A ni AA en la página de muestra, en ambos modos. web/dist no contiene la página de muestra.

## 8. T008 — Datos de la interfaz: API, sesión, horario e invitado (D040, D047, D049, D052)

- [x] 8.1 T008: api/client.ts conserva el contrato de api.js y suma las rutas de T003. state/ guarda la sesión, el tema, la oferta y el horario actual, con un solo punto de salida send(operation). guest/ migra sin cambios la lógica de invitado de app.js y los topes de 21 créditos y cinco horarios, y suma cambiar de grupo. format/ reúne horas, plurales, días y visibleWeek. Requisitos: R027, R035, R042. Depende de: T003, T004. Verificación: Unitarias de guest/: agregar, cambiar, quitar, color, bloques, notas, suma de créditos, descarte de otro semestre y lectura de un nexo.guest guardado por la interfaz actual. Unitarias de visibleWeek: de lunes a sábado y de 7 a 18 por defecto, domingo solo si se usa, y horas ampliadas a lo ocupado. Unitarias del cliente: prefijo /api/v1 en un solo lugar, ApiError con code y conflicts, y cierre de sesión ante un 401. Los números 21 y 5 como topes aparecen en un solo archivo de web/src/guest/ (los textos de la guía aparte).

## 9. T009 — Marco de la aplicación, avisos, términos y guía (D041)

- [x] 9.1 T009: Direcciones del funcional con carga por partes. Cabecera y navegación, franja de aviso que se puede cerrar, pie con el aviso, los términos y el crédito a Proyección Social, /terminos, /guia y la vista no encontrada. Cada cambio de dirección actualiza el título y lleva el foco al encabezado. Progreso no aparece. Requisitos: R027, R057, R059. Depende de: T007, T008. Verificación: En navegador: recargar cada dirección y usar Atrás conserva la vista. La franja no vuelve después de cerrarla y el aviso sigue en el pie de todas las vistas. /terminos abre sin sesión y la antigua dirección de Progreso muestra la vista no encontrada. La guía conserva los seis pasos actuales.

## 10. T010 — Página de inicio (D041)

- [x] 10.1 T010: Vista / con presentación, cuenta, cómo funciona y pie, como secciones independientes. La acción principal lleva al planificador con un clic. Sin huecos, textos de «próximamente» ni botones sin función. Requisitos: R083. Depende de: T009. Verificación: En navegador: del inicio al planificador con un clic y sin cuenta; con sesión se ofrece «Mis horarios» en lugar de crear cuenta. Con la API caída, el inicio se ve completo y solo omite el semestre. Todos los enlaces y botones tienen destino.

## 11. T011 — Ingresar y crear cuenta (D047)

- [x] 11.1 T011: Diálogos de ingreso y de registro con los campos y mensajes de hoy. El registro muestra primero los términos; se aceptan solo al llegar al final, y entonces aparece el formulario. Los errores salen dentro del diálogo. La API de registro no cambia. Requisitos: R027, R059. Depende de: T009. Verificación: En navegador: el formulario no existe antes de aceptar, la casilla se habilita al llegar al final (o de una vez si el texto cabe completo) y cerrar el diálogo descarta la aceptación. Registro e ingreso funcionan contra la API real; correo repetido, código inválido y clave incorrecta muestran el mensaje de la API. git diff --stat -- src/auth no muestra cambios.

## 12. T012 — Calendario (D045)

- [x] 12.1 T012: Componente de calendario semanal y vista de un día por debajo de 768 px, con los días y horas de visibleWeek. Clases y bloques como botones con nombre completo. Bloques personales: arrastrar, mover con flechas, doble clic para crear y devolución a su lugar si se rechaza. Detalle de cada bloque en un diálogo. Requisitos: R042, R057, R081. Depende de: T007, T008. Verificación: En navegador: seis días; al crear un bloque en domingo aparece la séptima columna, y desaparece al quitarlo. Las flechas mueven un bloque y envían solo el destino final; un destino con cruce lo devuelve a su lugar y se anuncia. Un grupo no se puede mover, ni con el ratón ni con el teclado. A 360 px se ve un día y se puede elegir cualquiera de los visibles.

## 13. T013 — Planificador (D040, D045)

- [x] 13.1 T013: Búsqueda con resaltado y filtros de sede y plan, en panel, hoja lateral u hoja inferior según el ancho; el panel se desplaza por su cuenta. Agregar y quitar grupos, tipo de asignatura, colores, notas, bloques personales, contador de créditos con aviso de créditos sin registrar, y crear, renombrar, eliminar y cambiar de horario. Requisitos: R027. Depende de: T011, T012. Verificación: En navegador, como invitado y con cuenta, funciona cada punto de la fila «Planificador» de la tabla de vistas del funcional. Cruce, tope de créditos y asignatura repetida muestran el motivo y no cambian el horario; el sexto horario no se puede crear. Con la página abierta y la API caída, el invitado puede quitar, recolorear y escribir notas. El horario de invitado sigue ahí después de recargar.

## 14. T014 — Cambiar de grupo con vista previa (D053)

- [x] 14.1 T014: En la tabla de materias, cada fila se abre y muestra sus grupos con estado, horario, docente, sede, salón y motivo. Cursor o foco dibujan la vista previa en el calendario; un clic cambia el grupo. Lo mismo desde la búsqueda («Cambiar») y desde el detalle del bloque. Desde 768 px la materia abierta va de primera, debajo del calendario. La tabla se acomoda al ancho de su contenedor. Requisitos: R035, R036. Depende de: T013. Verificación: En navegador, como invitado y con cuenta: cambio aceptado desde la tabla, la búsqueda y el detalle, con el mismo color; un grupo con cruce dice con qué, qué día y a qué horas, y elegirlo no cambia nada. La vista previa sale con el cursor y con el teclado, se quita al salir, distingue el grupo con cruce y no hace solicitudes ni cambia el tamaño del calendario. Al abrir cualquier materia desde 768 px sus grupos quedan debajo del calendario, y al bajar por la página nada queda tapado. En pantalla táctil se cambia de grupo con un toque.

## 15. T015 — Exportar e imprimir (D046)

- [x] 15.1 T015: Menú «Exportar» con PDF, PNG, JPG e Imprimir. El dibujo usa los mismos días y horas del calendario, siempre en claro y con Geist cargada. Hoja de impresión en carta horizontal. Requisitos: R028. Depende de: T012. Verificación: En navegador: el PNG y el JPG descargados tienen la firma de su formato, las mismas medidas y fondo blanco, también desde el modo oscuro. Un horario con domingo sale con siete días en la imagen y en la impresión. La hoja de impresión declara carta horizontal y oculta todo menos el horario; el PDF generado en Chromium tiene una página.

## 16. T016 — Mis horarios y detalle de un horario

- [x] 16.1 T016: Vista /horarios con la lista por semestre y los anteriores en solo lectura, y /horarios/:id con calendario, tabla, notas y exportación. Requisitos: R027, R028. Depende de: T013, T015. Verificación: En navegador: abrir, renombrar y eliminar desde la lista; eliminar pide confirmación en el diálogo propio. Un horario de un semestre anterior no tiene ninguna acción que lo cambie y sí se puede exportar. Un horario ajeno o inexistente muestra un mensaje claro.

## 17. T017 — Administración

- [x] 17.1 T017: Vista /admin solo para administradores: carga de PDF con seguimiento, activar semestre con confirmación, y créditos por asignatura o en bloque. Requisitos: R027. Depende de: T011. Verificación: En navegador con una cuenta de administrador: carga de un PDF de prueba con su avance y su error, activación de semestre con confirmación, y créditos por asignatura y en bloque. Una cuenta de estudiante no ve el enlace ni la vista. git diff --stat -- src/offer src/catalog no muestra cambios.

## 18. T018 — Retirar la interfaz anterior (D038)

- [x] 18.1 T018: Cuando T010 a T017 estén completas, comparar función por función contra public/app/ y eliminarla. src/app.ts deja de servir archivos estáticos. web.e2e y api-prefix.e2e pasan a exigir 404 en /app/, y web-ui.unit se traslada a web/. Requisitos: R027, R074. Depende de: T010, T014, T016, T017. Verificación: Lista de funciones de public/app/ con el lugar donde queda cada una en web/, sin faltantes salvo Progreso, registrada como evidencia. E2E: /app/ y / dan 404; /ping, /api y /api/v1 responden igual que antes. git grep de public/app y WEB_ROOT no da resultados en src, test, scripts ni README; la API de progreso responde igual.

## 19. T019 — Pantallas, accesibilidad, navegadores y carga (D048)

- [x] 19.1 T019: Prueba de barrido de todas las vistas: anchos, axe en ambos modos, recorrido completo con teclado, flujo principal en los tres motores y tiempo de carga con perfil 3G. Corregir lo que aparezca. Requisitos: R057, R060, R081, R082. Depende de: T018. Verificación: Cada vista a 360, 390, 768, 1024, 1200, 1280, 1440 y 1920 px: sin desplazamiento horizontal y sin botones ni palabras cortados, medido contra su contenedor. axe sin errores A ni AA en cada vista y modo; el flujo principal se completa solo con teclado y con prefers-reduced-motion. Flujo principal sin errores de consola en Chromium, Firefox y WebKit, y una vez con los navegadores de una versión anterior de Playwright. Inicio y planificador cargan en 5 s o menos y con 1 MB o menos en el perfil 3G, sin solicitudes a otro origen.

## 20. T020 — Integración continua

- [x] 20.1 T020: Trabajo «Web» en ci.yml, en paralelo con el actual: instala, compila web/, corre las unitarias y las pruebas en navegador, y guarda el informe si fallan. El trabajo actual no cambia. Requisitos: R060, R082. Depende de: T005. Verificación: El YAML es válido, conserva permissions: contents: read y no usa secretos. Los mismos comandos del trabajo pasan en local desde una instalación limpia. La primera ejecución real en GitHub se confirma cuando el usuario suba la rama; hasta entonces queda anotado como pendiente y no como comprobado.

## 21. T021 — README

- [x] 21.1 T021: Actualizar la puesta en marcha con las dos terminales, las direcciones nuevas, los comandos web:*, la instalación de los navegadores de prueba y la descripción de la interfaz. Quitar las menciones a /app/. Documentar Docker: todo Nexo o solo la base. Requisitos: R027, R074, R079. Depende de: T018, T023. Verificación: Seguir el README desde una instalación limpia deja la interfaz funcionando en http://localhost:5173. Todos los comandos citados existen en package.json.

## 22. T022 — Verificación final

- [x] 22.1 T022: Correr todas las comprobaciones del técnico y registrar la evidencia por requisito. Revisar que no haya cambios fuera del alcance ni archivos locales en la rama. Requisitos: R027, R028, R035, R036, R042, R056, R057, R059, R060, R074, R079, R081, R082, R083. Depende de: T019, T020, T021, T023. Verificación: Política SDD, test:unit, test:e2e, test:db, web:build, web:test y web:test:browser pasan. Cada una de las 18 comprobaciones del técnico tiene su evidencia. git diff develop --stat no incluye src/catalog, migrations, mockups ni archivos locales. openspec validate --strict pasa y el horario armado a mano en el navegador coincide con lo que devuelve la API.

## 23. T023 — Nexo completo en Docker, para local (D054)

- [x] 23.1 T023: docker-compose.yml suma api y web al servicio db, con una sola imagen (Dockerfile y .dockerignore). api aplica las migraciones y los datos de referencia antes de servir, y genera su clave de sesiones en cada arranque. La prueba de docker-compose se ajusta a los tres servicios. Requisitos: R079. Depende de: T018. Verificación: Con una base vacía, un solo comando deja los tres servicios listos, y desde la interfaz se crea una cuenta, un administrador carga un PDF y la búsqueda muestra sus materias. Al detener e iniciar de nuevo, las cuentas y los horarios siguen ahí. La imagen no contiene ningún .env, el repositorio no contiene claves de sesión y el proceso no corre como root. docker compose up -d db sigue levantando solo la base, y db:migrate funciona contra ella.
