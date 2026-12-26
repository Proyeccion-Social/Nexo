# Tasks

Proyección de `sdd/wip/16-calendar-visible-days/tasks/tasks.json`; el JSON es la fuente de verdad.

## 1. T001 — Planes por número en la base de datos (D169)

- [x] 1.1 T001: Traer develop a la rama. Crear migrations/0008_study_plan_numbers.sql: número, vigente e incompleto en study_plans, tipo PROPEDEUTICA, marca common_elective, y paso de las versiones a la carrera completa. Agregarla a test/support/database.mjs. Cambiar version por number en el catálogo, la carga de horarios, el proyecto dueño de un grupo, la carga de planes, los datos de demostración y los tipos de la interfaz. Las pruebas que solo usan la versión para preparar datos cambian esa preparación. Requisitos: R011, R041. Verificación: migrations.unit: una base con las dos versiones conserva cuentas, materias y prerrequisitos, y manda la nueva si algo estaba en las dos. Otra que solo tiene la antigua también los conserva. La base rechaza dos carreras con el mismo código, dos planes con el mismo número, una carrera marcada como vigente y un plan vigente e incompleto a la vez. catalog.e2e: una carrera sale una vez y cada plan por separado. Las pruebas de las features anteriores pasan en PGlite y en PostgreSQL real. Lo que se crea o cambia queda documentado como dice T030.

## 2. T002 — Una sola lista de carreras (D178)

- [x] 2.1 T002: Crear data/study-plans/carreras.csv con las 66 carreras de hoy. scripts/generate-demo-seed.mjs la lee para escribir migrations/seed/reference.sql, en lugar de tenerla escrita. La base de demostración queda con la carrera 020 y sus planes 335, vigente, y 205. Requisitos: R011. Depende de: T001. Verificación: Una prueba falla si carreras.csv y reference.sql dejan de coincidir. Cargar reference.sql dos veces no cambia nada ni deshace un nombre corregido. Lo que se crea o cambia queda documentado como dice T030.

## 3. T003 — Una sola regla para saber qué materias tiene un plan (D170)

- [x] 3.1 T003: Crear src/catalog/plan-members.ts con el fragmento SQL que dice qué materias tienen uno o varios planes, con qué tipo, semestre y prerrequisitos, y cuál es el plan guía. Lo usan findGroups, /catalog/study-plans/:id/subjects y el progreso. Requisitos: R014, R165. Depende de: T001. Verificación: Cada fila de la tabla de D170 tiene su caso: un plan, una carrera con un vigente, con varios o ninguno, sin planes con número, y dos o más opciones. El tipo, el semestre y los prerrequisitos salen del plan guía o de la coincidencia entre todos; si no coinciden, null o lista vacía. Los cuatro tipos y el null se devuelven en un horario, en el catálogo y en el progreso. Lo que se crea o cambia queda documentado como dice T030.

## 4. T004 — Catálogo con planes, vigentes y sedes (D171)

- [x] 4.1 T004: GET /catalog/study-plans devuelve number, current, incompleteTo y campusIds, con la carrera primero y su plan vigente después. Las sedes salen de los grupos que abre cada carrera en el semestre pedido, por defecto el activo. Requisitos: R011, R166. Depende de: T001. Verificación: catalog.e2e: cada escenario de R166, incluidos materia compartida, oferta cargada otra vez, otro semestre y carrera sin sedes. Todos los planes de una carrera traen las mismas sedes. La respuesta sigue siendo pública y plana. Lo que se crea o cambia queda documentado como dice T030.

## 5. T005 — Buscar con varias sedes y varios planes (D172)

- [x] 5.1 T005: GET /catalog/subjects acepta una o varias sedes y uno o varios planes en campusId y studyPlanId, hasta 300 planes y 100 sedes, sobre la regla de T003. El tipo acepta PROPEDEUTICA. scripts/measure-offer-search.mjs agrega los cuatro casos de D172. Requisitos: R165, R014. Depende de: T003. Verificación: offer-search.e2e: cada escenario de R165. Recorrer todas las páginas da cada materia una vez y coincide con el total y con un cálculo aparte. Las pruebas de la feature 8 con una sede y un plan pasan; solo cambia cómo se preparan los datos. Un cursor anterior al cambio o de otra búsqueda se rechaza. Valores repetidos, vacíos, que no son números o por encima del límite reciben 400. Lo que se crea o cambia queda documentado como dice T030.

