# Funcional — 9-accounts-session-verification

## Objetivo

Que un estudiante mantenga su sesión, demuestre que su correo institucional es suyo, recupere su contraseña y pueda borrar su cuenta, sin que Nexo entregue datos sobre quién está registrado.

Fuentes: Modelo Funcional (INI-02, INI-03, INI-06, ESTUD-02, ESTUD-04; RF-1.1 a RF-1.4 y RF-3.1) y `documentacion/nexo-1.0.md` (R045–R048, R062).

## Alcance

- **API:** sesión con renovación y cierre, verificación del correo, reenvío, recuperación de contraseña, consulta de datos propios, borrado de la cuenta y límite de intentos.
- **Correo:** interfaz `Mailer`; en local el mensaje sale en la consola de la API; el envío por SQS compatible con Atlas queda listo y probado con un doble.
- **`web/`:** sesión persistente, cerrar sesión, verificar, reenviar y recuperar.
- **Dependencias:** corregir los avisos de `pnpm audit`.
- **Datos:** migración `0004`.

## Exclusiones

- Pantalla «Mi cuenta» (feature 13). ESTUD-02 y ESTUD-04 quedan solo como API.
- `web/src/views/planner` y `web/src/views/schedule` no se tocan.
- Modificar datos propios o cambiar la contraseña con la sesión abierta (ESTUD-03, fuera de la 1.0). La contraseña solo cambia por recuperación.
- Reportes (feature 10), por lo que hoy no hay reportes que bloquear ni que borrar. La 10 debe añadir ambas cosas.
- Importar el horario de invitado al registrarse (R044, feature 12).
- Despliegue, AWS, CSP y HSTS (feature 15).
- Registro de auditoría (`audit_log`), que queda para la 10.

## Decisiones confirmadas

1. Una cuenta **nueva** no entra hasta verificar su correo. Las cuentas actuales entran, ven sus horarios y no guardan hasta verificar.
2. El apodo repetido se sigue informando.
3. `audit_log` queda para la 10.

## Contradicciones con el Modelo Funcional

| Modelo Funcional | Se contradice con | Cómo está escrito abajo |
| --- | --- | --- |
| INI-02: la cuenta solo se crea al confirmar el correo. INI-03: exige correo verificado. RF-1.2: verificar «para finalizar el registro». | R046 y tu instrucción: la cuenta existe antes de verificar, y las actuales entran sin verificar. | La cuenta nueva existe pero no entra hasta verificar (decisión 1). |
| INI-02: si el correo ya está registrado, «se informa el motivo». INI-06: si no está registrado, «se informa al usuario». | Tu instrucción: no revelar si un correo existe. | Manda tu instrucción. |
| RF-1.3 e INI-02: solo correo y contraseña. | Registro actual y tu instrucción: también apodo y código estudiantil. | Se conservan. |

Conviene corregir esos casos de uso en el Modelo Funcional. También cambia un comportamiento actual del código: hoy un registro con correo o código repetido responde `409`.

## Supuestos

- La sesión dura 7 días desde su último uso (como Atlas) y el token de acceso, 15 minutos.
- El enlace de verificación vale 24 horas y el de recuperación, 1 hora. Ningún enlace dura más que la cuenta.
- Límites (ventanas móviles). Son amplios por dirección IP porque muchos estudiantes comparten la red de la universidad:

| Acción | Por correo | Por IP |
| --- | --- | --- |
| Ingreso fallido | 5 en 15 min (correo y misma IP) y 20 en 1 h (cualquier IP) | 50 en 15 min |
| Registro | — | 20 en 1 h |
| Reenvío de verificación y recuperación | 3 en 1 h | 20 en 1 h |
| Confirmar un enlace | — | 30 en 15 min |

- Un administrador sin verificar tampoco puede usar las rutas de administración.
- «Guardar cambios» incluye crear, editar y borrar horarios, grupos y bloques, el plan de estudios y las materias aprobadas.
- Una cuenta actual sin verificar sí puede cerrar sesión, pedir reenvío y borrarse.

## Capacidad `user-accounts`

### ADDED Requirements

