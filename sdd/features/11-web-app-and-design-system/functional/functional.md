# Especificación funcional — 11-web-app-and-design-system

## Objetivo

Sacar la interfaz de Nexo del servidor y convertirla en una aplicación propia en `web/`, con Vite, TypeScript, React y Radix, y con un sistema de diseño propio. Nexo gana una página de inicio, las vistas actuales se migran sin perder funciones y Progreso se oculta. Al terminar no queda nada visual de Atlas, salvo la paleta.

La lógica de negocio nueva va en el servidor, y en la interfaz va la de cómo se dispone la información. La poca lógica de negocio que la interfaz ya tiene se queda como está.

Se suma una mejora del planificador: cambiar el grupo de una materia con un clic, viendo antes cómo quedaría. El resto del planificador nuevo es de la feature 12.

## Fuentes y precedencia

1. `documentacion/Modelo_Funcional_NexoUD.pdf` es la fuente funcional. De ahí salen los códigos INI-x, HOR-x, RF-x.y y RNF-x de este documento.
2. `documentacion/nexo-1.0.md` aporta los R-ID y la guía visual. Los códigos RF-NN que trae son de un documento anterior y no se citan.
3. Si se contradicen, manda el Modelo, salvo lo que el usuario decidió el 22-dic-2026 y consta en «Contradicciones resueltas».

## Contexto observado

- **Base:** `develop` en `6fd2377`, con las features 5, 6 y 7 archivadas.
- **Interfaz actual:** `public/app/`, módulos de JavaScript sin compilación. Nest la sirve en `/app/` (D009) y navega con `#/`.
- **Identidad actual (D022, provisional):** fuentes desde tres CDN externos (Open Sauce Two, Cabinet Grotesk y Caveat), firma «By: Proyección Social» y navegación en píldora.
- **Página de inicio:** no existe. Se entra directamente al planificador.
- **Calendario actual:** muestra siempre los siete días, de 6 a 22 h. Cada día mide al menos 84 px. En pantallas angostas exige desplazamiento horizontal, lo que incumple RNF-5.
- **Teclado:** los bloques personales solo se mueven arrastrándolos. Con teclado hay que abrir el diálogo de edición.
- **Términos:** hoy aparecen dentro del formulario de registro, junto a los campos, con una casilla para aceptar.
- **Contraste de la paleta sobre blanco:** el morado `#8751ff` llega a 4,5:1 por poco margen. El verde `#25a35a` y el rojo `#f02d3a` no llegan.
- **Lógica de negocio en la interfaz:** hoy el navegador arma el horario del invitado, suma sus créditos, conoce los topes de 21 créditos y cinco horarios, y es el único que exige aceptar los términos. Los cruces ya los revisa el servidor. Todo eso se queda así (decisión 17).
- **Cambiar de grupo:** hoy hay que quitar la materia y agregarla otra vez. Si se elige otro grupo de una materia que ya está, la respuesta es un error.

## Alcance

| ID | Resultado esperado | Modelo Funcional |
| --- | --- | --- |
| R083 (nuevo) | Página de inicio con las opciones del portal. El planificador queda a un clic. | INI-01, INI-02, INI-03; RF-1.1, RF-1.3; RNF-4 |
| R035 (en parte) | Cambiar el grupo de una materia con un clic, sin quitarla. | HOR-03 (HOR-16 en `nexo-1.0.md`) |
| R036 | Saber si un grupo se puede elegir y verlo en el calendario antes de elegirlo. | HOR-02, HOR-03 |
| R079 (ampliado) | Levantar la base, la API y la interfaz en local con un comando de Docker. | Sin caso de uso: es para quien desarrolla o revisa |

R035, R036 y R042 estaban previstos para la feature 12 y se adelantan. De R035 queda en la 12 agregar una materia sin grupo. R081 a R083 siguen al último R-ID usado (R080). Hay que avisar a quien trabaja en la feature 8 para que no los reutilice.

### Página de inicio

Es la entrada de Nexo (INI-01) y tiene, en este orden:

1. **Presentación:** qué es Nexo en una frase, y la acción principal **«Armar mi horario»**, que lleva al planificador con un clic y sin cuenta.
2. **Cuenta:** crear cuenta e ingresar. Con la sesión iniciada, en su lugar se ofrece ir a «Mis horarios».
3. **Cómo funciona:** los pasos para armar un horario, en breve, con el semestre de la oferta vigente y un enlace a la guía del SGA.
4. **Pie:** aviso de que no es oficial, descargo de responsabilidad, términos y crédito a Proyección Social.

La página se compone de secciones independientes. Así el centro de avisos (INI-04), recuperar la contraseña (INI-06) y los reportes se podrán sumar después sin rehacerla. **Nada visible lo anticipa:** no hay huecos, secciones vacías, botones sin función ni textos de «próximamente». La página se ve completa tal como queda en esta feature.

### Vistas

