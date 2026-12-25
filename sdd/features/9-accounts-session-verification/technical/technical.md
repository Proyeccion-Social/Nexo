# Técnico — 9-accounts-session-verification

## Context

- `auth` usa un repositorio TypeORM (`USER_REPOSITORY`) que las pruebas sustituyen; el resto de la API usa `SQL_EXECUTOR`. El token es un JWT de 1 hora sin estado y la web lo guarda en `sessionStorage`.
- El registro responde 409 por correo, apodo o código repetido y la web entra enseguida.
- Las tablas que dependen de `users` ya borran en cascada (`0002`).
- Atlas publica en SQS un JSON `{ to, subject, html, replyTo? }` que consume su Lambda. Nexo usa el mismo formato, sin copiar su código.

## Goals / Non-Goals

**Goals:** los del funcional.

**Non-Goals:** despliegue, AWS real, CSP y HSTS, pantalla «Mi cuenta», `audit_log`, cambios en `views/planner` y `views/schedule`.

## Decisions

### D067 — Migración `0004`

| Cambio | Contenido |
| --- | --- |
| `users.email_verified_at` | `TIMESTAMPTZ NULL` |
| `users.verify_by` | `TIMESTAMPTZ NULL`: plazo de una cuenta nueva |
| `sessions` | `id UUID`, `user_id` (cascada), `token_hash`, `previous_hash`, `rotated_at`, `expires_at` |
| `email_tokens` | `user_id` (cascada), `purpose` (`VERIFY`/`RESET`), `token_hash` único, `expires_at` |
| `signup_reservations` | `nickname`, `student_code`, `expires_at`; sin correo (D077) |
| `auth_attempts` | `action`, `email_hash`, `ip_hash`, `at` |

Las cuentas existentes quedan con las dos columnas en `NULL`: sin verificar y **sin plazo**. Solo el registro pone `verify_by`. Así, «nueva sin verificar» es `email_verified_at IS NULL AND verify_by IS NOT NULL`, y nada que borre por plazo puede tocar una cuenta anterior. La migración solo añade, por lo que el código actual sigue funcionando con ella.

### D068 — `auth` pasa a `SQL_EXECUTOR`

Un `AccountRepository` en SQL sustituye a `USER_REPOSITORY` y a la entidad TypeORM. Los flujos nuevos necesitan transacciones, y así las pruebas ejercitan el repositorio real sobre PGlite en vez de dos dobles escritos a mano. `DataSource` se mantiene solo como conexión. Se descartó ampliar el repositorio TypeORM: habría que repetir cada operación en los dobles.

### D069 — Token de acceso

JWT HS256 de 15 minutos con `sub` y `sid`. El guard hace una sola consulta que une sesión y usuario; si la sesión no existe o venció, responde 401. Por eso cerrar sesión y cambiar la contraseña surten efecto al instante.

### D070 — Token de renovación

- Cookie `nexo_refresh` con valor `<sid>.<secreto>` (32 bytes aleatorios). En la base solo está el SHA-256.
- `HttpOnly`, `SameSite=Lax`, `Path=/api/v1/auth`, `Max-Age` de 7 días. `Secure` en producción; en local no, porque WebKit no guarda cookies `Secure` por HTTP.
- `POST /auth/refresh` rota el secreto y extiende la sesión 7 días.
- El secreto anterior se acepta 10 segundos tras rotar: devuelve token de acceso, sin cambiar la cookie. Pasado ese margen, o con cualquier otro secreto, se borra la sesión.
- `POST /auth/logout` usa la cookie, así que funciona aunque el token de acceso haya vencido.

### D071 — CSRF

`refresh` y `logout`, las únicas rutas que se autentican con la cookie, exigen `Content-Type: application/json`. `SameSite=Lax` no basta: otros subdominios de `proysocial.org` cuentan como el mismo sitio, y un formulario de ellos no puede enviar JSON sin un permiso CORS que no se concede.

### D072 — Ingreso

