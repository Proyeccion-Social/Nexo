# Design

## Context

Feature 16-calendar-visible-days. El funcional (revisión 20) cambia R011, R014, R028, R036, R041, R042, R056, R081, R130 a R132 y R135, y agrega R044, R058 y R160 a R169. Están en `functional/functional.md`, `proposal.md` y los delta specs `planner-web`, `academic-catalog`, `offer-administration` y `design-system`.

Las decisiones D169 a D192 ya están programadas. La revisión 20 suma la lectura de los horarios (R169) y la semana siempre completa (R081 y R036): D193 a D199, más los cambios que indican D180, D181, D186 y D192.

**Base:** la rama está en `fc18cc7`, el mismo commit de `develop`, con las features 8, 9, 10, 13 y 14.

**Numeración:** la feature 14 llega hasta D168 y usa la migración `0007`. Esta empieza en **D169** y en la migración **`0008`**. La `0005` sigue reservada para la feature 12.

Siguen vigentes las decisiones hasta D168, salvo estas:

| Decisión | Qué cambia aquí |
| --- | --- |
| D012 (feature 6) | Cada hora trae `sede`, `edificio` y `salon` en lugar de `ubicacion` (D193) |
| D036, D042 (feature 11) | La letra es Archivo. Cada color se define una sola vez con sus dos valores (D185, D192) |
| D045 | Días visibles, acomodo y teclado (D179, D180) |
| D046 | Lo exportado sale en el modo que se usa (D185, D186) |
| D053, parte de la interfaz | Las materias ya no van debajo del calendario (D180, D181). La parte del servidor no cambia |
| D056 a D059 (feature 8) | Varias sedes y varios planes (D172) |
| D062 | El tipo admite un valor más (D169) |
| D063 (feature 8) | La sede sale de su columna y no del comienzo de un texto. Los lugares son los mismos (D194) |
| D161, D162 (feature 14) | El lector acepta `PROPEDEUTICA`. La función que decide los cambios se conserva, revisa uno o varios archivos y sugiere cómo resolver cada caso (D176) |
| D163 (feature 14) | Las rutas reciben uno o varios archivos y el número de cada plan en lugar de la versión, y desaparece `CREDITS_DECISION_REQUIRED` (D176) |
| D168 (feature 14) | La pantalla recibe uno o varios archivos, identifica cada plan por su número y trae marcada la sugerencia de cada caso (D177) |

Estado que condiciona el diseño:

- `study_plans` distingue los planes con `version` (`ANTIGUO` o `NUEVO`), única por carrera. La carga de la oferta une todas las materias con el `NUEVO`, y la de planes escribe en la versión que se elija.
- `plan_prerequisites` cuelga de `plan_subjects`: al quitar una materia de un plan se borran solos sus requisitos en ese plan.
- Toda escritura de materias o planes toma antes el mismo bloqueo, `lockCatalog` (D164).
- Las cuentas guardan un `study_plan_id`, y la API pública usa ese mismo número en `studyPlanId`. Conservarlo evita tocar cuentas y horarios.
- Volver a cargar `migrations/seed/reference.sql` reescribe el nombre de las carreras. Si no se corrige ahí, cada arranque de Docker desharía los nombres nuevos.
- El código que Nexo le pone a un grupo que el PDF trae sin código sale de sus horas y sus salones. Al corregir los salones cambiarían 66 de los 73 que hay en Ingeniería.
- `subjects.credits = 0` significa «sin registrar» y no cuenta para el tope de 21.
- El servidor recibe un cambio de horario por petición. No existe una ruta para guardar varios bloques o un horario completo.
- La CSP no admite estilos en línea dentro del HTML. Sí admite los que pone el código por el DOM y las animaciones del navegador.
- `git status` ignora en este equipo cualquier carpeta llamada `planes/`. Los CSV van en una con otro nombre, para que no se queden por fuera sin aviso.

### Pruebas previas

Se hicieron en copias temporales, fuera del repositorio, con los 136 CSV de prueba. Las tres primeras son del 25-dic-2026, en un PostgreSQL 16 temporal, con el código de la feature 14 adaptado a los planes por número. Las demás de base de datos usan PostgreSQL en memoria y una oferta inventada del tamaño real (2.325 materias, 6.043 grupos y 11.944 clases).

| Prueba | Resultado |
| --- | --- |
| Migración sobre una base con las dos versiones de Sistemas y una cuenta en la antigua | 12 ms. La cuenta y las materias de las dos quedan en la carrera, y la fila conserva su número interno |
| Cargar los planes con el código de la 14 | 2,3 s: 135 planes, 13.626 filas y 6.596 prerrequisitos. Queda por fuera el 270, donde una materia se exige a sí misma, que D174 ya omite al armar |
| Cargarlos otra vez | 3,2 s. Solo cambió un requisito, porque su materia llegó en un archivo posterior: por eso D176 revisa todos juntos |
| Cargar un plan y después unos horarios con `0004` donde el plan traía `4`, con el código de la 14 sin cambios | Quedan dos materias: una con los créditos y otra con los grupos |
| Una fila con el código de otra materia, con el código de la 14 sin cambios | Avisa, y al confirmar le quedan los créditos de otra |
| Comparar los CSV con el PDF de horarios de Ingeniería del 2025-1, leído con el extractor de Nexo | 287 de 288 códigos coinciden, 286 con el mismo nombre. Ninguno empieza por cero |
| Tamaño de los 136 CSV, y de su revisión | 0,7 MB. La revisión completa son 4,3 MB, y sin el detalle de las filas, 20 KB |
| Buscar por el plan 335 / por la carrera 020 | 3 ms / 4 ms |
| Buscar con diez planes y tres sedes | 7 ms |
| Buscar con todas las opciones marcadas y diez sedes | 45 ms |
| Recorrer todas las páginas | Cada materia sale una vez, y la cantidad coincide con el total |
| Sedes de todas las carreras | 7 ms |
| Reglas de carreras y de vigentes, sobre las 66 carreras y los 139 planes | Ningún caso queda sin resolver. Aplicarlas dos veces da lo mismo |
| Requisitos imposibles en el SGA | Una materia se exige a sí misma (8288, plan 270), y hay dos ciclos (planes 301 y 380) |
| Montar la hoja de impresión justo antes de imprimir | Chrome la incluye en el PDF, y se retira al terminar |
| Modo claro u oscuro por zona de la página | Funciona solo si se le dice a Vite para qué navegadores compila. Con sus valores por defecto, la hoja sale en el modo equivocado |
| Letra angosta en la imagen exportada | Funciona: un nombre de 164 px pasa a 115 px |

Los tiempos de la base sirven para comparar, no reemplazan la medición de R061.

Las de la revisión 20 son del 26-dic-2026, con el PDF de Ingeniería del 2025-1 (341 páginas, 1.035 grupos y 4.942 horas). Las de pantalla usan 120 horarios armados al azar con sus grupos y un prototipo puesto encima de la interfaz.

| Prueba | Resultado |
| --- | --- |
| Leer por columnas | Mismas materias, grupos y horas que hoy. Las 341 páginas traen los títulos en el mismo lugar, y no queda ningún renglón sin fila. Tarda 15 s, igual que hoy |
| Tomar la sede solo de su columna | Igual en 4.934 horas. En las otras 8 aparece Aduanilla de Paiba, que hoy se pierde |
| Reconocer por sus horas los 73 grupos sin código | Los 73, sin ninguna confusión |
| Ver la semana completa con una materia abierta, en ocho tamaños de pantalla de 1024 por 768 a 1920 por 950, y sin ninguna abierta en tres de ellos | Los 120 caben, sin textos cortados |
| Letra más pequeña que hizo falta, con seis materias y ninguna abierta | 13 px a 1280 por 800, 12 px a 1366 por 650 y 11 px a 1024 por 768 |
| La misma, con siete materias entre las 6 y las 22 y una abierta | 12 px a 1280 por 800, 10,5 px a 1366 por 650 y 9 px a 1024 por 768 |
| Contar renglones con el canvas, contra lo que dibuja Chrome | Igual en 19.509 de 19.530 casos. Contó de menos en uno |
| Tiempo del cálculo con el procesador seis veces más lento | 7 ms, y 125 ms la primera vez, mientras mide las palabras. Dibujando en la página son 237 ms, y hasta 1,5 s |

### Cómo se evitan los conflictos

Las features 9, 10, 13 y 14 ya están en `develop` y en esta rama, así que los choques que se habían ensayado con ellas ya no existen. Quedan estas reglas:

1. **Se trae `develop` a la rama** antes de cada bloque de trabajo y antes de archivar.
2. **Se archiva al final.** Al archivar, cada feature agrega requisitos al final de las mismas specs: hacerlo con `develop` al día evita ese choque.
3. **La feature 12 empieza cuando la 16 esté en `develop`.** Las dos cambian el calendario, la búsqueda y las materias.
4. **La 15 empieza cuando esta esté en `develop`:** mueve el extractor de los PDF de horarios, y esta cambia cómo lee y qué entrega (D193).
5. **Quien hizo la 14 tiene que saber qué le cambia esta**, incluida la lectura de los horarios, antes de que se programe, para no trabajar los mismos archivos a la vez.
6. **`pnpm-lock.yaml` nunca se arregla a mano.** Si choca, se toma el de `develop` y se corre `pnpm install`.

Lo que ya está en `develop` y se respeta:

| Archivo | Qué trae | Qué hace esta feature |
| --- | --- | --- |
| `src/offer/plan-csv.ts`, `plan-changes.ts`, `study-plan-import.ts`, `study-plan.controller.ts` | La carga de planes de la 14 | La amplía (D176). No hay otra aparte |
| `web/src/views/admin/PlansPage.tsx`, `PlanPreviewPanel.tsx`, `web/src/format/plans.ts` | Su pantalla | D177 |
| `src/offer/offer-import.ts` | La carga de horarios, con el bloqueo común | Usa la carrera completa, busca sin ceros (D169, D176) y reconoce los grupos sin código (D195) |
| `scripts/pdf-extractor/extractor_horarios.py`, `src/offer/extractor.ts`, `src/offer/offer-normalize.ts` | La lectura de los horarios | La cambian D193 y D194. Las pruebas que usan `ubicacion` solo cambian la preparación de los datos |
| `web/src/state/session.ts` | Sesión renovable y correo confirmado | Nada: D187 escucha la sesión desde otro archivo |
| `web/src/main.tsx` | Avisa cuando la sesión vence | Abre «Ingresar» en ese momento (D188) |
| `web/src/api/client.ts` y `types.ts` | Rutas y tipos de cuenta, reportes y planes | `searchSubjects`, los tipos del catálogo y el número del plan |
| `web/src/views/frame/Header.tsx`, `frame.module.css` | Menú de la cuenta | Navegación centrada en tres columnas. El menú queda en la de la derecha |
| `web/src/ui/Dialog.module.css`, `views/account/*` | Diálogos y formularios nuevos | Salida animada y etiquetas, desde los componentes comunes (D183, D191). Los nuevos las heredan |
| `web/src/views/frame/Footer.tsx` | En el celular deja 88 px para la barra «Buscar materias» | No se toca. Si esa barra cambia de alto, se ajusta ese espacio |
| `src/offer-search/offer-search.repository.ts` | La marca `openReport` de cada grupo | La consulta de materias. El detalle de grupos solo recibe varias sedes |

## Goals / Non-Goals

**Goals:**

- Un plan de estudios se identifica como en la universidad, sin cambiar las cuentas ni los horarios guardados.
- Armar y cargar los CSV se puede repetir con el mismo resultado, y ninguna persona corrige datos: todo sale de reglas, que en la pantalla se presentan como sugerencias.
- Una sola regla en el servidor dice qué materias tiene un plan, con qué tipo y en qué semestre.
- La semana se ve completa en el computador, con cualquier horario y con materias abiertas, y sin quitar ningún dato.
- El calendario no se mueve en el computador, y lo que cambia de lugar lo hace con animaciones que no recalculan la página.
- Cada valor visual vive en un solo lugar, y la guía se comprueba contra él.

**Non-Goals:**

- Rutas HTTP para elegir el plan vigente o administrar carreras, y mostrar los prerrequisitos en el planificador (feature 12).
- Guardar varios bloques en una sola petición, deshacer, más filtros y más páginas de resultados (feature 12 en adelante).
- Reconocer lugares nuevos en la carga de la oferta.
- Librerías nuevas de animación, de CSV o de HTML.

## Decisions

### D169 — Un plan es una fila con número, y la carrera completa es la fila sin número

`migrations/0008_study_plan_numbers.sql`, en una transacción:

| Cambio | Detalle |
| --- | --- |
| `study_plans.number` | Entero mayor que 0. **Vacío = la carrera completa**, que es la fila que ya existe hoy |
| `study_plans.is_current` | Plan vigente. Falso por defecto |
| `study_plans.incomplete_to` | Último semestre que trae un plan incompleto, de 1 a 12 |
| `study_plans.version` | Se quita, con su restricción |
| `plan_subjects.elective_type` | Admite también `PROPEDEUTICA` |
| `subjects.common_elective` | La materia está en la lista común de electivos extrínsecos |

- **Antes de quitar `version`**, las materias de una fila `ANTIGUO` que no estén en la `NUEVO` pasan a ella con sus prerrequisitos, y también sus cuentas. Luego la fila se borra. Si una carrera solo tiene la `ANTIGUO`, esa fila queda como la carrera. No cambia el número interno de ninguna fila que se conserva.
- **Sin repetidos:** `UNIQUE (code, number)` para los planes, y un índice único parcial, `(code) WHERE number IS NULL`, para la carrera. No se usa `NULLS NOT DISTINCT`, porque exige PostgreSQL 15 y no hace falta.
- **Estados imposibles:** una restricción impide que un plan sea vigente e incompleto a la vez, y que la carrera completa sea cualquiera de los dos.
- **`plan_prerequisites`** se usa como la dejó la feature 14. El requisito puede ser una materia que no está en ese plan (decisión 98 del funcional).
- **Buscar una fila por su número** se escribe `number = $2` con `NULLS LAST`, o `IS NOT DISTINCT FROM`. En PostgreSQL, `ORDER BY number = $2 DESC` pone primero la fila sin número, y la carga creería siempre que el plan es nuevo. Pasó en el ensayo.
- `name` guarda el nombre de la carrera en la fila sin número, y el del plan en las demás, por ejemplo «Artes Musicales (Composición)». `faculty` es el mismo en todas.

La carga de la oferta (`src/offer/offer-import.ts`) y el proyecto dueño de un grupo (`offer-search.repository.ts`) usan la fila sin número en lugar de `version = 'NUEVO'`.

Se descartó una tabla `careers` aparte. Es más limpia en el papel, pero cambiaría el número que guardan las cuentas y el que reciben la búsqueda y `/me/study-plan`.

### D170 — Una sola regla para saber qué trae un plan

`src/catalog/plan-members.ts` arma el fragmento SQL que dice, para uno o varios planes, qué materias tienen, con qué tipo y en qué semestre. Lo usan la búsqueda, `findGroups` (el tipo que se ve en un horario), `/catalog/study-plans/:id/subjects` con sus prerrequisitos (R134) y el progreso. Hoy cada uno hace su propia unión con `plan_subjects`.

1. **Expandir:** un plan con número es él mismo. Una carrera completa es su fila más todos sus planes.
2. **Escoger el plan guía**, el que manda en el orden, el tipo y el semestre:

| Se pide | Plan guía | Orden de las materias |
| --- | --- | --- |
| Un plan por su número | Ese | Por su semestre, como hoy |
| Una carrera con un solo plan vigente | El vigente | Por su semestre. Las que no están en él, al final |
| Una carrera con varios vigentes o ninguno | Ninguno | Por nombre |
| Una carrera que aún no tiene planes con número | Su propia fila | Como hoy: por semestre si alguien lo cargó antes de este cambio, y si no, por nombre |
| Dos o más opciones | Ninguno | Por nombre |

3. **Tipo, semestre y prerrequisitos:** los del plan guía. Si la materia no está en él, o no hay guía, se dan solo cuando coinciden en todos los planes que la traen; si no, `null`, o una lista vacía en los prerrequisitos.
4. La fila de la carrera completa no opina si algún plan con número trae la materia, porque lo que cargan los horarios no dice tipo ni semestre.
5. **Electivas de la lista común:** `common_elective` da `EXTRINSECA` cuando no se pide un plan, o cuando la materia solo llega por la fila de la carrera. En un plan con número manda su CSV, también si dejó el tipo vacío.

El orden conserva los valores de la feature 8 (semestre, 100 para electivas y 200 para las que no tienen semestre) y agrega 300 para lo que no está en el plan guía. Una materia propedéutica se ordena por su semestre.

### D171 — Catálogo: planes, vigentes y sedes