## 6. T006 — Revisar uno o varios CSV y sugerir cada caso (D176)

- [x] 6.1 T006: Ampliar plan-csv.ts (tipo nuevo, escritura del CSV, y una materia que se exige a sí misma como caso y no como error) y plan-changes.ts, que sigue siendo una función pura: revisa varios archivos en un orden fijo, cuenta con lo que deja cada uno y devuelve los casos con sus opciones, la sugerida y la elegida, los avisos, los errores y lo que sale de cada plan. Requisitos: R130, R131, R132, R135. Depende de: T001. Verificación: Unitarias: los siete casos de D176, cada uno con su sugerencia y con la otra opción. Ninguna opción deja dos materias que solo difieran en los ceros. El resultado es el mismo en cualquier orden de archivos, y un prerrequisito puede estar en otro archivo. Cambiar una opción en un plan actualiza los demás que comparten esa materia. Lo que escribe el módulo lo lee el mismo lector sin perder ningún dato. Las pruebas de lectura de la feature 14 pasan sin cambios, salvo la de la materia que se exige a sí misma. Lo que se crea o cambia queda documentado como dice T030.

## 7. T007 — Guardar uno o varios planes (D176)

- [x] 7.1 T007: study-plan-import.ts identifica cada plan por el nombre del archivo o por targets, lo crea si falta, quita lo que el archivo ya no trae y guarda todo en una transacción. El controlador recibe files, targets y choices. La respuesta trae totales y casos por plan, y el detalle de un archivo con detail. Requisitos: R041, R130, R131, R132. Depende de: T003, T006. Verificación: study-plan.e2e: cada escenario de R041, R130 y R131 por HTTP. Una falla a la mitad no cambia ningún plan. El token cubre archivos, casos y elecciones: si algo cambió, 409 PLAN_PREVIEW_CHANGED. Dos archivos del mismo plan, un nombre que no dice el plan y los límites de 200 archivos, 1 MB y 4 MB tienen su respuesta clara. Cargar un plan no cambia cuál es el vigente, ni toca grupos ni horarios. test:db: un plan que ya existe se reconoce como tal, y se mide cuánto dura guardar los 136 juntos. Si pasa de 10 s, el comando guarda por partes. Lo que se crea o cambia queda documentado como dice T030.

## 8. T008 — Horarios que llegan después de los planes (D176)

- [x] 8.1 T008: Antes de agregar materias, offer-import.ts busca también sin los ceros de la izquierda. Si hay una sola así, le pone el código de los horarios y conserva sus créditos y sus planes. Requisitos: R168, R132. Depende de: T007. Verificación: Un plan que creó `913` y unos horarios con `0913` dejan una sola materia, con créditos, planes y grupos. Si hay varias candidatas no se une ninguna. Cargar los mismos horarios dos veces no cambia nada. Las pruebas de la carga de oferta de las features 6 y 14 pasan. Lo que se crea o cambia queda documentado como dice T030.

## 9. T009 — Pantalla «Planes de estudio» (D177)

- [x] 9.1 T009: PlansPage recibe uno o varios archivos, muestra la carrera y el número de cada uno y pide los que falten. PlanPreviewPanel muestra una sola revisión con los casos primero, la sugerencia marcada, los planes con algo por revisar abiertos y el botón con cuántos planes se aplican. planName usa el número. Requisitos: R041, R130, R131, R132. Depende de: T004, T007. Verificación: admin.spec: cargar un archivo, cargar tres, uno con errores entre varios, un nombre que no dice el plan, aceptar las sugerencias y cambiar una. keyboard.spec: el recorrido completo con teclado, y el foco se queda en la opción que se cambió. Sin errores de axe ni desplazamiento horizontal de 360 a 1920 px, en claro y oscuro. Lo que se crea o cambia queda documentado como dice T030.

## 10. T010 — Leer las páginas guardadas del SGA (D173)

