# Funcional — 15-release-readiness

## Objetivo

Que Nexo quede listo para la 1.0 en todo lo que se puede hacer y comprobar en un equipo local: seguro en el navegador, con respaldos que de verdad se pueden restaurar, con sus flujos críticos probados y con lo necesario para que los organizadores lo vean funcionando y sepan qué preparar para publicarlo.

Fuentes: `documentacion/nexo-1.0.md` (R062, R063, R064), Modelo Funcional (RNF-7, RNF-8, ESTUD-02) e indicaciones del usuario del 24 y el 25-dic-2026.

## Alcance

- Semestre de ingreso como `2024-3`, también en las cuentas existentes. Migración `0008`.
- Cabeceras de seguridad en la interfaz y en la API.
- Comandos de respaldo y restauración, probados en local y documentados.
- Pruebas de navegador de los flujos críticos que ya existen.
- Guía de despliegue para los organizadores.
- Un comando y una guía corta para la demo local.
- `ci.yml` corre también las pruebas unitarias (`pnpm run test:unit`). Es el único cambio en los workflows, autorizado al aprobar el diseño técnico; `test:db` sigue solo en local.
- `documentacion/seguimiento.md` como punto de entrada del proyecto, al día en cada archivo (pedido al aprobar este documento).
- `nexo-1.0.md`: el despliegue y la función Python pasan a una feature posterior.

## Exclusiones

- **Desplegar:** Preview, producción, dominio, colas y correos reales. Aquí se comprueba la configuración, no cómo la aplica Vercel.
- **La función Python del extractor.** Sigue como subproceso local.
- **La feature 12:** `web/src/views/planner`, `web/src/views/schedule` y `web/src/format/week.ts` no se tocan. Las pruebas nuevas van en archivos propios.
- **El respaldo diario automático:** ver «Decisiones aceptadas», punto 2.
- Cambios en la identidad visual y en los workflows de GitHub Actions, salvo el paso de pruebas unitarias.

## Decisiones aceptadas

Aceptadas por el usuario el 25-dic-2026.

| # | Decisión | Propuesta | Motivo |
| --- | --- | --- | --- |
| 1 | Swagger en producción | No publicarlo; en local sigue igual (R144) | Sus páginas llevan estilos en línea, que la CSP bloquea. Mantenerlo obligaría a una excepción. |
| 2 | Quién hace el respaldo diario de R063 | Aquí, los comandos y la prueba de restauración. La programación diaria, en la feature del despliegue | El repositorio es público: cualquiera con cuenta de GitHub podría descargar un respaldo guardado como artefacto de Actions, con correos y contraseñas cifradas. Antes hay que acordar con los organizadores dónde guardarlo. |
| 3 | Con qué base corre la demo | Una propia y temporal. Solo hacen falta Node y pnpm, y cada arranque parte del mismo estado | No exige PostgreSQL ni Docker, y no puede tocar por error la base del `.env`. A cambio, lo que se haga en la demo se pierde al cerrarla. |
| 4 | Qué datos muestra la demo | Los del catálogo de las pruebas: materias con nombres comunes, y docentes, créditos, grupos y horarios inventados. Los docentes se llaman «Docente demo 01» | Se ve como la aplicación real y se reconoce como ficticia. Exige precisar R073, que hoy prohíbe incluir materias inventadas. |

## Qué falta de cada requisito

| Requisito | Ya está | Se hace aquí | Queda para el despliegue |
| --- | --- | --- | --- |
| R062 | Límites de ingreso, registro, verificación y recuperación (9) y de reportes (10) | Cabeceras | HTTPS en el dominio real |
| R063 | — | Respaldar, restaurar y comprobar | Programarlo cada día y definir dónde se guarda |
| R064 | Ver la tabla siguiente | Lo que falta de los flujos existentes | Lo que añada la 12 |

| Flujo crítico | Hoy | Se añade |
| --- | --- | --- |
| Buscar, agregar, cambiar de grupo, guardar | Chromium, Firefox y WebKit | — |
| Filtrar por sede y plan | Solo Chromium | Firefox y WebKit |
| Choque entre grupos | Solo Chromium | Firefox y WebKit |
| Reportar, atender y ver la respuesta | Solo Chromium y por partes: la otra persona actúa desde la API | Completo por la interfaz, con las dos personas, en los tres |
| Recuperar la contraseña y eliminar la cuenta | Solo Chromium | Firefox y WebKit |

Los filtros por día, franja, docente, tipo y «sin choque» no tienen pantalla todavía: son de la 12.

## Supuestos

