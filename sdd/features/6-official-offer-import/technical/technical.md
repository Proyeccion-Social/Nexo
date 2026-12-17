# Design

## Context

Esta es la feature 6-official-offer-import. El funcional aprobado define R065–R073; están en `functional/functional.md`, `proposal.md` y los delta specs `offer-administration`, `academic-catalog` y `schedule-planner`.

La base es la feature 5, archivada en `16b4363`. Las decisiones D001–D010 siguen vigentes, salvo D008, que esta feature sustituye:

- NestJS 12 ESM, con `SqlExecutor` y transacciones sobre `pg`.
- Migraciones SQL manuales.
- Reglas puras en `planner-rules.ts`.
- Errores 409 con `code` estable (`planner.errors.ts`).
- Pruebas `node:test` sobre `dist/` con PGlite.
- Interfaz estática en `public/app/`.

El trabajo que esta feature formaliza ya existe sin commit:

- `src/offer/offer-normalize.ts`, `offer-import.ts`, `extractor.ts` y `offer.module.ts`.
- `scripts/pdf-extractor/extractor_horarios.py`, el parser de NEXO-UD con `pdfplumber`.
- `scripts/import-offer.mjs` y `scripts/seed-reference.mjs`.
- `public/app/admin.js` y la hoja de estilos con la identidad de Atlas.
- `test/fixtures/demo_catalog.sql`.

Un tipo `OfferExtractor` y el token `OFFER_EXTRACTOR` ya existen, pero el tipo recibe rutas de archivos del disco.

Prueba real: con los 8 PDF de 2026-1, la carga creó 54 planes, 2.325 asignaturas, 6.043 grupos y 11.944 sesiones en unos 2 min 47 s. Repetirla dejó los mismos conteos.

Restricciones de destino (`CLAUDE.md` y `nexo-1.0`, sección «Arquitectura y despliegue»):

- En Vercel el backend es una función con varias instancias, cuerpos de hasta 4,5 MB e invocaciones de hasta 300 s.
- El extractor es una función Python aparte, no un subproceso.
- Los límites y contadores van en Postgres, no en memoria.

Por eso varias decisiones de esta feature son **PROVISIONALES**: sirven solo para correr en local y las reemplazan las features 11 (web y sistema de diseño) y 14 (`14-study-plan-and-offer-import`).

## Goals / Non-Goals

**Goals:**

- Cargar la oferta oficial en local de forma atómica, repetible y segura para los horarios existentes.
- Separar con interfaces lo que cambia al desplegar (extractor y estado de la carga) de lo que no cambia (normalización e importación). Así la feature 14 sustituye solo los adaptadores.
- Dejar a la vista cada decisión provisional, con su riesgo y su reemplazo.

**Non-Goals:**

- Despliegue en Vercel, función Python aparte, tabla `import_jobs` y límites de 4,5 MB (feature 14).
- Carga de planes por CSV con prerrequisitos (ADMIN-04 completo, R041).
- Sistema de diseño propio, tipografía self-hosted y presupuesto de 200 KB (feature 11, R056 y R060).
- Migraciones estructurales: esta feature no cambia el esquema de `0002`.

## Decisions

### D011 — El catálogo inventado pasa a fixture de pruebas (reemplaza a D008)

D008 cargaba con `pnpm run db:seed` semestres, pensum y oferta de demostración. Ahora se reparte así:

- **`migrations/seed/reference.sql`:** solo sedes y los 66 planes de NEXO-UD, idempotente con `ON CONFLICT`. Lo carga `db:seed`, a través de `scripts/seed-reference.mjs`.
- **`test/fixtures/demo_catalog.sql`:** el catálogo inventado, que solo carga `test/support/database.mjs`. Las pruebas de la feature 5 no cambian sus expectativas.
- **`scripts/generate-demo-seed.mjs`:** genera ambos archivos.
- Se eliminan `migrations/seed/demo_catalog.sql` y `scripts/seed-demo.mjs`.

Cubre R073. Se descartó conservar el demo detrás de una bandera, porque mezclaría datos inventados con datos oficiales en la misma base. La consolidación global marcará D008 como sustituida por D011.