- [x] 10.1 T010: Traer develop a la rama. Crear scripts/plan-extractor/extractor_planes.py, solo con la biblioteca estándar, y src/study-plans/plan-reader.ts. La salida es una lista cerrada de datos: ningún enlace, nombre de persona ni otro texto pasa. Copiar a scripts/sga/ los dos scripts del navegador y revisar sus mensajes. Requisitos: R167. Verificación: study-plans.e2e: páginas pequeñas con datos inventados, incluida una con enlaces de sesión que no salen en el resultado. Si falta una página o no se puede leer, termina con error y no escribe nada. Los scripts de scripts/sga/ no piden, leen ni envían una clave. Una prueba busca nombres de campos de clave y envíos a otro sitio. Lo que se crea o cambia queda documentado como dice T030.

## 11. T011 — Reglas para armar los planes (D174, D178)

- [x] 11.1 T011: Crear src/study-plans/plan-normalize.ts con funciones puras: vigente, énfasis, incompleto, créditos que no cuadran, tipos, propedéutico, requisitos y lista de carreras. Requisitos: R167, R011. Depende de: T002, T010. Verificación: Cada fila de las tablas de D174 y D178 tiene su caso, y cada escenario de R167 el suyo. Ninguna regla pide una respuesta: lo que no se resuelve queda por fuera con su motivo. Aplicar las reglas dos veces da lo mismo. Lo que se crea o cambia queda documentado como dice T030.

## 12. T012 — Armar los CSV y dejarlos en el repositorio (D173, D175)

- [x] 12.1 T012: Comando plans:build. Escribe en data/study-plans/ un CSV por plan, planes.csv, carreras.csv, avisos.csv y electivos-extrinsecos.csv a partir de las páginas ya guardadas, y se regenera reference.sql. README de la carpeta con el proceso. .dockerignore admite data/ y .gitignore excluye sus .html. Requisitos: R167, R164. Depende de: T006, T011. Verificación: Dos corridas con las mismas páginas dan archivos idénticos byte a byte. Todos los CSV pasan el lector de T006 sin errores, y cada carrera con un plan completo tiene su vigente. Los archivos no traen enlaces, sesiones ni nombres de personas. Ninguna página guardada queda en el repositorio. Ningún archivo se corrigió a mano: git muestra solo lo que escribió el comando. Lo que se crea o cambia queda documentado como dice T030.

## 13. T013 — Cargar todos los planes con un comando (D176, D178)

- [x] 13.1 T013: Comando db:import-plans: carreras, electivos extrínsecos, planes con todas las sugerencias aceptadas, y marcas de vigente e incompleto según planes.csv. Termina con un resumen, y con error si algún archivo no se pudo cargar. Requisitos: R168, R011, R014. Depende de: T007, T008, T012. Verificación: study-plans.e2e: cada escenario de R168 sobre PGlite. Repetirlo no cambia nada. test:db: el comando en PostgreSQL real, con una carga de oferta a la vez. Con datos cargados se aplica el tope de 21 créditos. En una base temporal, con los CSV del repositorio y el PDF de Ingeniería del 2025-1, que no se sube: se anota cuántas materias se unieron, cuántos casos salieron y las sedes de cada carrera. Lo que se crea o cambia queda documentado como dice T030.

## 14. T014 — Letra y colores en un solo lugar (D185, D192)

- [x] 14.1 T014: Traer develop a la rama. Archivo reemplaza a Geist, servida por la aplicación y precargada. Los colores de tokens.css y de ui/paint.ts pasan a light-dark(), y una zona puede fijar su modo con data-mode. vite.config.mjs fija los navegadores para los que compila. Requisitos: R056. Verificación: colors.test: contraste AA de cada par en los dos modos. theme.spec: primera visita, modo elegido y una zona con el modo contrario, sobre la aplicación compilada. No queda ninguna mención a Geist ni una segunda lista de colores oscuros. Lo que se crea o cambia queda documentado como dice T030.

## 15. T015 — Etiquetas, listas y paneles (D191)

- [x] 15.1 T015: La etiqueta de Field mide lo que mide su texto. Un segundo clic en el campo o botón que abrió una lista o un panel lo cierra. Se corrige en los componentes comunes. Requisitos: R056. Depende de: T014. Verificación: samples.spec: un clic al lado de cada etiqueta no abre nada, y el segundo clic cierra cada lista, menú y popover. Los formularios de cuenta, reportes y administración heredan el arreglo sin cambios propios. Lo que se crea o cambia queda documentado como dice T030.