- El semestre de ingreso sale del código estudiantil, que ya usa `1` o `3`. Nexo lo guardaba como `2` por una regla de la feature 3.
- La CSP vale para la versión compilada, en local y en producción. El servidor de desarrollo (`web:dev`) queda fuera porque inserta código en línea para recargar al guardar.
- HSTS se limita al dominio de Nexo, sin inscribirlo en la lista de precarga de los navegadores: eso afectaría a todo `proysocial.org` y es difícil de revertir.
- Un respaldo no guarda sesiones ni enlaces de correo pendientes. Así, restaurar no revive una sesión cerrada; todos vuelven a ingresar y quien no había confirmado su correo pide otro enlace.
- Restaurar un respaldo antiguo devuelve las cuentas eliminadas después de hacerlo. La guía explica que hay que volver a eliminarlas.
- La `0008` se prueba solo en local. Al fusionar en `develop`, el workflow existente la aplicará a Neon si el secreto está configurado, y cambiará allí las cuentas que ya existan.

## Cambios en `nexo-1.0.md`

- La fila 15 pasa a `15-release-readiness`, con este alcance.
- Se agrega la fila 16, `16-production-release` (nombre propuesto), que depende de la 12 y la 15: función Python del extractor, Preview y producción en Vercel, dominio, colas y correos reales, respaldo diario, revisión final de accesibilidad (R057) y `release/1.0` → `main`.
- Las demás menciones de la 15 sobre el extractor y el despliegue pasan a la 16, también en las specs globales y en el comentario de `extractor.ts`.

## Capacidad `user-accounts`

### ADDED Requirements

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

## Capacidad `deployment-platform`

### ADDED Requirements

### Requirement: R141 - Cabeceras de seguridad
La interfaz compilada y la API SHALL enviar una política de seguridad de contenido sin `unsafe-inline`, sin `unsafe-eval` y sin otros orígenes. SHALL impedir que otra página las muestre dentro de un marco y que el navegador adivine el tipo de un archivo, y MUST NOT anunciar la tecnología del servidor. HSTS SHALL enviarse solo en producción. (R062, RNF-7)

#### Scenario: Uso normal
- **WHEN** se recorren todas las vistas, diálogos, menús y exportaciones en Chromium, Firefox y WebKit
- **THEN** la política no bloquea nada y no hay errores en la consola

#### Scenario: Código insertado
- **WHEN** una página recibe un script en línea o de otro origen
- **THEN** el navegador no lo ejecuta

#### Scenario: Una sola política
- **WHEN** cambia la política de producción
- **THEN** las pruebas de navegador corren con ese cambio, sin copiarlo a mano

#### Scenario: Local
- **WHEN** Nexo corre en un equipo local
- **THEN** ninguna respuesta lleva HSTS

#### Scenario: Producción
- **WHEN** la API corre con el perfil de producción o se revisa la configuración de la interfaz publicada
- **THEN** ambas llevan HSTS por un año o más, sin lista de precarga

### Requirement: R144 - Documentación de la API fuera de producción
La documentación interactiva de la API SHALL estar disponible en local y MUST NOT publicarse en producción. (RNF-7)

#### Scenario: Local
- **WHEN** se abre `/api` en local
- **THEN** la documentación se ve y se puede usar

#### Scenario: Producción
- **WHEN** se pide `/api` o su versión JSON con el perfil de producción
- **THEN** la respuesta es 404

### Requirement: R063 - Respaldo y restauración
El proyecto SHALL ofrecer un comando que guarde toda la base en un archivo y otro que la restaure en una base vacía y compruebe que quedó igual. Si la restauración falla, la base SHALL quedar vacía. MUST NOT escribir sobre una base con datos, mostrar la conexión ni incluir sesiones o enlaces de correo. (RNF-8)

#### Scenario: Ida y vuelta
- **WHEN** se respalda una base con cuentas, horarios, reportes y oferta, y se restaura en otra vacía
- **THEN** cada tabla incluida tiene las mismas filas y el mismo contenido, y el comando lo informa

#### Scenario: La aplicación funciona después
- **WHEN** Nexo arranca con la base restaurada
- **THEN** una persona ingresa con su contraseña de siempre, ve su horario y puede guardar datos nuevos

#### Scenario: Sesiones anteriores
- **WHEN** se restaura un respaldo hecho mientras alguien tenía la sesión abierta
- **THEN** esa sesión no sirve en la base restaurada

#### Scenario: Base con datos
- **WHEN** se intenta restaurar en una base que ya tiene tablas
- **THEN** el comando se niega y no cambia nada

#### Scenario: Archivo incompleto o alterado
- **WHEN** el archivo está dañado
- **THEN** el comando termina con error y la base queda vacía

#### Scenario: Datos personales
- **WHEN** se crea un respaldo dentro del repositorio
- **THEN** Git lo ignora

### Requirement: R142 - Guía de despliegue
El repositorio SHALL incluir una guía para quienes administran la infraestructura de Proyección Social, comprensible sin conocer el código, con las cuentas, permisos, variables y pasos en orden para publicar Nexo, cómo comprobar cada paso y cómo volver atrás. MUST NOT contener valores reales, y SHALL decir qué falta para poder desplegar. (RNF-7, RNF-8)