Contraseña mala, correo inexistente y cuenta nueva sin verificar responden el mismo 401 con el texto del funcional, tras la misma comparación bcrypt (contra un hash ficticio si no hay cuenta). Los tres cuentan como intento fallido.

### D073 — Plazo de 24 horas

No hay tareas programadas sin despliegue. Antes de ingresar, registrar, confirmar, reenviar o recuperar se ejecuta una sola sentencia, con índice:

`DELETE FROM users WHERE email_verified_at IS NULL AND verify_by < now()`

La misma limpieza borra sesiones, enlaces, reservas e intentos vencidos. `verify_by` es el registro más 24 horas, la vigencia del enlace; las reservas duran lo mismo. Para quien usa Nexo la cuenta desaparece a las 24 horas; la fila se borra con la siguiente operación de cuentas. La 15 puede añadir además una tarea diaria.

### D074 — Enlaces

- 32 bytes aleatorios; en la base, solo el SHA-256. Se consumen con `DELETE … RETURNING`, así que sirven una vez.
- Un enlace nuevo borra los anteriores del mismo propósito.
- Vence en lo que ocurra primero: su vigencia o `verify_by`. Vale también para el de recuperación.
- Forma `APP_URL/verificar#token=…`: lo que va tras `#` no llega a los registros del servidor ni al `Referer`.
- `POST /auth/verify { token, password? }`. Cuenta nueva sin contraseña: 400 `PASSWORD_REQUIRED`. Contraseña mala: el 401 de ingreso, cuenta como intento y el enlace no se consume. Acierto: verifica y abre sesión. Cuenta anterior: verifica sin pedir contraseña ni abrir sesión.
- La página muestra un botón «Confirmar»: abrir el enlace no envía nada.

### D075 — Recuperación

`POST /auth/password/forgot { email }` y `POST /auth/password/reset { token, password }`. El cambio ocurre en una transacción: contraseña, correo verificado, `verify_by = NULL`, y se borran sesiones, enlaces e intentos fallidos de la cuenta. No inicia sesión.

### D076 — Reenvío

`POST /auth/verification { email }`, pública y siempre con la misma respuesta. Envía solo si la cuenta existe y no está verificada. No cambia `verify_by`.

### D077 — Registro sin enumeración

1. Limpia lo vencido. Si el apodo está en `users` o en `signup_reservations`, responde 409.
2. Calcula el hash (siempre).
3. Si el correo ya tiene cuenta, o el código está en una cuenta o reserva: guarda una reserva de apodo y código por 24 horas y envía el aviso. Si no, crea la cuenta y envía el enlace.
4. Responde 201 sin cuerpo en ambos casos. Un choque de unicidad por concurrencia se trata igual.

**Por qué las reservas:** sin ellas se podría registrar un correo ajeno con un apodo y luego probar ese apodo con otro correo; si sigue libre, el primer correo ya existía. La reserva hace que apodo y código queden ocupados igual que con una cuenta nueva, y vence a la vez.

Avisos según el caso:

| Caso | Correo a la dirección registrada |
| --- | --- |
| Correo con cuenta verificada o anterior | Ya tienes una cuenta: entra o recupera la contraseña. |
| Correo con cuenta nueva sin verificar | El mismo aviso, con un enlace de verificación nuevo. |
| Código de otra cuenta | Ese código ya está en uso: si ya tienes cuenta, entra o recupera la contraseña con el correo que usaste; si la otra no se verifica, se libera en 24 horas; si no, escribe a `SUPPORT_EMAIL`. |

### D078 — Mismo tiempo de respuesta

`register`, `forgot` y `verification` esperan el trabajo y, además, un mínimo fijo de 600 ms (`Promise.all`). No se responde antes de enviar, porque una función de Vercel se congela al responder. Si el envío falla, se registra el tipo de error y la respuesta no cambia. El mínimo se inyecta para que las pruebas usen 0 salvo la que lo comprueba.

### D079 — Límites en PostgreSQL

