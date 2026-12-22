# Nexo

Base de aplicación NestJS con TypeScript y módulos ESM. Incluye `GET /ping` para comprobar que la aplicación responde. Toda la API vive bajo `/api/v1`; solo `/ping` y la documentación Swagger (`/api`) quedan fuera del prefijo.

## Registro y PostgreSQL

`POST /api/v1/auth/register` recibe JSON con `email`, `nickname`, `password` y `studentCode`.
El correo debe terminar en `@udistrital.edu.co`. El apodo debe comenzar con una letra y tener entre 3 y 30 letras, números o guiones bajos. El código estudiantil tiene 11 dígitos: año (4), semestre (`1` o `3`), proyecto curricular (3) y consecutivo (`001` a `299`). La contraseña debe tener al menos 8 caracteres y no superar 72 bytes UTF-8; el mismo límite de bytes se aplica al iniciar sesión. Se devuelve `201` sin cuerpo, `400` para datos inválidos y `409` para identidad repetida. El rol siempre se asigna en el servidor como `ESTUDIANTE`; el cliente no puede solicitar `ADMINISTRADOR`. Se guarda un hash Bcrypt con coste 12. La cuenta queda activa, pues la verificación de propiedad del correo (RF-02) aún no forma parte de este módulo.

`POST /api/v1/auth/login` recibe `email` y `password`; devuelve `accessToken`, `tokenType: Bearer` y `expiresIn: 3600`. Enviar `Authorization: Bearer <accessToken>` para consultar `GET /api/v1/auth/me`. Un guard global exige un token JWT válido en las rutas Nest salvo las marcadas explícitamente como públicas (`/ping`, `/api/v1/auth/register` y `/api/v1/auth/login`). La cuenta debe seguir activa para usar el token. Define `JWT_SECRET` con al menos 32 bytes antes de iniciar sesión. La especificación OpenAPI y su interfaz Swagger están en `GET /api`.

Para asignar el segundo rol base, `ADMINISTRADOR`, configura `ADMIN_EMAIL` con el correo institucional de una cuenta activa existente y ejecuta `pnpm run admin:promote` en un entorno de mantenimiento con acceso a `DATABASE_URL`. La operación actualiza solamente esa cuenta. El registro público nunca permite elegir el rol; las rutas protegidas consultan el rol vigente en la base incluso para tokens ya emitidos.

Para habilitar persistencia, crea una base PostgreSQL vacía (por ejemplo con Docker, ver más abajo) y define `DATABASE_URL`. Las migraciones se aplican con `pnpm run db:migrate` (ver "Migraciones"):

```powershell
$env:DATABASE_URL = 'postgresql://nexo:nexo@localhost:5432/nexo'
$env:JWT_SECRET = 'una-clave-aleatoria-de-al-menos-32-bytes'
pnpm run db:migrate
pnpm run db:seed
# La oferta se carga desde los PDF (ver "Cargar la oferta").
pnpm run start:dev
```

TypeORM usa esta conexión, la entidad `User` y `synchronize: false`; los cambios estructurales deben pasar por migraciones SQL. En local y en pruebas, sin `DATABASE_URL`, `/ping` y Swagger siguen disponibles y las rutas que necesitan base responden `503`; en producción la variable es obligatoria. Si la URL está definida pero PostgreSQL no responde, el arranque falla. La lógica de registro depende de interfaces inyectadas para persistencia y derivación de claves.

La prueba `pnpm run test:db` usa una base aislada llamada `nexo_integration_test` indicada en `DATABASE_URL`, con ambas migraciones ya aplicadas. Además lanza dos `db:migrate` simultáneos contra una base temporal para comprobar que cada migración se aplica una sola vez. Registra un usuario, comprueba el hash y el rol en PostgreSQL, inicia sesión y consulta la ruta protegida. También ejecuta peticiones concurrentes contra el planeador para comprobar en PostgreSQL real el límite de 5 horarios, el tope de 21 créditos y el rechazo de cruces. Elimina sus datos de prueba al terminar.

## Planeador académico

`pnpm run db:seed` carga solo datos de referencia: sedes y planes de estudio ([migrations/seed/reference.sql](migrations/seed/reference.sql)). Las materias, grupos y horarios salen de los PDF de horarios.

