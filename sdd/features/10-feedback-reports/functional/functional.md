# Funcional — 10-feedback-reports

## Objetivo

Que un estudiante avise de un error en la oferta o en Nexo y sepa qué pasó con su aviso, y que un administrador lo atienda dejando constancia de cada cambio.

Fuentes: Modelo Funcional (HOR-15, RF-2.12, RF-3.2), casos nuevos ESTUD-06 y ADMIN-07, y `documentacion/nexo-1.0.md` (R049–R054). R048 (borrar la cuenta) ya preveía los reportes.

## Alcance

Solo API: enviar un reporte, consultar los propios, bandeja de administración con historial, y la marca de «reporte en revisión» en la búsqueda. Migración `0006`.

## Exclusiones

- Pantallas (feature 13) y abrir el formulario desde el calendario (feature 12).
- Fotos (R055, versión 1.1), respuestas del estudiante, correos de aviso y borrar o editar reportes.
- Corregir la oferta desde un reporte: se corrige volviendo a cargarla.
- INI-05, ESTUD-05 y ADMIN-06 no son rutas aparte: el propio Modelo Funcional unifica en HOR-15 los reportes de todos los módulos.

## Diferencias con el Modelo Funcional

| Modelo Funcional | Aquí | Motivo |
| --- | --- | --- |
| HOR-15: el actor es Usuario. | Solo un estudiante con sesión y correo verificado. | Corrección ya registrada en `nexo-1.0.md` y R049. |
| HOR-15: el usuario elige la funcionalidad afectada. | Elige el tipo de reporte y, si aplica, lo reportado (R049); la pantalla donde estaba se guarda sola (R050). | R049 y R050. |

## Supuestos

- «Reporte abierto» es `PENDIENTE` o `EN_REVISION`. «Reporte de horario» es `ERROR_HORARIO` o `CAMBIO_SALON`.
- La copia de lo reportado la arma el servidor con la oferta vigente al enviar, no el navegador: así nadie puede guardar datos que Nexo nunca mostró.
- El administrador puede pasar un reporte de cualquier estado a otro distinto, también reabrirlo si se equivocó. Siempre escribe una nota, que el autor puede leer.
- La bandeja no muestra quién envió el reporte: no hace falta para atenderlo.
- Todo reporte aceptado cuenta para el límite, cualquiera que sea su estado final. Uno rechazado por datos inválidos no cuenta.

## Capacidad `feedback-reports`

### ADDED Requirements

### Requirement: R049 - Enviar un reporte
El sistema SHALL permitir a un usuario verificado enviar un reporte con un tipo (`ERROR_HORARIO`, `CAMBIO_SALON`, `INFORMACION_INCORRECTA`, `FALLO_APP` o `SUGERENCIA`) y una descripción de 10 a 2000 caracteres sin contar los espacios de los extremos. El reporte MAY asociarse a una asignatura, un grupo o una sesión de la oferta del semestre activo y, en ese caso, SHALL conservar una copia de sus datos que no cambia aunque la oferta se recargue o el grupo se borre. (HOR-15, RF-2.12)

#### Scenario: Reportar una sesión
- **WHEN** un usuario verificado reporta una sesión de un grupo del semestre activo
- **THEN** el reporte queda `PENDIENTE` con el semestre, la asignatura, el grupo, el docente, el día, las horas, la sede y el salón de ese momento

#### Scenario: Sin asociar
- **WHEN** envía una sugerencia sin asignatura, grupo ni sesión
- **THEN** el reporte se guarda igual

#### Scenario: Cuenta sin verificar o sin sesión
- **WHEN** envía un reporte alguien sin verificar su correo, o sin sesión
- **THEN** la respuesta es 403 `EMAIL_NOT_VERIFIED` o 401, y no se guarda nada

#### Scenario: Datos inválidos
- **WHEN** el tipo no existe, la descripción queda fuera de los límites o se asocia a la vez a una asignatura y a un grupo
- **THEN** la respuesta es 400 y no se guarda nada

#### Scenario: Ya no está en la oferta
- **WHEN** la asignatura, el grupo o la sesión no existen en la oferta del semestre activo
- **THEN** la respuesta es 409 `NOT_IN_ACTIVE_OFFER` y no se guarda nada

#### Scenario: La oferta cambia después
- **WHEN** se recarga la oferta con otro salón, o se borra el grupo reportado
- **THEN** el reporte sigue existiendo y su copia conserva los datos de cuando se envió

### Requirement: R050 - Contexto del reporte
El sistema SHALL guardar con cada reporte la ruta de la aplicación, su versión, el navegador y el tamaño de pantalla, y MUST NOT aceptar ningún otro dato de contexto. De la ruta SHALL guardar solo el camino, sin parámetros ni lo que va tras `#`. MUST NOT guardar el token de sesión ni el contenido del horario. (HOR-15, RF-2.12)

#### Scenario: Ruta con parámetros
- **WHEN** el reporte llega con una ruta que incluye parámetros o un fragmento con un token
- **THEN** solo se guarda el camino

#### Scenario: Campo desconocido
- **WHEN** el contexto trae un campo que no está en la lista, como un token o un horario
- **THEN** la respuesta es 400 y no se guarda nada