## 16. T016 — Movimiento (D183)

- [x] 16.1 T016: Crear ui/motion.ts con las animaciones del navegador: cambios de lugar, despliegues y salidas. Diálogos, hojas y popovers lo usan. Duraciones y curva en tokens.css. Requisitos: R058. Depende de: T014. Verificación: motion.spec: hay posiciones intermedias, una acción nueva interrumpe la anterior, el foco vuelve de inmediato y no queda ningún elemento retirado en la página. Con movimiento reducido no se crea ninguna animación. Lo que se crea o cambia queda documentado como dice T030.

## 17. T017 — Días visibles del calendario (D179)

- [x] 17.1 T017: visibleWeek devuelve del primer al último día ocupado, o de lunes a viernes si no hay ninguno. CalendarGrid acepta los siete días al arrastrar y con las flechas, y el arrastre conserva la hora. Requisitos: R042. Depende de: T014. Verificación: Unitarias de visibleWeek con cada escenario de R042. calendar.spec y keyboard.spec: llevar un bloque a un día oculto y de vuelta, con cursor y con teclado, sin perder el foco ni saltar de hora. La vista previa en un día oculto lo muestra mientras dura. Lo que se crea o cambia queda documentado como dice T030.

## 18. T018 — Acomodo del planificador (D180)

- [x] 18.1 T018: Workspace se divide en CalendarPane, MySubjects y SearchPane. Desde 1024 px, columna a la izquierda con pestañas y calendario fijo a la derecha, cada uno con su desplazamiento. En anchos menores se conserva el calendario arriba. La cabecera pasa a tres columnas. Requisitos: R081. Depende de: T016, T017. Verificación: screens.spec: de 360 a 1920 px sin desplazamiento horizontal, con textos reales largos. El calendario no cambia de posición al recorrer la columna, y la navegación queda centrada con sesión y sin ella. Cada pestaña conserva su lugar y sus materias abiertas al cambiar. Lo que se crea o cambia queda documentado como dice T030.

## 19. T019 — Una ficha y una tarjeta de grupo (D181)

- [x] 19.1 T019: SubjectCard sirve para «Mis materias» y para la búsqueda, y se abre con un clic en cualquier parte. format/groupCard.ts arma la tarjeta del grupo con docente, sede y todas sus clases con su salón. Varias materias abiertas desde 1024 px y una en anchos menores. Requisitos: R036, R014. Depende de: T015, T018. Verificación: groups.spec y keyboard.spec: cada escenario de R036, con nombres largos y tres salones. Ningún salón se omite. El calendario y el primer grupo caben a 1280 por 800. Pasar el cursor por un grupo no hace solicitudes. «Propedéutica» se ve con su icono, su texto y su aclaración. Lo que se crea o cambia queda documentado como dice T030.

## 20. T020 — Buscador y filtros (D182)

- [x] 20.1 T020: SearchBar y FilterPanel son una sola pieza que acompaña la lista a su misma velocidad. ui/MultiSelect.tsx permite marcar varias sedes y varios planes. state/search.ts guarda las listas, el total y si está buscando. Requisitos: R163, R165, R166. Depende de: T004, T005, T019. Verificación: search.spec: cada escenario de R163, y el movimiento del campo medido cuadro por cuadro contra el de la lista. Las sedes que se ofrecen salen de campusIds, y al quitar una carrera se quitan y se avisan las que ya no están. MultiSelect mide lo mismo con diez opciones que con sesenta, y se maneja completo con teclado. Al buscar se conservan los resultados anteriores hasta que llegan los nuevos. Lo que se crea o cambia queda documentado como dice T030.

## 21. T021 — Ver el color antes de elegirlo (D184)

- [x] 21.1 T021: El planificador guarda un color en prueba que el calendario usa sin enviarlo. ColorPicker agrega un selector propio de tono e intensidad con el color anterior, «Usar este color» y «Cancelar». Requisitos: R160. Depende de: T018. Verificación: planner.spec: ver, aplicar, elegir otro y cancelar, con cursor y con teclado. Mientras se prueba un color no hay ninguna solicitud al servidor. Lo que se crea o cambia queda documentado como dice T030.