| Vista | Dirección | Contenido |
| --- | --- | --- |
| Inicio | `/` | Vista nueva, descrita arriba. |
| Planificador | `/planificador` | Búsqueda por nombre, código o SNIES, con resaltado. Filtros de sede y plan. Agregar, cambiar y quitar grupos, con vista previa. Tipo de asignatura. Colores. Notas. Bloques personales: crear, editar, mover y eliminar. Contador de créditos con aviso de créditos sin registrar. Crear, renombrar, eliminar y cambiar de horario (máximo 5). Modo invitado guardado en el navegador. |
| Mis horarios | `/horarios` | Lista por semestre, con los anteriores en solo lectura. Abrir en el planificador. |
| Detalle de un horario | `/horarios/:id` | Calendario, tabla, notas y exportación, en solo lectura. |
| Guía SGA | `/guia` | Los seis pasos actuales. |
| Administrar | `/admin` | Solo para administradores. Carga de PDF con seguimiento, activar semestre, y créditos por asignatura o en bloque. |
| Ingresar y crear cuenta | Diálogos | Los mismos campos y mensajes de hoy. |
| Términos | `/terminos` | Vista nueva con los términos actuales, enlazada desde el pie. |
| No encontrada | Cualquier otra | Vista nueva, con enlaces al inicio y al planificador. |

La exportación (R028) suma JPG a los formatos actuales, PNG y PDF, y a la impresión en carta horizontal. Todos usan la identidad nueva y muestran los mismos días que el calendario.

### Cambiar de grupo y vista previa

La referencia es la canasta del diseño que entregó el usuario (`Nexo_1.0__Diseo_del_planificador.html`). Aquí funciona en la **tabla de materias**, debajo del calendario; no hay un panel aparte.

- **Abrir una materia:** un clic en su fila o en «Cambiar grupo» muestra todos sus grupos con horario, docente, sede y salón. En la fila siguen el color y «Quitar».
- **Estado de cada grupo:** «Elegido», «Compatible» o «No se puede», con el motivo: con qué materia o bloque se cruza, qué día y a qué horas.
- **Vista previa:** al pasar el cursor por un grupo, o al llegar a él con el teclado, el calendario lo dibuja con borde punteado y atenúa el actual. Si no se puede elegir, sale en rojo.
- **Elegir:** un clic cambia el grupo de inmediato y conserva el color. Si no se puede, el horario no cambia y se explica por qué.
- **Nada queda tapado:** el calendario se desplaza con la página. Desde 768 px de ancho, la materia que se abre pasa al primer lugar de la tabla, justo debajo del calendario, para ver los grupos y la vista previa juntos. Al cerrarla vuelve a su lugar. La lista de búsqueda se desplaza por su cuenta.
- **También en la búsqueda:** si la materia ya está en el horario, sus otros grupos dicen «Cambiar» en lugar de «Agregar» y hacen lo mismo. Los grupos que no se pueden elegir lo dicen antes del clic, también si la materia no está en el horario. El detalle que abre un bloque del calendario ofrece «Cambiar grupo».
- **En el celular** no hay cursor: el estado, el horario y el motivo se leen en cada grupo.

### Dónde va cada lógica

| Servidor: lógica de negocio | Interfaz: cómo se dispone la información |
| --- | --- |
| Cruces, tope de créditos, materia repetida y semestre cerrado | Qué días y horas muestra el calendario (R042) |
| Si un grupo se puede elegir y por qué, también para el invitado | Dibujar la vista previa |
| Créditos de los horarios guardados y máximo de horarios | Mostrar el contador y habilitar botones |
| Aplicar los cambios de los horarios guardados | Colores sugeridos, nombre propuesto, orden y formato de textos |
| Validar los datos | Mostrar el error, el foco, el teclado, el tema y la navegación |

**Excepción:** la interfaz conserva la lógica de negocio que ya tiene. Arma el horario del invitado y suma sus créditos, conoce los topes de 21 créditos y cinco horarios, y controla la aceptación de los términos.

### Componentes base

Botón, chip, combobox, popover, hoja, diálogo y toast. Las vistas usan los que necesitan. Los siete se pueden ver, en ambos modos y en todos sus estados, en una página de muestra que solo existe en desarrollo.

## Decisiones propuestas

Se vuelven confirmadas al aprobar este documento.

1. **Página de inicio antes del planificador** (decisión del usuario, 22-dic-2026). El planificador queda a un clic, dentro de lo que pide RNF-4. Quien guarde la dirección `/planificador` entra directo.
2. **Una sola interfaz.** Se elimina `public/app/` y `/app/` responde 404. Mantener las dos dejaría viva la identidad de Atlas y duplicaría cada cambio. Reemplaza D009 y D022.
3. **Sin redirecciones** desde las direcciones con `#/`: Nexo aún no tiene usuarios en producción.
4. **Progreso oculto.** Desaparecen la pestaña, su dirección y la barra de avance junto al contador de créditos. La API de progreso (R026) no cambia. Si una cuenta ya tenía un plan guardado, se sigue usando para prellenar el filtro de plan.
5. **Calendario según R042** (decisión del usuario, 22-dic-2026).
   - Se ven de lunes a sábado. El domingo aparece si el horario tiene algo ese día.
   - Un bloque personal se puede crear en domingo desde su formulario, y entonces la columna aparece.
   - Las horas se ajustan a lo ocupado y siempre cubren al menos de 7 a 18.
   - Por debajo de 768 px se ve un día a la vez, con un selector, para cumplir RNF-5. La semana compacta y la navegación inferior siguen en la feature 12 (R043).
