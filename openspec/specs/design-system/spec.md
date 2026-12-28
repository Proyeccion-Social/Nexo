# design-system Specification

## Purpose
Dar a Nexo una identidad visual propia y coherente, con modos claro y oscuro y componentes base que todas las vistas reutilizan.

## Requirements

### Requirement: R056 - Sistema de diseño propio
La interfaz SHALL usar una identidad propia de Nexo en color, tipografía, iconos, logotipo y componentes, en modo claro y oscuro, y SHALL conservar de Atlas únicamente la paleta. SHALL NOT mostrar la firma de Proyección Social en la cabecera, tipografías de Atlas, píldoras flotantes, ni el escudo o el nombre registrado de la universidad. En los formularios, solo el texto de la etiqueta y su campo SHALL responder al clic. Fuentes: INI-01, HOR-02, RF-2.4, RF-2.7, RNF-4 y RNF-10.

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

#### Scenario: Clic entre dos campos
- **WHEN** una persona hace clic en el espacio vacío al lado del texto de una etiqueta, en cualquier formulario
- **THEN** no se abre ninguna lista ni se enfoca ningún campo

#### Scenario: Abrir y cerrar una lista o un panel
- **WHEN** hace clic en un campo o botón que abre una lista o un panel, y luego otra vez
- **THEN** se abre con el primer clic y se cierra con el segundo

#### Scenario: Elementos prohibidos
- **WHEN** se revisa cualquier vista
- **THEN** no aparecen la firma en la cabecera, el escudo, el nombre registrado de la universidad ni tipografías de Atlas

#### Scenario: Movimiento reducido
- **WHEN** el sistema pide reducir el movimiento
- **THEN** los componentes cambian de estado sin desplazamientos animados

### Requirement: R058 - Movimiento
La interfaz SHALL mostrar de forma gradual, entre 150 y 300 milisegundos, los cambios de tamaño y de posición que causa una acción de la persona: agregar o quitar una materia o un bloque, cambiar de grupo, abrir o cerrar los grupos, deshacer o rehacer, cambiar de horario o de vista, y abrir o cerrar diálogos, hojas y popovers. El número de créditos SHALL llegar gradualmente a su nuevo valor. El movimiento SHALL NOT impedir la acción siguiente ni agregar esperas, y SHALL desactivarse cuando el sistema pide reducirlo. Fuentes: HOR-03, RNF-1 y RNF-4.

#### Scenario: Agregar una materia
- **WHEN** una persona agrega una materia
- **THEN** sus clases aparecen gradualmente en el calendario y la lista crece sin saltos

#### Scenario: Abrir y cerrar los grupos
- **WHEN** abre o cierra los grupos de cualquier materia, esté arriba o abajo en la lista
- **THEN** la materia y las demás fichas llegan juntas a su lugar, pasando por posiciones intermedias, y desde 1024 píxeles el calendario no se mueve

#### Scenario: Cambiar de grupo
- **WHEN** elige otro grupo
- **THEN** las clases pasan gradualmente a su nuevo lugar

#### Scenario: Contador de créditos
- **WHEN** agrega una materia de 3 créditos a un horario de 12
- **THEN** el número pasa de 12 a 15 gradualmente, y a un lector de pantalla se le anuncia solo el valor final

#### Scenario: Cambiar de horario o de vista
- **WHEN** abre otra pestaña de horario u otra vista
- **THEN** la anterior y la nueva se funden, sin parpadeo, sin que la cabecera se mueva y sin retrasar el uso de la nueva

#### Scenario: Elegir un grupo que se cruza
- **WHEN** intenta elegir un grupo que se cruza con una clase
- **THEN** su tarjeta tiembla apenas y esa clase se resalta en el calendario, y con movimiento reducido solo se resalta

#### Scenario: Navegador sin esa transición
- **WHEN** el navegador no admite el fundido entre vistas
- **THEN** la vista cambia de una vez y todo funciona igual

#### Scenario: Cerrar un diálogo
- **WHEN** cierra un diálogo, una hoja o un popover
- **THEN** desaparece gradualmente y el foco vuelve de inmediato al control que lo abrió

#### Scenario: Acción durante el movimiento
- **WHEN** la persona hace otra acción antes de que termine el movimiento
- **THEN** la interfaz la atiende y llega al estado correcto

#### Scenario: Equipo lento
- **WHEN** se agregan materias, se abren grupos y se cambia de grupo con el procesador seis veces más lento
- **THEN** la interfaz responde en 200 milisegundos o menos, y una vez iniciado el movimiento ninguna tarea la detiene más de 50 milisegundos

#### Scenario: Preferencia de movimiento reducido
- **WHEN** el sistema pide reducir el movimiento
- **THEN** cada cambio se aplica de una vez, con el mismo resultado

### Requirement: R164 - Guía visual
El proyecto SHALL tener un documento, junto al código de la interfaz, que describa los colores y su uso, la letra, los espacios, los componentes con sus estados, el movimiento, la redacción, el acomodo por tamaño de pantalla, la accesibilidad y lo prohibido. Los valores SHALL definirse en un solo lugar del código, y una prueba automática SHALL fallar cuando la guía indique uno distinto. Fuentes: INI-01 y RNF-4.

#### Scenario: Hacer una pantalla nueva
- **WHEN** una persona del equipo va a crear o cambiar una vista
- **THEN** encuentra en la guía qué componente usar, con qué colores, medidas, textos y movimiento, y una lista para revisar el resultado

#### Scenario: Un valor cambia
- **WHEN** alguien cambia en el código un color, un tamaño de letra, un radio o una duración que la guía menciona, sin actualizarla
- **THEN** la prueba falla e indica cuál no coincide

#### Scenario: Encontrar la guía
- **WHEN** alguien lee el README del proyecto
- **THEN** encuentra el enlace a la guía y cuándo consultarla

#### Scenario: Componentes descritos
- **WHEN** se compara la guía con los componentes base de la interfaz
- **THEN** cada componente aparece con sus estados y con cuándo usarlo