## 22. T022 — Bloques personales en varios días (D190)

- [x] 22.1 T022: BlockForm reemplaza a BlockDialog, en la columna o en una hoja según el ancho. format/activity.ts agrupa los bloques con el mismo nombre y color. Los cruces los dice el servidor con validate. Requisitos: R162. Depende de: T017, T019, T021. Verificación: Unitarias de activity.ts. planner.spec: cada escenario de R162, con sesión y como invitado. Si algo falla al guardar varios días se deshace lo hecho, y si no se puede se dice qué días quedaron. La interfaz no calcula ningún cruce. Lo que se crea o cambia queda documentado como dice T030.

## 23. T023 — Impresión e imagen (D186)

- [x] 23.1 T023: PrintSheet conserva el orden de hoy, calendario arriba y tabla debajo, en una hoja carta horizontal. Se monta solo al imprimir. Imprimir abre las dos opciones con el claro elegido, y el PDF y la imagen salen en el modo de la interfaz. Requisitos: R028, R042. Depende de: T014, T017. Verificación: export.spec: colores de cada modo en PNG y JPG. El PDF es una hoja carta horizontal con el calendario arriba y la tabla debajo, el código completo de los grupos y todos los salones, y sin marco blanco en oscuro. Los días son los del horario, sin la vista previa de una materia abierta. Con muchas materias sigue en otra hoja y no se corta. Lo que se crea o cambia queda documentado como dice T030.

## 24. T024 — Horario de invitado y sesión vencida (D187, D188)

- [x] 24.1 T024: state/guest-import.ts guarda en la cuenta el horario de invitado cuando hay una cuenta con el correo confirmado, sin cambiar session.ts. Si la sesión vence se abre «Ingresar» y al entrar vuelve el mismo horario. Requisitos: R044. Depende de: T014. Verificación: account.spec: cada escenario de R044, con el correo por confirmar, una cuenta anterior sin confirmar, una falla a la mitad y la página cerrada antes de terminar. La copia del navegador solo se borra cuando todo quedó guardado, y no quedan horarios a medias. Los horarios que la cuenta ya tenía no cambian. Lo que se crea o cambia queda documentado como dice T030.

## 25. T025 — Esperas, notas y avisos (D189)

- [x] 25.1 T025: Indicadores a los 300 ms, notas que se guardan solas y no se pierden, errores que se limpian al reintentar y avisos que no tapan las materias ni el calendario. Requisitos: R161. Depende de: T018, T020. Verificación: planner.spec y admin.spec: respuestas lentas y con error, y cada escenario de R161. Una nota que el servidor no guardó sigue ahí al volver a la vista. Lo que se crea o cambia queda documentado como dice T030.

## 26. T031 — Leer los horarios por columnas (D193)

- [x] 26.1 T031: extractor_horarios.py ubica cada palabra en su columna según la fila de títulos, y une los renglones de una misma celda. Cada hora sale con sede, edificio y salón. La lectura queda en una función que recibe las palabras ya extraídas, y extractor.ts traduce el código propio de un PDF sin títulos. Requisitos: R169. Verificación: Prueba del lector con palabras inventadas, sin pdfplumber: celda de varios renglones, docente vacío, clase por asignar, una fila que sigue en otra página y un PDF sin títulos. offer.e2e: un PDF sin esas columnas deja la carga como fallida, con su mensaje, y la oferta no cambia. El PDF de Ingeniería del 2025-1 da las mismas materias, los mismos 1.035 grupos y las mismas 4.942 horas que hoy, y ninguna palabra queda por fuera. Lo que se crea o cambia queda documentado como dice T030.

## 27. T032 — Qué dice el salón (D194)

- [x] 27.1 T032: normalizeOffer arma la sede y el salón desde las tres columnas, sin repetir. extractor-sample.json se vuelve a sacar con el lector nuevo y con docentes inventados, y las pruebas que usan ubicacion solo cambian la preparación de sus datos. Requisitos: R169. Depende de: T031. Verificación: Unitarias: sede y edificio iguales, edificio distinto, sede que Nexo no conoce y todo por asignar. offer-contract.unit: las claves nuevas y su paso por normalizeOffer. En el PDF de Ingeniería ningún salón repite palabras de su sede, y ninguna clase pierde la sede que tenía. Lo que se crea o cambia queda documentado como dice T030.