6. **Términos antes del registro (RNF-9).** «Crear cuenta» muestra primero los términos y el descargo de responsabilidad. El formulario solo aparece después de llegar al final del texto y aceptarlos. Lo controla la interfaz, igual que hoy: el servidor no comprueba la aceptación ni guarda la fecha.
7. **Franja de aviso.** Se puede cerrar y no vuelve a salir en ese navegador. El mismo aviso queda siempre en el pie, junto con el crédito a Proyección Social.
8. **Modo claro u oscuro.** La primera vez sigue la preferencia del sistema. Si la persona elige uno, se recuerda.
9. **Paleta.** Los colores base son los de la guía visual. Para texto se usan tonos derivados más oscuros o más claros cuando el color base no alcanza 4,5:1. El lima solo se usa como fondo.
10. **Tipografía.** Una sola familia con licencia abierta y cifras tabulares. Se propone Geist. Se puede ajustar en la feature 15, cuando existan las imágenes del diseño.
11. **Logotipo.** Símbolo propio de nodos unidos, sin escudo ni nombre registrado de la universidad. También se puede ajustar en la feature 15.
12. **Confirmaciones.** Eliminar un horario y activar un semestre pasan del aviso del navegador al diálogo propio.
13. **Mover bloques con teclado.** Con el bloque enfocado, las flechas lo mueven de día y de hora, con la misma validación del arrastre (R057).
14. **Tiempo de carga del Modelo** (decisión del usuario, 22-dic-2026). Rige RNF-3. Se retiran las metas de 200 KB y de 2,5 s en 4G lenta que traía R060.
15. **La lógica de negocio nueva va en el servidor** (decisión del usuario, 22-dic-2026), según la tabla «Dónde va cada lógica».
16. **Las reglas del horario se juntan en un solo lugar del servidor.** Hoy están repartidas en procedimientos. Se ordenan aquí porque el cambio de grupo las necesita. Los demás módulos no se tocan.
17. **La lógica de negocio que ya está en la interfaz se queda ahí** (decisión del usuario, 22-dic-2026). Se migra sin cambios y queda anotada como corrección pendiente. El modo invitado funciona como hoy.
18. **Las reglas no cambian.** Los topes, los mensajes y los códigos de error son los de hoy. Las rutas actuales de la API se conservan y solo se agregan nuevas.
19. **Cambiar de grupo con un clic** (decisión del usuario, 22-dic-2026). Funciona como la canasta de su diseño, pero en la tabla de materias. No pide confirmación: para volver atrás se elige el grupo anterior.
20. **Nexo completo con Docker en local** (pedido del usuario, 22-dic-2026). Un solo comando levanta la base, la API y la interfaz. Se puede seguir levantando solo la base. No sirve para desplegar.

## Contradicciones resueltas

| Tema | Modelo Funcional | `nexo-1.0.md` o código | Resolución del usuario (22-dic-2026) |
| --- | --- | --- | --- |
| Pantalla de inicio | INI-01 carga una página de inicio con opciones | El planificador es la pantalla de inicio | Manda el Modelo: hay página de inicio, y el planificador queda a un clic. |
| Avisos en el inicio | INI-01 e INI-04 los muestran siempre; la sección 6 los excluye de la 1.0 | Fuera de la 1.0 | No se incluyen. La página queda preparada para sumarlos, sin nada visible que lo anticipe. |
| Opciones del inicio | INI-01 incluye recuperar contraseña y reportar un error | No existen todavía | No se muestran botones sin función. Recuperar contraseña llega con la 9 (INI-06) y reportar con la 10 y la 13 (HOR-15). |
| Días del calendario | RF-2.7 y HOR-03 piden los siete días | R042 muestra el domingo solo si se usa | Manda R042, y se hace en esta feature. |
| Formatos de exportación | HOR-04 y RF-2.3 piden PDF, PNG o JPG | Solo hay PDF y PNG; JPG estaba previsto para la 12 | JPG entra en esta feature. |
| Datos del registro | INI-02 y RF-1.3 piden correo y contraseña | También se piden apodo y código estudiantil | No cambia aquí. Se decide en la feature 9. |
| Tiempo de carga | RNF-3: 5 s en 3G y 1 MB por página | R060: 200 KB y 2,5 s en 4G lenta | Manda el Modelo. |

## Suposiciones registradas