### D012 — Extractor desacoplado detrás de `OfferExtractor`

El módulo `offer` depende solo de esta interfaz, inyectada con el token `OFFER_EXTRACTOR`:

```ts
interface OfferExtractor {
  /** Un PDF por elemento; devuelve las asignaturas crudas en el formato del parser de NEXO-UD. */
  extract(files: { name: string; content: Buffer }[]): Promise<RawSubject[]>;
}
```

- **Contenido en vez de rutas:** hoy el tipo es una función que recibe rutas del disco. Pasa a recibir el contenido del PDF, porque una llamada HTTP no comparte disco con el servidor. Los archivos temporales los crea y borra el adaptador, no `ImportJobs`.
- **Adaptador local:** `PythonProcessExtractor` (ver D018).
- **Adaptador de la feature 14:** `HttpExtractor`, que envía un PDF por solicitud a la función Python y recibe JSON con **este mismo formato**.
- **Qué no se toca al cambiar de adaptador:** `normalizeOffer`, `importOffer`, el controlador y el script de consola.
- **Contrato fijo:** todo adaptador devuelve el JSON `RawSubject[]` que hoy produce `extractor_horarios.py`, con los nombres de campo en español del parser de NEXO-UD. La fuente de verdad es `test/offer-contract.unit.test.mjs` sobre `test/fixtures/extractor-sample.json`, un extracto real de `horarios_20261_Facultad_Ciencias_Salud.pdf` con los docentes anonimizados. El tipo `RawSubject` de `src/offer/offer-normalize.ts` lo refleja.

Ejemplo del fixture, reducido a un grupo y una hora:

```json
[
  {
    "codigo": "26227",
    "nombre": "ANATOMIA Y MORFOLOGIA",
    "facultad": "Ciencias De La Salud",
    "carrera": "ENFERMERIA",
    "carrera_codigo": "042",
    "grupos": [
      {
        "grupo": "042-1",
        "inscritos": 19,
        "docente": "DOCENTE 1",
        "horarios": [
          { "dia": "MARTES", "horaInicio": 9, "horaFin": 10, "ubicacion": "PORVENIR BLOQUE 2 PARA CIENCIAS AULA DE TRABAJO GRUPAL" }
        ]
      }
    ]
  }
]
```

Lo que fija la prueba de contrato:

| Nivel | Campos | Regla |
| --- | --- | --- |
| Asignatura | `codigo`, `nombre`, `facultad`, `carrera`, `carrera_codigo`, `grupos` | Exactamente estas claves. |
| Grupo (`grupos[]`) | `grupo` y `docente` (texto), `horarios` | Solo se comprueba el tipo de `grupo` y `docente`. |
| Hora (`grupos[].horarios[]`) | `dia`, `horaInicio`, `horaFin`, `ubicacion` | Exactamente estas claves, con `horaInicio` entera y `horaFin` mayor que `horaInicio`. |

Otras características del fixture que la prueba no exige como claves:

- `inscritos` (número) lo emite el extractor actual en cada grupo, pero es opcional: `RawSubject` no lo declara y la normalización lo ignora.
- `grupo` aparece numerado (`042-1`) o como `IMPL-1` sin número; la prueba comprueba el código estable que recibe el segundo.
- Cada hora del fixture es una franja de una hora y la normalización une las seguidas; la prueba lo comprueba con el martes 9–11 del grupo 042-1.
- `ubicacion` es el texto del PDF, incluido `POR ASIGNAR`, que queda con sede `null`.
- `dia` viene en mayúsculas sin tilde. Eso lo exige `normalizeOffer` (`LUNES` … `DOMINGO`), no la prueba.

Se descartó llamar al subproceso directamente desde la importación, porque ataría la lógica de negocio al despliegue local.

### D013 — Normalización pura

`normalizeOffer(raw)` es una función pura y probada; no usa base ni red. Hace lo siguiente:

- Convierte los días.
- Une las horas seguidas del mismo grupo, día y salón en una sesión (R067).
- Deduce la sede con expresiones regulares sobre el inicio de la ubicación (`CAMPUSES`); si no reconoce la sede, deja `null`.
- Recorta los textos a los largos de las columnas.
- Da códigos estables a los grupos: un grupo `IMPL` sin número recibe `<carrera>-S<sha6>` con un hash de su horario, y un código repetido recibe `código~<sha6>`.