## 28. T033 — Los mismos grupos al volver a cargar (D195)

- [x] 28.1 T033: El código de un grupo sin código sale de sus horas. Antes de guardar, offer-import.ts reconoce los que ya estaban y les cambia el código sin cambiar su id, en dos pasos. Requisitos: R169. Depende de: T032, T008. Verificación: offer-reimport.e2e: una oferta guardada con los textos y los códigos de antes se vuelve a cargar. Quedan los mismos grupos, sin repetidos, con el salón y el docente corregidos, y cada horario guardado conserva los suyos. Dos grupos que intercambian su código, dos con las mismas horas y uno que cambió de horas. test:db: lo mismo en PostgreSQL real. Cargar otra vez no cambia nada. Con el PDF de Ingeniería completo, cargado antes con el lector de hoy: 1.035 grupos antes y después, con los mismos ids. Lo que se crea o cambia queda documentado como dice T030.

## 29. T034 — Clases seguidas y palabras enteras (D198)

- [x] 29.1 T034: calendarItems y groupGhosts juntan las clases seguidas de un mismo grupo, con una línea por hora si cambia el salón. El salón pega sus dos últimas palabras solo si la última es un número o una palabra muy corta. Vale para el calendario, la vista previa, el celular, la imagen y la impresión. Requisitos: R081, R036, R028. Depende de: T017, T019, T023. Verificación: Unitarias: mismo salón, salones distintos, sedes distintas, una hora libre en medio y un tramo que se cruza. calendar.spec y export.spec: un solo cuadro con el nombre una vez y cada hora con su salón, en el computador, a 360 px, en la imagen y en el PDF. Las tarjetas de grupo y la tabla de materias siguen con una línea por clase. Lo que se crea o cambia queda documentado como dice T030.

## 30. T035 — Botones junto al nombre y anchos (D199, D180)

- [x] 30.1 T035: Desde 1024 px el nombre y los botones van en la misma fila, y desde 1280 px también los créditos. La columna de materias pasa a 344 px, y a 320 por debajo de 1280. Requisitos: R081, R036. Depende de: T018, T019. Verificación: screens.spec: a 1024, 1280 y 1440 px, como invitado y con una cuenta, el nombre y los botones están en la misma fila, también con un nombre muy largo. El aviso de materias sin créditos registrados se lee completo en los tres anchos. groups.spec: con la columna de 320 px, las tarjetas con nombres largos y tres salones siguen completas. Lo que se crea o cambia queda documentado como dice T030.

## 31. T036 — Repartir el alto del calendario (D196)

- [x] 31.1 T036: format/fit.ts calcula el alto de cada hora y la letra más grande que cabe, y views/schedule/measure.ts cuenta los renglones con un canvas. Reemplazan el reparto de CalendarGrid. Los datos de las pruebas de navegador reciben salones tan largos como los del PDF. Requisitos: R081. Depende de: T032, T034, T035. Verificación: Unitarias de fit.ts: ninguna clase con menos de lo que necesita, la letra más grande que cabe, reparto parejo y el caso que no cabe ni con 9 px. calendar.spec: cada escenario de semana completa de R081, con todos los textos enteros y sin partir una palabra que quepa en su columna. Al agrandar o achicar la ventana, y si el navegador tiene una letra mínima, el calendario se vuelve a acomodar. Lo que se crea o cambia queda documentado como dice T030.

## 32. T037 — La vista previa cabe en sus horas (D197)

- [x] 32.1 T037: Al abrir una materia, sus grupos entran en el reparto con lo mínimo que necesitan. La vista previa usa la letra más grande con la que cabe completa. Se quita la regla que acortaba el nombre. Requisitos: R036, R081. Depende de: T036. Verificación: groups.spec y keyboard.spec: el nombre, el grupo, la sede y el salón se ven completos y dentro de sus horas, con cursor y con teclado. Pasar el cursor por todos los grupos no cambia el alto de ninguna hora ni desplaza nada. El calendario completo y el primer grupo se ven a 1280 por 800, con salones reales. Lo que se crea o cambia queda documentado como dice T030.