`GET /api/v1/catalog/study-plans` sigue siendo una lista plana y pública. Cada elemento pierde `version` y gana cuatro campos:

```json
{ "id": 4, "code": "020", "name": "Ingeniería de Sistemas", "faculty": "Facultad de Ingeniería",
  "number": null, "current": false, "incompleteTo": null, "campusIds": [1, 3] }
```

- La carrera es el elemento con `number: null`, y sale una sola vez. Sus planes van enseguida, con el vigente primero.
- `campusIds` sale de una consulta sobre los grupos que abre cada carrera (`project_code`) y las sedes de sus clases. No hay tabla ni copia: al cargar otra oferta cambia solo. `semesterId` es opcional y, por defecto, el activo.
- Todos los planes de una carrera llevan la misma lista. Vacía significa que no se conoce ninguna, y la interfaz lo dice.

Se descartó anidar los planes dentro de la carrera: obligaría a cambiar a todos los que ya leen esta lista, y `studyPlanId` acepta cualquiera de los dos.

### D172 — Varias sedes y varios planes en la búsqueda

`GET /api/v1/catalog/subjects` conserva los nombres `campusId` y `studyPlanId`. Ahora aceptan uno o varios números separados por comas, igual que ya lo hacen los días y los grupos: `studyPlanId=12,15&campusId=1,3`. Hasta 300 planes y 100 sedes, sin repetir.

- **Una sola consulta**, como en D058: la lista de materias de D170 reemplaza la unión con `plan_subjects`, y la sede pasa de `=` a `= ANY(...)`. Las materias se agrupan por su número, así que ninguna sale ni se cuenta dos veces.
- **`type`** busca entre todos los tipos que la materia tiene en los planes pedidos, y acepta `PROPEDEUTICA`. Sigue exigiendo un plan.
- **`campusStatus`** compara la clase con el conjunto de sedes pedidas.
- **Cursor:** la huella usa las listas ordenadas, y el máximo del orden pasa de 200 a 300. Un cursor anterior al cambio se rechaza, como cualquiera de otra búsqueda.
- `scripts/measure-offer-search.mjs` agrega cuatro casos: una carrera, diez planes, diez planes con tres sedes, y todo marcado.

### D173 — El módulo que arma los CSV

Tres partes, como la carga de los horarios:

| Parte | Archivo | Qué hace |
| --- | --- | --- |
| Lee | `scripts/plan-extractor/extractor_planes.py` | Convierte las páginas guardadas en datos crudos (JSON) |
| | `src/study-plans/plan-reader.ts` | La interfaz `PlanReader` y el subproceso, con el mismo Python de los horarios |
| Ordena | `src/study-plans/plan-normalize.ts` | Funciones puras: aplica las reglas de D174 y D178 |
| Escribe | `src/offer/plan-csv.ts`, de la feature 14 | Gana la función que escribe el CSV, junto a la que ya lo lee: el formato queda en un solo archivo |
| Carga | `src/offer/`, de la feature 14 | D176 |

- **Comandos:** `pnpm run plans:build <carpeta de páginas>` y `pnpm run db:import-plans [archivo…]`.
- **Lectura de las páginas:** solo con la biblioteca estándar de Python, para que corra también en la CI. No lee PDF.
- **Lo que sale del lector** es una lista cerrada: código, nombre y facultad de la carrera, número y nombre del plan, créditos declarados, semestres con su total, materias y requisitos. Ningún enlace, nombre de persona ni otro texto de la página pasa de ahí.
- **`plans:build` no usa la base de datos.** Lo que depende de los horarios (nombres y ceros a la izquierda) se resuelve al cargar, contra la base de cada quien.
- **Si falta una página o no se puede leer**, termina con error y no escribe nada. Así nunca reemplaza archivos buenos por unos a medias.
- **Los dos scripts del navegador** quedan en `scripts/sga/`. Guardan páginas en una carpeta del equipo, y no piden ni leen la clave.

Se descartó leer las páginas desde Node: no trae un lector de HTML, y agregaría una dependencia. Python sí lo trae, y Nexo ya lo usa para los horarios. El lector de prueba ya leyó las 139 páginas de planes.

### D174 — Reglas al armar

| Caso | Qué se hace |
| --- | --- |
| **Plan vigente** | El plan completo de número más alto de la carrera |
| Carrera con énfasis | Si el nombre de ese plan no es el de la carrera, también son vigentes los demás planes completos con otro nombre y un número a menos de 10 del suyo. De cada nombre, solo el más alto |
| Suma menor al 90 % de lo que declara el plan | «Incompleto», con el último semestre que trae. Nunca vigente |
| No declara un total | No se evalúa ni es vigente. Es el caso de las oficinas |
| Créditos de un semestre distintos al total del reporte | Estado «no cuadra», con los dos valores. Se escribe su CSV, pero no se carga ni es vigente |
| Sin materias | Estado «sin materias». No hay CSV |
| «Electivo» a secas | `INTRINSECA`, anotado como deducido, esté o no en la lista común |
| Componente propedéutico | `NINGUNA` si la carrera es profesional, `PROPEDEUTICA` si es una tecnología |
| Una materia que se exige a sí misma | Se omite ese requisito y se avisa |
| Dos o más que se exigen en círculo | Se dejan como están en el SGA y se avisa |
| Requisito que no exige haber aprobado la materia | Se guarda como los demás y se avisa |

- **Los énfasis salen del nombre del plan.** Artes Escénicas tiene hoy el 317 y el 318, y antes el 311 y el 312, con los mismos nombres: por eso solo quedan los dos nuevos. La distancia de 10 separa los planes que se crearon juntos de los de otra época. Con las páginas de hoy da un vigente en 58 carreras y varios en tres: Artes Musicales, Artes Escénicas y su código anterior, la 097.
- **Un plan incompleto se completa solo:** al repetir el proceso con páginas nuevas pasa del 90 %, y como es el de número más alto queda vigente.
- **Los avisos solo informan.** Ninguno espera una respuesta.

### D175 — Los archivos en el repositorio

```text
data/study-plans/
  README.md                    cómo repetir el proceso, paso a paso
  carreras.csv                 la lista de carreras (D178)
  planes.csv                   la lista de planes
  avisos.csv                   lo que se dedujo o llamó la atención, solo para consultar
  plan-020-335.csv …           un archivo por plan
  electivos-extrinsecos.csv
```

- **Todos los CSV los escribe el módulo.** No hay archivos de ajustes ni de correcciones. Si alguien edita uno, el cambio se pierde la próxima vez, y el README lo dice.
- `planes.csv` trae, por plan: carrera, número, nombre, vigente, estado (listo, incompleto, no cuadra o sin materias), hasta qué semestre llega, créditos declarados y leídos, y fecha.
- Con las mismas páginas, el resultado es idéntico byte a byte. La fecha es la de las páginas, no la del día en que se corre. Así, un cambio en el repositorio siempre es un cambio en los datos.
- `.dockerignore` admite `data/`, para poder cargar los planes desde el contenedor.
- Las páginas guardadas no se suben: `.gitignore` excluye los `.html` de `data/`.

### D176 — Una sola carga, para la pantalla y para el comando

Es la de la feature 14, ampliada:

| Archivo de `src/offer/` | Se conserva | Cambia |
| --- | --- | --- |
| `plan-csv.ts` | La lectura y los errores por línea | Acepta `PROPEDEUTICA`, también escribe (D173), y una materia que se exige a sí misma deja de ser un error de lectura |
| `plan-changes.ts` | Una función pura decide todo, sin base de datos (D162) | Revisa uno o varios archivos y devuelve los casos con su sugerencia, además de lo que sale del plan |
| `study-plan-import.ts` | Vista previa con `token`, todo o nada, y el bloqueo común (D163, D164) | Busca y crea cada plan por su número, recibe varios archivos y quita del plan lo que el archivo no trae |
| `study-plan.controller.ts` | Las dos rutas | Reciben `files`, `targets` y `choices` en lugar de `file`, `version` y `decisions` |
| `plan-lists.ts`, nuevo | | Las listas de carreras, de planes y de electivos extrínsecos |

**Casos con sugerencia.** Cada uno trae un identificador estable (plan, clase y código), las opciones, la sugerida y la elegida:

| Caso | Sugerencia | Otra opción |
| --- | --- | --- |
| Créditos distintos | Los registrados: los de Nexo o los de un archivo anterior de la misma carga | Los del archivo |
| Código que solo difiere en los ceros | El de Nexo. Si hay varios, el único que comparte nombre; si no hay uno solo, no cargar | Cualquiera de los otros parecidos, o no cargar |
| Dos filas que son la misma materia | La del código igual al de Nexo, o la primera | La otra |
| Nombre sin ninguna palabra en común | No cargar la fila ni sus prerrequisitos | Cargarla con el nombre de Nexo |
| Ciclo | Guardarlo | No guardar los prerrequisitos del archivo que lo forman |
| Materia que se exige a sí misma | Cargarla sin ese prerrequisito | No cargarla |
| Materia del plan que el archivo no trae | Sacarla del plan | Dejarla |

**Sin decisión:**

| Dato | Regla |
| --- | --- |
| Créditos en 0 | Se escriben los del archivo |
| Campo vacío en el CSV | No borra el que ya estaba |
| Nombre escrito de otra forma en Nexo | Es la misma materia si los dos comparten una palabra importante. Se conserva el de Nexo y se avisa |
| Prerrequisito | El código idéntico, o el único que solo difiere en los ceros. Si no existe ni en Nexo ni en los archivos, se avisa y no se guarda |
| Materia que Nexo no tiene | Se crea con el código y el nombre del CSV, y se avisa |
| Materia que sale de un plan | No se borra, y si los horarios la traen sigue en la carrera completa |

**Palabra importante:** una de cuatro letras o más, sin tildes ni mayúsculas, fuera de los paréntesis y sin contar conectores. Se comparan las cuatro primeras letras, para que «PROG. ORIENTADA A OBJETOS» y «Programación Orientada a Objetos» sean la misma. Es una regla amplia a propósito: el código ya identifica la materia, y el nombre solo sirve para detectar un código equivocado.

**Uno o varios archivos:**

1. El plan de cada archivo sale de su nombre, `plan-<carrera>-<número>.csv`. Lo decide el servidor. `targets` lleva la carrera y el número de los que no lo dicen. Dos archivos del mismo plan son un error en los dos.
2. Una sola consulta trae lo que Nexo sabe de todas las materias. Los archivos se revisan siempre por carrera y número, sin importar en qué orden se eligieron, y cada uno cuenta con lo que dejan los anteriores. Un prerrequisito puede estar en cualquiera de ellos.
3. Una sola transacción guarda todo. Un archivo con errores sale en la revisión, pero se queda por fuera de la carga.
4. **Cambiar una opción** vuelve a pedir la revisión con `choices`, porque puede cambiar el resultado de otro plan. El `token` cubre los archivos, los casos y lo elegido: solo se puede confirmar lo que se vio.
5. **La respuesta** trae por plan los totales, los casos y los errores. El detalle de las filas se pide con `detail`, para un archivo a la vez, y con un solo archivo viene incluido. Los 136 CSV pesan 0,7 MB, pero su detalle completo sería una respuesta de 4,3 MB, casi el tope de 4,5; sin él son 20 KB más los casos.
6. **Límites:** 200 archivos, 1 MB cada uno y 4 MB entre todos, por el tope de 4,5 MB de cada petición.

`CREDITS_DECISION_REQUIRED` ya no existe: siempre hay una opción marcada.

Se descartó revisar y confirmar cada archivo por separado desde la interfaz. Las carreras comparten materias, así que guardar el primero cambiaría la vista previa de los demás y todos responderían `PLAN_PREVIEW_CHANGED`.

**El comando** `db:import-plans` usa esa misma carga y deja todas las sugerencias como vienen. Sin archivos, carga todo lo que `planes.csv` marca como listo o incompleto. Con archivos, solo esos. No pregunta nada y termina con un resumen.

1. **Carreras** (D178) y **electivos extrínsecos**, cada uno en su transacción.
2. **Todos los planes**, en una transacción. Uno con errores no se carga, y los demás siguen.
3. **Las marcas** de vigente y de incompleto, y el nombre de cada plan, salen siempre de `planes.csv`, también para los que ya estaban cargados. Un plan que no está en esa lista, por ejemplo uno subido desde la pantalla, queda sin marcar.

Un plan que no cuadra no se carga aunque se pida por su nombre. El resumen dice qué se cargó, qué no y por qué, cómo se resolvió cada caso, las materias sin tipo, las que no se ofrecen este semestre y las de la carrera que no están en ningún plan. El comando termina con error si algún archivo no se pudo cargar. Repetirlo no cambia nada. No corre solo al levantar Docker: se ejecuta a mano, como la oferta, y el README lo explica.

**Horarios que llegan después de los planes:** hoy la carga de la oferta busca el código idéntico, así que un `0004` nuevo queda aparte del `4` que creó un plan. Se comprobó: una materia queda con los créditos y la otra con los grupos. Antes de agregar materias, `offer-import.ts` busca también sin los ceros de la izquierda. Si hay una sola materia así, le pone el código como viene en los horarios y conserva sus créditos y sus planes.

Se descartó hacer una carga nueva solo para el comando: habría dos juegos de reglas para los mismos datos, y tarde o temprano darían resultados distintos.

### D177 — La pantalla «Planes de estudio»

Se conserva `/admin/planes`, con su revisión antes de guardar y estos cambios:

- **El campo de archivo admite varios.** Debajo salen los elegidos, con la carrera y el número que dice su nombre. El que no los dice muestra ahí mismo la lista de carreras y un campo para el número. Cada uno se puede quitar.
- **Una sola revisión:** arriba, cuántos planes se cargan, cuántos no y cuántos casos hay. Después, un panel por plan. Con un solo archivo se ve como hoy.
- **Los casos van primero** en cada panel, con el mismo grupo de opciones que hoy tienen los créditos. La sugerida viene marcada y dice «Sugerido». Al cambiar una, la revisión se actualiza y el foco se queda en ella.
- **Abiertos o cerrados:** con varios archivos, los planes con casos o errores empiezan abiertos. Los demás muestran su resumen, y su detalle se pide al abrirlos.
- **El botón** dice cuántos planes se van a cargar, por ejemplo «Aplicar a 5 planes». Si ninguno cambia nada, no aparece y se dice.
- `planName` escribe «020 · Ingeniería de Sistemas, plan 335», y «Propedéutica» se suma a los tipos. Las carreras salen de los elementos sin número del catálogo, así que ya no hay que quitar repetidas.
- La sección «Cargar un plan de estudios» del README explica las dos formas de cargar. `plan-ficticio.csv` se queda en las pruebas.

### D178 — Una sola lista de carreras

`data/study-plans/carreras.csv` es la única lista de carreras: código, nombre, facultad, clase, código en el SGA y a cuál repite. De ahí sale `migrations/seed/reference.sql` (`scripts/generate-demo-seed.mjs` la lee, en lugar de tenerla escrita). Una prueba falla si dejan de coincidir.

El módulo la actualiza comparándola con la lista del SGA. Empieza con las 66 carreras que Nexo tiene hoy:

| El código está en | Regla | Hoy |
| --- | --- | --- |
| Las dos listas, con el mismo nombre | Se conserva el de Nexo, sin el «(plan …)» | 50 |
| Las dos listas, con otro nombre | Queda el del plan más nuevo del SGA, que sí trae tildes. Si ese nombre incluye el énfasis, solo la parte de la carrera | 8 |
| Solo el SGA, y una carrera que solo está en Nexo tiene el mismo nombre y la misma facultad | Es la misma. Queda el código de Nexo, y se anota el del SGA | 2 |
| Solo el SGA, sin ninguna así | Se agrega | 6 |
| Solo Nexo, con el mismo nombre y la misma facultad que una que está en las dos | Se anota a cuál repite | 6 |

- **Mismo nombre:** las mismas palabras, sin tildes, mayúsculas, conectores, siglas ni lo que va entre paréntesis. Se compara contra la lista del SGA y contra los nombres de los planes.
- **Facultad:** la que ya tienen en Nexo las demás carreras de esa facultad del SGA. Se comprobó que cada una de las siete corresponde a una sola.
- **Clase:** oficina si ninguno de sus planes declara créditos, tecnología si su nombre empieza así, y profesional las demás. En las 61 carreras coincide con la duración: las 15 tecnologías tienen hasta seis semestres y menos de 130 créditos, y las otras no.
- **Más de una candidata:** no se elige ninguna. La carrera del SGA se agrega con su código, y sale en los avisos. Hoy no pasa.
- La carga corrige el nombre y la facultad en todas las filas de un código, y agrega las carreras que falten.
- Una carrera repetida se borra solo si no tiene grupos en ningún semestre, ni cuentas, ni planes con número. Si algo la usa, se conserva y sale en el resumen. Por eso no hace falta saber de antemano si el 030, el 168, el 169, el 309, el 675 y el 676 están en uso.
- La base de demostración pasa a tener la carrera 020 con los planes 335, vigente, y 205, en lugar de «nuevo» y «antiguo».

