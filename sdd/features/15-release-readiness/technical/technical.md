# Técnico — 15-release-readiness

## Context

- `RegisterService` calcula el semestre de ingreso y escribe `-2`. El código estudiantil solo admite `1` o `3`, también en la base.
- Ni la API ni la interfaz envían cabeceras de seguridad. La CSP de las pruebas está escrita a mano en `web/test/server.mjs`.
- La interfaz usa Radix para menús, paneles, avisos y selección de días. Los diálogos son `<dialog>` nativos.
- `ConfigModule` lee `.env` en todos los perfiles menos `test`. El `.env` de un desarrollador puede apuntar a Neon.
- GitHub Actions corre `test:e2e`, `web:test` y las pruebas de navegador. No corría `test:unit`, que se agrega aquí, ni `test:db`.

## Goals / Non-Goals

**Goals:** los del funcional.

**Non-Goals:** desplegar, la función Python, la reescritura de `/api/*` en Vercel (necesita el dominio de la API) y el respaldo programado: feature 16. En los workflows solo se agrega el paso de D190.

## Comprobaciones previas

Hechas el 25-dic-2026 con código de prueba fuera del repositorio.

### CSP y Radix

`style-src 'self'` bloquea las hojas `<style>` insertadas, pero no los estilos que React y Radix ponen con `element.style`, como la posición de un panel o las variables `--radix-*`.

**Nexo no se rompe.** Se recorrió la interfaz compilada en Chromium, Firefox y WebKit con la CSP de D181: lista con filtro, selector de color, menú Exportar, descarga PNG, aviso y diálogo. Hubo 0 bloqueos y 0 hojas insertadas, y los paneles quedaron en la misma posición que sin CSP.

**Otras piezas de Radix sí se ven afectadas.** El resultado fue igual en los tres motores:

| Pieza de Radix | ¿La usa Nexo? | Con la CSP |
| --- | --- | --- |
| `DropdownMenu` con `modal={false}`, `Popover` sin `modal`, `ToggleGroup`, `Toast` | Sí | Sin bloqueos |
| `DropdownMenu` modal (**su valor por defecto**), `Popover modal`, `Dialog` con fondo | No | Bloquea la hoja que fija el scroll: la página de atrás se puede desplazar |
| `Select` | No | Lo mismo, y otra hoja propia bloqueada |
| `ScrollArea` | No | Bloquea la hoja que oculta la barra nativa |

En todas, el panel abre en su sitio. Lo que falla es el bloqueo del scroll o la barra, y queda un error en la consola.

### Respaldo

Ida y vuelta entre dos bases locales de PostgreSQL 18, una de ellas con la oferta real 2026-1: 22 tablas iguales, menos de un segundo por paso y 0,2 MB. Un archivo truncado o con un byte cambiado se rechaza antes de tocar la base, y un dato alterado la deja vacía.

Un volcado cortado y vuelto a comprimir se restauró **a medias y sin error**, porque la comprobación final también se había perdido. De ahí sale la marca de cierre de D186.

## Decisions

### D180 — Migración `0008`: el semestre sale del código

`0008_entry_semester.sql` corrige las filas que no coinciden con su código y crea un disparador `BEFORE INSERT OR UPDATE OF student_code, entry_semester` que escribe el año y el quinto dígito. No cambia `updated_at`.

La API deja de calcularlo. La regla va en la base porque tiene que valer también para la versión anterior de la API, que seguirá escribiendo `-2` entre la migración y la publicación.

Se descartó un `CHECK`, que haría fallar los registros en ese intervalo, y una columna generada, que rechaza el `INSERT` de la versión anterior.

### D181 — Cabeceras de la interfaz en `web/vercel.json`

Es el archivo que leerá Vercel y la única copia de la política. También lo leen el servidor de las pruebas, la demo y `vite preview`, que es lo que usa Docker. Fuera de Vercel se omite HSTS.

| Cabecera | Valor |
| --- | --- |
| `Content-Security-Policy` | `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'` |
| `Strict-Transport-Security` | `max-age=31536000`, sin `includeSubDomains` ni `preload` |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `no-referrer` |

Es más cerrada que la de las pruebas actuales: quita `blob:` y `data:`, que la exportación no necesitó. Si la suite completa muestra que algo los usa, se agregan solo donde haga falta y queda anotado aquí.