- **Imágenes del diseño:** no se han construido y pasan a la feature 15. Esta feature sigue la guía visual de `nexo-1.0.md`. Los colores, la tipografía, los radios y el logotipo se definen en un solo lugar, para ajustarlos entonces sin rehacer las vistas.
- **Número 11:** es una excepción autorizada al contrato de sdd-kit, que asignaría el 8. No hay un issue de reserva, como pide el README.
- **RNF-10:** «Universidad Distrital» no aparece en la interfaz. El dominio `@udistrital.edu.co` sí se menciona, porque el registro lo exige (RF-1.3), igual que los nombres de las sedes, que son datos de la oferta.
- **Sesión:** conserva su duración y su lugar de almacenamiento actuales hasta la feature 9.
- **Datos de invitado:** conservan su formato. Un horario guardado en `localhost:3000/app/` no aparece en la dirección nueva, porque el navegador separa los datos por origen.
- **Horario de invitado de otro semestre:** se descarta y se empieza uno vacío, igual que hoy.
- **Safari:** en este equipo solo se puede probar con el motor WebKit. La comprobación en un Safari real la hace alguien con macOS o iOS antes de la versión 1.0.

## Exclusiones

- Imágenes del diseño y los ajustes visuales que salgan de ellas (feature 15).
- Reordenar el código de catálogo, cuentas, oferta y progreso.
- Pasar al servidor la lógica de negocio que ya está en la interfaz (decisión 17).
- **`src/catalog` no se modifica**, ni la búsqueda, la paginación o los filtros nuevos (feature 8; R029–R034). Si la feature 8 cambia la interfaz, debe hacerlo sobre `web/` y no sobre `public/app/`, que desaparece.
- Agregar una materia sin grupo, deshacer, pestañas, duplicar, vista móvil completa e importar el horario de invitado (feature 12; resto de R035, R037 a R040, R043 y R044).
- «¿Algo está mal?», que aparece en el diseño de referencia (reportes, features 10 y 13).
- Animaciones del calendario (feature 12; R058). Los componentes base solo traen transiciones cortas, que respetan `prefers-reduced-motion`.
- Verificación de correo, recuperación de contraseña y sesión persistente (feature 9).
- Reportes (features 10 y 13) y «Mi cuenta» (feature 13).
- Buscar o filtrar por docente (R030, feature 8). La API no lo tiene y la interfaz anterior tampoco lo ofrecía.
- Cualquier despliegue, el proyecto de Vercel de `web/` y su reescritura de `/api/*` (feature 15). La interfaz ya llama a la API por su mismo origen, así que no tendrá que cambiar.
- Cabeceras CSP y HSTS (R062, feature 15). La interfaz no debe impedir una CSP sin `unsafe-inline`.
- Avisos, sedes con mapas, rutas y recomendaciones (INI-04, HOR-05, HOR-06; RF-1.5, RF-1.7, RF-2.8, RF-2.9).

## Propuesta OpenSpec

El siguiente bloque es la fuente de la proyección proposal.md:

```markdown
# Proposal

## Why

La interfaz actual copia la identidad de Atlas, depende de fuentes externas, exige desplazamiento horizontal en el móvil, vive dentro del servidor y no tiene página de inicio. Además, cambiar el grupo de una materia obliga a quitarla. La 1.0 necesita una aplicación web propia y accesible sobre la que construir el planificador nuevo.

## What Changes

- Aplicación web propia en web/, con una dirección por vista.
- Cambio de grupo con un clic desde la tabla de materias y la búsqueda, con vista previa en el calendario.
- Página de inicio con las opciones del portal; el planificador queda a un clic.
- **BREAKING:** el servidor deja de servir la interfaz en /app/.
- Las vistas actuales se migran sin perder funciones y Progreso se oculta; su API no cambia.
- Exportación a JPG, además de PNG y PDF.
- Calendario de lunes a sábado, con el domingo solo si se usa y horas ajustadas a lo ocupado.
- Sistema de diseño propio: tokens, modo claro y oscuro, tipografía, iconos, logotipo y siete componentes base.
- Accesibilidad WCAG 2.2 AA, incluido mover bloques personales con el teclado.
- Funcionamiento de 360 a 1920 px sin desplazamiento horizontal, y en las dos últimas versiones de Chrome, Firefox, Edge y Safari.
- Términos leídos y aceptados antes del registro, y avisos en una franja descartable y en el pie.
- Cada página carga en 5 segundos o menos con 3G, con 1 MB o menos, y las fuentes las sirve la propia aplicación.
- docker-compose levanta también la API y la interfaz en local, además de la base.

## Capabilities

### New Capabilities

- `design-system`: identidad visual propia de Nexo, con sus modos de color y sus componentes base.

### Modified Capabilities

- `planner-web`: la interfaz pasa a ser una aplicación propia, suma página de inicio y exportación a JPG, ajusta los días del calendario, oculta Progreso y agrega accesibilidad, adaptación a pantallas, navegadores compatibles, avisos legales y límites de carga.
- `schedule-planner`: cambio de grupo y estado de cada grupo antes de elegirlo; las reglas existentes no cambian.
- `deployment-platform`: el servidor de la API deja de servir la interfaz, y docker-compose puede levantar la aplicación completa en local.

## Impact

- web/ (nuevo), public/app/ (se elimina), src/planner (reglas del horario y cambio de grupo), src/app.ts (deja de servir archivos estáticos), pruebas, CI, README y specs globales.
- Dependencias nuevas de la interfaz: Vite, React y Radix.
- La API conserva sus rutas y suma las de los grupos de una materia y el cambio de grupo. Sin cambios en src/catalog ni en la base de datos.
- Fuera de alcance: el resto del planificador nuevo, filtros nuevos, cuentas, avisos, reportes, imágenes del diseño y cualquier despliegue.
```