### D179 — Días visibles

`visibleWeek` (`web/src/format/week.ts`) devuelve del primer al último día ocupado, o de lunes a viernes si no hay ninguno. La regla de las horas no cambia. Quien la llama decide qué entra:

| Uso | Qué cuenta |
| --- | --- |
| Calendario de la semana | El horario, los grupos de las materias abiertas y el bloque que se está armando |
| Selector de un día, en el celular | Solo el horario |
| Imagen e impresión | Solo el horario |
| Mientras se arrastra un bloque | Los siete días |
| Ejemplo de la página de inicio | Sus seis días fijos |

- **Teclado:** las flechas se mueven entre los siete días, no entre los visibles. El destino pendiente cuenta como ocupado, así que su columna aparece con el bloque y el foco sigue en él.
- **Arrastre:** los siete días aparecen al pasar el umbral que distingue un clic de un arrastre. El día sale de la columna que está bajo el cursor. La hora sale de cuánto se movió el cursor hacia arriba o hacia abajo desde el comienzo. Así se corrige el salto de una hora que mostró la prueba del funcional.

### D180 — Acomodo del planificador

| Ancho | Columna de materias | Calendario |
| --- | --- | --- |
| 1440 px o más | 408 px | El resto del ancho |
| 1280 a 1439 px | 344 px | El resto |
| 1024 a 1279 px | 320 px | El resto |
| 768 a 1023 px | Debajo del calendario. La búsqueda abre una hoja | Semana |
| Menos de 768 px | Igual | Un día, con selector |

- Desde 1024 px, el planificador mide lo que queda de pantalla bajo la cabecera. La columna y el calendario tienen cada uno su desplazamiento. Las horas se reparten el alto disponible según D196.
- Las dos pestañas usan `Tabs` de Radix, que ya está instalado. Las dos quedan montadas, para que cada una conserve su lugar y sus materias abiertas al cambiar.
- `Workspace.tsx` se divide en `CalendarPane` (créditos, herramientas y calendario), `MySubjects` (fichas y notas) y `SearchPane`.
- La tabla de materias se conserva para la impresión y para la vista de un horario en «Mis horarios».
- La cabecera pasa a tres columnas, `1fr auto 1fr`: la navegación queda centrada tenga lo que tenga a los lados.

### D181 — Una ficha y una tarjeta

- `SubjectCard` sirve para «Mis materias» y para la búsqueda. El botón que abre la ficha se extiende sobre toda ella, y el color y «Quitar» quedan por encima. Hay un solo control por acción, sin botones dentro de botones.
- `format/groupCard.ts` convierte un grupo en las partes de su tarjeta: docente, sede y una línea por clase. Junta lo repetido y no omite ningún salón. Ya admite varios docentes, aunque hoy llega uno.
- Con la columna de 320 px las tarjetas siguen completas, con nombres largos y tres salones.
- Las materias abiertas se guardan en el estado del planificador. Desde 1024 px son varias. En anchos menores es una, y entre 768 y 1023 px pasa al primer puesto.
- Un clic en una clase del calendario cambia a «Mis materias», abre su ficha y desplaza la columna lo justo.
- El detalle de cada materia se pide una vez y se guarda mientras no cambie el horario, como hoy. Pasar el cursor no hace solicitudes.
- «Propedéutica» se suma a las etiquetas de tipo, con icono, texto y su aclaración.

### D182 — Buscador y filtros

- `SearchBar` tiene el campo y el botón de filtros, y `FilterPanel` los dos renglones. Los dos son una sola pieza.
- **Acompañar la lista:** la pieza va en un riel dentro de la lista, con `position: sticky`. El navegador la mueve junto con el contenido, y el código solo interviene cuando cambia la dirección, para fijar desde dónde vuelve a salir. Por eso va siempre a la velocidad de la lista. Con los filtros abiertos, el riel queda fijo arriba.
- `ui/MultiSelect.tsx` es la lista de varias opciones, con buscador. Sigue el patrón de lista con selección múltiple de ARIA, y mide lo mismo con diez opciones que con sesenta. `Combobox` queda para los campos de una sola opción.
- `state/search.ts` guarda `campusIds`, `studyPlanIds`, el total y si está buscando. Al empezar una búsqueda conserva los resultados anteriores hasta que lleguen los nuevos.
- **Sedes de la carrera:** la interfaz junta los `campusIds` de los planes marcados (D171), sin calcular nada más. Si una sede marcada ya no está, la quita y avisa. Si ninguna carrera marcada tiene sedes conocidas, ofrece todas y lo dice.

### D183 — Movimiento

`ui/motion.ts` reúne las animaciones, con la API del propio navegador (`Element.animate`):

- **Lo que cambia de lugar:** se anota la posición de cada ficha o clase, React aplica el cambio de una vez, y cada elemento se anima desde donde estaba. Solo se animan `transform` y `opacity`, que no recalculan la página.
- **Lo que se despliega** (grupos y filtros): se descubre con un recorte mientras lo de abajo baja con la misma duración y curva, así que van pegados.
- **Lo que desaparece:** el elemento que React retira se vuelve a poner en su lugar solo mientras se desvanece, inerte y oculto para los lectores de pantalla. Vale para clases, fichas, diálogos y hojas. Los popovers usan la espera que ya trae Radix.
- **El foco** vuelve al control de inmediato, sin esperar la animación.
- **Interrupción:** una acción nueva cancela la animación y parte de la posición que se ve en ese momento. El estado ya está aplicado, así que nunca hay que esperar.
- **Movimiento reducido:** no se crea ninguna animación.
- **Duraciones** en `tokens.css`: 150, 200 y 240 ms, con una sola curva.

Para cumplir los 200 ms con el procesador seis veces más lento, abrir una materia en el computador no vuelve a dibujar el calendario si sus días no cambian, y las fichas que no cambiaron no se recalculan.

Se descartaron la librería Motion, por su peso, y las View Transitions: muestran una captura mientras dura el cambio y frenan la acción siguiente, que R058 prohíbe.

### D184 — Ver el color antes de elegirlo

- El planificador guarda un «color en prueba» de una materia o una actividad. El calendario lo usa si existe, y no se envía nada al servidor.
- `ColorPicker` conserva la paleta y agrega un selector propio de tono e intensidad, con el color anterior junto al nuevo, «Usar este color» y «Cancelar». Reemplaza el del navegador. Se maneja con el cursor o con las flechas, y el tono y la intensidad son controles con nombre y valor.
- Escape, un clic afuera o «Cancelar» quitan el color en prueba.

### D185 — Cada color, una sola vez, con sus dos modos

Los colores de `tokens.css` pasan de dos listas a una, con los dos valores juntos:

```css
--background: light-dark(#ffffff, #121214);
```

- El modo lo decide `color-scheme`. En pantalla lo pone `data-theme`, como hoy. Una zona de la página puede fijar el suyo con `data-mode="light"` o `data-mode="dark"`, sin cambiar el resto: eso usa la hoja de impresión.
- Los colores de materias y bloques (`ui/paint.ts`) usan la misma forma.
- **`vite.config.mjs` fija `build.cssTarget`** en Chrome y Edge 123, Firefox 120 y Safari 17.5. Con el valor por defecto, Vite reescribe `light-dark()` de una forma que no respeta el modo de cada zona. Todos son anteriores a los navegadores que pide R082.
- Una impresión hecha desde otra vista sigue saliendo en claro.

Se descartó repetir la lista de colores oscuros para la impresión: serían dos listas que mantener iguales.

### D186 — Hoja de impresión y archivos

`PrintSheet` es lo único que se imprime. **Conserva el orden de hoy: el encabezado, el calendario arriba y la tabla de materias debajo**, en una hoja carta horizontal, con el código completo de cada grupo (`020-81`). Lo que cambia es la letra, una tabla más compacta, las clases con las mismas horas y el mismo salón en un solo renglón («Lun y Mié 8:00 a 10:00») y poder salir en oscuro. El salón de cada clase siempre aparece.