### D182 — Radix: lista cerrada de piezas

Una prueba de `web/test/unit` revisa `web/src` y admite solo `Popover` sin `modal`, `DropdownMenu` con `modal={false}`, `ToggleGroup` y `Toast`. Cualquier otra falla con la explicación y la alternativa: el `Dialog` de Nexo, que ya bloquea el scroll con una clase propia. Así la feature 12 se entera al escribirlo y no en producción.

Se descartaron:

- **Un nonce:** tiene que cambiar en cada respuesta y la interfaz son archivos estáticos.
- **Un hash:** la hoja incluye el ancho de la barra de scroll de cada equipo.
- **`style-src-elem 'unsafe-inline'`:** es lo que el requisito prohíbe.

### D183 — Cabeceras de la API

Un middleware propio en `configureApplication`, antes de las rutas, para que las lleven también los errores y `/ping`. Usa `default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`, las demás cabeceras de D181 y HSTS solo con el perfil `production`. Se desactiva `x-powered-by`. No se añade Helmet: son cinco cabeceras fijas.

### D184 — Swagger solo fuera de producción

`configureApplication` no lo registra en `production`, así que `/api` y `/api-json` responden 404. En local, sus rutas llevan una CSP propia, también sin `unsafe-inline`, que admite por hash las dos hojas en línea de su página. Una prueba compara esos hashes con la página servida y falla si una actualización los cambia.

Con esa política se listan y ejecutan las operaciones. Quedan bloqueados dos estilos menores de Swagger, que dejan un espacio en blanco arriba y dos avisos en la consola.

### D185 — `db:backup`

`pnpm run db:backup -- <archivo.sql.gz>` usa `DATABASE_URL` y `pg_dump`. En una misma instantánea de la base calcula, por tabla, el número de filas y un resumen del contenido, y hace el volcado sin dueños ni permisos.

El archivo es ese SQL comprimido con gzip y termina con un bloque que compara cada tabla con lo esperado. Es un solo archivo y su propia comprobación. Se escribe con otro nombre y se renombra al terminar; no reemplaza uno existente y solo su dueño puede leerlo donde el sistema lo permita.

- **Sin datos:** `sessions`, `email_tokens`, `signup_reservations` y `auth_attempts`. Las tablas se crean vacías.
- **Fuera de Git:** `*.sql.gz` en `.gitignore`, `.vercelignore` y `.dockerignore`. El comando no acepta otra extensión.

### D186 — `db:restore`

1. Descomprime en memoria, lo que valida el archivo, y exige la marca de cierre en la última línea.
2. Lo pasa a `psql` en una sola transacción que se detiene al primer error.
3. Dentro de ella comprueba primero que no haya tablas y al final que todo coincida.

Cualquier fallo revierte todo, así que la base queda como estaba: vacía o, si tenía datos, intacta.

Se descartó `pg_restore` con el formato propio de PostgreSQL: su comprobación tendría que ir después de confirmar los cambios, cuando ya no se pueden revertir.

### D187 — Conexión de los dos comandos

- Servidor, puerto, usuario, contraseña y base van siempre explícitos y por variables de entorno del proceso hijo, nunca como argumentos. Si faltara alguno, `pg_dump` buscaría un PostgreSQL local.
- Con `sslmode` en la URL se verifica el certificado, como en la aplicación, con las autoridades que trae Node.
- Se rechaza una URL de Neon con pooler.
- Los errores de conexión se traducen a un mensaje propio, porque los originales incluyen servidor y usuario.
- No leen `.env`. Necesitan las herramientas de PostgreSQL, de una versión igual o mayor que la del servidor; `PG_BIN` indica su carpeta si no están en el `PATH`.

### D188 — Demo local

`pnpm run demo` compila y arranca `scripts/demo.mjs`: la API real sobre PostgreSQL en memoria y la interfaz compilada, las dos en `127.0.0.1`. La interfaz queda en `http://127.0.0.1:4180`; `--port` lo cambia. El servidor de archivos se separa de `web/test/server.mjs` y lo usan ambos; las rutas `/__test/` siguen solo en las pruebas.

