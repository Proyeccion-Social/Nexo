# user-accounts Specification

## Purpose

Cuentas de estudiantes con correo institucional verificado: sesión, verificación, recuperación, consulta y borrado, sin revelar qué correos tienen cuenta.

## Requirements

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

### Requirement: R140 - Semestre de ingreso
El semestre de ingreso SHALL salir del código estudiantil y escribirse como los de la oferta: el año y `1` o `3`. SHALL valer para todas las cuentas, también las creadas antes de este cambio. (ESTUD-02)

#### Scenario: Cuenta nueva del segundo semestre
- **WHEN** alguien se registra con un código que empieza por `20243`
- **THEN** «Mi cuenta» y la API muestran `2024-3`

#### Scenario: Cuenta nueva del primer semestre
- **WHEN** el código empieza por `20241`
- **THEN** se muestra `2024-1`

#### Scenario: Cuentas existentes
- **WHEN** se aplica la migración en una base con cuentas en `2024-2`
- **THEN** pasan a `2024-3`, las de `2024-1` no cambian y ningún otro dato de las cuentas se modifica

#### Scenario: Registro durante la publicación
- **WHEN** la migración ya se aplicó y la versión anterior de la API todavía registra una cuenta
- **THEN** con la versión nueva esa cuenta también muestra `2024-3`