### Cargar la oferta

El extractor [scripts/pdf-extractor](scripts/pdf-extractor/extractor_horarios.py) (tomado de NEXO-UD) necesita Python 3 con `pdfplumber`:

```powershell
py -m venv scripts/pdf-extractor/.venv
scripts/pdf-extractor/.venv/Scripts/pip install -r scripts/pdf-extractor/requirements.txt
```

El servidor usa `PYTHON_BIN` si está definida; si no, ese entorno virtual y, por último, el Python del sistema. Hay dos formas de cargar:

- **Interfaz:** una cuenta con rol `ADMINISTRADOR` (ver `admin:promote`) tiene la pestaña **Administrar**: sube hasta 10 PDF, elige el semestre, lo activa y registra créditos.
- **Consola:** `pnpm run db:import-offer 2026-1 --activate ruta/a/los/pdfs`.

Recargar es idempotente y conserva los créditos. Los grupos que desaparecieron solo se retiran con la opción correspondiente (`--prune`), y nunca si están en el horario de alguien. **Los PDF no traen créditos**: las asignaturas entran con 0 («sin registrar») y el límite de 21 no se verifica para ellas hasta que el administrador los registre.

Con el servidor activo, la interfaz web está en `http://localhost:3000/app/`. Permite buscar la oferta por nombre, código o docente y filtrar por sede y plan. También permite armar horarios en una cuadrícula semanal y añadir bloques personales que se mueven arrastrándolos. Además se puede cambiar colores, revisar el historial de semestres anteriores en solo lectura y registrar el avance en el plan de estudios. Los horarios se exportan a PNG o PDF (tamaño carta horizontal) o se imprimen. Sin iniciar sesión funciona un modo invitado: el horario se guarda en el navegador y se valida con el servidor.

Reglas que aplica el servidor (respuesta `409` con un `code`):

| Regla | `code` |
| --- | --- |
| Máximo 5 horarios por estudiante en el semestre activo | `SCHEDULE_LIMIT_REACHED` |
| Máximo 21 créditos por horario | `CREDIT_LIMIT_EXCEEDED` |
| Sin cruces entre grupos ni bloques personales | `SCHEDULE_CONFLICT` |
| Un solo grupo por asignatura | `SUBJECT_ALREADY_IN_SCHEDULE` |
| Los horarios de semestres cerrados son de solo lectura | `SEMESTER_CLOSED` |
| El grupo debe pertenecer al semestre del horario | `GROUP_NOT_IN_SEMESTER` |

Rutas principales, todas bajo `/api/v1` (la especificación completa está en `GET /api`):

- Públicas: `GET /api/v1/catalog/semesters`, `/api/v1/catalog/campuses`, `/api/v1/catalog/study-plans`, `/api/v1/catalog/study-plans/:id/subjects`, `/api/v1/catalog/subjects?q=&campusId=&studyPlanId=&semesterId=&limit=` y `POST /api/v1/planner/validate`.
- Con token: `GET|POST /api/v1/schedules`, `GET|PATCH|DELETE /api/v1/schedules/:id`, `POST /api/v1/schedules/:id/groups`, `PATCH|DELETE /api/v1/schedules/:id/groups/:groupId`, `POST /api/v1/schedules/:id/blocks`, `PATCH|DELETE /api/v1/schedules/:id/blocks/:blockId`, `GET|PUT /api/v1/me/study-plan`, `PUT /api/v1/me/approved-subjects` y `GET /api/v1/me/progress`.

Nexo no es un sistema oficial de la Universidad Distrital: la inscripción se hace en el SGA.

## Configuración

La configuración se valida al arrancar con Joi (`@nestjs/config`). Si falta una variable obligatoria o tiene un formato inválido, el proceso termina con un error que nombra la variable, **nunca su valor**. El perfil sale de `NODE_ENV` (`development` o vacío = local, `test`, `production`). En local se lee un archivo `.env` si existe; copia [.env.example](.env.example) y complétalo. `.env` está en `.gitignore`: nunca se sube.