- Se monta justo antes de imprimir (`beforeprint`) y se retira al terminar, así que no pesa en el uso normal. Con Ctrl + P sale igual, en claro.
- No incluye los días ni la vista previa de una materia abierta.
- Las clases seguidas de un grupo salen en un solo cuadro (D198), también en la imagen.
- El calendario ocupa el alto que deja la tabla. Si con muchas materias no cabe todo, sigue en otra hoja en lugar de cortarse.
- El margen va dentro de la hoja y no en `@page`, para que el fondo oscuro la cubra completa.
- **PDF** usa el modo de la interfaz. **Imprimir** abre un diálogo con las dos opciones y el claro siempre elegido.
- `drawSchedule(schedule, mode)` dibuja la imagen en el modo de la interfaz, con los colores leídos de `tokens.css` y los nombres largos en letra angosta.

### D187 — Guardar el horario de invitado

`state/guest-import.ts` se suscribe al estado de la sesión, sin cambiar `session.ts`. Cada vez que hay una cuenta con el correo confirmado, sea al ingresar, al confirmar el correo o al volver a abrir la página, y el invitado tiene algo armado:

1. Crea el horario «Mi horario» con sus notas.
2. Agrega cada grupo con su color y luego cada bloque, uno tras otro.
3. Lo deja abierto y solo entonces borra `nexo.guest`.

- **Si algo falla**, borra el horario que creó, conserva la copia del navegador y muestra el motivo con «Reintentar».
- **Si la página se cierra a la mitad:** el número del horario creado se anota en el navegador antes de llenarlo. La próxima vez, lo primero es borrar ese.
- Con cinco horarios, el servidor rechaza el primer paso y no se crea nada.
- Un invitado con el horario vacío no crea ninguno.
- **Cuenta nueva:** `register` ya no inicia la sesión. El horario queda en el navegador hasta que se confirme el correo, y se guarda en ese momento, porque confirmar también la inicia. Si el enlace se abre en otro equipo, se guarda al ingresar en el primero.
- **Cuenta anterior sin confirmar** (`user.emailVerified` es falso): no se intenta guardar, porque el servidor respondería `EMAIL_NOT_VERIFIED`. Se explica, el horario sigue en el navegador, y al confirmar cambia ese campo y se guarda.

### D188 — Sesión vencida

Cuando una petición responde que la sesión no vale, se conserva cuál era el horario abierto y se abre «Ingresar» con el motivo, en lugar del aviso de hoy. Al entrar se abre ese horario. Si mientras tanto la persona armó algo como invitada, manda D187.

### D189 — Esperas, notas y avisos

- **Esperas:** los indicadores de búsqueda y de vista aparecen a los 300 ms, para no parpadear en lo rápido.
- **Notas:** se guardan 800 ms después de la última tecla, al salir del campo y al dejar la vista o la página. El texto vive fuera del componente, por horario: si el servidor falla, sigue ahí al volver. Se indica «Guardando» o «Guardado».
- **Errores:** cada intento limpia el mensaje anterior. Se corrige en el componente común, y con eso en administración.
- **Avisos:** desde 1024 px van al pie de la columna, que se acorta mientras el aviso está. No tapan ni las materias ni el calendario.

### D190 — Bloques personales en varios días

- `BlockForm` reemplaza a `BlockDialog`. Desde 1024 px ocupa la columna, y en anchos menores es una hoja. Mientras se llena, sus horas se ven en el calendario como vista previa.
- `format/activity.ts` agrupa los bloques con el mismo nombre y color. De ahí salen la ficha única, la edición y el borrado de todos sus días.
- **Al confirmar**, `POST /planner/validate` revisa el horario completo con las horas nuevas y sin las que se van a reemplazar. Su respuesta dice qué horas se cruzan y con qué, y cada cruce se muestra en su fila. Las horas del mismo formulario que se cruzan entre sí salen de la misma respuesta. La interfaz no decide los cruces.
- **Guardar al editar:** primero se borran los bloques que se quitan o cambian de hora, luego se actualizan el nombre y el color de los que siguen, y al final se crean los nuevos. Ese orden evita cruces entre los propios bloques. Si algo falla se deshace en orden inverso, y si tampoco se puede deshacer se dice qué días quedaron.
- Como invitado se aplica todo de una vez, porque se guarda en el navegador.
- `validate` revisa hasta 30 bloques por horario. Si con los nuevos se pasa de ahí, se explica y no se guarda ninguno.

### D191 — Etiquetas y listas

- La etiqueta de `Field` mide lo que mide su texto. Se corrige en ese componente, así que vale para todos los formularios.
- Un segundo clic en un campo o botón que abrió una lista o un panel lo cierra.

### D192 — Letra y guía visual

- `@fontsource-variable/archivo` 5.3.1 reemplaza a Geist. Se usa `archivo-latin-standard-normal.woff2`, con los ejes de grosor y de ancho: 90 KB, frente a 29. Se precarga.
- El ancho de la letra solo baja dentro del calendario y de la imagen (D196), nunca en el resto de la interfaz.
- `web/GUIA-VISUAL.md` se escribe al final, con los valores que de verdad queden. El README la enlaza y dice cuándo leerla.
- **La prueba** compara cada valor de sus tablas con `tokens.css`, y falla diciendo cuál no coincide. También falla si un componente de `web/src/ui/` no aparece en la guía.

### D193 — Leer los horarios por columnas

`extractor_horarios.py` lee las palabras de cada página con su posición, y no como texto corrido (R169):

- **Columnas:** la fila de títulos (`Cod.`, `Espacio`, `Dia`, `Hora`, `Sede`, `Edificio`, `Salon`, `Docente`) dice dónde empieza cada una. Una palabra pertenece a la última columna que empieza a su izquierda.
- **Filas:** una fila empieza con el código de la materia y trae día y horas. Un renglón sin código continúa la fila anterior, cada palabra en su columna, y la espera sigue abierta al cambiar de página.
- **Encabezados** (`PROYECTO CURRICULAR`, `ESPACIO ACADEMICO`, `GRP.`, `INSCRITOS`): se reconocen como hoy.
- **Sin títulos:** si a un PDF le faltan los de sede, edificio, salón o docente, el programa termina con un código propio y no entrega nada. La carga queda como fallida, con «El PDF no trae las columnas de sede, edificio, salón y docente. Descarga otra vez el horario oficial.», y la oferta no cambia. Los demás fallos conservan su mensaje de hoy.

Cada hora sale con `sede`, `edificio` y `salon` en lugar de `ubicacion`. Es el único cambio del contrato de D012, y la función de la feature 15 debe entregar lo mismo.

Se borran la lista de palabras con la que se adivinaba dónde empezaba el docente, el descarte de los renglones que sobraban y `generate_js`, que nadie usa. La lectura queda en una función que recibe las palabras ya extraídas, sin `pdfplumber`, para probarla en la CI.

### D194 — Qué dice el salón

`normalizeOffer` arma cada clase con una función pura:

| Dato | De dónde sale |
| --- | --- |
| Sede | La columna de sede, con la tabla de lugares de hoy. Ya no se busca en el texto completo |
| Salón | El edificio, si es distinto de la sede, y el salón |
| Sede desconocida | La clase queda sin sede, y su nombre va al comienzo del salón |
| Todo por asignar | `POR ASIGNAR`, una vez |

Dos textos son iguales si coinciden sin contar espacios repetidos ni mayúsculas. Los nombres quedan como vienen. No cambian la base, la API ni los tipos de la interfaz: `room` es el mismo campo con un texto más corto.

### D195 — Los mismos grupos al volver a cargar

El PDF trae grupos sin código, y Nexo les pone uno que sale de sus horas y de sus salones. Al corregir los salones cambiaría, y la carga crearía grupos repetidos. Por eso:

1. **El código sale solo de las horas.** Dos clases seguidas cuentan igual estén o no en el mismo salón. Lo mismo para el sufijo de los códigos que el PDF repite en una materia. Si dos grupos de la misma materia coinciden también en las horas, el segundo suma sus salones para distinguirse.
2. **Antes de guardar, se reconocen los que ya estaban.** Dentro de la misma transacción, cada grupo con código puesto por Nexo se busca entre los de su materia, semestre y carrera por sus días y horas. Si hay uno solo de cada lado, el que ya existía toma el código nuevo y conserva su id. Va en dos pasos, con un código provisional, para que dos grupos puedan intercambiar el suyo.
3. Los horarios guardados, los reportes y los colores apuntan al id, así que no se enteran.
4. Un grupo que no se reconoce entra como nuevo, y el anterior se queda, como hoy.

No hace falta una migración: se corrige con la carga de siempre.

### D196 — Repartir el alto del calendario