## Contratos por capacidad

### design-system

```markdown
# Spec Delta

## Purpose

Dar a Nexo una identidad visual propia y coherente, con modos claro y oscuro y componentes base que todas las vistas reutilizan.

## ADDED Requirements

### Requirement: R056 - Sistema de diseño propio
La interfaz SHALL usar una identidad propia de Nexo en color, tipografía, iconos, logotipo y componentes, en modo claro y oscuro, y SHALL conservar de Atlas únicamente la paleta. SHALL NOT mostrar la firma de Proyección Social en la cabecera, tipografías de Atlas, píldoras flotantes, ni el escudo o el nombre registrado de la universidad. Fuentes: INI-01, RF-2.4, RF-2.7 y RNF-10.

#### Scenario: Primera visita
- **WHEN** una persona abre Nexo por primera vez con el sistema en modo oscuro
- **THEN** la interfaz aparece en modo oscuro

#### Scenario: Modo elegido
- **WHEN** la persona cambia de modo y vuelve a abrir Nexo en el mismo navegador
- **THEN** la interfaz conserva el modo elegido, sin mostrar antes el otro

#### Scenario: Tipo de asignatura
- **WHEN** se muestra una electiva intrínseca o extrínseca
- **THEN** su tipo se distingue con icono y texto, y no solo con color

#### Scenario: Componentes base
- **WHEN** se revisan el botón, el chip, el combobox, el popover, la hoja, el diálogo y el toast en modo claro y oscuro
- **THEN** cada uno muestra sus estados normal, enfocado y deshabilitado cuando apliquen, con los mismos tokens que las vistas

#### Scenario: Elementos prohibidos
- **WHEN** se revisa cualquier vista
- **THEN** no aparecen la firma en la cabecera, el escudo, el nombre registrado de la universidad ni tipografías de Atlas

#### Scenario: Movimiento reducido
- **WHEN** el sistema pide reducir el movimiento
- **THEN** los componentes cambian de estado sin desplazamientos animados
```

### planner-web