| Variable | local | test | production | Descripción |
| --- | --- | --- | --- | --- |
| `DATABASE_URL` | opcional | opcional | **obligatoria** | URL de PostgreSQL. Con `sslmode=require` (Neon) se conecta con TLS verificado; sin `sslmode`, sin TLS. Pool de 5 conexiones. En Neon usa la URL con pooler para la aplicación. |
| `JWT_SECRET` | **obligatoria** | opcional | **obligatoria** | Al menos 32 bytes. |
| `PORT` | opcional | opcional | opcional | Entero entre 1 y 65535 (3000 por defecto). |
| `PYTHON_BIN` | opcional | opcional | opcional | Intérprete del extractor de PDF. |

## Migraciones

El esquema solo cambia con los archivos numerados de [migrations/](migrations/) (`0001`, `0002`, …). `pnpm run db:migrate` aplica en orden los que faltan; cada archivo corre en su propia transacción y se registra en la tabla de control `schema_migrations` (nombre, checksum y fecha). Repetirlo no cambia nada, y si un archivo ya aplicado se modifica, el comando se detiene: las migraciones aplicadas no se editan, se crea una nueva. Si una falla, se revierte completa y no se ejecutan las siguientes. Con Neon usa la URL **directa** (sin pooler). El comando nunca imprime la cadena de conexión.

```sh
DATABASE_URL='postgresql://…' pnpm run db:migrate
```

**Base creada a mano.** Si la base ya tiene el esquema (creado con `psql` antes de existir la tabla de control), `db:migrate` se detiene sin tocar nada y te indica el paso siguiente. Lo ejecutas tú, una sola vez, y nunca corre solo: ni al arrancar, ni en el workflow, ni con `db:migrate` sin el argumento.

```sh
# La base tiene las migraciones 0001 y 0002: se registran sin ejecutarlas.
pnpm run db:migrate -- --mark-applied 0002

# La base solo tiene la 0001: se registra esa y db:migrate aplica la 0002.
pnpm run db:migrate -- --mark-applied 0001
pnpm run db:migrate
```

Antes de marcar comprueba que existan las tablas representativas (`users` para `0001`, `schedules` para `0002`) y se niega si la tabla de control ya tiene registros.

**Desde GitHub Actions.** [db-migrate.yml](.github/workflows/db-migrate.yml) aplica las migraciones pendientes a Neon al subir cambios de `migrations/*.sql` a `develop`, o a mano con *Run workflow*. Lee la conexión únicamente del secreto de repositorio `DATABASE_URL` (Settings → Secrets and variables → Actions, URL directa de Neon). Sin secreto, lo informa y termina sin aplicar nada. No se dispara con pull requests.

## Docker

[docker-compose.yml](docker-compose.yml) levanta PostgreSQL 16 con un volumen con nombre y comprobación de salud:

```sh
docker compose up -d          # espera a que el servicio esté healthy
export DATABASE_URL=postgres://nexo:nexo@localhost:5432/nexo
export JWT_SECRET=una-clave-aleatoria-de-al-menos-32-bytes
pnpm run db:migrate && pnpm run db:seed
pnpm run start:dev
docker compose down           # conserva los datos; añade -v para borrarlos
```

Si el puerto 5432 está ocupado, define `NEXO_DB_PORT` (por ejemplo `NEXO_DB_PORT=5433`) y usa ese puerto en `DATABASE_URL`. Las pruebas HTTP no necesitan Docker: usan PGlite.

## Despliegue en Vercel (Preview)

El backend se despliega como una función de Vercel (Node 24; Vercel detecta `src/main.ts`). Para una Preview con una cuenta personal:

1. Crea una base gratuita en Neon, copia su URL directa y aplica las migraciones con `DATABASE_URL='…' pnpm run db:migrate`.
2. En Vercel, importa el repositorio de GitHub (integración de Git). En *Settings → Environment Variables* define `DATABASE_URL` (URL con pooler), `JWT_SECRET` y `ENABLE_EXPERIMENTAL_COREPACK=1`; en *Settings → General* fija Node.js 24.x.
3. Cada push a una rama genera una Preview. En el plan Hobby solo despliegan los commits cuyo autor es el dueño de la cuenta.
4. Comprueba `https://<preview>.vercel.app/ping` (responde `pong`) y `/api/v1/catalog/semesters`.

Alternativa sin integración de Git, con la CLI: `vercel deploy` crea la Preview desde tu carpeta local (`.vercelignore` excluye `.env*`, la documentación y las pruebas). El proyecto no necesita `vercel.json`. Separar la interfaz, el dominio de producción y el correo son features posteriores.

