# Spec Delta

## ADDED Requirements

### Requirement: R188 - Fondos con degradado
La página de inicio y el planificador SHALL tener un fondo con un degradado suave de los colores de Nexo, en claro y en oscuro. El degradado SHALL quedar detrás de todo el contenido, SHALL NOT usarse dentro de fichas, botones, clases ni textos, SHALL NOT repetirse en bucle, y SHALL NOT aparecer en la impresión ni en la imagen exportada. Los textos SHALL conservar sobre él el contraste que se exige sin él. La guía visual (R164) SHALL decir dónde se permite y con qué límites. Fuentes: INI-01, HOR-01 y RNF-4.

#### Scenario: Contraste sobre el degradado
- **WHEN** se revisan el inicio y el planificador, en claro y en oscuro, a 360, 768, 1366 y 1920 píxeles
- **THEN** todo texto cumple 4,5 a 1, o 3 a 1 si es grande, en el punto menos favorable del fondo

#### Scenario: Movimiento reducido
- **WHEN** el sistema pide reducir el movimiento
- **THEN** el fondo está quieto desde el comienzo

#### Scenario: Las demás vistas
- **WHEN** abre la guía, «Mi cuenta», los reportes o la administración
- **THEN** el fondo es liso

#### Scenario: Imprimir y exportar
- **WHEN** imprime el horario o lo exporta como imagen
- **THEN** el fondo es liso, claro u oscuro según lo elegido

#### Scenario: Contraste alto del sistema
- **WHEN** el sistema usa colores forzados
- **THEN** no hay degradado y todo se puede leer

## MODIFIED Requirements

### Requirement: R058 - Movimiento
La interfaz SHALL mostrar de forma gradual, entre 150 y 300 milisegundos, los cambios de tamaño y de posición que causa una acción de la persona: agregar o quitar una materia o un bloque, cambiar de grupo, abrir o cerrar los grupos, deshacer o rehacer, cambiar de horario o de vista, y abrir o cerrar diálogos, hojas y popovers. El número de créditos SHALL llegar gradualmente a su nuevo valor. Al pasar el cursor por una materia, o al enfocarla, SHALL responder de forma ligera su ficha y, a la vez, sus clases en el horario, sin cambiar de tamaño ni mover lo demás. El movimiento que no explica un cambio SHALL limitarse a esa respuesta y a la de los controles, y SHALL NOT repetirse solo. El movimiento SHALL NOT impedir la acción siguiente ni agregar esperas, y SHALL desactivarse cuando el sistema pide reducirlo. Fuentes: HOR-03, RNF-1 y RNF-4.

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

#### Scenario: Pasar el cursor por una materia
- **WHEN** pasa el cursor por la ficha de una materia, o por una de sus clases
- **THEN** la ficha y todas sus clases responden juntas, nada cambia de lugar y al retirarlo vuelven a su estado

#### Scenario: Con el teclado, sin cursor
- **WHEN** enfoca una clase con el teclado
- **THEN** ve la misma respuesta y el borde del foco

#### Scenario: Con el dedo
- **WHEN** toca una ficha en una pantalla táctil
- **THEN** se abre con el primer toque, y no queda resaltada