Lo que normaliza la reutilizan la carga web y la carga por consola.

### D014 — Importación transaccional e idempotente

`importOffer(sql, semester, subjects, activate, prune)` corre en **una sola transacción** de `SqlExecutor.transaction`. Hace, en orden:

1. Crea o actualiza el semestre y los planes. Un plan nuevo entra como versión NUEVO.
2. Crea o actualiza las asignaturas. Al insertar, entran con 0 créditos; en un conflicto solo se actualiza el nombre, nunca `credits`.
3. Crea o actualiza `plan_subjects` y los grupos por (semestre, asignatura, código).
4. Reemplaza las sesiones de los grupos cargados.
5. Si `prune` está activo, retira grupos (R068).
6. Si `activate` está activo, activa el semestre (R069).

Ante cualquier error la transacción se revierte entera y la oferta queda igual (R067, poscondición de ADMIN-05).

El retiro (paso 5) solo borra grupos que cumplan todo esto:

- son del mismo semestre;
- son de una asignatura incluida en la carga;
- tienen el prefijo de una carrera incluida en la carga;
- no están en la lista de grupos cargados;
- no existe ninguna fila en `schedule_groups` que los referencie.

Para activar (paso 6), tanto aquí como en `POST offer/semesters/:id/activate`, se bloquea la fila con `SELECT … FOR UPDATE`, se desactivan los demás semestres y se activa el elegido, dentro de la misma transacción. Así queda exactamente un semestre activo, y los horarios de los demás quedan en solo lectura por R022.

La función devuelve un `ImportReport` con: semestre, activo, planes, asignaturas, grupos, sesiones, grupos retirados y asignaturas sin créditos.

Se descartó borrar y recrear toda la oferta del semestre: rompería las referencias de `schedule_groups` y perdería los créditos.

### D015 — Acceso de administración

`AdminGuard` se aplica a todo el controlador `admin`:

- El guard JWT global responde 401 cuando no hay token.
- El guard JWT global carga el usuario con su rol desde la base en cada solicitud; el rol del token o del cliente no se usa. Con ese rol, `AdminGuard` responde 403 si no es `ADMINISTRADOR`, aunque el token sea válido (R065).
- La interfaz muestra la pestaña y la ruta `#/admin` solo si `/auth/me` informa ese rol. Ocultarla es solo comodidad: la seguridad está en el servidor.

### D016 — API de administración

Todas las rutas van bajo `/admin`:

| Método y ruta | Uso | Requisito |
| --- | --- | --- |
| `POST offer/imports` | Multipart `files[]`, `semester` (`^\d{4}-[13]$`), `activate` y `prune` (`'true'` o `'false'`) → 202 `{ id, status: 'processing' }`. | R066 |
| `GET offer/imports/:id` | Devuelve `{ id, status: processing \| done \| failed, report?, error? }`. | R066 |
| `GET offer/semesters` | Semestres con sus asignaturas y grupos ofertados. | R069 |
| `POST offer/semesters/:id/activate` | Activa un semestre. | R069 |
| `GET subjects/missing-credits?q=` | Hasta 30 asignaturas sin créditos y el total. | R070 |
| `PUT subjects/credits` | Cuerpo `{ items: [{ internalCode, credits 1–30 }] }` (máximo 3000) → `{ updated, notFound }`. | R070 |

Validación y errores:

- Se valida con `class-validator`. Un cuerpo inválido responde 400 y no se aplica ningún cambio.
- Se comprueba la firma `%PDF-` de cada archivo, sin confiar en la extensión ni en el tipo MIME.
- **Cambio en esta feature:** la carga simultánea pasa a responder 409 con `code: 'IMPORT_IN_PROGRESS'`, con el mismo formato que `PlannerRuleException`. Hoy responde 409 sin `code`.

### D017 — Créditos sin registrar (R072)

La asignatura guarda 0 en `subjects.credits`. No hace falta una columna nueva, porque 0 nunca es un valor válido de créditos (R070 exige 1–30).