## Colaborar

- Trabaja desde un **fork** o desde una **rama** del repositorio, según tus permisos.
- Cada feature usa una rama `feature/<número>-<nombre>` creada desde `develop`. **Reserva el número con un issue antes de ejecutar `sdd_kit.init`**, para que dos personas no tomen el mismo, y **sube la rama justo después del init**.
- El flujo es `init → approve_functional → approve_technical → implement → archive`; ninguna aprobación se salta. Las reglas completas están en [CLAUDE.md](CLAUDE.md); las comprobaciones de CI, en [ci.yml](.github/workflows/ci.yml) y [sdd-gate.yml](.github/workflows/sdd-gate.yml).
- Nunca subas `.env` ni secretos.

## Licencia

Todos los derechos reservados. Este repositorio es visible, pero no es software de código abierto (RNF-16).

## Requisitos

- Node.js 24 LTS, versión 24.15.0 o posterior de la línea 24 (`engines`: `>=24.15.0 <25`).
- pnpm 11.25.0, fijado en `packageManager`.

Usa tu instalación habitual de Node.js y pnpm. El proyecto utiliza el CLI Nest local; no requiere un CLI global ni rutas del runtime de Codex.

## Instalar dependencias

Desde la raíz del repositorio:

```sh
pnpm install --frozen-lockfile
```

`pnpm-lock.yaml` fija la resolución de dependencias. Al modificar deliberadamente las dependencias, utiliza `pnpm install` y conserva los cambios del lockfile junto al manifiesto.

## Ejecutar

```sh
pnpm run start:dev
```

El servidor utiliza el puerto `3000` por defecto. Este modo recompila y reinicia la aplicación cuando cambia el código. Detén el proceso con `Ctrl+C`.

Para compilar y ejecutar la versión compilada:

```sh
pnpm run build
pnpm run start:prod
```

`start:prod` ejecuta `dist/main.js` y requiere una compilación previa. `pnpm run start` también permite arrancar mediante el CLI local de Nest.

## Configurar el puerto

`PORT` debe ser un entero entre `1` y `65535`. Un valor inválido o un puerto ocupado provoca un error de arranque y salida no cero.

PowerShell:

```powershell
$env:PORT = '3001'
pnpm run start:dev
```

POSIX:

```sh
PORT=3001 pnpm run start:dev
```

Para recuperar el puerto por defecto en PowerShell, elimina la variable de esta sesión con `Remove-Item Env:PORT -ErrorAction SilentlyContinue`.

## Ping

Con el servidor activo, ejecuta en otra terminal:

PowerShell:

```powershell
curl.exe -i http://localhost:3000/ping
```

POSIX:

```sh
curl -i http://localhost:3000/ping
```

La respuesta tiene estado `200`, `Content-Type: text/plain; charset=utf-8` y cuerpo exacto `pong`, sin JSON ni salto de línea. Si configuraste `PORT`, utiliza ese puerto en la URL.

En PowerShell también puedes consultar cuerpo y media type:

```powershell
$response = Invoke-WebRequest http://localhost:3000/ping
$response.StatusCode
$response.Headers['Content-Type']
$response.Content
```

El endpoint es público y comprueba únicamente **liveness**: que el servidor HTTP responde. No consulta base de datos, caché ni APIs externas y conserva su respuesta en texto plano aunque el cliente envíe `Accept: application/json`.

## Comprobaciones

El flujo de GitHub Actions y los requisitos de aprobación y cierre de features
se describen en [ci.yml](.github/workflows/ci.yml) y [sdd-gate.yml](.github/workflows/sdd-gate.yml).

```sh
pnpm run test:e2e
pnpm run test:unit
```

El comando compila y ejecuta pruebas HTTP con el runner nativo de Node.js. Utiliza puertos dinámicos, comprueba `/ping`, su representación ante `Accept: application/json`, errores de arranque y cierra los servidores al terminar. Las pruebas del catálogo, el planeador, el progreso y la interfaz web usan PGlite (PostgreSQL en memoria, sin servidor) con las migraciones y el catálogo de demostración, así que no necesitan `DATABASE_URL`.