- **Sin tocar otra base:** corre con el perfil `test`, el único que ignora `.env`, y borra `DATABASE_URL` y las demás variables de Nexo antes de cargar la aplicación.
- **Correo:** el mailer de consola que ya existe, con enlaces a la dirección de la demo.
- **Datos:** `demo_catalog.sql` y dos cuentas verificadas. El horario y los reportes, uno por estado, se crean con llamadas a la API para que cumplan las reglas.
- **Puerto ocupado:** se comprueba primero, se explica y termina.

La contraseña de las cuentas figura en la guía. Solo existe en esa base temporal.

### D189 — Pruebas de navegador

| Archivo nuevo | Qué recorre | Motores |
| --- | --- | --- |
| `critical.spec.mjs` | Recorrido de dos personas, choque, filtros por sede y plan, y contraseña olvidada | Los tres |
| `security.spec.mjs` | Todas las vistas, diálogos, menús y exportaciones con la CSP; script en línea y de otro origen; sin HSTS en local | Los tres |

No se editan los archivos de pruebas del planificador ni se quitan casos. La suite tardará más; se mide y, si se acerca a los 20 minutos del trabajo de CI, se avisa.

### D190 — Pruebas de lo demás

| Qué | Dónde | ¿Corre en CI? |
| --- | --- | --- |
| Semestre, cabeceras, Swagger y HSTS por perfil | `test:e2e` | Sí |
| Demo: datos, reinicio, puerto ocupado y ninguna conexión a un `DATABASE_URL` señuelo | `test:e2e` | Sí |
| Lista de piezas de Radix | `web:test` | Sí |
| Variables de la guía contra las que valida `env.ts` | `test:e2e` | Sí |
| Migración `0008` sobre cuentas en `2024-2`, y las partes del respaldo que no usan la base | `test:unit` | Sí, desde esta feature |
| Respaldo y restauración | `test:db`, en bases temporales propias | No: necesita PostgreSQL |

`ci.yml` suma un paso con `pnpm run test:unit`, autorizado por el usuario. Nada más cambia en los workflows.

`test/migrations.unit.test.mjs` enumera las migraciones, así que esa lista suma la `0008`.

### D191 — Documentos

- **`documentacion/despliegue.md`:** guía para los organizadores. Absorbe la sección de Vercel del README, que queda como enlace.
- **`documentacion/respaldo.md`:** respaldar, restaurar, comprobar, qué no incluye y cómo volver a borrar cuentas eliminadas.
- **`documentacion/demo.md`:** la guía corta.
- **`nexo-1.0.md`, specs globales y `extractor.ts`:** la función Python y el despliegue pasan a la 16.

### D192 — `seguimiento.md`

- Enlace al principio del README.
- `CLAUDE.md`: al archivar, cada feature actualiza su fila, lo que falta y la bitácora. Escribe «En `develop`», que pasa a ser cierto cuando se fusiona esa misma rama.
- Correcciones ya encontradas: la 15 se llama `15-release-readiness`; falta la fila 16; la feature 6 entró a `develop` el 17 de diciembre y no el 16; y el funcional y el técnico están en `sdd/features/`, no solo en `openspec/changes/archive/`.
- Antes de cerrar se contrasta cada fila con `sdd/features/` y los merges de `develop`, y se busca cualquier correo, dirección de base, token o dato personal. En la primera revisión no apareció ninguno.

## Risks / Trade-offs

- **Neon sin probar:** `db:backup` y `db:restore` se prueban solo en local. El TLS y la versión del servidor se comprobarán en la 16.
- **Vercel sin probar:** se comprueba el contenido de `web/vercel.json`, no cómo lo aplica Vercel.
- **Respaldos en memoria:** suficiente para 0,2 MB. Con cientos de MB habría que procesarlos por partes.
- **Archivo de confianza:** restaurar ejecuta el SQL del archivo. La guía pide restaurar solo respaldos propios.
- **Sin cifrar:** el respaldo lleva correos y hashes de contraseñas. La guía dice dónde no guardarlo.

## Migration Plan

Primero la `0008` y después la API nueva: sin la migración, los registros fallarían. La API anterior funciona con la `0008`, así que se puede volver atrás sin deshacerla. Al fusionar en `develop`, el workflow la aplicará a Neon si el secreto está configurado.

## Open Questions

Ninguna.