- `evaluate` en `planner-rules.ts` ya suma `credits` tal cual, así que una asignatura con 0 no aporta al tope `MAX_CREDITS = 21`. La regla queda fijada con pruebas.
- La interfaz muestra «créditos sin registrar» en la tarjeta y el popover, y el contador avisa cuántas asignaturas del horario están así (`creditsText()` y el contador de `app.js`).
- La versión visual definitiva de ese aviso es R040 (feature 11).
- Al registrar los créditos (R070), los totales se recalculan en la siguiente lectura, porque no se guardan.

### D018 — PROVISIONAL: extractor como subproceso de Python con `PYTHON_BIN`

`PythonProcessExtractor` ejecuta `extractor_horarios.py` con `execFile`, sin shell:

- Elige el intérprete en este orden: `PYTHON_BIN`, el `.venv` del extractor y el Python del sistema.
- Pasa un entorno mínimo, sin heredar los secretos del servidor.
- Usa un directorio temporal propio, con un tiempo máximo de 15 min y un `maxBuffer` de 20 MB.

**Válida solo para correr en local.**

- **Riesgos:**
  - Vercel no ofrece Python dentro de la función Node, así que en producción no funciona.
  - Un proceso largo bloquea memoria y CPU de la instancia que lo lanza.
  - Depende de que el sistema tenga Python 3 y `pdfplumber`.
  - `CLAUDE.md` exige una función aparte, no un subproceso.
- **Reemplazo (feature 14):** el extractor pasa a ser una función Python aparte que recibe **un PDF por solicitud, de hasta 4,5 MB**, y devuelve el JSON `RawSubject[]` **con el mismo formato que fija D012**: los campos en español del parser de NEXO-UD, verificados por `test/offer-contract.unit.test.mjs`. Nest lo consume con un `HttpExtractor` que implementa `OfferExtractor` (D012), sin tocar normalización ni importación. La feature 14 debe correr esa misma prueba de contrato sobre la respuesta de la función.

### D019 — PROVISIONAL: estado de la carga en memoria y respuesta 202 (R066, punto b)

`ImportJobs` guarda las cargas en un `Map` dentro del proceso. `POST` responde 202 y procesa con una promesa en segundo plano (`void process(...)`). El cliente consulta `GET offer/imports/:id` cada pocos segundos.

**Válida solo para correr en local.**

- **Riesgos:**
  - En Vercel hay varias instancias: la consulta puede llegar a otra instancia y responder 404.
  - La función puede congelarse o terminar al devolver la respuesta, y el trabajo en segundo plano no está garantizado.
  - Un reinicio pierde el estado de las cargas en curso; la oferta ya cargada no se pierde, gracias a D014.
- **Reemplazo (feature 14):**
  - El estado se guarda en Postgres, en una tabla `import_jobs` (id, semestre, estado, archivos recibidos, informe, error, timestamps) con una migración numerada.
  - Cada PDF se procesa en su propia solicitud, dentro de los 300 s de una invocación. La importación se confirma cuando llega el último archivo.
  - La interfaz consulta la tabla, no la memoria.

### D020 — PROVISIONAL: una sola carga a la vez, controlada en memoria (R066, punto c)

La bandera `running` de `ImportJobs` rechaza con 409 una segunda carga mientras otra corre.

**Válida solo para correr en local.**

- **Riesgos:**
  - Cada instancia de Vercel tiene su propia bandera, así que dos administradores podrían cargar al mismo tiempo en instancias distintas.
  - La atomicidad de D014 evita una oferta a medias, pero no evita dos cargas compitiendo.
- **Reemplazo (feature 14):**
  - Un bloqueo en Postgres: `pg_try_advisory_xact_lock` sobre una clave fija de importación, tomado en la transacción de `importOffer`.
  - Una restricción en `import_jobs` que permita una sola fila en estado `processing`, por ejemplo un índice único parcial.
  - Se conservan el 409 y el `code: 'IMPORT_IN_PROGRESS'`.

### D021 — PROVISIONAL: PDF de hasta 10 MB y 10 archivos por solicitud (R066, punto a)