```markdown
# Spec Delta

## MODIFIED Requirements

### Requirement: R027 - Navigable planner interface
La interfaz SHALL ser una aplicación web propia que ofrece calendario semanal, búsqueda con filtros de sede y plan, tipo de electiva, contador de créditos, notas, colores, movimiento exclusivo de bloques personales, historial, modo oscuro, modo invitado, guía del SGA y avisos de que no es oficial. Cada vista SHALL tener su propia dirección. Progreso SHALL quedar oculto. Fuentes: INI-02, INI-03, HOR-01 a HOR-03 y HOR-07 a HOR-11.

#### Scenario: Open the interface
- **WHEN** una persona sin sesión abre la dirección del planificador
- **THEN** ve la búsqueda del semestre vigente y el calendario, y puede empezar a armar su horario

#### Scenario: Guest planning
- **WHEN** un visitante sin sesión agrega grupos en la interfaz
- **THEN** el servidor comprueba las reglas y el horario se guarda solo en el navegador

#### Scenario: Horarios guardados
- **WHEN** un estudiante con sesión crea, abre, renombra, modifica o elimina un horario
- **THEN** la operación funciona como antes de la migración, incluido el máximo de cinco horarios

#### Scenario: Regla incumplida
- **WHEN** el servidor rechaza un cambio por cruce, créditos, asignatura repetida o semestre cerrado
- **THEN** la interfaz explica el motivo y el horario no cambia

#### Scenario: Dirección directa
- **WHEN** una persona recarga la vista de un horario o usa el botón Atrás del navegador
- **THEN** llega a la vista correspondiente a esa dirección

#### Scenario: Progreso oculto
- **WHEN** un estudiante recorre la interfaz o escribe la antigua dirección de Progreso
- **THEN** no encuentra enlaces ni barras de avance, y esa dirección muestra la vista no encontrada

#### Scenario: Administración
- **WHEN** un administrador carga la oferta, activa un semestre o registra créditos
- **THEN** cada operación funciona como antes de la migración

### Requirement: R028 - Export and print
La interfaz SHALL exportar el horario visible como imagen PNG o JPG y como PDF mediante el diálogo de impresión del navegador, y SHALL imprimirlo en papel carta horizontal. Fuentes: HOR-04 y RF-2.3.

#### Scenario: Export image
- **WHEN** una persona elige exportar el horario como imagen PNG
- **THEN** el navegador descarga un PNG con el calendario semanal y sus clases y bloques

#### Scenario: Exportar JPG
- **WHEN** una persona elige exportar el horario como imagen JPG
- **THEN** el navegador descarga un JPG con el mismo contenido que el PNG, sobre fondo blanco

#### Scenario: Exportar en modo oscuro
- **WHEN** se exporta un horario con la interfaz en modo oscuro
- **THEN** el archivo sale con fondo claro y texto legible

#### Scenario: Print
- **WHEN** una persona imprime el horario
- **THEN** la impresión usa papel carta horizontal y muestra solo el horario

## ADDED Requirements

### Requirement: R083 - Página de inicio
La interfaz SHALL abrir en una página de inicio que presenta Nexo y ofrece ir al planificador, crear una cuenta e ingresar. El planificador SHALL quedar a un clic y sin exigir cuenta. La página SHALL NOT mostrar ni anunciar funciones que todavía no existen. Fuentes: INI-01, INI-02, INI-03, RF-1.1, RF-1.3 y RNF-4.

#### Scenario: Llegar al planificador
- **WHEN** una persona nueva abre Nexo y elige armar su horario
- **THEN** llega al planificador con ese único clic y sin iniciar sesión

#### Scenario: Opciones de cuenta
- **WHEN** una persona sin sesión abre la página de inicio
- **THEN** puede crear una cuenta o ingresar desde ella

#### Scenario: Con sesión iniciada
- **WHEN** un estudiante con sesión abre la página de inicio
- **THEN** ve accesos al planificador y a sus horarios, en lugar de crear cuenta e ingresar

#### Scenario: Sin funciones anunciadas
- **WHEN** se revisa la página de inicio
- **THEN** no hay secciones vacías, controles sin función ni textos sobre funciones futuras

#### Scenario: Catálogo no disponible
- **WHEN** la oferta no se puede consultar
- **THEN** la página de inicio se muestra igual, con sus opciones disponibles

### Requirement: R042 - Días y horas del calendario
El calendario SHALL mostrar de lunes a sábado sin desplazamiento horizontal desde 1024 píxeles de ancho, y SHALL mostrar el domingo solo si el horario tiene clases o bloques ese día. Las horas SHALL ajustarse al rango ocupado y cubrir al menos de 7 a 18. Fuentes: HOR-01, HOR-03, HOR-07 y RF-2.7.

#### Scenario: Sin actividades el domingo
- **WHEN** el horario no tiene nada el domingo
- **THEN** el calendario muestra seis días

#### Scenario: Domingo ocupado
- **WHEN** una persona crea un bloque personal en domingo o agrega un grupo con clase ese día
- **THEN** el domingo aparece en el calendario y en lo que se exporta o imprime

#### Scenario: Horas fuera del rango mínimo
- **WHEN** el horario tiene una clase de 6 a 8 y otra de 20 a 22
- **THEN** el calendario se extiende de 6 a 22

### Requirement: R036 - Elegir un grupo con vista previa
La interfaz SHALL listar los grupos de una materia desde la tabla del horario y desde la búsqueda, indicando cuál está elegido, cuáles se pueden elegir y por qué no los demás. SHALL mostrar la vista previa de un grupo en el calendario al pasar el cursor o al enfocarlo con el teclado, y SHALL cambiar de grupo con un clic, sin quitar la materia. Fuentes: HOR-02 y HOR-03.

#### Scenario: Abrir los grupos de una materia
- **WHEN** una persona abre una materia en la tabla del horario
- **THEN** ve todos sus grupos del semestre con horario, docente, sede, salón y estado

#### Scenario: Vista previa
- **WHEN** pasa el cursor sobre un grupo que se puede elegir
- **THEN** el calendario lo dibuja como vista previa y atenúa el grupo actual, y al retirar el cursor vuelve a quedar como estaba

#### Scenario: Cambiar con un clic
- **WHEN** elige otro grupo que se puede elegir, desde la tabla o desde la búsqueda
- **THEN** la materia queda con el grupo nuevo y el mismo color, sin pasos intermedios

#### Scenario: Grupo que se cruza
- **WHEN** un grupo se cruza con otra materia o con un bloque personal
- **THEN** se indica con qué se cruza, el día y las horas, la vista previa lo distingue y elegirlo no cambia el horario

#### Scenario: Grupos junto al calendario
- **WHEN** una persona abre cualquier materia de la tabla con una pantalla de 768 píxeles o más
- **THEN** sus grupos quedan justo debajo del calendario, y al desplazar la página el calendario no tapa la tabla ni las notas

### Requirement: R057 - Accesibilidad
La interfaz SHALL cumplir WCAG 2.2 nivel AA en todas sus vistas y en ambos modos: contraste mínimo de 4.5:1 en el texto, uso completo con teclado, foco visible y anuncio de los cambios del horario a lectores de pantalla. Los bloques personales SHALL poder moverse con las flechas del teclado. Fuentes: INI-01 y RNF-4.

#### Scenario: Recorrido con teclado
- **WHEN** una persona busca una asignatura, agrega un grupo, cambia su color y lo quita usando solo el teclado
- **THEN** completa el recorrido con el foco siempre visible

#### Scenario: Mover un bloque personal
- **WHEN** una persona enfoca un bloque personal y lo mueve con las flechas
- **THEN** el bloque cambia de día o de hora con la misma validación que al arrastrarlo, y se anuncia su nueva posición

#### Scenario: Movimiento rechazado
- **WHEN** el destino de un bloque se cruza con otra clase
- **THEN** el bloque vuelve a su lugar y se anuncia con qué se cruza

#### Scenario: Diálogos
- **WHEN** se abre y se cierra un diálogo, una hoja o un popover
- **THEN** el foco entra en él y al cerrarlo vuelve al control que lo abrió

#### Scenario: Revisión automática
- **WHEN** se analiza cada vista en modo claro y oscuro con una herramienta de accesibilidad
- **THEN** no hay errores de nivel A ni AA

### Requirement: R059 - Avisos legales y términos
La interfaz SHALL informar, en una franja que se puede cerrar y en el pie de cada vista, que Nexo no es oficial y que la información puede tener errores. SHALL exigir la lectura y la aceptación de los términos antes de mostrar el formulario de registro. Fuentes: INI-01, INI-02 y RNF-9.

#### Scenario: Cerrar la franja
- **WHEN** una persona cierra la franja y vuelve a abrir Nexo en el mismo navegador
- **THEN** la franja no aparece y el aviso sigue en el pie

#### Scenario: Términos antes del registro
- **WHEN** una persona elige crear una cuenta
- **THEN** ve primero los términos y el descargo de responsabilidad, y no puede aceptarlos hasta llegar al final del texto

#### Scenario: Sin aceptación
- **WHEN** la persona no acepta los términos
- **THEN** no aparece el formulario y no se crea ninguna cuenta

#### Scenario: Consulta libre
- **WHEN** cualquier persona abre los términos desde el pie
- **THEN** puede leerlos completos sin iniciar sesión

### Requirement: R060 - Carga de las páginas
Cada página de la interfaz SHALL cargar por completo en 5 segundos o menos con una conexión móvil 3G y SHALL transferir como máximo 1 MB. Las fuentes SHALL servirse desde el mismo origen que la interfaz. Fuentes: INI-01 y RNF-3.

#### Scenario: Conexión 3G
- **WHEN** se abre la página de inicio o el planificador de la versión compilada con la red limitada a 3G y sin caché
- **THEN** la página termina de cargar en 5 segundos o menos

#### Scenario: Datos transferidos
- **WHEN** se mide lo que transfiere cada página, con fuentes, imágenes y datos incluidos
- **THEN** el total es de 1 MB o menos

#### Scenario: Sin servicios externos
- **WHEN** se registran las solicitudes de cualquier vista
- **THEN** ninguna sale hacia otro origen

### Requirement: R081 - Adaptación a la pantalla
Todas las funciones de la interfaz SHALL estar disponibles en una misma dirección, sin desplazamiento horizontal ni pérdida de contenido, en anchos de 360 a 1920 píxeles. Fuentes: INI-01, RF-2.7 y RNF-5.

#### Scenario: Pantalla angosta
- **WHEN** se abre cada vista a 360 píxeles de ancho
- **THEN** no hay desplazamiento horizontal y todas sus acciones se pueden usar

#### Scenario: Calendario en el móvil
- **WHEN** una persona abre el calendario a 360 píxeles
- **THEN** ve un día a la vez y puede elegir cualquiera de los días visibles del horario

#### Scenario: Pantalla ancha
- **WHEN** se abre el planificador entre 1024 y 1920 píxeles
- **THEN** la búsqueda y todos los días visibles del calendario se ven a la vez, sin desplazamiento horizontal

### Requirement: R082 - Navegadores compatibles
Todas las funciones de la interfaz SHALL operar sin errores ni diferencias de comportamiento en las dos últimas versiones estables de Chrome, Firefox, Edge y Safari. Fuentes: INI-01 y RNF-6.

#### Scenario: Flujos principales
- **WHEN** se busca, se agrega, se cambia y se quita un grupo, se mueve un bloque, se ingresa y se exporta un horario en cada navegador
- **THEN** el resultado es el mismo y no hay errores en la consola
```

