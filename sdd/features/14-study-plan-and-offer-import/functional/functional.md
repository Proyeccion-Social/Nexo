# Funcional — 14-study-plan-and-offer-import

## Objetivo

Que un administrador cargue el plan de estudios de un proyecto curricular desde un archivo, viendo antes qué va a cambiar, para que el límite de 21 créditos, el filtro por tipo y el orden por semestre funcionen con datos reales. Y que una carga de oferta interrumpida no deje a Nexo bloqueado.

Fuentes: Modelo Funcional (ADMIN-01, ADMIN-04, ADMIN-05, RF-2.5, RF-4.2) y `documentacion/nexo-1.0.md` (R041 y las correcciones a RF-2.5).

## Alcance

- CSV por plan con vista previa y confirmación, en la API y en `/admin/planes`.
- Prerrequisitos informativos en la consulta del plan.
- Estado de las cargas de oferta en PostgreSQL. Migración `0007`.

## Exclusiones

- Los datos oficiales: Nexo no trae ningún plan. Los CSV del repositorio son ficticios y lo dicen en su nombre y en sus materias.
- La función Python aparte en Vercel pasa a la feature 15. El extractor sigue como subproceso local.
- Mostrar los prerrequisitos en el planificador (feature 12) y quitar materias de un plan.
- Crear proyectos curriculares nuevos: salen de los datos de referencia y de los PDF de horarios.

## Diferencias con el Modelo Funcional

| Modelo Funcional | Aquí | Motivo |
| --- | --- | --- |
| ADMIN-04: el sistema valida el archivo y actualiza el plan. | Primero muestra una vista previa y solo aplica al confirmar. | Un archivo válido también puede traer datos equivocados. |
| ADMIN-05: el plan debe estar cargado antes que los horarios. | El orden es libre. | La oferta 2026-1 se cargó sin planes (feature 6); el aviso «no está en la oferta» cubre la relación. |
| RF-2.5: validación de prerrequisitos. | Solo informan; nunca bloquean. | Corrección ya registrada en `nexo-1.0.md`. |

## Supuestos

- Un campo vacío significa «sin dato»: conserva lo que hubiera en Nexo. Por eso con un CSV no se puede borrar un dato, solo cambiarlo.
- Una materia del plan que no aparece en el archivo se conserva: los PDF de horarios también agregan materias al plan.
- El nombre del archivo solo se usa para crear materias nuevas. Para las que ya existen se conserva el de Nexo, que viene de la oferta oficial.
- Los prerrequisitos dependen del plan: la misma materia puede tener otros en otro plan.
- Si se conservan los créditos de Nexo, la contradicción vuelve a aparecer al repetir la carga: Nexo no guarda la decisión.
- Si ningún prerrequisito de una celda existe, se conservan los que hubiera: lo más probable es un error de escritura.
- Una lista de prerrequisitos vacía significa «no hay datos», no «no tiene».
- Cualquier diferencia con unos créditos ya registrados exige decidir, vengan de otro plan o de una corrección a mano: Nexo no guarda de dónde salió cada valor.

## Capacidad `offer-administration`

### ADDED Requirements

### Requirement: R041 - Plan de estudios desde un CSV
El sistema SHALL permitir a un administrador cargar desde un CSV el plan de un proyecto curricular en su versión `NUEVO` o `ANTIGUO`: SNIES, créditos, semestre, tipo y prerrequisitos de cada materia. Un campo vacío SHALL conservar el dato que hubiera. (ADMIN-04, RF-4.2)

#### Scenario: Plan completo
- **WHEN** el administrador carga y confirma un CSV válido
- **THEN** las materias quedan en el plan con sus créditos, semestre, tipo, SNIES y prerrequisitos

#### Scenario: Efecto en la búsqueda y en los horarios
- **WHEN** se busca con ese plan o se agrega un grupo que lleva el horario a más de 21 créditos
- **THEN** la búsqueda ordena por semestre, el filtro por tipo encuentra las materias y el grupo se rechaza con `CREDIT_LIMIT_EXCEEDED`

#### Scenario: Campos vacíos
- **WHEN** una fila no trae créditos y Nexo ya los tenía
- **THEN** los créditos se conservan y la vista previa no los anuncia como cambio

#### Scenario: Versión que no existe
- **WHEN** el proyecto solo tiene la versión nueva y se carga la antigua
- **THEN** la vista previa dice que se creará, y al confirmar queda creada con el mismo nombre y facultad

#### Scenario: Sin permiso
- **WHEN** un estudiante o alguien sin sesión usa estas rutas
- **THEN** la respuesta es 403 o 401

### Requirement: R135 - Formato del archivo
El archivo SHALL ser UTF-8, con o sin BOM, separado por coma o punto y coma, con las columnas `codigo`, `nombre`, `snies`, `creditos` (1 a 30), `semestre` (1 a 12), `tipo` (`NINGUNA`, `INTRINSECA` o `EXTRINSECA`) y `prerrequisitos`, separados por punto y coma. Los códigos SHALL conservar sus ceros a la izquierda. (ADMIN-04)

#### Scenario: Excel en español
- **WHEN** el archivo trae BOM, punto y coma como separador, saltos de Windows y filas vacías al final
- **THEN** se lee igual que uno separado por comas

#### Scenario: Ceros a la izquierda
- **WHEN** el código es `0913`
- **THEN** se guarda `0913`

#### Scenario: Otra codificación
- **WHEN** el archivo no está en UTF-8
- **THEN** se rechaza y se explica cómo guardarlo, en lugar de leer nombres dañados