Multer limita la carga a 10 archivos de 10 MB, en memoria (`FilesInterceptor`).

**Válida solo para correr en local.**

- **Riesgos:**
  - En Vercel cada solicitud admite como máximo **4,5 MB** en total. Una solicitud más grande la rechaza la plataforma con 413, antes de llegar a Nest.
  - Diez archivos en memoria pueden ocupar hasta 100 MB por solicitud.
- **Reemplazo (feature 14):**
  - **Un PDF por solicitud, de hasta 4,5 MB**, asociado a un `import_jobs.id`.
  - La interfaz sube los archivos uno por uno y muestra el avance de cada uno.
  - Los PDF de facultad que superen el límite se informan con un error claro.

### D022 — PROVISIONAL: identidad visual de Atlas

La interfaz `/app/` aplica:

- la paleta de Atlas (D009 conserva su estructura);
- fuentes desde CDN: Open Sauce Two (jsDelivr/fontsource), Cabinet Grotesk (Fontshare) y Caveat (Google Fonts);
- navegación en píldora;
- la firma «By: Proyección Social» en la cabecera;
- tarjetas pastel, toasts con resorte de 600 ms y `favicon.svg`.

R027 y R028 siguen cumpliéndose.

**Válida solo para correr en local.**

- **Riesgos:**
  - Contradice `CLAUDE.md` y la «Guía visual» de `nexo-1.0`: Caveat, Open Sauce Two, Cabinet Grotesk, las píldoras flotantes y la firma están prohibidos.
  - Las fuentes de terceros envían solicitudes a dominios externos en cada visita, fallan sin conexión y se suman a la carga inicial.
  - La firma puede leerse como respaldo institucional.
- **Reemplazo (feature 11):**
  - Un sistema de diseño propio que conserva **solo la paleta**.
  - Tipografía propia **self-hosted**, sin Caveat ni la firma de Proyección Social.
  - Radios de 10 y 6 px, espaciado de 4 px, modo claro y oscuro.
  - Motion de 150 a 300 ms que respeta `prefers-reduced-motion`.
  - Carga inicial de 200 KB o menos sin fuentes (R056, R060).

### D023 — Carga por consola

`scripts/import-offer.mjs` (`pnpm run db:import-offer <semestre> [--activate] [--prune] <pdf|carpeta>...`) usa `pg` con `DATABASE_URL`. Funciona así:

- Recorre las carpetas buscando `*.pdf`.
- Usa el mismo `OfferExtractor` local (D012, D018) y el mismo `importOffer` compilado en `dist/`.
- Imprime el informe.
- Si falta la URL, el semestre o los archivos, imprime cómo se usa y termina con código distinto de cero sin abrir transacciones (R071).

No se rige por los límites HTTP: es el canal de mantenimiento para cargas grandes.

## Comprobaciones

Pruebas con `node:test` y PGlite (`pnpm run test:e2e` y `test:unit`). Las primeras tres son las que pidió el usuario; las demás completan la cobertura de R065–R073.

1. **R068: el retiro nunca toca grupos de un horario.**
   - Carga 2026-1 con dos grupos de una asignatura.
   - Un estudiante guarda un horario con el grupo A.
   - Se recarga con `prune` sin los grupos A ni B.
   - Resultado: B se retira, A sigue con sus sesiones y el horario sigue válido.
   - Además, una recarga parcial sin `prune` no retira nada.
2. **R067: una carga que falla a mitad no cambia nada.**
   - Se usa un `SqlExecutor` de prueba que delega en PGlite y lanza un error en la N-ésima consulta de la transacción, después de insertar asignaturas y grupos.
   - Los conteos de semestres, asignaturas, grupos, sesiones y créditos, y el semestre activo, son iguales antes y después.
   - Por HTTP, un `OfferExtractor` falso que falla deja la carga en `failed` con mensaje y la oferta sin cambios.