`auth_attempts` con ventanas móviles y los números del funcional. Correos e IP se guardan como HMAC-SHA-256 con `JWT_SECRET`. Un `pg_advisory_xact_lock` por clave hace que contar e insertar sea atómico entre instancias. En ingreso se reserva el intento y se libera al acertar. Al superar un límite: 429 `TOO_MANY_ATTEMPTS` con `Retry-After`. No se usa `@nestjs/throttler`, que cuenta en memoria.

### D080 — IP del cliente

`TRUST_PROXY_HOPS` configura `trust proxy` de Express: 0 en local y 1 en producción. En local, detrás de Vite todo llega como `127.0.0.1`. La 15 debe comprobar el valor en Vercel.

### D081 — Cuentas sin verificar no guardan

El guard global rechaza con 403 `EMAIL_NOT_VERIFIED` toda solicitud autenticada que no sea `GET`, salvo las rutas marcadas `@AllowUnverified` (borrar la cuenta). Se prohíbe por defecto, así que una ruta nueva de guardado queda cubierta sola. `AdminGuard` exige además verificación, también en `GET`. Las rutas públicas, como validar el horario de invitado, no cambian.

### D082 — Cuenta propia

- `GET /auth/me` añade `studentCode`, `entrySemester`, `createdAt` y `emailVerified` (ESTUD-02).
- `DELETE /auth/me { password }` (ESTUD-04). Borra el usuario (la cascada se lleva el resto), sus intentos y las reservas con su apodo o código. Contraseña mala: 403 `WRONG_PASSWORD`, no 401, para no cerrar la sesión en la web; cuenta como intento fallido.

### D083 — `Mailer`

| Perfil | Implementación |
| --- | --- |
| local | `ConsoleMailer`: imprime destinatario, asunto y enlace |
| production | `SqsMailer` con `@aws-sdk/client-sqs`, mensaje `{ to, subject, html }` |
| test | doble en memoria, inyectado |

El perfil decide, no la presencia de variables: producción nunca puede caer en la consola. `SqsMailer` se prueba con un cliente SQS falso que captura el comando. El HTML se escapa. Ningún registro de producción incluye cuerpo, enlace ni token.

### D084 — Configuración

| Variable | local | production |
| --- | --- | --- |
| `APP_URL` | `http://localhost:5173` por defecto | obligatoria, `https` |
| `SQS_QUEUE_URL` | no se usa | obligatoria |
| `AWS_REGION` | — | `us-east-1` por defecto |
| `SUPPORT_EMAIL` | opcional; sin ella el aviso omite el contacto | obligatoria |
| `TRUST_PROXY_HOPS` | 0 | 1 por defecto |

### D085 — Interfaz

- El token de acceso vive en memoria. Ante un 401, el cliente renueva una sola vez (una solicitud a la vez entre pestañas, con `navigator.locks`) y repite.
- Una marca en `localStorage`, sin datos secretos, indica que hubo sesión: un visitante no llama a `refresh`.
- Páginas nuevas, de carga diferida: `/verificar`, `/recuperar` y `/restablecer`, en `views/account`.
- Aviso con «Reenviar» en `views/frame` para cuentas anteriores sin verificar.
- El diálogo de ingreso muestra el error con los dos enlaces; el de registro, antes de enviar, muestra el correo escrito y pide confirmarlo («Corregir» vuelve al formulario), termina en «Revisa tu correo» y ya no entra solo.
- Hay otra persona ajustando el aspecto de `web/`: en `views/frame` y en las ayudas de `web/test/browser` se cambia solo lo necesario.
- `views/planner` y `views/schedule` no cambian: el rechazo 403 llega como aviso, porque ya muestran el mensaje de la API.
- Quien tenga hoy un token en `sessionStorage` tendrá que ingresar de nuevo.

### D086 — Pruebas

- `test/support/app.mjs` deja de sustituir usuarios, inyecta el `Mailer` de memoria y `tokenFor` crea una sesión real.
- El servidor de `web/test` usa el mismo `Mailer` y expone, solo en pruebas, el último enlace enviado.
- Cambian las pruebas de registro e ingreso (409, 1 hora) y las ayudas de navegador que registran y entran.