Es lo que hace caber la semana (R081). Reemplaza el reparto del navegador, que le da a cada hora más de lo que necesita cuando una clase dura varias.

**Cuánto necesita cada clase.** `views/schedule/measure.ts` mide el ancho de cada palabra una vez, en un canvas, y lo guarda. Con eso se calcula cuántos renglones ocupa un texto con cualquier tamaño de letra, sin dibujarlo.

**Cuánto mide cada hora.** `format/fit.ts` es una función pura: recibe las clases, las horas libres y el alto disponible, y devuelve el alto de cada hora.

1. Recorre las horas de arriba abajo y ubica cada línea lo más arriba posible, sin que ninguna clase quede con menos de lo que necesita. La última línea dice el alto mínimo de la semana.
2. Si cabe, reparte lo que sobra para que las horas queden lo más parejas posible.
3. Si no cabe, prueba el paso siguiente de la tabla, y se queda con el primero que quepa.

| Paso | Letra | Cómo va el texto |
| --- | --- | --- |
| 1 | 13 px | Como hoy, con los márgenes de hoy |
| 2 y 3 | 12,5 y 12 px | Igual, con márgenes pequeños y horas libres más bajas |
| 4 a 10 | De 12 a 9 px, de a medio píxel | Todo seguido en un párrafo, con letra angosta |

- El nombre va medio píxel más grande y en negrita. Toda la semana usa el mismo tamaño.
- **Si no cabe ni con 9 px,** se usa 9 px y se desplaza solo el calendario.
- Se calcula cuando cambian el horario, las materias abiertas o el tamaño del calendario, y cuando termina de cargar la letra. Vale desde 1024 px. En pantallas menores, la imagen, la impresión y el inicio, las filas siguen como hoy.
- **La última palabra la tiene el navegador:** después de aplicar el resultado se revisa una vez si algún texto no cupo, por ejemplo porque la persona fijó una letra mínima. En ese caso se pasa al paso siguiente.
- El ancho de la letra usa solo 87,5, 75 y 62,5 %, que son los que el canvas entiende. Hoy son 86, 78, 74, 66 y 62.

Se descartó medir dibujando en la página: con el procesador seis veces más lento, la mitad de las veces pasa de 237 ms, y el límite de R058 es de 200.

### D197 — La vista previa cabe en sus horas

- Al abrir una materia, cada uno de sus grupos entra en el cálculo de D196 con lo que necesita su texto a 10,5 px. Si sobra alto, se les da más, hasta lo que piden con la letra de la semana. Así, pasar el cursor nunca cambia el alto de las horas.
- Al mostrarse, la vista previa usa la letra más grande con la que cabe completa en su lugar, entre la de la semana y 9 px. No cambia la de las demás clases.
- Siempre lleva el nombre de la materia, el grupo, la sede y el salón. Se quita la regla que acortaba el nombre con «…» (`data-short`).
- `Reveal`, que desplaza el calendario hasta la vista previa, solo actúa si la semana no cupo ni con 9 px.
- Lo que marca un cruce no cambia.

### D198 — Clases seguidas y palabras enteras

- `format/items.ts` junta las clases de un mismo grupo que van seguidas el mismo día. Si cambia el salón, cada hora lleva el suyo: «6:00 SABIO CALDAS AULA 804», «7:00 POR ASIGNAR». Si además cambia la sede, va en cada línea.
- `ItemText.room` pasa a ser una lista de líneas. La usan el calendario, la vista previa, el celular, la imagen y la impresión, así que todos muestran lo mismo. El lector de pantalla las lee en orden.
- Es solo cómo se dibuja. Los datos, las tarjetas de grupo y la tabla de materias siguen con una línea por clase.
- **Palabras enteras:** el salón pega sus dos últimas palabras solo si la última tiene un número o hasta dos letras («AULA 804»). Hoy también pega «FOTOGRAMETRIA DIGITAL», que no cabe en una columna y se parte. Una palabra que no cabe sola usa la letra más angosta, y solo si ni así cabe se separa por sílabas.

### D199 — Botones junto al nombre y anchos

| Ancho | Fila de arriba |
| --- | --- |
| 1280 px o más | Nombre, créditos y botones |
| 1024 a 1279 px | Nombre y botones. Los créditos van debajo |
| Menos de 1024 px | Como hoy |

- «Guardado solo en este navegador» va debajo del nombre, en letra pequeña. Con una cuenta, «Horarios» sigue al lado del nombre.
- El nombre se acorta con «…» si no cabe, y los botones no. El texto completo queda para los lectores de pantalla.
- El aviso de materias sin créditos registrados se muestra completo. Si no cabe en la fila, va en su propio renglón debajo, y el calendario descuenta ese alto.
- La columna de las horas pasa a 42 px, y a 38 px por debajo de 1280.

## Comprobaciones

| Requisito | Prueba |
| --- | --- |
| R011 | `catalog.e2e`: una carrera sale una vez y sus planes por separado, y dos planes con el mismo número se rechazan. `migrations`: una base con las dos versiones conserva cuentas, materias y prerrequisitos, y otra que solo tiene la antigua, también. La lista de carreras y `reference.sql` coinciden |
| R014 | `offer-search.e2e`: los cuatro tipos y el `null`. Unitaria de la etiqueta «Propedéutica» |
| R165 | `offer-search.e2e`: cada escenario, más recorrer todas las páginas contra un cálculo aparte. Las pruebas de la feature 8 con una sede y un plan solo cambian la preparación de los datos |
| R166 | `catalog.e2e`: materia compartida, oferta cargada otra vez, otro semestre y carrera sin sedes |
| R041, R130, R131, R132 y R135 | Se conservan las pruebas de la feature 14, y cambian las que hablan de la versión, de elegir créditos, de los ceros, de los ciclos y de las materias que el archivo no trae. Se agrega cada caso con su sugerencia y con la otra opción, y varios archivos: uno con errores, dos del mismo plan, un prerrequisito que está en otro archivo, el mismo resultado en cualquier orden, una opción que cambia otro plan, los límites y una falla a la mitad. `test:db`: el plan ficticio en PostgreSQL real, por su número, y los 136 juntos, para medir cuánto dura el bloqueo. `admin` y `keyboard`: la pantalla con uno y con varios archivos |
| R168 | `study-plans.e2e`: cada escenario del comando sobre PGlite, repetir la carga, unos horarios que llegan después con ceros en los códigos, y el tope de 21 créditos con datos cargados. `test:db`: el comando en PostgreSQL real, con una carga de oferta a la vez |
| R167 | `study-plans.e2e`: páginas pequeñas con datos inventados que cubren cada escenario, y una con enlaces de sesión que no deben salir. Las reglas de D174 y D178 se prueban también contra las listas del repositorio: cada carrera con un plan completo tiene su vigente, y repetirlas no cambia nada. Todos los CSV del repositorio pasan el lector de D176 |
| R169 | Lector: palabras de ejemplo que cubren cada escenario, con docentes inventados, más un salto de página y un PDF sin títulos. `offer-contract`: las claves nuevas. Unitarias de D194. `offer-reimport`: una oferta guardada con los textos y los códigos de antes se vuelve a cargar, y quedan los mismos grupos y horarios con el texto corregido, también si dos grupos intercambian su código. `test:db`: lo mismo en PostgreSQL real. Al final, el PDF de Ingeniería completo, en local |
| R042 | Unitarias de `visibleWeek`. En navegador: teclado y arrastre hacia un día oculto y de vuelta, celular, imagen e impresión con una materia abierta |
| R081 | `screens`: de 360 a 1920 px, sin desplazamiento horizontal. El calendario no cambia de posición al recorrer la columna. Navegación centrada con sesión y sin ella. Unitarias de `fit.ts`: ninguna clase con menos de lo que necesita, la letra más grande que cabe, reparto parejo y el caso que no cabe. En navegador: cada escenario de semana completa, con salones tan largos como los del PDF, sin textos cortados y con los botones junto al nombre |
| R036 | `groups` y `keyboard`: cada escenario, con nombres largos y tres salones. La vista previa muestra sus cuatro datos completos, dentro de sus horas, y las horas no cambian de alto al pasar el cursor. El calendario y el primer grupo caben a 1280 por 800 |
| R028 | `export`: colores de cada modo en PNG y JPG. En el PDF, **una hoja carta horizontal, con el calendario arriba y la tabla debajo**, el código completo de los grupos y sin marco blanco en oscuro |
| R044 | `account`: cada escenario, con el correo por confirmar, una cuenta anterior sin confirmar, fallas a la mitad y la página cerrada antes de terminar |
| R056 | `samples`: clic al lado de cada etiqueta, y segundo clic en cada lista |
| R058 | `motion`: posiciones intermedias, interrupción, movimiento reducido y el foco al cerrar. Con el procesador seis veces más lento, mediana de cinco intentos: 200 ms o menos, y ninguna tarea de más de 50 ms durante el movimiento |
| R160 | `planner`: ver, aplicar, elegir otro y cancelar, con cursor y con teclado |
| R161 | `planner` y `admin`: respuestas lentas y con error, y avisos que no tapan nada |
| R162 | Unitarias de `activity.ts`. En navegador: cada escenario, con sesión y como invitado |
| R163 | `search`: cada escenario. El movimiento del campo se mide cuadro por cuadro contra el de la lista |
| R164 | `guide`: la guía contra `tokens.css` y contra los componentes |