3. **R072: las materias con 0 créditos no cuentan para el tope de 21.**
   - **Unitaria en `planner-rules`:** 21 créditos más un grupo de 0 créditos da `valid`, `totalCredits = 21` y ninguna violación `CREDIT_LIMIT_EXCEEDED`.
   - **E2e:** agregar ese grupo a un horario de 21 créditos responde 201, y tras registrar 3 créditos el total leído es 24.
   - **Interfaz (`web.e2e`):** el contador muestra el aviso de créditos sin registrar.
4. **R065:** 401 sin token, 403 con rol ESTUDIANTE, 200 con ADMINISTRADOR. La prueba ya existe y se conserva.
5. **R066:**
   - Un archivo que no es PDF responde 400.
   - Una carga válida con un extractor falso pasa de `processing` a `done` con el informe.
   - Una segunda carga mientras la primera espera (extractor falso bloqueado) responde 409 con `code: 'IMPORT_IN_PROGRESS'`.
6. **R067, idempotencia:**
   - Recargar conserva los conteos y los créditos registrados (la prueba ya existe).
   - La normalización une horas seguidas y da códigos estables (unitaria, ya existe).
7. **R069:** activar otro semestre deja exactamente uno activo, y un horario del anterior responde `SEMESTER_CLOSED` al modificarlo.
8. **R070:** un registro en bloque con un código inexistente lo informa en `notFound`; 0 o 31 créditos responden 400 sin cambios.
9. **R071:** el script sin argumentos termina con código distinto de cero y muestra cómo se usa.
10. **R073:** después de `reference.sql` sobre una base vacía hay sedes y planes y no hay semestres, asignaturas ni grupos.
11. **D012:** `test/offer-contract.unit.test.mjs` comprueba las claves de `test/fixtures/extractor-sample.json` (asignatura, grupo y hora, como en la tabla de D012) y que pasa por `normalizeOffer` sin errores. Así se fija el contrato que deberá respetar el `HttpExtractor`.

Los PDF reales no entran a CI, por tamaño y porque no hay Python en CI. La carga real de los 8 PDF se registra como evidencia manual.

### Problema conocido: prueba intermitente del PORT inválido

`test/ping.e2e.test.mjs`, «el arranque rechaza PORT inválido con salida no cero», falló **una vez** (42/43 pruebas) durante la revisión del trabajo sin commit y pasó en las **dos ejecuciones siguientes**. La causa no se capturó. La hipótesis es un tiempo de espera del proceso hijo bajo carga de la máquina, porque la prueba lanza `node dist/main.js` y espera su salida.

Esta feature no la cambia. Se registra para investigarla en la feature 7 (plataforma). Si vuelve a fallar, hay que guardar `stdout`, `stderr` y el código de salida.

## Risks / Trade-offs

- **[Calidad del texto de los PDF]** → El parser de NEXO-UD se conserva tal cual. Las ubicaciones sin sede (16 %) quedan con `null` y no aparecen al filtrar por sede; mejorar `CAMPUSES` es incremental.
- **[Créditos en 0 hasta que el administrador los registre]** → Los horarios pueden superar 21 créditos reales. R072 lo advierte en la interfaz, y ADMIN-04 completo lo resolverá con el plan CSV.
- **[Códigos de grupo derivados de un hash]** → Si cambia el horario de un grupo sin número, cambia su código: se crea un grupo nuevo y el viejo solo se retira con `prune`. Si está en un horario, se conserva.
- **[Carga de 2–3 minutos en una sola transacción]** → Mantiene bloqueos largos sobre la oferta del semestre. Es aceptable en local; la feature 14 la parte por PDF.
- **[Decisiones provisionales D018–D022]** → Cada una nombra su reemplazo. Ninguna debe llegar a producción sin la feature 11 o la 14.

## Migration Plan

1. No hay migración estructural nueva.
2. En una base existente con el demo de D008 hay dos opciones:
   - recrearla aplicando las migraciones y `db:seed` (referencia);
   - borrar la oferta de demostración antes de la primera carga real.
3. Cargar la oferta con la pestaña Administrar o con `db:import-offer`.
4. **Rollback:** volver a la feature 5 y ejecutar su `db:seed`. Los datos cargados no dependen del código nuevo.

## Open Questions

- Fuente oficial de créditos, tipo y prerrequisitos por plan (ADMIN-04 completo, feature 14).