### D087 — Dependencias

Primera tarea, separada y verificada sola: `@nestjs/*` a las últimas versiones menores (12.7.x, CLI 12.1, Swagger 12.2) y actualización del lockfile. `overrides` solo si un aviso no se resuelve así. `minimatch` pasa a la 11 (autorizado). Una mayor de una dependencia directa detiene la tarea.

### D088 — Bases existentes

`0004` se aplica en local y en las pruebas. Cuando toda la verificación local pase, está autorizado aplicarla a la base del `.env` para revisar en el navegador. Antes se comprueba, sin imprimir valores, que apunte a la rama `develop` de Neon y que ya tenga la `0003`; si no, se detiene. Ninguna prueba automática corre contra Neon. Al fusionar en `develop`, `db-migrate.yml` la aplicará si el secreto existe; el código anterior sigue funcionando. Con el código nuevo, las cuentas de esa base no podrán guardar hasta verificarse, y hasta la 15 solo se puede en local.

### D089 — El ejecutor devuelve solo las filas

Ajuste pedido por el usuario el 24-dic-2026, después de la revisión en el navegador. Con PostgreSQL real, TypeORM devuelve `[filas, conteo]` en un `UPDATE` o `DELETE`. Por eso ningún enlace de verificación o recuperación servía fuera de las pruebas (PGlite no pasa por TypeORM), `PUT /admin/subjects/credits` decía que no encontró ninguna materia y `removedGroups` contaba siempre 2 al importar con retiro.

`TypeOrmSqlExecutor` pide el resultado estructurado y devuelve `records`, dentro y fuera de transacciones. Las consultas no cambian. `test:db` cubre el ejecutor, los enlaces, los créditos en bloque y el retiro de grupos; los cuatro casos fallan sin la corrección.

## Risks / Trade-offs

- **[Alguien registra un correo ajeno y el dueño usa la recuperación]** → la cuenta conserva el apodo y el código que puso el otro, y no se pueden editar hasta que exista ESTUD-03. Puede borrarla y registrarse de nuevo.
- **[Reservas para bloquear apodos o códigos]** → cuesta lo mismo que crear cuentas sin verificar, y el límite de registro por IP lo acota.
- **[Límites por IP en la red de la universidad]** → amplios; se ajustan con datos reales.
- **[Una consulta más por solicitud autenticada]** → sustituye a la que ya leía el usuario.
- **[`SameSite` y cookie sin `Secure` en local]** → producción exige `Secure`; la 15 lo comprueba en un Safari real.
- **[El enlace en la consola local]** → solo en el perfil local, que nunca se despliega.

## Comprobaciones

| Requisito | Prueba |
| --- | --- |
| R045 | e2e: rotación, margen de 10 s, reutilización, cierre, vencimiento; atributos de la cookie por perfil; navegador: sigue la sesión al reabrir y con dos pestañas |
| R046 | e2e: cuenta nueva y anterior, plazo de 24 horas, 403 en **todas** las rutas de guardado recorriendo el enrutador |
| R047 | e2e: recuperación, sesiones cerradas al instante, enlace de un solo uso |
| R048 | e2e: cero filas del usuario en todas las tablas |
| R062 | e2e: cada límite, `Retry-After`, concurrencia en `test:db` |
| R084 | unitarias de `Mailer`; producción sin cola no arranca; ningún registro con el enlace |
| R085 | e2e: mismo estado y cuerpo en cada caso; mínimo de tiempo; reservas |
| R086 | e2e: campos de `/auth/me` y ausencia de secretos |
| R087 | Playwright: registro, verificación, ingreso, recuperación, cierre; accesibilidad de las páginas nuevas |
| R088 | `pnpm audit` sin avisos y la batería completa |

## Migration Plan

1. `pnpm run db:migrate` aplica `0004`.
2. Definir `APP_URL` y, en producción, `SQS_QUEUE_URL` y `SUPPORT_EMAIL`.
3. Desplegar el código. Todos vuelven a ingresar.

Para volver atrás basta el código anterior.
