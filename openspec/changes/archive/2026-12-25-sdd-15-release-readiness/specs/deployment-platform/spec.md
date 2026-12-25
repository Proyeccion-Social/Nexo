# Spec Delta

## ADDED Requirements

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