### schedule-planner

```markdown
# Spec Delta

## ADDED Requirements

### Requirement: R035 - Cambiar el grupo de una asignatura
La API SHALL cambiar en una sola operación el grupo de una asignatura que ya está en el horario, con las mismas reglas de agregar un grupo y conservando el color. SHALL informar, para cada grupo de una asignatura en el semestre, si está elegido, si se puede elegir o por qué no, sin modificar el horario. Fuentes: HOR-02 y HOR-03.

#### Scenario: Cambio aceptado
- **WHEN** un estudiante cambia una asignatura a otro grupo que no se cruza
- **THEN** la respuesta es 200 con el grupo nuevo, el mismo color y los mismos créditos

#### Scenario: Cambio rechazado
- **WHEN** el grupo nuevo se cruza con otra asignatura o con un bloque personal
- **THEN** la respuesta es 409 con código SCHEDULE_CONFLICT y el horario conserva el grupo anterior

#### Scenario: El grupo actual no cuenta como cruce
- **WHEN** el grupo nuevo coincide en horas solo con el grupo que reemplaza
- **THEN** el cambio se acepta

#### Scenario: Asignatura que no está
- **WHEN** se pide cambiar el grupo de una asignatura que no está en el horario
- **THEN** la respuesta es 404 y el horario no cambia

#### Scenario: Estado de los grupos
- **WHEN** se consultan los grupos de una asignatura para un horario
- **THEN** cada uno indica si está elegido, si se puede elegir o el motivo por el que no, y el horario no cambia

#### Scenario: Estado de los grupos sin sesión
- **WHEN** un visitante envía los grupos y bloques de su horario y una asignatura
- **THEN** recibe el mismo estado de cada grupo y no se guarda nada en la base
```