### Requirement: R045 - Sesión persistente
El sistema SHALL mantener la sesión de un usuario tras cerrar y volver a abrir el navegador, con un token de acceso de 15 minutos y un token de renovación en una cookie `HttpOnly`, `SameSite=Lax` y, en producción, `Secure`, que ningún script puede leer. Cada renovación SHALL reemplazar el token anterior. (INI-03, RF-1.1)

#### Scenario: Volver al día siguiente
- **WHEN** un usuario que ingresó cierra el navegador y lo abre dentro de los 7 días
- **THEN** sigue con su sesión sin escribir la contraseña

#### Scenario: Cerrar sesión
- **WHEN** el usuario cierra sesión
- **THEN** ni su token de renovación ni su token de acceso de esa sesión vuelven a servir, y sus sesiones en otros dispositivos siguen abiertas

#### Scenario: Token de renovación reutilizado
- **WHEN** alguien presenta un token de renovación que ya fue reemplazado, pasado el margen para solicitudes simultáneas
- **THEN** se rechaza y se cierra esa sesión

#### Scenario: Dos pestañas
- **WHEN** dos pestañas del mismo navegador renuevan la sesión a la vez
- **THEN** ninguna queda fuera

#### Scenario: Sesión vencida
- **WHEN** pasan más de 7 días sin usar la sesión
- **THEN** se pide ingresar de nuevo

### Requirement: R046 - Verificación del correo
El sistema SHALL verificar el correo institucional con un enlace de un solo uso de 24 horas. Una cuenta nueva MUST NOT ingresar sin verificar y, si no lo hace en 24 horas, SHALL borrarse. Una cuenta anterior a la `0004` sin verificar MUST conservar sus datos y poder verlos, MUST NOT poder guardar cambios y MUST NOT borrarse por ese plazo. (INI-02, INI-03, RF-1.2)

#### Scenario: Verificar una cuenta nueva
- **WHEN** el usuario abre su enlace, lo confirma y escribe la contraseña de la cuenta
- **THEN** la cuenta queda verificada y la sesión queda iniciada

#### Scenario: Contraseña incorrecta al confirmar
- **WHEN** la contraseña no es la de la cuenta nueva
- **THEN** la cuenta sigue sin verificar y el enlace sigue sirviendo

#### Scenario: Verificar una cuenta anterior
- **WHEN** el dueño de una cuenta anterior a la `0004` confirma su enlace
- **THEN** la cuenta queda verificada y puede guardar cambios

#### Scenario: Plazo de 24 horas
- **WHEN** una cuenta nueva pasa 24 horas sin verificarse
- **THEN** deja de existir, y su correo, apodo y código se pueden registrar de nuevo

#### Scenario: Cuenta anterior sin verificar por mucho tiempo
- **WHEN** una cuenta anterior a la `0004` pasa más de 24 horas sin verificarse
- **THEN** se conserva con todos sus datos

#### Scenario: El enlace solo se abre
- **WHEN** un filtro de correo visita la dirección del enlace sin confirmarlo
- **THEN** el enlace sigue sirviendo

#### Scenario: Enlace usado, vencido o reemplazado
- **WHEN** se confirma un enlace ya usado, vencido o anterior al último enviado
- **THEN** se rechaza y la interfaz ofrece pedir uno nuevo

#### Scenario: Guardar sin verificar
- **WHEN** una cuenta anterior sin verificar intenta crear, cambiar o borrar datos suyos
- **THEN** la respuesta es 403 con el código `EMAIL_NOT_VERIFIED`, nada cambia y la interfaz explica cómo verificar

#### Scenario: Cuenta anterior
- **WHEN** ingresa una cuenta creada antes de la verificación
- **THEN** ve todos sus horarios intactos, con el aviso de verificar y la opción de reenviar

#### Scenario: Reenviar
- **WHEN** se pide reenviar el enlace de una cuenta sin verificar, con o sin sesión
- **THEN** recibe uno nuevo y los anteriores dejan de servir

#### Scenario: Reenviar no alarga el plazo
- **WHEN** se pide un enlace para una cuenta nueva sin verificar
- **THEN** el plazo de la cuenta no cambia y el enlace vence, a más tardar, cuando vence la cuenta

#### Scenario: Planificar como invitado
- **WHEN** una persona sin sesión o sin verificar usa el planificador sin guardar
- **THEN** funciona igual que antes

