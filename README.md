# Nexo

Planificador de horarios para estudiantes de la Universidad Distrital. No es un sistema oficial: la inscripción se hace en el SGA.

- **API** (`src/`): NestJS con TypeScript y módulos ESM. Todo vive bajo `/api/v1`, salvo `/ping` y la documentación Swagger (`/api`), que no se publica en producción.
- **Interfaz** (`web/`): React con Vite, en su propio paquete. Solo se comunica con la API por HTTP.

**Qué está hecho y qué falta:** [seguimiento del proyecto](documentacion/seguimiento.md).

Para verlo con datos ficticios, solo con Node y pnpm: `pnpm install --frozen-lockfile` y `pnpm run demo` ([guía de la demo](documentacion/demo.md)). Con Docker, ve a [Docker](#docker). Para programar, sigue aquí.

## Requisitos

- Node.js 24 LTS, versión 24.15.0 o posterior de la línea 24 (`engines`: `>=24.15.0 <25`).
- pnpm 11.25.0, fijado en `packageManager`.
- PostgreSQL. Si no tienes uno, [levanta solo la base con Docker](#solo-la-base).
- Python 3, para [cargar la oferta](#cargar-la-oferta), [armar los planes de estudio](data/study-plans/README.md) y correr `test:e2e`.

## Instalar y ejecutar

Desde la raíz del repositorio, con una base PostgreSQL vacía:

```sh
pnpm install --frozen-lockfile
export DATABASE_URL=postgresql://nexo:nexo@localhost:5432/nexo
export JWT_SECRET=una-clave-aleatoria-de-al-menos-32-bytes
pnpm run db:migrate          # crea las tablas
pnpm run db:seed             # sedes y carreras
pnpm run db:import-plans     # planes de estudio de todas las carreras
pnpm run start:dev           # API, en http://localhost:3000
pnpm run web:dev             # interfaz, en http://localhost:5173 (en otra terminal)
```

En PowerShell, las variables se definen con `$env:DATABASE_URL = '…'` y `$env:JWT_SECRET = '…'`.

La oferta empieza vacía: ve a [Cargar la oferta](#cargar-la-oferta). Sin `DATABASE_URL`, la API arranca igual, pero las rutas que necesitan la base responden `503`. Si está definida y PostgreSQL no responde, el arranque falla.

`start:dev` y `web:dev` recargan al guardar. Para correr la versión compilada:

```sh
pnpm run build && pnpm run start:prod   # API
pnpm run web:build                      # interfaz, en web/dist/
```

Para cambiar el puerto de la API, define `PORT`. `web:dev` reenvía `/api` a `http://localhost:3000`; si la API está en otra dirección, defínela en `NEXO_API_URL`.

`curl -i http://localhost:3000/ping` responde `200` y el texto `pong` si la API está viva. No consulta la base.

`pnpm-lock.yaml` fija las dependencias. Si las cambias a propósito, usa `pnpm install` y sube el lockfile junto con el `package.json`.

## Vistas

| Dirección | Vista |
| --- | --- |
| `/` | Inicio |
| `/planificador` y `/planificador/:id` | Busca la oferta por nombre, código o SNIES, la filtra y arma el horario. Una materia puede quedar sin grupo. Los grupos se cambian con un clic y se ve cómo quedarían antes de elegir. Los bloques personales se mueven arrastrándolos o con las flechas. Con cuenta, cada horario es una pestaña. La búsqueda y sus filtros van en la dirección, así que se puede compartir. |
| `/planificador/comparar/:a/:b` | Dos horarios de la cuenta lado a lado, con lo que tienen distinto |
| `/horarios` y `/horarios/:id` | Horarios guardados, con los de semestres anteriores en solo lectura |
| `/guia`, `/terminos` | Guía de inscripción en el SGA, y términos y condiciones |
| `/verificar`, `/recuperar`, `/restablecer` | Confirmar el correo o pedir otro enlace, recuperar la contraseña y definir una nueva |
| `/cuenta` | Datos propios, cambiar la contraseña y eliminar la cuenta |
| `/mis-reportes` | Reportes enviados, con su estado y la respuesta |
| `/admin`, `/admin/planes`, `/admin/reportes` | Carga de oferta, semestres y créditos, planes de estudio y bandeja de reportes, solo para administradores |

Los horarios se exportan a PDF, PNG o JPG en el modo claro u oscuro que se esté usando, o se imprimen en carta horizontal. Sin iniciar sesión funciona un modo invitado: el horario se guarda en el navegador y se valida con el servidor. Al entrar a una cuenta con el correo confirmado, ese horario pasa a la cuenta. En desarrollo, `/_componentes` muestra los componentes base.

**Cabeceras de seguridad.** La CSP no admite estilos ni scripts en línea. `style={…}` de React funciona; una etiqueta `<style>`, no. Por eso solo se usan las piezas de Radix que no insertan estilos: lo comprueba `web/test/unit/radix.test.mjs`. `web:dev` no lleva la CSP, porque Vite inserta código al recargar.

## Cargar la oferta

Las materias, los grupos y los horarios salen de los PDF de horarios. `db:seed` solo carga las sedes y las carreras ([reference.sql](migrations/seed/reference.sql)).

El extractor [scripts/pdf-extractor](scripts/pdf-extractor/extractor_horarios.py) (tomado de NEXO-UD) necesita Python 3 con `pdfplumber`:

```powershell
py -m venv scripts/pdf-extractor/.venv
scripts/pdf-extractor/.venv/Scripts/pip install -r scripts/pdf-extractor/requirements.txt
```

El servidor usa `PYTHON_BIN` si está definida; si no, ese entorno virtual y, por último, el Python del sistema. Hay dos formas de cargar:

- **Interfaz:** una cuenta con rol `ADMINISTRADOR` (ver `admin:promote`) tiene la vista **Administrar**: sube hasta 10 PDF, elige el semestre, lo activa y registra créditos.
- **Consola:** `pnpm run db:import-offer 2026-1 --activate ruta/a/los/pdfs`.

Cada PDF tiene que traer sus columnas de sede, edificio, salón y docente. Si le faltan, la carga queda como fallida y la oferta no cambia: hay que descargar otra vez el horario oficial.

Recargar es idempotente y conserva los créditos. Los grupos que desaparecieron solo se retiran con la opción correspondiente (`--prune`), y nunca si están en el horario de alguien. **Los PDF no traen créditos**: las asignaturas entran con 0 («sin registrar») y el límite de 21 no se verifica para ellas hasta que el administrador los registre.

El estado de cada carga queda en la base. Si el servidor se detiene a mitad, la carga aparece como fallida a los 30 segundos, la oferta no cambia y se puede repetir. Solo hay una a la vez, aunque haya varios procesos de la API; la carga por consola no cuenta en ese límite, pero espera su turno para escribir.

### Corregir una oferta ya cargada

Lo que está en la base se queda como se leyó el día que se cargó. Si ese día la lectura tenía un error, **se vuelven a cargar todos los PDF de ese semestre, sin `--prune`**, por cualquiera de las dos formas. Hace falta una vez en estos casos:

- **Cargada antes de la migración `0008`:** hay salones con palabras repetidas («CALLE 34 CALLE 34 AULA 402») y parte del salón puede estar en el nombre del docente. La base se pasa primero a la versión nueva: [En una base que ya existe](#en-una-base-que-ya-existe).
- **Cargada antes de la `0003`:** las sedes de Macarena B quedaron como Macarena A.

Cada grupo conserva su identificador, así que los horarios guardados, los reportes y los colores siguen igual. A los grupos que el PDF trae sin código se los reconoce por la materia y las horas. Si uno cambió de horas, entra como nuevo y el anterior se queda.

Un horario de invitado guarda en el navegador el salón que vio al elegir el grupo: se corrige al volver a elegirlo.

## Cargar planes de estudio

Los planes de todas las carreras ya están en [data/study-plans](data/study-plans/README.md), donde también se explica de dónde salen y cómo actualizarlos. Da igual cargarlos antes o después de la oferta. Hay dos formas:

- **Consola:** `pnpm run db:import-plans` carga todos, con las carreras, los electivos extrínsecos y cuáles planes son vigentes. Con nombres de archivo, solo esos planes. No pregunta nada: en cada caso dudoso aplica la opción que la interfaz sugiere, y el resumen dice cuál fue. Repetirlo no cambia nada.
- **Interfaz:** para revisar cada caso antes de guardar. No marca un plan como vigente: eso sale siempre de la lista de planes.

### En una base que ya existe

La migración `0008` pasa los planes a tener número y une las dos versiones que podía tener una carrera. Las cuentas, los horarios, las materias, los grupos y los créditos se conservan. El orden es:

1. **Guardar una copia de la base.** La `0008` no se puede deshacer. Además, una rama que no la traiga no arranca con la base ya migrada: para volver a ella hay que restaurar la copia.
2. `pnpm run db:migrate`
3. `pnpm run db:seed`, que corrige los nombres de las carreras.
4. `pnpm run db:import-plans`
5. Volver a cargar los PDF de cada semestre, para [corregir los salones](#corregir-una-oferta-ya-cargada).

Con Docker, los pasos 2 y 3 los hace la API al arrancar, y los PDF se suben desde **Administrar**. Por eso **la copia va antes de reconstruir**. Trae correos y contraseñas cifradas: déjala fuera del repositorio.

```sh
docker compose exec db pg_dump -U nexo -Fc -f /tmp/nexo.dump nexo
docker compose cp db:/tmp/nexo.dump ../nexo-antes-de-0008.dump
docker compose up -d --build --wait
docker compose exec api node scripts/import-plans.mjs
```

Para restaurarla, con la API detenida:

```sh
docker compose stop api web
docker compose cp ../nexo-antes-de-0008.dump db:/tmp/nexo.dump
docker compose exec db pg_restore -U nexo -d postgres --clean --create /tmp/nexo.dump
```

En Neon es la misma secuencia, pero la migración se aplica sola cuando el cambio llega a `develop` ([Migraciones](#migraciones)): la copia se saca antes de fusionar.

### Desde la interfaz

En **Administrar → Planes** se eligen uno o varios CSV, uno por plan. El nombre `plan-<carrera>-<número>.csv`, por ejemplo `plan-020-335.csv`, dice de qué plan es cada uno; si no lo dice, la vista pide la carrera y el número. Primero se ve qué cambiaría en cada plan, y nada se guarda hasta confirmar. Un archivo con errores no se carga, y no impide cargar los demás: esos se guardan todos o ninguno. Si el plan no existe, se crea. Un ejemplo ficticio está en [plan-ficticio.csv](test/fixtures/plan-ficticio.csv): **sus códigos y créditos son inventados, no lo cargues en la base real**.

| Columna | Valores |
| --- | --- |
| `codigo` | El de la asignatura, con sus ceros a la izquierda. Es la única obligatoria en cada fila |
| `nombre` | Crea las asignaturas que no estén en Nexo y descubre códigos equivocados. No cambia el de las que ya están |
| `snies` | Hasta 30 caracteres |
| `creditos` | De 1 a 30 |
| `semestre` | De 1 a 12 |
| `tipo` | `NINGUNA` (obligatoria), `INTRINSECA`, `EXTRINSECA` o `PROPEDEUTICA` (opcional para el título de tecnólogo y necesaria para seguir a la ingeniería) |
| `prerrequisitos` | Códigos separados por punto y coma; entre comillas si son varios |

- El archivo va en UTF-8, separado por coma o punto y coma, con las siete columnas en la primera línea y hasta 1000 asignaturas. En una carga caben 200 archivos, de hasta 1 MB cada uno y 4 MB entre todos. En Excel: «CSV UTF-8», y la columna de códigos con formato de texto para que no le quite los ceros a la izquierda.
- **Una celda vacía es «sin dato»: conserva lo que hubiera.** Por eso un CSV no puede borrar un dato.
- **Lo dudoso no es un error: es un caso con una sugerencia ya marcada**, que se puede cambiar. Son casos los créditos distintos a los de Nexo, un código que solo cambia en los ceros a la izquierda, un nombre que no se parece, una asignatura que sale dos veces, prerrequisitos en círculo y las asignaturas del plan que el archivo ya no trae.
- Los créditos son de la asignatura, no del plan: cambiarlos en un archivo los cambia en todos los planes que la tengan.
- Los prerrequisitos solo informan: nunca impiden agregar una materia. Salen en `GET /api/v1/catalog/study-plans/:id/subjects`, en `prerequisites` (una lista vacía es «sin datos»). Los de una sola materia, en `GET /api/v1/catalog/subjects/:id/prerequisites?studyPlanId=…`: el planificador los muestra al abrirla.

Para dar el rol `ADMINISTRADOR`, define `ADMIN_EMAIL` con el correo institucional de una cuenta activa existente y ejecuta `pnpm run admin:promote` en un entorno de mantenimiento con acceso a `DATABASE_URL`. La operación actualiza solamente esa cuenta. El registro público nunca permite elegir el rol; las rutas protegidas consultan el rol vigente en la base incluso para tokens ya emitidos.

## API

La especificación completa está en Swagger, en `http://localhost:3000/api`.

**Rutas públicas:** `/ping`, `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `refresh`, `logout`, `verify`, `verification`, `password/forgot` y `password/reset`, todo `GET /api/v1/catalog/…` y `validate`, `options` y `selectable` en `POST /api/v1/planner/…`. Las demás exigen `Authorization: Bearer <accessToken>` y una cuenta activa.

**Rutas con token:**

- Horarios: `GET|POST /api/v1/schedules`, `GET|PATCH|DELETE /api/v1/schedules/:id`, `POST …/:id/duplicate`, y `PUT …/:id/contents`, que reemplaza las materias y los bloques de una vez (con ella se deshace).
- Materias: `POST /api/v1/schedules/:id/subjects`, que la agrega sin grupo, y `PATCH|DELETE …/subjects/:subjectId`.
- Grupos: `POST /api/v1/schedules/:id/groups`, `PATCH|DELETE …/groups/:groupId`, `GET …/subjects/:subjectId/groups`, y `PUT|DELETE …/subjects/:subjectId/group`, que lo elige o deja la materia sin grupo. `POST …/:id/selectable` cuenta cuántos grupos se pueden elegir de hasta 500 materias, sin guardar nada.
- Bloques: `POST /api/v1/schedules/:id/blocks` y `PATCH|DELETE /api/v1/schedules/:id/blocks/:blockId`.
- Cuenta: `GET|DELETE /api/v1/auth/me`, `GET|PUT /api/v1/me/study-plan`, `PUT /api/v1/me/approved-subjects` y `GET /api/v1/me/progress`.
- Reportes: `POST /api/v1/reports`, `GET /api/v1/me/reports` y `GET /api/v1/me/reports/:id`.
- Administración: `/api/v1/admin/…`, solo con rol `ADMINISTRADOR`.

### Buscar en la oferta

`GET /api/v1/catalog/subjects` (HOR-02, RF-2.1) responde por páginas:

```json
{ "semester": { "code": "2026-1" }, "totals": { "subjects": 77, "groups": 623 }, "nextCursor": "…", "items": [] }
```

`items` son las asignaturas con solo los grupos que cumplen; `totals` cuenta toda la búsqueda, no la página. Para seguir, se repite la URL añadiendo `cursor=<nextCursor>`; en la última página llega `null`. Un cursor de otros filtros o de otro semestre responde `400`. Con un solo plan, `section` dice en qué parte va cada una: su semestre, `ELECTIVES` o `UNPLACED`. `outsidePlan` es `true` si solo está en otros planes de la carrera y no en el vigente; esas van de últimas.

| Parámetro | Valor |
| --- | --- |
| `q` | Palabras sobre nombre, código interno o SNIES |
| `semesterId` | Por defecto, el semestre activo |
| `studyPlanId` | Uno o varios planes o carreras completas, hasta 300: `12,15`. Los `id` salen de `/catalog/study-plans`, donde la carrera completa es la que trae `number: null`. Agrega el tipo y el semestre. Con un solo plan ordena por su semestre, y con varios, por nombre |
| `type` | `OBLIGATORIA`, `INTRINSECA`, `EXTRINSECA` o `PROPEDEUTICA`, uno o varios, en al menos uno de los planes pedidos; exige `studyPlanId` |
| `subjectId` | Solo entre estas asignaturas, hasta 100 |
| `campusId` | Grupos con alguna sesión en una de estas sedes, hasta 100: `1,3` |
| `faculty` | Una o varias facultades del proyecto que ofrece el grupo, tal como las da `/catalog/study-plans`, hasta 30 |
| `days` | Todas las sesiones en esos días, 1 = lunes: `2,4` |
| `bands` | `MANANA` (6-12), `TARDE` (12-18), `NOCHE` (18-22): `MANANA,TARDE` |
| `teacher` | Hasta 6 palabras del docente, en cualquier orden y sin importar tildes |
| `group` | Código completo (`020-81`) o solo el número (`81`) |
| `groupIds`, `blocks` | Horario de invitado a no cruzar: ids de grupo y bloques `día-inicio-fin` (`1-6-8,3-14-16`), hasta 30 de cada uno |
| `ungroupedIds` | Materias sin grupo de ese horario de invitado, hasta 30. No ocupan horas |
| `scheduleId` | Horario guardado propio a no cruzar; exige token y no admite `groupIds`, `ungroupedIds` ni `blocks` |
| `onlyCompatible` | Con un horario, `false` trae también los grupos que se cruzan con él |
| `counts` | `true` agrega a cada asignatura cuántos de sus grupos se pueden elegir en ese horario, con todas las reglas; exige uno |
| `limit` | De 1 a 50 (30 por defecto) |

Los filtros de grupo se cumplen todos en un mismo grupo. La compatibilidad solo mira horas: un grupo que se muestra todavía puede rechazarse por créditos, por un cruce que el horario ya tenía o porque el semestre está cerrado.

```sh
curl "http://localhost:3000/api/v1/catalog/subjects?q=calculo&bands=MANANA&limit=10"
curl "http://localhost:3000/api/v1/catalog/subjects?teacher=gomez&blocks=1-6-8"
curl -H "Authorization: Bearer $TOKEN" "http://localhost:3000/api/v1/catalog/subjects?scheduleId=1"
```

Cada grupo trae `openReport`: `true` si tiene un reporte de horario sin cerrar (R054). No dice cuántos ni de quién.

Los PDF no traen tipo, semestre del plan ni SNIES: mientras no se [carguen los planes](#cargar-planes-de-estudio), `type` no devuelve resultados y el orden con plan es por nombre.

**Medición (R061).** Con la API en marcha y `DATABASE_URL` apuntando a su misma base (solo se lee):

```sh
node scripts/measure-offer-search.mjs http://127.0.0.1:3000/api/v1
```

Informa la base, el tamaño de la oferta, p50 y p95, y termina con error si el p95 pasa de 300 ms. Con `NEXO_TOKEN` y `NEXO_SCHEDULE_ID` mide además un horario guardado. Requiere haber compilado (`pnpm run build`).

### Reglas del horario

El servidor las comprueba en cada cambio y responde `409` con un `code`:

| Regla | `code` |
| --- | --- |
| Máximo 5 horarios por estudiante en el semestre activo | `SCHEDULE_LIMIT_REACHED` |
| Máximo 21 créditos por horario | `CREDIT_LIMIT_EXCEEDED` |
| Sin cruces entre grupos ni bloques personales | `SCHEDULE_CONFLICT` |
| Cada asignatura, una sola vez, con grupo o sin él | `SUBJECT_ALREADY_IN_SCHEDULE` |
| Máximo 30 materias por horario | `SUBJECT_LIMIT_REACHED` |
| Los horarios de semestres cerrados son de solo lectura | `SEMESTER_CLOSED` |
| El grupo debe pertenecer al semestre del horario | `GROUP_NOT_IN_SEMESTER` |
| `PUT …/contents` lleva la `version` que se leyó: si otra ventana cambió el horario, no lo reemplaza | `SCHEDULE_CHANGED` |

Una materia sin grupo no ocupa horas ni suma créditos. Cada horario trae en `credits` su estado (`NORMAL`, `NEAR` desde 18, `FULL` con 21 o `EXCEEDED`) y cuántas materias y créditos están sin grupo. Uno excedido, porque se registraron créditos después de armarlo, se puede seguir cambiando mientras no sume más.

### Cuentas

`POST /api/v1/auth/register` recibe JSON con `email`, `nickname`, `password` y `studentCode`.
El correo debe terminar en `@udistrital.edu.co`. El apodo debe comenzar con una letra y tener entre 3 y 30 letras, números o guiones bajos. El código estudiantil tiene 11 dígitos: año (4), semestre (`1` o `3`), proyecto curricular (3) y consecutivo (`001` a `299`). La contraseña debe tener al menos 8 caracteres y no superar 72 bytes UTF-8; el mismo límite de bytes se aplica al iniciar sesión. Se devuelve `201` sin cuerpo, `400` para datos inválidos y `409` solo si el apodo está en uso: que un correo o un código ya existan no se dice en la respuesta, sino por correo a la dirección escrita. El rol siempre se asigna en el servidor como `ESTUDIANTE`; el cliente no puede solicitar `ADMINISTRADOR`. Se guarda un hash Bcrypt con coste 12.

`POST /api/v1/auth/login` recibe `email` y `password`; devuelve `accessToken` (15 minutos), `tokenType: Bearer` y `expiresIn: 900`, y deja la cookie de renovación `nexo_refresh` (`HttpOnly`, `SameSite=Lax`, `Secure` en `production`, 7 días desde el último uso). `POST /api/v1/auth/refresh` cambia esa cookie y devuelve un token nuevo; `POST /api/v1/auth/logout` cierra la sesión. Ambas exigen `Content-Type: application/json`. Reutilizar una cookie ya reemplazada, pasados 10 segundos, cierra la sesión.

**Verificación.** La cuenta nueva no entra hasta confirmar su correo con el enlace recibido y su contraseña (`POST /api/v1/auth/verify`); si no lo hace en 24 horas, se borra. `POST /api/v1/auth/verification` reenvía el enlace sin alargar ese plazo. Las cuentas anteriores a la migración `0004` entran y consultan sin verificar, pero toda operación que guarde responde `403 EMAIL_NOT_VERIFIED`, y nunca se borran por plazo.

**Recuperación.** `POST /api/v1/auth/password/forgot` envía un enlace de una hora y `POST /api/v1/auth/password/reset` cambia la contraseña y cierra todas las sesiones.

**Cuenta propia.** `GET /api/v1/auth/me` entrega los datos de la cuenta y `DELETE /api/v1/auth/me` con `password` la elimina junto con sus horarios, su progreso y sus reportes.

**Límites.** Ingreso, registro, reenvío, recuperación y confirmación de enlaces tienen un máximo de intentos, contado en PostgreSQL. Al superarlo se responde `429 TOO_MANY_ATTEMPTS` con `Retry-After`.

**Correo en local.** No se envía nada: cada mensaje, con su enlace, aparece en la consola de la API.

### Reportes

`POST /api/v1/reports` (HOR-15) exige el correo verificado:

```json
{
  "type": "CAMBIO_SALON",
  "description": "La clase pasó al aula 405.",
  "groupId": 12,
  "session": { "day": 1, "startHour": 6 },
  "context": { "path": "/planificador", "appVersion": "1.0.0", "screen": { "width": 1366, "height": 768 } }
}
```

- `type`: `ERROR_HORARIO`, `CAMBIO_SALON`, `INFORMACION_INCORRECTA`, `FALLO_APP` o `SUGERENCIA`. `description`: de 10 a 2000 caracteres.
- Lo reportado es opcional: `subjectId`, o bien `groupId` con `session` si es solo una de sus sesiones. Debe estar en la oferta activa; si no, `409 NOT_IN_ACTIVE_OFFER`. El servidor guarda una copia de sus datos en `target`, que no cambia aunque se recargue la oferta o se borre el grupo.
- `context` es una lista cerrada: otro campo responde `400`. De `path` se descarta lo que siga a `?` o `#`. El navegador se toma de `User-Agent`.
- Máximo 10 por cuenta cada 24 horas; el siguiente responde `429 REPORT_LIMIT_REACHED` con `Retry-After`.

`GET /api/v1/me/reports` lista los propios con su estado y la última nota. Uno ajeno responde `404`, igual que uno inexistente.

**Atenderlos (ADMIN-07).** `GET /api/v1/admin/reports` admite `status`, `type` y `subject` (palabras del nombre o el código). `GET /api/v1/admin/reports/:id` añade el historial. `PATCH /api/v1/admin/reports/:id` recibe `status` (`PENDIENTE`, `EN_REVISION`, `RESUELTO` o `DESCARTADO`), `note`, que lee quien reportó, y la `version` que se estaba viendo. Si otro administrador se adelantó responde `409 REPORT_CHANGED`; si ya tiene ese estado, `409 REPORT_STATUS_UNCHANGED`. El historial no se puede editar, ni siquiera desde la base.

Ambas listas van de la más reciente a la más antigua, con `total`, `nextCursor`, `cursor` y `limit` (de 1 a 50, 20 por defecto).

**Abrir el formulario desde la interfaz (D140).** Está en el menú y en el pie. Cualquier vista lo abre ya lleno con los mismos objetos que entrega la búsqueda o un horario:

```tsx
import { useAccount } from '../account/AccountDialogs.tsx';

const { report } = useAccount();
report({ subject });                   // una materia
report({ subject, group });            // un grupo
report({ subject, group, session });   // una sesión del grupo
```

El formulario resuelve solo la falta de sesión y el correo sin verificar. Lo reportado debe ser del semestre activo. En `/_componentes` se puede probar con una clase real. En el planificador lo abren «¿Algo está mal?», en la tarjeta de cada grupo, y la ventana de cada clase.

## Cómo está organizado el código

| Carpeta | Qué hay |
| --- | --- |
| `src/planner` | Horarios. `domain/` tiene las reglas; el servicio carga, pide el cambio y guarda; el repositorio tiene el SQL |
| `src/catalog` | Consulta de semestres, sedes, planes y oferta |
| `src/offer` | Lectura de los PDF y de los CSV de planes, y su carga |
| `src/study-plans` | Arma los CSV de planes con las páginas guardadas del SGA. No usa la base |
| `src/offer-search` | Búsqueda en la oferta por páginas, con sus filtros |
| `src/auth` | Registro, ingreso y los guards que protegen las rutas |
| `src/feedback` | Reportes: enviarlos, seguirlos y atenderlos |
| `src/progress` | Plan de estudios y avance de cada estudiante |
| `src/database`, `src/config` | Conexión a PostgreSQL y validación de las variables |
| `web/src/api` | Único lugar que llama a la API, y las formas de sus respuestas |
| `web/src/state` | Estado compartido: sesión, oferta, búsqueda y horario abierto |
| `web/src/guest` | Horario de invitado, guardado en el navegador |
| `web/src/format` | Funciones puras que preparan lo que se muestra |
| `web/src/ui` | Colores y componentes base. Los describe la [guía visual](web/GUIA-VISUAL.md) |
| `web/src/views` | Una carpeta por vista |
| `migrations` | Esquema de la base, en archivos numerados |
| `data/study-plans` | Los CSV de los planes y la lista de carreras, de la que sale `migrations/seed/reference.sql`. Los escribe `plans:build` |
| `scripts` | Comandos de `package.json`. `pdf-extractor/` lee los horarios y `plan-extractor/` las páginas del SGA; `sga/` se usa en el navegador para guardarlas |

Lo que siempre se cumple:

- `src/planner/domain` no conoce Nest, HTTP ni SQL.
- Las reglas del horario las decide el servidor. La interfaz muestra lo que él responde; los tres topes que conoce por su cuenta (créditos, horarios y bloques personales) están en `web/src/guest/limits.ts`.
- `web/` no importa código de `src/`. Tampoco puede cada carpeta de `web/src` importar cualquier otra: lo comprueba `web/test/unit/imports.test.mjs`.
- Antes de crear o cambiar una vista se lee la [guía visual](web/GUIA-VISUAL.md): qué componente usar, con qué colores, medidas y textos, y qué revisar al final. `web/test/unit/guide.test.mjs` la compara con el código.
- El esquema cambia solo con migraciones, nunca desde TypeORM (`synchronize: false`).

**Comentarios.** Explican lo que el código no dice por sí solo: por qué se hizo así, qué significa un valor vacío, qué se incluye en un rango, qué errores lanza. Si solo repiten el nombre, sobran. `/** */` es para quien usa la función; `//`, para quien la modifica. Se corrigen en el mismo cambio que el código.

**Códigos entre paréntesis.** Llevan a la razón de cada cosa. `INI`, `HOR`, `ESTUD` y `ADMIN` son casos de uso del [Modelo Funcional](documentacion/Modelo_Funcional_NexoUD.pdf), igual que `RF-2.5` y los demás `RF` con punto; los que le faltaban, como `HOR-16`, y los `R` con tres cifras están en [nexo-1.0.md](documentacion/nexo-1.0.md) y `openspec/specs/`. `D` es una decisión, en el documento técnico de cada feature, dentro de `sdd/`.

## Configuración

La configuración se valida al arrancar con Joi (`@nestjs/config`). Si falta una variable obligatoria o tiene un formato inválido, el proceso termina con un error que nombra la variable, **nunca su valor**. El perfil sale de `NODE_ENV` (`development` o vacío = local, `test`, `production`). En local, la API lee un archivo `.env` si existe; copia [.env.example](.env.example) y complétalo. Los comandos `db:*` y `admin:promote` no lo leen: necesitan las variables en la terminal. `.env` está en `.gitignore`: nunca se sube.

| Variable | local | test | production | Descripción |
| --- | --- | --- | --- | --- |
| `DATABASE_URL` | opcional | opcional | **obligatoria** | URL de PostgreSQL. Con `sslmode=require` (Neon) se conecta con TLS verificado; sin `sslmode`, sin TLS. Pool de 5 conexiones. En Neon usa la URL con pooler para la aplicación. |
| `JWT_SECRET` | **obligatoria** | opcional | **obligatoria** | Al menos 32 bytes. |
| `PORT` | opcional | opcional | opcional | Entero entre 1 y 65535 (3000 por defecto). |
| `PYTHON_BIN` | opcional | opcional | opcional | Intérprete del extractor de PDF. |
| `APP_URL` | opcional | opcional | **obligatoria** (`https`) | Dirección pública de la interfaz para los enlaces de los correos. En local, `http://localhost:5173`. |
| `SQS_QUEUE_URL` | no se usa | no se usa | **obligatoria** | Cola de correo que consume la función de Atlas. |
| `AWS_REGION` | — | — | opcional | `us-east-1` por defecto. |
| `SUPPORT_EMAIL` | opcional | opcional | **obligatoria** | Contacto que aparece en el aviso de código estudiantil en uso. |
| `TRUST_PROXY_HOPS` | opcional | opcional | opcional | Proxies de confianza delante de la API: 0 en local y 1 en `production` por defecto. |

## Migraciones

El esquema solo cambia con los archivos numerados de [migrations/](migrations/) (`0001`, `0002`, …). `pnpm run db:migrate` aplica en orden los que faltan; cada archivo corre en su propia transacción y se registra en la tabla de control `schema_migrations` (nombre, checksum y fecha). Repetirlo no cambia nada, y si un archivo ya aplicado se modifica, el comando se detiene: las migraciones aplicadas no se editan, se crea una nueva. Si una falla, se revierte completa y no se ejecutan las siguientes. Con Neon usa la URL **directa** (sin pooler). El comando nunca imprime la cadena de conexión.

```sh
DATABASE_URL='postgresql://…' pnpm run db:migrate
```

**Base creada a mano.** Si la base ya tiene el esquema (creado con `psql` antes de existir la tabla de control), `db:migrate` se detiene sin tocar nada y te indica el paso siguiente. Lo ejecutas tú, una sola vez, y nunca corre solo: ni al arrancar, ni en el workflow, ni con `db:migrate` sin el argumento.

```sh
# La base tiene las migraciones 0001 y 0002: se registran sin ejecutarlas y luego se aplica la 0003.
pnpm run db:migrate -- --mark-applied 0002
pnpm run db:migrate

# La base solo tiene la 0001: se registra esa y db:migrate aplica las siguientes.
pnpm run db:migrate -- --mark-applied 0001
pnpm run db:migrate
```

Antes de marcar comprueba que existan las tablas representativas (`users` para `0001`, `schedules` para `0002`) y se niega si la tabla de control ya tiene registros.

**Desde GitHub Actions.** [db-migrate.yml](.github/workflows/db-migrate.yml) aplica las migraciones pendientes a Neon al subir cambios de `migrations/*.sql` a `develop`, o a mano con *Run workflow*. Lee la conexión únicamente del secreto de repositorio `DATABASE_URL` (Settings → Secrets and variables → Actions, URL directa de Neon). Sin secreto, lo informa y termina sin aplicar nada. No se dispara con pull requests.

**La `0005` se puede aplicar después de la `0006` a la `0008`.** Llegó más tarde y solo toca `schedules` y `schedule_groups`: permite materias sin grupo, guarda su orden y numera los cambios de cada horario. Las materias que ya había conservan su grupo y su puesto. La API de esta versión no funciona sin ella, y la de una versión anterior falla si un horario tiene una materia sin grupo: para volver atrás, primero se restaura la copia.

## Docker

### Todo Nexo

Solo hace falta Docker. [docker-compose.yml](docker-compose.yml) levanta PostgreSQL 16, la API y la interfaz, con las migraciones, las sedes y las carreras ya cargadas:

```sh
docker compose up -d --build --wait
```

La interfaz queda en `http://localhost:5173`, y la API con Swagger en `http://localhost:3000/api`. La oferta empieza vacía. Para cargarla, crea una cuenta en la interfaz, dale el rol de administrador con su correo y sube los PDF desde **Administrar**:

```sh
docker compose exec -e ADMIN_EMAIL=correo@udistrital.edu.co api node scripts/promote-admin.mjs
```

Los planes de estudio se cargan una vez, con un comando:

```sh
docker compose exec api node scripts/import-plans.mjs
```

```sh
docker compose logs -f api    # mensajes de la API
docker compose down           # detiene todo y conserva los datos; añade -v para borrarlos
```

Corre la versión compilada: después de cambiar el código, repite el primer comando. La clave de las sesiones se genera en cada arranque, así que al reiniciar la API hay que volver a ingresar. Es solo para local; no se usa para desplegar.

Si el puerto 5432 está ocupado, define `NEXO_DB_PORT` antes de iniciar: `$env:NEXO_DB_PORT = 5433` en PowerShell o `export NEXO_DB_PORT=5433` en sh. También puede quedar fijo en `.env`.

### Solo la base

Para programar con recarga al guardar, levanta la base y corre la API y la interfaz con pnpm:

```sh
docker compose up -d --wait db
export DATABASE_URL=postgres://nexo:nexo@localhost:5432/nexo   # con el puerto de NEXO_DB_PORT, si lo cambiaste
export JWT_SECRET=una-clave-aleatoria-de-al-menos-32-bytes
pnpm run db:migrate && pnpm run db:seed
pnpm run start:dev
pnpm run web:dev              # en otra terminal
```

Las pruebas HTTP y las de navegador no necesitan Docker: usan PGlite.

## Pruebas

```sh
pnpm run test:unit                                  # reglas y funciones, sin red ni base
pnpm run test:e2e                                   # API por HTTP
pnpm run web:test                                   # funciones de la interfaz, sin navegador
pnpm --filter nexo-web exec playwright install      # una vez: descarga los navegadores de prueba
pnpm run web:test:browser                           # compila todo y prueba en Chromium, Firefox y WebKit
```

`test:e2e` necesita además Python 3, sin paquetes. Ninguna necesita `DATABASE_URL` ni un servidor activo: las que tocan la base usan PGlite (PostgreSQL en memoria), con las migraciones reales y un catálogo de demostración. Las de navegador corren con la política de seguridad de contenido (CSP) de producción, que está en [web/vercel.json](web/vercel.json). También comprueban que abrir el planificador no descargue más de 200 KB comprimidos, sin contar la letra (R060). `motion.spec.mjs` mide tiempos y corre sola, al final.

`pnpm run test:db` usa una base aislada llamada `nexo_integration_test` indicada en `DATABASE_URL`, con todas las migraciones aplicadas y el catálogo de prueba ([demo_catalog.sql](test/fixtures/demo_catalog.sql)) cargado. Además lanza dos `db:migrate` simultáneos contra una base temporal para comprobar que cada migración se aplica una sola vez, y carga los planes del repositorio en otra. Registra un usuario, comprueba el hash y el rol en PostgreSQL, inicia sesión y consulta la ruta protegida. También ejecuta peticiones concurrentes contra el planeador para comprobar en PostgreSQL real el límite de 5 horarios, el tope de 21 créditos y el rechazo de cruces. Elimina sus datos de prueba al terminar. También respalda y restaura bases temporales propias, así que necesita `pg_dump` y `psql` (en el `PATH` o en `PG_BIN`) y un usuario que pueda crear bases.

Lo que corre en cada pull request está en [ci.yml](.github/workflows/ci.yml) y [sdd-gate.yml](.github/workflows/sdd-gate.yml).

## Respaldo

`pnpm run db:backup <archivo.sql.gz>` guarda la base de `DATABASE_URL` y `pnpm run db:restore <archivo.sql.gz>` la restaura en una vacía, comprobando que quede igual. Necesitan las herramientas de PostgreSQL. Lee antes [respaldo.md](documentacion/respaldo.md): el archivo lleva datos personales.

## Despliegue

Nexo todavía no está desplegado. Qué cuentas, permisos, variables y pasos hacen falta, y qué queda pendiente, está en [despliegue.md](documentacion/despliegue.md).

## Colaborar

- Trabaja desde un **fork** o desde una **rama** del repositorio, según tus permisos.
- Cada feature usa una rama `feature/<número>-<nombre>` creada desde `develop`. **Reserva el número con un issue antes de ejecutar `sdd_kit.init`**, para que dos personas no tomen el mismo, y **sube la rama justo después del init**.
- El flujo es `init → approve_functional → approve_technical → implement → archive`; ninguna aprobación se salta. Las reglas completas están en [CLAUDE.md](CLAUDE.md); las comprobaciones de CI, en [ci.yml](.github/workflows/ci.yml) y [sdd-gate.yml](.github/workflows/sdd-gate.yml).
- Nunca subas `.env` ni secretos.

## Licencia

Todos los derechos reservados. Este repositorio es visible, pero no es software de código abierto.