## 33. T026 — Guía visual (D192)

- [x] 33.1 T026: Escribir web/GUIA-VISUAL.md con los valores que quedaron, enlazada desde el README, y la prueba que la compara con tokens.css y con los componentes de web/src/ui/. Requisitos: R164. Depende de: T015, T016, T020, T021, T022, T023, T025, T034, T035, T037. Verificación: La prueba falla y dice cuál valor no coincide, o qué componente falta en la guía. La página de muestra tiene todos los componentes nuevos en los dos modos. La guía dice los tamaños y anchos de letra del calendario, y cuándo se usa cada uno. Lo que se crea o cambia queda documentado como dice T030.

## 34. T027 — Documentación

- [x] 34.1 T027: README: planes por número, los comandos plans:build y db:import-plans, las dos formas de cargar, el orden en una base que ya existe y la copia previa. También cómo se corrigen los salones de una oferta ya cargada. Requisitos: R164, R167, R168, R169. Depende de: T009, T013, T026, T033. Verificación: Seguir el README desde una base vacía llega a una búsqueda por plan con créditos. Ningún archivo nuevo trae datos personales, enlaces de sesión ni claves. Seguir esos pasos corrige los salones en una base que ya tenía la oferta.

## 35. T028 — Medidas y pantallas

- [x] 35.1 T028: Medir la carga con 3G (R060) y la búsqueda por HTTP con una oferta del tamaño real (R061). Medir el movimiento con el procesador seis veces más lento, después de las demás pruebas y sin nada más corriendo. Recorrer cada vista en los tres navegadores. Repetir en la interfaz ya programada la medida de los 120 horarios con salones reales. Requisitos: R036, R058, R081, R165. Depende de: T026, T037. Verificación: Mediana de cinco intentos de 200 ms o menos, y ninguna tarea de más de 50 ms durante el movimiento. Carga inicial de 200 KB o menos sin las fuentes, y dentro del tiempo de R060 con la letra nueva. Axe sin errores en cada vista y modo. Capturas revisadas en computador y a 360 px. Los 120 horarios se ven completos en los ocho tamaños de pantalla del técnico, sin textos cortados. Se anota la letra que usó cada uno.

## 36. T030 — Documentar el código

- [x] 36.1 T030: Se hace en cada tarea y aquí se revisa completo. `/** */` es para quien usa algo y va en todo lo que se exporta, salvo que el nombre ya lo diga todo; `//` es para quien lo modifica. El comentario dice lo que el código no muestra: por qué se hizo así, qué significa un null, si un límite se incluye y qué errores lanza. No repite el nombre ni cuenta el paso a paso. Cubre el servidor, los comandos, el módulo de los CSV, la migración, la interfaz y las pruebas de apoyo. Requisitos: R041, R163, R167, R168, R169. Depende de: T027, T028. Verificación: Se cuenta cuántos elementos exportados de los archivos nuevos o cambiados tienen comentario, y cada uno que no lo tiene se entiende por su nombre. Se lee cada comentario de los archivos cambiados contra el código: ninguno describe algo que ya no pasa. Swagger muestra la respuesta y todos los rechazos de cada ruta nueva o cambiada. El mapa del código del README incluye cada carpeta nueva.

## 37. T029 — Verificación final

- [x] 37.1 T029: Traer develop a la rama y resolver lo que haga falta. Copiar la base local, reconstruir Docker y cargar los planes. Correr todas las pruebas y recorrer la aplicación. Requisitos: R011, R014, R028, R036, R041, R042, R044, R056, R058, R081, R130, R131, R132, R135, R160, R161, R162, R163, R164, R165, R166, R167, R168, R169. Depende de: T005, T024, T027, T028, T030. Verificación: test:unit, test:e2e, test:db, web:test, web:test:browser y la política SDD pasan sobre el código final. Cada escenario del funcional tiene una prueba o una comprobación anotada. La base local conserva sus cuentas, horarios y materias después de la migración. openspec validate pasa, y el ensayo de archivado en una copia no deja requisitos repetidos.