### Requirement: R047 - Recuperación de contraseña
El sistema SHALL permitir definir una contraseña nueva mediante un enlace de un solo uso y vigencia de 1 hora enviado al correo de la cuenta. Al cambiar la contraseña SHALL cerrar todas las sesiones de la cuenta de inmediato. (INI-06, RF-1.4)

#### Scenario: Recuperar
- **WHEN** el usuario abre el enlace y define una contraseña válida
- **THEN** la nueva sirve, la anterior no y todas sus sesiones quedan cerradas, incluidos los tokens de acceso aún sin vencer

#### Scenario: Recuperar verifica el correo
- **WHEN** una cuenta sin verificar completa la recuperación
- **THEN** queda verificada, porque el enlace llegó a su correo

#### Scenario: Otra persona registró el correo
- **WHEN** el dueño de un correo, sin saber la contraseña de una cuenta nueva registrada con él, completa la recuperación
- **THEN** la cuenta queda verificada con la contraseña que él definió

#### Scenario: Enlace inválido
- **WHEN** el enlace ya se usó, venció o fue reemplazado
- **THEN** se rechaza y la contraseña no cambia

### Requirement: R048 - Eliminar la cuenta
El sistema SHALL permitir al usuario eliminar su cuenta confirmando su contraseña, y al hacerlo MUST NOT conservar ninguna fila suya: horarios, progreso, sesiones, enlaces ni contadores de intentos. (ESTUD-04, RF-3.1)

#### Scenario: Borrar
- **WHEN** el usuario confirma con su contraseña
- **THEN** no queda ninguna fila suya, la sesión se cierra y el correo puede registrarse de nuevo

#### Scenario: Contraseña incorrecta
- **WHEN** la contraseña no coincide
- **THEN** la cuenta se conserva

### Requirement: R062 - Límite de intentos
El sistema SHALL limitar los intentos de ingreso, registro, reenvío, recuperación y confirmación de enlaces, contándolos en la base de datos, y al superar un límite SHALL responder 429 con el tiempo de espera. El límite MUST NOT revelar si un correo existe. (INI-02, INI-03, INI-06)

#### Scenario: Muchos ingresos fallidos
- **WHEN** se supera el límite de ingresos fallidos de un correo
- **THEN** la respuesta es 429, exista o no la cuenta

#### Scenario: Varias instancias
- **WHEN** dos instancias de la API atienden los intentos
- **THEN** comparten el mismo conteo

#### Scenario: Se cumple la ventana
- **WHEN** pasa el tiempo indicado
- **THEN** se puede volver a intentar

### Requirement: R084 - Envío de correos
El sistema SHALL enviar sus correos a través de una interfaz `Mailer`. En local SHALL mostrar el enlace en la consola de la API; en producción SHALL publicar en SQS un mensaje `to`, `subject`, `html` compatible con la función de correo de Atlas. En producción MUST NOT registrar enlaces ni tokens, y MUST NOT arrancar sin la cola configurada. (INI-02, INI-06)

#### Scenario: Local
- **WHEN** se pide un correo en el perfil local
- **THEN** la consola de la API muestra el enlace y no se llama a AWS

#### Scenario: Producción
- **WHEN** se pide un correo en el perfil de producción, con un doble de la cola
- **THEN** se publica un mensaje con el formato de Atlas y ningún registro contiene el enlace ni el token

#### Scenario: La cola falla
- **WHEN** el envío falla
- **THEN** la respuesta al usuario es la de siempre, el error se registra sin datos del enlace y el usuario puede pedir reenvío

#### Scenario: Dirección del enlace
- **WHEN** se construye un enlace
- **THEN** usa la dirección pública configurada y no la que venga en la solicitud

### Requirement: R085 - No revelar qué correos existen
Las respuestas de ingreso, registro, reenvío y recuperación MUST NOT depender de si el correo existe: mismo código, mismo cuerpo y sin una diferencia de tiempo apreciable. El sistema SHALL responder todo ingreso fallido con «Correo o contraseña incorrectos, o cuenta sin verificar». (INI-02, INI-03, INI-06)

#### Scenario: Ingreso fallido
- **WHEN** el correo no existe, la contraseña no coincide o la cuenta nueva no está verificada
- **THEN** la respuesta es la misma en los tres casos