### Requirement: R051 - Límite de reportes
El sistema SHALL aceptar como máximo 10 reportes por usuario en cualquier ventana de 24 horas, también si llegan a la vez, y rechazar los siguientes con 429, el código `REPORT_LIMIT_REACHED` y cuándo volver a intentarlo. (HOR-15)

#### Scenario: Reporte once
- **WHEN** un usuario que ya envió 10 reportes en 24 horas envía otro
- **THEN** la respuesta es 429 `REPORT_LIMIT_REACHED` y no se guarda

#### Scenario: Envíos simultáneos
- **WHEN** el mismo usuario envía 20 reportes a la vez
- **THEN** se guardan exactamente 10

#### Scenario: Otro usuario
- **WHEN** un usuario agota su límite
- **THEN** los demás pueden seguir reportando

### Requirement: R052 - Mis reportes
El sistema SHALL mostrar a cada usuario sus propios reportes, del más reciente al más antiguo, con su estado y la última nota del administrador. MUST NOT mostrar los de otros usuarios ni quién los atendió, y un reporte ajeno SHALL responder igual que uno que no existe. (ESTUD-06)

#### Scenario: Seguimiento
- **WHEN** un administrador cambia el estado de un reporte y su autor consulta sus reportes
- **THEN** ve el estado nuevo y la nota, sin el nombre del administrador

#### Scenario: Reporte ajeno
- **WHEN** un usuario pide un reporte de otra persona
- **THEN** la respuesta es 404, idéntica a la de un reporte inexistente

### Requirement: R053 - Atender reportes
El sistema SHALL ofrecer al rol `ADMINISTRADOR` una bandeja paginada con total y filtros combinables por estado, tipo y asignatura, y SHALL permitirle cambiar el estado de un reporte (`PENDIENTE`, `EN_REVISION`, `RESUELTO` o `DESCARTADO`) con una nota de 1 a 1000 caracteres. Cada cambio SHALL quedar en un registro que no se edita, con quién lo hizo, cuándo, el estado anterior, el nuevo y la nota. (ADMIN-07)

#### Scenario: Filtrar la bandeja
- **WHEN** el administrador filtra por estado, tipo y texto de la asignatura
- **THEN** recibe solo los reportes que cumplen todos los filtros, con el total y el cursor de la página siguiente

#### Scenario: Cambiar el estado
- **WHEN** el administrador pasa un reporte a `EN_REVISION` con una nota
- **THEN** el reporte cambia y el historial gana una entrada con quién, cuándo, de qué estado a cuál y la nota

#### Scenario: Sin el rol
- **WHEN** un estudiante o un administrador sin correo verificado usa la bandeja
- **THEN** la respuesta es 403

#### Scenario: Mismo estado
- **WHEN** el estado pedido es el que ya tiene el reporte
- **THEN** la respuesta es 409 `REPORT_STATUS_UNCHANGED` y no se agrega nada al historial

#### Scenario: El historial no se edita
- **WHEN** se intenta modificar una entrada ya registrada
- **THEN** la base de datos lo rechaza

### Requirement: R110 - Administradores simultáneos
El sistema SHALL rechazar con 409 `REPORT_CHANGED` un cambio de estado basado en una versión del reporte que ya no es la vigente, sin modificar nada. (ADMIN-07)

#### Scenario: Dos a la vez
- **WHEN** dos administradores que abrieron el mismo reporte guardan cambios distintos a la vez
- **THEN** uno se aplica, el otro recibe 409 `REPORT_CHANGED` y el historial tiene una sola entrada nueva

### Requirement: R111 - Reportes al borrar la cuenta
Al eliminar una cuenta el sistema SHALL borrar los reportes que envió, con su historial. Los cambios que hizo como administrador en reportes de otros SHALL conservarse sin su identidad. (ESTUD-04, RF-3.1)

#### Scenario: Borrar la cuenta de un autor
- **WHEN** un usuario con reportes elimina su cuenta
- **THEN** no queda ningún reporte suyo ni su historial

#### Scenario: Borrar la cuenta de un administrador
- **WHEN** un administrador que atendió reportes de otros elimina su cuenta
- **THEN** esos cambios siguen en el historial, con su fecha y su nota, sin quién los hizo

## Capacidad `academic-catalog`

### ADDED Requirements

### Requirement: R054 - Grupos con reportes abiertos
La búsqueda de la oferta SHALL indicar en cada grupo si tiene al menos un reporte de horario abierto (`ERROR_HORARIO` o `CAMBIO_SALON`, en `PENDIENTE` o `EN_REVISION`). MUST NOT revelar cuántos hay, quién los envió ni qué dicen, y SHALL seguir cumpliendo el tiempo de R061. (HOR-02, HOR-15, RNF-9)

#### Scenario: Grupo reportado
- **WHEN** un grupo tiene un reporte de horario abierto y alguien busca su asignatura
- **THEN** ese grupo aparece marcado y los demás no

#### Scenario: Reporte cerrado
- **WHEN** todos los reportes de horario del grupo quedan `RESUELTO` o `DESCARTADO`
- **THEN** el grupo deja de estar marcado

#### Scenario: Reporte de otro tipo
- **WHEN** un grupo solo tiene una sugerencia abierta
- **THEN** no aparece marcado
