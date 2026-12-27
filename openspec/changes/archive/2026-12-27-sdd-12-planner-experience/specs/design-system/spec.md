# Spec Delta

## MODIFIED Requirements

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
