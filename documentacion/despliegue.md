# Desplegar Nexo

Guía para quienes administran la infraestructura de Proyección Social. Explica qué preparar y en qué orden. No hace falta conocer el código.

**Nexo todavía no se puede publicar completo.** Revisa primero [lo que falta](#lo-que-falta-para-publicar). Mientras tanto, lo que más tiempo toma son los accesos y las decisiones, y eso se puede adelantar.

Este repositorio es público. Aquí no hay ningún valor real y no se debe agregar.

## Cómo queda armado

| Pieza | Qué hace | Dónde |
| --- | --- | --- |
| Interfaz | Lo que ve la gente, en `nexo.proysocial.org` | Vercel, proyecto propio con la carpeta `web/` |
| API | Reglas, cuentas y datos | Vercel, otro proyecto con la raíz del repositorio |
| Base de datos | PostgreSQL | Neon |
| Correo | Confirmar cuentas y recuperar contraseñas | Cola SQS y la función de correo de Atlas, que envía desde `no-reply@proysocial.org` |

El navegador solo habla con la interfaz. Vercel reenvía a la API lo que empiece por `/api/`.

## Decisiones que les corresponden

| Decisión | Recomendación |
| --- | --- |
| ¿Quién administra Vercel, Neon y AWS? | Al menos dos personas en cada uno |
| ¿Cola de correo propia o la de Atlas? | Una propia, atendida por la misma función, para no mezclar errores |
| ¿Dónde se guardan los respaldos y cuántos días? | Un lugar privado y cifrado, 30 días |
| ¿Qué correo de contacto se muestra? | Uno del equipo, no personal |
| ¿Quién responde reportes y quién carga la oferta cada semestre? | Personas con nombre propio antes de abrir |

## 1. Cuentas y permisos

Da a cada persona solo lo de su fila.

| Servicio | Qué se necesita | Permiso mínimo |
| --- | --- | --- |
| GitHub | Acceso al repositorio | Administrador, solo para guardar el secreto y conectar Vercel |
| Vercel | Un equipo con dos proyectos | Miembro que pueda crear proyectos y editar variables |
| Neon | Un proyecto con una base | Dueño de la base |
| AWS | Una cola SQS | Crear la cola y un usuario técnico |
| DNS de `proysocial.org` | El subdominio `nexo` | Agregar un registro |

Vercel limita qué autores pueden desplegar en su plan gratuito cuando el repositorio es de una organización. Confirmen el plan antes de empezar.

## 2. Base de datos (Neon)

1. Crea el proyecto en una región cercana a la de Vercel.
2. Copia las dos direcciones de conexión. **Se usan para cosas distintas:**
   - la **directa**, para las migraciones y los respaldos;
   - la que dice **pooler**, para la API.
3. En GitHub, *Settings → Secrets and variables → Actions*, guarda la **directa** como secreto `DATABASE_URL`.
4. En *Actions → DB migrate → Run workflow*, elige `develop`. Crea las tablas y, desde entonces, aplica solo los cambios nuevos de esa rama.
5. Desde un equipo con el proyecto instalado y `DATABASE_URL` con la dirección directa, ejecuta `pnpm run db:seed` y luego `pnpm run db:import-plans`. El primero carga sedes y proyectos curriculares; el segundo, los planes de estudio oficiales, que ya están en [data/study-plans](../data/study-plans/README.md).
6. Anota cuántos días de historial da el plan de Neon: es la primera defensa ante un borrado por error.

**Comprobar:** la ejecución termina en verde y dice cuántas migraciones aplicó. Si dice que el secreto no está configurado, no aplicó ninguna.

## 3. Correo (AWS)

1. Crea la cola SQS, estándar, en la región que ya usa Atlas.
2. Agrega la cola como origen de la función de correo de Atlas. Cada mensaje es un JSON con `to`, `subject` y `html`, igual que los de Atlas.
3. Crea un usuario técnico para Nexo con **un solo permiso**, `sqs:SendMessage`, sobre **esa cola**. Nexo no necesita SES ni leer la cola.
4. Genera sus claves de acceso y guárdalas solo en Vercel.

**Comprobar:** un mensaje de prueba enviado a la cola con tu propio correo llega a tu bandeja.

## 4. API (Vercel)

1. Importa el repositorio como proyecto nuevo, con la raíz como carpeta.
2. En *Settings → General*, elige Node.js 24.x.
3. Agrega las variables. Marca como *Sensitive* las que dicen «secreto».

| Variable | ¿Obligatoria? | Qué va | ¿Secreto? |
| --- | --- | --- | --- |
| `DATABASE_URL` | Sí | La dirección de Neon **con pooler** y `sslmode=require` | Sí |
| `JWT_SECRET` | Sí | Al menos 32 bytes al azar, distintos en cada entorno | Sí |
| `APP_URL` | Sí | La dirección pública de la interfaz, con `https://` | No |
| `SQS_QUEUE_URL` | Sí | La dirección de la cola | No |
| `SUPPORT_EMAIL` | Sí | El correo de contacto | No |
| `AWS_ACCESS_KEY_ID` | Sí | La del usuario técnico | Sí |
| `AWS_SECRET_ACCESS_KEY` | Sí | La del usuario técnico | Sí |
| `ENABLE_EXPERIMENTAL_COREPACK` | Sí | `1`, para que Vercel use la versión de pnpm del proyecto | No |
| `AWS_REGION` | Si no es `us-east-1` | La región de la cola | No |
| `TRUST_PROXY_HOPS` | No | Vacía: en producción ya vale 1, que es lo de Vercel | No |
| `NODE_ENV` | No | Vercel la pone en `production` | No |
| `PORT` | No | La pone Vercel | No |
| `PYTHON_BIN` | No | Solo sirve en un equipo local | No |

Para generar `JWT_SECRET`:

```sh
node -p "crypto.randomBytes(48).toString('base64url')"
```

Cambiarlo cierra todas las sesiones, sin perder datos.

**Comprobar:**

- `https://<api>/ping` responde `pong`.
- `https://<api>/api/v1/catalog/campuses` responde una lista de sedes.
- `https://<api>/api` responde 404: la documentación no se publica.

Si la API no arranca, el registro de Vercel nombra la variable que falta, nunca su valor.

## 5. Interfaz (Vercel)

1. Importa el mismo repositorio como **segundo** proyecto, con `web` como *Root Directory* y Vite como *Framework*.
2. Agrega `ENABLE_EXPERIMENTAL_COREPACK=1` y Node.js 24.x. No lleva ningún secreto.
3. Las cabeceras de seguridad ya están en [web/vercel.json](../web/vercel.json).
4. Falta agregar ahí dos reglas: reenviar `/api/*` a la dirección de la API, y servir la aplicación en las demás rutas. Se hace en la feature 17, cuando exista esa dirección.

**Comprobar:** en las herramientas del navegador, la página principal responde con `Content-Security-Policy` y `Strict-Transport-Security`, y la consola no muestra errores.

## 6. Dominio

1. En el proyecto de la interfaz, agrega `nexo.proysocial.org`. Vercel muestra el registro que hay que crear.
2. Créalo en el DNS y espera a que Vercel active el certificado.
3. Confirma que `APP_URL` de la API sea exactamente `https://nexo.proysocial.org` y vuelve a desplegarla. Los enlaces de los correos salen de ahí.

La interfaz pide a los navegadores usar siempre HTTPS en `nexo.proysocial.org` durante un año. No afecta a los demás sitios de `proysocial.org`.

## 7. Antes de abrir

1. Crea una cuenta con un correo institucional real, confirma el enlace e ingresa.
2. Dale el rol de administrador desde un equipo con `DATABASE_URL` directa y `ADMIN_EMAIL` con ese correo: `pnpm run admin:promote`.
3. Carga la oferta ([README](../README.md#cargar-la-oferta)) y comprueba que los planes de estudio del paso 2 estén.
4. Arma un horario, envía un reporte y respóndelo.
5. Haz un respaldo y restáuralo en una base aparte ([respaldo.md](respaldo.md)).

## Volver atrás

| Problema | Qué hacer |
| --- | --- |
| Una versión nueva falla | En Vercel, *Deployments*, promueve la anterior. Hazlo en los dos proyectos si cambiaron ambos |
| Una migración falla | No cambia nada: se revierte sola. No edites la base a mano; se corrige con otra migración |
| Se borraron datos | Usa el historial de Neon o [restaura un respaldo](respaldo.md#restaurar) en una base nueva |
| Se filtró un secreto | Cámbialo en su origen y en Vercel, y vuelve a desplegar. Si es la base, cambia también el secreto de GitHub |

La migración `0008` (planes por número) no se puede deshacer, y una versión anterior a ella no arranca con la base ya migrada. Antes de aplicarla a una base con datos, haz un [respaldo](respaldo.md); para volver atrás hay que restaurarlo. La `0009` sí admite la versión anterior de la API.

## Quién guarda cada secreto

| Secreto | Vercel (API) | GitHub Actions |
| --- | --- | --- |
| Base de datos con pooler | Sí | No |
| Base de datos directa | No | Sí |
| Clave de las sesiones (`JWT_SECRET`) | Sí | No |
| Claves de AWS | Sí | No |

Nunca en el repositorio, en un reporte, en un chat ni en una captura.

## Lo que falta para publicar

| Qué | Por qué importa |
| --- | --- |
| Leer los PDF de horarios en producción | La API de Vercel no trae Python. Se necesita una función aparte. Hasta entonces, la oferta solo se carga desde un equipo local |
| Las dos reglas de `web/vercel.json` | Sin ellas, la interfaz no llega a la API |
| Respaldo diario automático | Hoy se hace a mano. Falta decidir dónde se guarda |
| Lo que queda del rediseño del planificador (feature 12): deshacer, canasta, más filtros y transiciones | Es parte de la versión 1.0 |
| Probar en Vercel, con correos reales y en un Safari real | Hasta ahora todo se ha comprobado solo en local |

El estado al día está en [seguimiento.md](seguimiento.md).