#### Scenario: Preparar la infraestructura
- **WHEN** un organizador sigue la guía
- **THEN** sabe qué crear en Vercel, Neon, AWS y el DNS, con qué permisos mínimos, quién guarda cada secreto y qué decisiones le corresponden

#### Scenario: Variables al día
- **WHEN** se agrega o se quita una variable que la API valida al arrancar
- **THEN** una prueba falla hasta que la guía la recoja

#### Scenario: Lo que falta
- **WHEN** alguien lee la guía antes de la feature del despliegue
- **THEN** encuentra que la carga de PDF en producción y el respaldo diario aún no están listos

### Requirement: R143 - Demo local
El proyecto SHALL dejar funcionando con un solo comando una demo con datos ficticios, una cuenta de estudiante y una de administrador, con horarios y reportes ya creados. SHALL usar una base propia, aunque haya otra configurada, SHALL atender solo al mismo equipo y MUST NOT enviar correos ni datos fuera de él.

#### Scenario: Primera vez
- **WHEN** alguien con Node y pnpm sigue la guía en un equipo sin PostgreSQL ni Docker
- **THEN** abre la interfaz, ingresa con las cuentas que indica la guía y encuentra oferta, un horario armado y reportes en varios estados

#### Scenario: Hay otra base configurada
- **WHEN** existe un `.env` o una variable `DATABASE_URL` que apunta a otra base
- **THEN** la demo no se conecta a ella

#### Scenario: Volver a empezar
- **WHEN** se cierra y se inicia otra vez
- **THEN** los datos vuelven al estado inicial

#### Scenario: Crear una cuenta en la demo
- **WHEN** alguien se registra
- **THEN** el enlace de confirmación aparece en la terminal y se puede usar

#### Scenario: No puede arrancar
- **WHEN** un puerto que necesita está ocupado
- **THEN** el comando lo explica y termina, sin cerrar programas ajenos

### Requirement: R145 - Seguimiento del proyecto
El repositorio SHALL tener un documento de seguimiento, enlazado desde el README, con el estado de cada feature, lo que falta para la 1.0 y una bitácora. Al archivar una feature SHALL actualizarse su estado y su bitácora, y las reglas de trabajo SHALL pedirlo. MUST coincidir con el repositorio y MUST NOT contener datos sensibles.

#### Scenario: Quien hereda el proyecto
- **WHEN** alguien abre el README
- **THEN** llega al seguimiento y ve qué está hecho, qué falta y de quién depende

#### Scenario: Archivar una feature
- **WHEN** se archiva una feature
- **THEN** su fila, lo que falta y la bitácora cambian en la misma rama

## Capacidad `planner-web`

### ADDED Requirements

### Requirement: R064 - Flujos críticos en el navegador
Las pruebas de navegador SHALL recorrer por la interfaz, en Chromium, Firefox y WebKit, los flujos críticos que ya existen: buscar, filtrar, agregar, cambiar de grupo, choque, guardar, reportar, atender un reporte, recuperar la contraseña y eliminar la cuenta. SHALL fallar si hay errores en la consola o bloqueos de la política de seguridad. (INI-02, INI-06, HOR-02, HOR-15, ESTUD-04, ESTUD-06, ADMIN-07)

#### Scenario: Recorrido completo con dos personas
- **WHEN** un estudiante crea su cuenta, la confirma, arma un horario y envía un reporte, y un administrador lo responde
- **THEN** el estudiante lee la respuesta en «Mis reportes» y, al eliminar su cuenta, ya no puede ingresar

#### Scenario: Choque
- **WHEN** se elige un grupo que se cruza con otro del horario
- **THEN** se ve con cuál choca y el horario no cambia

#### Scenario: Filtrar
- **WHEN** se filtra por sede y por plan, y luego se quitan los filtros
- **THEN** los resultados corresponden a cada filtro y después vuelven a ser todos

#### Scenario: Contraseña olvidada
- **WHEN** alguien usa el enlace para definir una contraseña nueva
- **THEN** ingresa con la nueva y la anterior deja de servir

## Capacidad `academic-catalog`

### MODIFIED Requirements

### Requirement: R073 - Catalog without invented data
The application SHALL NOT ship invented semesters, subjects, groups or sessions. Its reference data SHALL contain only campuses and study plans, and the course offer SHALL come only from loads. Invented data SHALL exist only for the automated tests and the local demo (R143), and MUST NOT be loadable into any other database.

#### Scenario: Fresh installation
- **WHEN** an operator applies the migrations and loads the reference data on an empty database
- **THEN** campuses and study plans exist, and there are no semesters, subjects or groups until an offer is loaded

#### Scenario: Demo local
- **WHEN** se usa la demo
- **THEN** sus materias, grupos y docentes ficticios existen solo en su base temporal, y los docentes se reconocen como de demostración
