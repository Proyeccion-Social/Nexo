# Funcional — 13-account-and-feedback-ui

## Objetivo

Dar pantalla a lo que la API ya permite desde las features 9 y 10: que un estudiante vea su cuenta, la pueda eliminar, reporte un problema y siga la respuesta, y que un administrador atienda los reportes.

Fuentes: Modelo Funcional (ESTUD-01, ESTUD-02, ESTUD-04, HOR-15, RF-2.12, RF-3.1, RF-3.2), casos nuevos ESTUD-06 y ADMIN-07, y `documentacion/nexo-1.0.md` (R048–R053).

## Alcance

Cuatro piezas de `web/`: «Mi cuenta» (`/cuenta`), «Mis reportes» (`/mis-reportes`), el formulario de reporte y la bandeja de administración (`/admin/reportes`).

## Exclusiones

- Abrir el formulario desde el calendario o un grupo, y mostrar la marca de «reporte en revisión» (R054): son de la feature 12. Aquí el formulario queda listo para recibir la materia, el grupo y la sesión.
- Editar los datos de la cuenta (ESTUD-03 no entra en la 1.0) y adjuntar fotos (R055, versión 1.1).
- Cambios en la API, en la base y en la identidad visual.

## Diferencias con el Modelo Funcional

| Modelo Funcional | Aquí | Motivo |
| --- | --- | --- |
| HOR-15: el usuario elige la funcionalidad afectada. | Elige el tipo de reporte; la página donde estaba se envía sola. | R049 y R050. |
| ESTUD-04: pide confirmación. | Pide además la contraseña. | R048: una sesión abierta en otro equipo no basta para borrar la cuenta. |
| ESTUD-04: borra horarios y progreso. | También reportes y sesiones. | Corrección ya registrada en `nexo-1.0.md`. |

## Supuestos

- «Mi cuenta» reúne ESTUD-01 y ESTUD-02 en una sola vista: son pocos datos y ya están en la respuesta de la sesión.
- Cambiar la contraseña usa la recuperación por correo de la feature 9; no hay un formulario de «contraseña actual».
- Desde el menú, el reporte no se asocia a una materia; el formulario pide escribirla. Asociarla se hará desde el grupo o el bloque, que es donde está el dato.
- La bandeja no muestra quién envió el reporte, igual que la API.

## Capacidad `planner-web`

### ADDED Requirements

### Requirement: R120 - Mi cuenta
La interfaz SHALL mostrar a quien tiene sesión, en `/cuenta`, su apodo, correo, si está confirmado, código estudiantil, semestre de ingreso y fecha de registro, y SHALL ofrecer desde ahí ver sus reportes, reportar un problema, cambiar la contraseña con un enlace al correo y eliminar la cuenta. (ESTUD-01, ESTUD-02, RF-3.2)

#### Scenario: Consultar los datos propios
- **WHEN** una persona con sesión abre «Mi cuenta» desde el menú
- **THEN** ve sus datos y las opciones de su cuenta

#### Scenario: Sin sesión
- **WHEN** alguien sin sesión abre `/cuenta`
- **THEN** la vista lo invita a ingresar o a crear una cuenta, y no muestra datos

#### Scenario: Cambiar la contraseña
- **WHEN** la persona elige cambiar la contraseña
- **THEN** llega a la recuperación con su correo ya escrito

### Requirement: R121 - Eliminar la cuenta desde la interfaz
La interfaz SHALL explicar qué se borra y que no se puede deshacer, y SHALL pedir la contraseña antes de eliminar la cuenta. Al terminar SHALL cerrar la sesión en el navegador. (ESTUD-04, RF-3.1)

#### Scenario: Contraseña correcta
- **WHEN** la persona escribe su contraseña y confirma
- **THEN** la cuenta se elimina, la sesión se cierra, vuelve al inicio y se le avisa

#### Scenario: Contraseña incorrecta
- **WHEN** la contraseña no coincide
- **THEN** ve el motivo, la cuenta se conserva y la sesión sigue abierta

#### Scenario: No confirma
- **WHEN** cierra el diálogo o elige cancelar
- **THEN** la cuenta se conserva

#### Scenario: Cuenta sin verificar
- **WHEN** una cuenta anterior sin verificar pide eliminarse
- **THEN** puede hacerlo igual

### Requirement: R122 - Formulario de reporte
La interfaz SHALL permitir abrir el formulario de reporte desde cualquier vista, en el pie y en el menú, y SHALL poder abrirlo con una asignatura, un grupo o una sesión ya elegidos. SHALL decir qué datos de contexto se envían y MUST NOT enviar otros. (HOR-15, RF-2.12)

#### Scenario: Enviar un reporte
- **WHEN** una persona verificada elige el tipo, escribe la descripción y envía
- **THEN** el reporte queda registrado, el diálogo se cierra y se le dice dónde seguirlo

#### Scenario: Formulario ya lleno
- **WHEN** el formulario se abre con una asignatura, un grupo y una sesión
- **THEN** los muestra y los envía sin que la persona los vuelva a escribir

#### Scenario: Sin sesión
- **WHEN** alguien sin sesión lo abre
- **THEN** ve por qué debe ingresar, y al ingresar el formulario sigue abierto con lo que se iba a reportar

#### Scenario: Correo sin verificar
- **WHEN** lo abre una cuenta sin verificar
- **THEN** ve cómo confirmar el correo y puede pedir otro enlace

#### Scenario: Datos incompletos
- **WHEN** falta el tipo o la descripción no llega a 10 caracteres o pasa de 2000
- **THEN** ve qué corregir y no se envía nada

#### Scenario: Rechazado por el servidor
- **WHEN** ya envió 10 reportes en 24 horas o lo reportado ya no está en la oferta
- **THEN** ve el motivo y conserva lo que escribió

### Requirement: R123 - Mis reportes en la interfaz
La interfaz SHALL mostrar en `/mis-reportes` los reportes propios, del más reciente al más antiguo, con su tipo, estado, fecha, descripción, lo reportado y la nota del administrador. (ESTUD-06)

#### Scenario: Reporte atendido
- **WHEN** un administrador cambió el estado del reporte
- **THEN** la persona ve el estado nuevo, la nota y su fecha

#### Scenario: Sin reportes
- **WHEN** la persona no ha enviado ninguno
- **THEN** la vista explica para qué sirven y permite enviar el primero

#### Scenario: Muchos reportes
- **WHEN** hay más de los que caben en una página
- **THEN** ve el total y puede cargar los siguientes

### Requirement: R124 - Bandeja de reportes en la interfaz
La interfaz SHALL ofrecer a un administrador, en `/admin/reportes`, la lista de reportes con filtros por estado, tipo y asignatura, el detalle con su contexto e historial, y el cambio de estado con una nota obligatoria. A quien no es administrador SHALL responderle como a una dirección que no existe. (ADMIN-07)

#### Scenario: Filtrar
- **WHEN** el administrador elige un estado, un tipo o escribe una asignatura
- **THEN** la lista y el total cambian, y se anuncia el total

#### Scenario: Cambiar el estado
- **WHEN** elige un estado distinto, escribe la nota y guarda
- **THEN** la lista muestra el estado nuevo y el historial registra el cambio

#### Scenario: Otro administrador se adelantó
- **WHEN** el reporte cambió mientras lo tenía abierto
- **THEN** ve el aviso y el reporte actualizado, y conserva la nota que había escrito

#### Scenario: Sin permiso
- **WHEN** un estudiante abre `/admin/reportes`
- **THEN** ve que la página no existe y no se pide ningún reporte