#### Scenario: Registro con un correo ya usado
- **WHEN** se registra un correo que ya tiene cuenta
- **THEN** la respuesta es la de un registro nuevo, no se crea ni cambia ninguna cuenta y el dueño del correo recibe un aviso

#### Scenario: Código estudiantil de otra cuenta
- **WHEN** se registra un correo nuevo con un código estudiantil que ya es de otra cuenta
- **THEN** la respuesta es la de un registro nuevo, y el aviso llega al correo que se está registrando y dice cómo resolverlo, sin mostrar datos de la otra cuenta

#### Scenario: Recuperar un correo sin cuenta
- **WHEN** se pide recuperar un correo que no está registrado
- **THEN** la respuesta dice que, si existe una cuenta, se envió un enlace, y no se envía nada

#### Scenario: Apodo en uso
- **WHEN** se registra un apodo ya tomado, con cualquier correo
- **THEN** la respuesta informa que el apodo está en uso

### Requirement: R086 - Consultar los datos propios
El sistema SHALL entregar a cada usuario sus datos de cuenta (correo, apodo, código estudiantil, semestre de ingreso, rol, fecha de creación y si está verificada), y MUST NOT entregar la contraseña, su resumen ni datos de otros. (ESTUD-02, RF-3.1)

#### Scenario: Consultar
- **WHEN** un usuario con sesión consulta su cuenta
- **THEN** recibe sus datos y ningún secreto

## Capacidad `planner-web`

### ADDED Requirements

### Requirement: R087 - La cuenta en la interfaz
La interfaz SHALL mantener la sesión, permitir cerrarla, confirmar el enlace de verificación, reenviarlo y recuperar la contraseña, sin guardar tokens en un almacenamiento que lean los scripts, con los mismos requisitos de accesibilidad, ancho y navegadores del resto de la aplicación. (INI-03, INI-06, RF-1.1, RF-1.4)

#### Scenario: Ingreso rechazado
- **WHEN** el ingreso falla
- **THEN** la interfaz muestra el mensaje y ofrece reenviar el enlace y recuperar la contraseña

#### Scenario: Confirmar una cuenta nueva
- **WHEN** se abre el enlace de verificación de una cuenta nueva
- **THEN** la interfaz pide la contraseña y, al acertar, entra directamente

#### Scenario: Aviso de cuenta sin verificar
- **WHEN** ingresa una cuenta anterior sin verificar
- **THEN** ve un aviso con la opción de reenviar el enlace

#### Scenario: Confirmar el correo escrito
- **WHEN** alguien va a enviar el registro
- **THEN** la interfaz muestra el correo escrito y pide confirmarlo; si no se confirma, no se envía nada y puede corregirlo

#### Scenario: Después de registrarse
- **WHEN** alguien envía el registro
- **THEN** la interfaz le pide revisar su correo, sin decir si la cuenta ya existía

#### Scenario: Olvidé mi contraseña
- **WHEN** una persona elige recuperar la contraseña desde el ingreso
- **THEN** escribe su correo, recibe la confirmación genérica y, desde el enlace, define la contraseña nueva

#### Scenario: Sesión cerrada en otro lado
- **WHEN** la sesión deja de valer mientras la página está abierta
- **THEN** la interfaz lo dice y pide ingresar de nuevo

## Capacidad `deployment-platform`

### ADDED Requirements

### Requirement: R088 - Dependencias sin avisos conocidos
El proyecto SHALL usar versiones para las que `pnpm audit` no informe avisos, sin cambiar la versión mayor de una dependencia directa sin autorización. (RNF-7)

#### Scenario: Auditar
- **WHEN** se ejecuta `pnpm audit` tras instalar con el lockfile
- **THEN** no informa vulnerabilidades y todas las pruebas pasan

## Nota sobre las dependencias

Hoy `pnpm audit` informa 11 avisos (3 altos, 6 medios, 2 bajos): `body-parser`, `multer`, `es-toolkit`, `fast-uri`, `qs`, `semver` y `minimatch`. Todos parecen resolverse subiendo versiones menores o de parche de los paquetes de Nest. La excepción es `minimatch`, dependencia indirecta de `@nestjs/cli` (solo desarrollo), que pasaría de la 10 a la 11 al subir el CLI de 12.0 a 12.1. Te aviso por si no lo quieres.

## Requisitos reservados sin usar

`R089`.