### deployment-platform

```markdown
# Spec Delta

## MODIFIED Requirements

### Requirement: R074 - Versioned API prefix
La aplicación del servidor SHALL servir todas las rutas de la API bajo /api/v1 y SHALL mantener GET /ping en la raíz como comprobación de salud. SHALL NOT servir la interfaz web, que es una aplicación aparte. La interfaz SHALL llamar a las rutas versionadas desde su mismo origen, también en desarrollo local.

#### Scenario: Versioned route
- **WHEN** se solicita GET /api/v1/catalog/semesters
- **THEN** el catálogo responde como lo hacía en su ruta anterior

#### Scenario: Former route
- **WHEN** se solicita GET /catalog/semesters
- **THEN** la respuesta es 404

#### Scenario: Health check
- **WHEN** se solicita GET /ping
- **THEN** la respuesta es 200 con el cuerpo pong

#### Scenario: Web interface
- **WHEN** un estudiante ingresa y arma un horario en la interfaz, en local
- **THEN** todas sus solicitudes a la API van a /api/v1 en el mismo origen de la interfaz

#### Scenario: Antigua dirección de la interfaz
- **WHEN** se solicita GET /app/ al servidor de la API
- **THEN** la respuesta es 404

### Requirement: R079 - Local development database
The repository SHALL include a docker-compose file that starts a PostgreSQL 16 server for development, with data kept between restarts. The same file SHALL be able to start the complete application, with its API and web interface, without other tools installed and without secrets stored in the repository.

#### Scenario: Start the database
- **WHEN** a developer starts only the database service and runs the migration command with its connection string
- **THEN** the application works against that server

#### Scenario: Iniciar la aplicación completa
- **WHEN** alguien que solo tiene Docker inicia todos los servicios con una base vacía
- **THEN** las migraciones y los datos de referencia quedan aplicados, y la interfaz abre y consulta la API

#### Scenario: Volver a iniciar
- **WHEN** se detienen los servicios y se inician de nuevo
- **THEN** las cuentas y los horarios guardados siguen ahí
```

## Revisión requerida

**Revisión 7** (22-dic-2026): el usuario pide quitar la búsqueda por docente, que nunca existió, e iniciar la aplicación en local con Docker (R079). Las aprobaciones anteriores dejaron de valer.

**Revisión 6** (22-dic-2026): el usuario aprueba el funcional y pide dejar como está la lógica de negocio que ya tiene la interfaz. Salen R084 y R085, la aceptación obligatoria en el servidor (R059) y el cupo de horarios. **Aprobada** con ese ajuste.

**Revisión 5** (22-dic-2026): el usuario señala que el calendario fijo tapaba la tabla. Ahora se desplaza con la página, y la materia abierta queda debajo de él. También se aclara qué parte de la lógica estaba en la interfaz y qué puede hacer un invitado sin internet.

**Revisión 4** (22-dic-2026): el usuario pide cambiar de grupo con un clic y con vista previa, desde la tabla de materias. Adelanta R036 y parte de R035. También aclara que la interfaz sí lleva lógica de presentación, así que R042 y los colores vuelven a ella.

**Revisión 3** (22-dic-2026): el usuario pide que la lógica de negocio no esté en la interfaz. Suma R084 y R085, y ajusta R027, R042 y R059. La aprobación de la revisión 2 dejó de valer.

**Revisión 2** (22-dic-2026): decisiones del usuario sobre la página de inicio, JPG, R042, el tiempo de carga y las imágenes del diseño. Se aprobó ese mismo día.