#### Scenario: Prerrequisitos sin comillas
- **WHEN** el separador es punto y coma y una fila tiene varios prerrequisitos sin comillas
- **THEN** la vista previa señala la línea y pide escribir la celda entre comillas

### Requirement: R130 - Vista previa y confirmación
El sistema SHALL mostrar, sin guardar nada, las materias que entran al plan, los datos que cambian con su valor anterior y los errores con su número de línea. MUST NOT permitir confirmar un archivo con errores. Al confirmar SHALL aplicar exactamente lo mostrado, todo o nada, y repetir la carga MUST NOT cambiar nada. (ADMIN-04)

#### Scenario: Errores por línea
- **WHEN** el archivo tiene créditos de 45 en la línea 3 y un código repetido en la 8
- **THEN** la vista previa señala las dos líneas y no se puede confirmar

#### Scenario: Algo cambió desde la vista previa
- **WHEN** otro administrador modifica el plan o sus materias entre la vista previa y la confirmación
- **THEN** la respuesta es 409 `PLAN_PREVIEW_CHANGED`, no se guarda nada y hay que volver a revisar

#### Scenario: Falla a la mitad
- **WHEN** ocurre un error mientras se aplica
- **THEN** el plan, las materias y sus créditos quedan como estaban

#### Scenario: Repetir
- **WHEN** se carga otra vez el mismo archivo
- **THEN** la vista previa no anuncia cambios

### Requirement: R131 - Créditos que se contradicen
Los créditos SHALL ser de la materia y no del plan. Cuando el archivo traiga unos créditos distintos de los ya registrados, el sistema SHALL mostrarlo con los planes que comparten la materia y SHALL exigir que el administrador elija cuál vale antes de confirmar. MUST NOT sobrescribirlos en silencio. (ADMIN-04, R070)

#### Scenario: Sin decidir
- **WHEN** se confirma sin elegir entre los créditos del archivo y los de Nexo
- **THEN** la respuesta es 409 `CREDITS_DECISION_REQUIRED` y no se guarda nada

#### Scenario: Conservar los de Nexo
- **WHEN** el administrador elige los de Nexo
- **THEN** se aplica el resto del archivo y los créditos no cambian

### Requirement: R132 - Avisos y ciclos
La vista previa SHALL avisar, sin impedir la carga, cuando el nombre no coincida con el de Nexo sin contar tildes, mayúsculas ni espacios, cuando la materia no esté en la oferta del semestre activo y cuando un prerrequisito no exista ni en Nexo ni en el archivo; ese prerrequisito no se guarda. SHALL rechazar los códigos que solo se diferencien de uno de Nexo en los ceros a la izquierda y los prerrequisitos que formen un ciclo, contando los que ya tenía el plan. (ADMIN-04, RF-2.5)

#### Scenario: Ciclo
- **WHEN** el archivo dice que A requiere B y el plan ya decía que B requiere A
- **THEN** la vista previa lo muestra como error con el recorrido completo

#### Scenario: Materia nueva
- **WHEN** el código no existe en Nexo, ni otro que solo se diferencie en los ceros a la izquierda
- **THEN** la vista previa avisa que se creará; si no trae nombre, es un error

#### Scenario: Ceros que quitó Excel
- **WHEN** el archivo trae `913`, como código o como prerrequisito, y Nexo solo tiene `0913`
- **THEN** la línea es un error que muestra los dos códigos y explica que Excel suele quitar los ceros, y no se puede aplicar

#### Scenario: Código exacto con otro parecido
- **WHEN** Nexo tiene `913` y `0913`, y el archivo trae `913`
- **THEN** se usa `913`, sin error

### Requirement: R133 - Cargas de oferta que sobreviven a un reinicio
El estado de cada carga de oferta SHALL guardarse en PostgreSQL. SHALL haber una sola carga a la vez aunque haya varios procesos de la API. Si el proceso que la atiende se interrumpe, la carga SHALL quedar como fallida en menos de un minuto, sin cambios en la oferta, y SHALL poder repetirse. (ADMIN-05, R066, R067)

#### Scenario: Reinicio a mitad
- **WHEN** el servidor se detiene mientras procesa los PDF y vuelve a arrancar
- **THEN** la carga aparece como fallida con el motivo, la oferta no cambió y se puede iniciar otra

#### Scenario: Dos cargas simultáneas
- **WHEN** dos administradores inician una carga al mismo tiempo
- **THEN** una empieza y la otra recibe 409 `IMPORT_IN_PROGRESS`

#### Scenario: Un proceso que se creía muerto
- **WHEN** el proceso original vuelve después de que su carga se dio por fallida
- **THEN** no aplica nada

#### Scenario: Volver a la vista
- **WHEN** el administrador recarga la página durante una carga
- **THEN** vuelve a ver su avance

## Capacidad `academic-catalog`

### ADDED Requirements

### Requirement: R134 - Prerrequisitos informativos
La consulta de las materias de un plan SHALL incluir los prerrequisitos registrados de cada una, con código y nombre. MUST NOT impedir que se agregue una materia por ellos. (RF-2.5, HOR-02)

#### Scenario: Consultar
- **WHEN** se piden las materias de un plan con prerrequisitos cargados
- **THEN** cada materia trae los suyos, y una lista vacía si no hay datos

#### Scenario: No bloquean
- **WHEN** un estudiante agrega un grupo de una materia sin haber aprobado su prerrequisito
- **THEN** el grupo se agrega