Además, al final:

- `test:unit`, `test:e2e`, `test:db`, `web:test`, `web:test:browser`, la política SDD, y accesibilidad con axe en cada vista y modo.
- **La medida de los 120 horarios se repite en la interfaz ya programada**, en los ocho tamaños de pantalla. Tienen que caber todos.
- R058 otra vez, con el cálculo de D196 incluido.
- R060: carga con 3G y tamaño de cada página, con la letra nueva.
- R061: la medición de D172 por HTTP, sobre una oferta del tamaño real.
- Las pruebas de movimiento corren solas, después de las demás, para que otra prueba no les quite procesador.
- El módulo de los CSV corre completo en la CI, porque no necesita `pdfplumber` ni la base.

## Risks / Trade-offs

- **[Nombres distintos entre el SGA y los horarios]** En los horarios de Ingeniería del 2025-1 coinciden 287 de 288 códigos y 286 nombres, pero faltan las demás facultades → la regla de D176 decide sola, y una fila que no pase no detiene las demás. Si el resumen muestra muchas filas por fuera, se ajusta la regla y no los archivos.
- **[Un código equivocado con un nombre parecido]** pasaría como bueno → es poco probable: dos materias al azar comparten una palabra importante en el 3,9 % de los casos, y ninguno de los 6.033 códigos tiene dos nombres en el SGA.
- **[Ceros a la izquierda]** Si los horarios los traen y los CSV no, habría materias dobles → tanto la carga de planes como la de horarios comparan sin ceros (D176), y queda el código que traen los horarios.
- **[La universidad publica como vigente un plan de número menor]** → la regla del vigente fallaría en esa carrera. No pasó en ninguna de las que se pudieron comprobar. Se corregiría en la regla, con su prueba.
- **[Quitar `version`]** La API anterior deja de funcionar con la base migrada → la migración y la API van en la misma versión. Hoy no hay ninguna desplegada en producción.
- **[Se cambia lo que otra persona acaba de terminar]** → solo lo que contradice lo pedido: un archivo a la vez, la versión en lugar del número, y los casos que detienen la carga o salen sin sugerencia. El resto de la feature 14 y sus pruebas se conservan. Quien la hizo lo sabe antes de empezar.
- **[Un archivo parcial subido desde la pantalla vacía el plan]** Antes las materias que faltaban se quedaban → la vista previa dice cuáles salen y cuántas, antes de confirmar.
- **[Todos los planes en una transacción]** Mientras dura, otra carga espera → de a uno tomó 2,3 s en total, y juntos se espera algo parecido. Se mide al implementar, y si pasa de 10 s se guardan por partes desde el comando.
- **[Aceptar todo sin mirar]** Las sugerencias vienen marcadas → son las mismas reglas que aplica el comando, y lo que sale de un plan o no se carga se ve antes de confirmar.
- **[Solo se ha probado el PDF de una facultad]** Otra podría traer columnas en otro lugar → el lector toma el lugar de los títulos de cada página, y si no los encuentra avisa y no carga nada. Una sede que no conozca queda escrita en el salón.
- **[Un grupo sin código que además cambia de horas]** no se reconoce → entra como nuevo y el anterior se queda, como hoy.
- **[Letra de 9 a 11 px]** Cuesta leerla → solo aparece en horarios muy llenos y pantallas pequeñas. El detalle completo sigue en «Mis materias» con letra normal, y al acercar la página el navegador pasa al acomodo de pantallas menores.
- **[El canvas y la página miden distinto]** → pasó en 21 de 19.530 casos, y la revisión final de D196 lo cubre. Se comprueba también en Firefox y WebKit.
- **[Un horario de invitado guarda el texto del salón en el navegador]** Lo que guardó antes de corregir la oferta sigue igual hasta que se vuelva a elegir el grupo → hoy no hay ninguna versión en producción, así que solo se ve en equipos de desarrollo.
- **[Conflictos con la feature 12]** → empieza cuando esta esté en `develop`.
- **[Feature muy grande]** → el trabajo va en tres bloques que se pueden revisar por separado: planes y búsqueda, módulo de CSV, e interfaz.
- **[La medida de 200 ms depende del equipo]** → mediana de cinco intentos y sin nada más corriendo. Si la CI resulta más lenta que un equipo real, se ajusta el entorno de la prueba y no el límite.
- **[61 KB más de letra]** Suma cerca de 0,3 s con 3G → se mide R060. Si no cumple, se recorta la letra a los caracteres que usa el español.
- **[Horario de invitado en varias peticiones]** → el número anotado permite limpiar lo que quede a medias.
- **[Elementos que React ya retiró y se muestran un momento más]** → solo durante la animación, inertes y en una capa aparte. Una prueba comprueba que no quede ninguno.

## Migration Plan

1. `develop` ya está en la rama, y se vuelve a traer antes de cada bloque.
2. **Servidor:** migración `0008`, lista de carreras, catálogo, búsqueda y la carga de planes por número (D176), con sus pruebas. La interfaz recibe solo el cambio de `version` a `number`, y la pantalla de planes (D177).
3. **Módulo:** lector, reglas, archivos y el comando que los carga. Los CSV definitivos salen de las páginas ya guardadas, sin la base ni revisión a mano. Los de prueba se reemplazan.
4. **Interfaz:** letra y colores, movimiento, acomodo, fichas, buscador, color, bloques, impresión, horario de invitado y esperas. Al final, la guía visual.
5. **Lo de la revisión 20:** primero el lector y la carga (D193 a D195), y después el calendario (D196 a D199), que se prueba con esos salones. No lleva migración.
6. En una base que ya existe: `db:migrate`, `db:seed` y `db:import-plans`, en ese orden. La oferta se vuelve a cargar solo para corregir los salones, con los mismos PDF y sin `--prune`.
7. **En local, antes del paso 6 se guarda una copia de la base.** El ejecutor no arranca si la base tiene una migración que el código no trae, así que volver a una rama sin la `0008` exige restaurarla.
8. En Neon, la misma secuencia y la misma copia previa de D066.
9. **Volver atrás:** revertir la PR. La base no vuelve sola, porque `version` ya no existe: se restaura la copia previa. En local basta con borrar la base y cargarla de nuevo.

## Open Questions

Ninguna detiene el trabajo ni necesita que alguien decida algo: la carga resuelve cada caso sola. Lo único que no se puede saber en este equipo, porque aquí no está la base con el 2026-1, es cuántas filas caen en cada regla. El resumen de `db:import-plans` lo dirá la primera vez que se corra.

Quien tenga esa base puede adelantarlo con estas consultas, que solo leen y funcionan con la base como está hoy:

```sql
-- 1. Sedes de cada carrera en el semestre activo.
SELECT g.project_code AS carrera, c.name AS sede, count(*) AS clases
FROM course_groups g JOIN semesters m ON m.id = g.semester_id AND m.active
JOIN course_sessions x ON x.group_id = g.id JOIN campuses c ON c.id = x.campus_id
GROUP BY 1, 2 ORDER BY 1, 3 DESC;

-- 2. ¿Algún grupo o alguna cuenta usa un código repetido?
SELECT p.code, (SELECT count(*) FROM course_groups g WHERE g.project_code = p.code) AS grupos,
  (SELECT count(*) FROM user_study_plans u WHERE u.study_plan_id = p.id) AS cuentas
FROM study_plans p WHERE p.code IN ('030', '168', '169', '309', '675', '676') ORDER BY 1;

-- 3. ¿Los códigos de las materias llevan ceros a la izquierda?
SELECT count(*) FILTER (WHERE internal_code LIKE '0%') AS con_ceros, count(*) AS materias FROM subjects;
```
