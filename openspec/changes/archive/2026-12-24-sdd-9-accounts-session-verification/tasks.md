# Tasks

Proyección de `sdd/wip/9-accounts-session-verification/tasks/tasks.json`; el JSON es la fuente de verdad.

## 1. T001 — Dependencias sin avisos (D087)

- [x] 1.1 T001: Subir @nestjs/* a las últimas menores y actualizar el lockfile; overrides solo si un aviso no se resuelve así. Si hiciera falta una mayor de una dependencia directa, detenerse y avisar. Requisitos: R088. Verificación: pnpm audit no informa avisos. Compilación y las pruebas unitarias, e2e, de web y de navegador pasan antes de tocar código.

## 2. T002 — Migración 0004 (D067)

- [x] 2.1 T002: Crear migrations/0004 con las columnas de users y las tablas sessions, email_tokens, signup_reservations y auth_attempts. Actualizar las listas de migraciones de las pruebas. Solo en local. Requisitos: R045, R046, R047, R062. Verificación: Prueba: las cuentas previas quedan con email_verified_at y verify_by en NULL y conservan sus horarios. test:unit, test:e2e y test:db local pasan con 0001 a 0004.

## 3. T003 — Mailer y configuración (D083, D084)

- [x] 3.1 T003: Interfaz Mailer, ConsoleMailer, SqsMailer con cliente inyectable y doble en memoria; APP_URL, SQS_QUEUE_URL, AWS_REGION y SUPPORT_EMAIL en env.ts; .env.example y README. SUPPORT_EMAIL sin definir: opcional en local, obligatoria en producción. Requisitos: R084. Verificación: Unitarias: SqsMailer publica to, subject y html con HTML escapado y sin llamar a AWS. Unitarias: production no arranca sin APP_URL https, cola o SUPPORT_EMAIL, y ningún registro contiene enlace ni token.

## 4. T004 — Repositorio de cuentas en SQL (D068)

- [x] 4.1 T004: Sustituir USER_REPOSITORY y la entidad TypeORM por AccountRepository sobre SQL_EXECUTOR, sin cambiar el comportamiento. Adaptar ayudas de pruebas y web/test/server.mjs. Requisitos: R045. Verificación: Las pruebas existentes de registro, ingreso, horarios y administración pasan usando el repositorio real sobre PGlite.

## 5. T005 — Sesión persistente en la API (D069–D072)

- [x] 5.1 T005: Token de acceso de 15 minutos con sid, cookie de renovación con rotación y margen de 10 s, logout, exigencia de JSON contra CSRF, guard con sesión e ingreso con mensaje único. tokenFor crea una sesión real. README. Requisitos: R045, R085. Verificación: e2e: rotación, margen, reutilización, cierre, vencimiento, atributos de la cookie por perfil y 401 inmediato tras cerrar. e2e: correo inexistente y contraseña mala dan la misma respuesta.

## 6. T006 — Límites de intentos (D079, D080)

- [x] 6.1 T006: auth_attempts con HMAC, bloqueo por clave, 429 con Retry-After y TRUST_PROXY_HOPS. Aplicar a ingreso y registro; las tareas 7 a 9 lo aplican a sus rutas. Requisitos: R062. Verificación: e2e: cada límite de ingreso y registro, ventana cumplida y mismo resultado exista o no la cuenta. test:db: intentos concurrentes no superan el límite.

## 7. T007 — Verificación, plazo y bloqueo de guardado (D073, D074, D076, D081)

- [x] 7.1 T007: Enlaces de un solo uso que no duran más que la cuenta, confirmar con contraseña, reenvío que no extiende el plazo, cuenta nueva sin ingreso, borrado a las 24 horas y 403 EMAIL_NOT_VERIFIED por defecto. Requisitos: R046, R062, R084, R085. Verificación: e2e: cuenta nueva y anterior, enlace usado, vencido y reemplazado, reenvío sin extender verify_by, borrado a las 24 horas sin tocar cuentas anteriores. e2e: recorre el enrutador y toda ruta que guarda responde 403 sin verificar; el planificador de invitado sigue igual.

## 8. T008 — Registro sin enumeración (D077, D078)

- [x] 8.1 T008: Respuesta 201 única, reservas de 24 horas, avisos por caso, apodo en uso informado y tiempo mínimo de respuesta. README. Requisitos: R085, R046. Verificación: e2e: mismo código y cuerpo para correo nuevo, usado y código usado; el aviso llega al correo correcto sin datos ajenos; SUPPORT_EMAIL omitido si no está. e2e: el apodo de un registro que no creó cuenta queda ocupado 24 horas; el tiempo mínimo se cumple.

## 9. T009 — Recuperación de contraseña (D075)

- [x] 9.1 T009: forgot y reset: cambia la contraseña, verifica y borra sesiones, enlaces e intentos en una transacción. Requisitos: R047, R062, R085. Verificación: e2e: enlace de un solo uso de 1 hora, sesiones y tokens de acceso invalidados al instante, correo sin cuenta con la misma respuesta.

## 10. T010 — Cuenta propia: consultar y borrar (D082)

- [x] 10.1 T010: GET /auth/me ampliado y DELETE /auth/me con contraseña. README. Requisitos: R086, R048. Verificación: e2e: los campos sin secretos; tras borrar no queda ninguna fila del usuario en ninguna tabla; contraseña mala da 403 y conserva la cuenta.

## 11. T011 — Web: sesión persistente y cierre (D085)

- [x] 11.1 T011: Token en memoria, renovación única entre pestañas y marca en localStorage, en api/ y state/. Adaptar web/test/browser/support.mjs y server.mjs. Requisitos: R087, R045. Verificación: Unitarias del cliente: renueva una vez ante 401 y no guarda tokens. Navegador: la sesión sigue al recargar y en dos pestañas, y cerrar sesión la termina.

## 12. T012 — Web: verificar, reenviar y recuperar (D085)

- [x] 12.1 T012: Páginas /verificar, /recuperar y /restablecer, confirmación del correo escrito antes de registrar, enlaces en el ingreso y aviso en views/frame. En views/frame y ayudas de navegador, solo lo necesario; sin tocar views/planner ni views/schedule. Requisitos: R087. Verificación: Playwright en los tres navegadores: registrar (con Corregir), verificar, ingresar, reenviar y recuperar; accesibilidad y ancho móvil. git diff no toca views/planner ni views/schedule; la carga inicial sigue en 200 KB o menos.

## 13. T013 — Verificación completa

- [x] 13.1 T013: Ejecutar toda la batería en local y revisar la documentación. Requisitos: R045, R046, R047, R048, R062, R084, R085, R086, R087, R088. Verificación: test:unit, test:e2e, test:db local, web:test, web:test:browser, sdd-policy, openspec validate --strict y pnpm audit pasan.

## 14. T014 — Aplicar 0004 en Neon develop (D088)

- [x] 14.1 T014: Solo si T013 pasa. Comprobar sin imprimir valores que el .env apunta a la rama develop de Neon y que ya tiene la 0003; si no, detenerse. Aplicar 0004 por conexión directa. Sin pruebas automáticas contra Neon. Requisitos: R046. Verificación: Las comprobaciones previas pasan y 0004 queda registrada; una segunda ejecución no cambia nada. El número de usuarios y horarios es igual antes y después.
