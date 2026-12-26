# Proposal

## Why

Los PDF de horarios no traen créditos, semestre ni tipo de las materias. Con la oferta real, cada materia vale 0 créditos, el tope de 21 no se aplica, no se distinguen las electivas y no se puede buscar por el plan de estudios de cada persona, porque Nexo solo admite dos planes por carrera y hay carreras con 16. Esos datos están en los planes de estudio oficiales de la universidad. La feature 14 ya permite cargar un plan a la vez desde un CSV, pero de a uno, solo caben dos por carrera, los casos dudosos detienen la carga o quedan sin sugerencia, y los archivos no existen. Además, la lista de carreras viene de un proyecto anterior, y algunas tienen un nombre o un código que no es el de la universidad. Los horarios también se leen mal: las columnas del PDF se pegan en un solo texto, así que las sedes salen repetidas, muchos laboratorios no dicen cuál son y algunos docentes llevan palabras del salón.

La interfaz de la feature 11 funciona, pero cambia de golpe: al abrir los grupos de una materia, el calendario salta y se encoge en un solo cuadro. La ficha de cada grupo mezcla docente, sede y salón en una línea gris, el color no se puede ver antes de elegirlo, lo exportado sale siempre en claro, un bloque personal se crea día por día y el horario de un invitado queda escondido al crear su cuenta. Las materias elegidas están debajo del calendario, así que compararlas obliga a subir y bajar, y se abren de otra forma que las de la búsqueda. Además, el calendario gasta espacio en días que el horario no usa, y no hay un documento que mantenga parecidas las pantallas que se van agregando.

## What Changes

- El calendario va del primer al último día con clases o bloques personales. Con el horario vacío se ve de lunes a viernes.
- Un módulo arma un CSV por plan de estudios a partir del reporte oficial de planes de la universidad, sin suponer datos y sin que nadie corrija ni confirme nada a mano. Cada plan se identifica por su número, como en la universidad, y una regla dice cuál es el vigente.
- Las carreras quedan con el código y el nombre que usa la universidad: se corrigen los que estaban mal, se agregan las que faltan y se quitan las repetidas.
- Un plan que la universidad todavía no tiene completo se carga con lo que hay, y se dice hasta qué semestre llega.
- El tipo de cada materia sigue la clasificación de la universidad, y se agrega uno para las del componente propedéutico de las tecnologías.
- Un comando carga todos esos CSV en Nexo: créditos, semestre, tipo, SNIES y prerrequisitos de cada materia. Si un archivo tiene errores, no cambia nada de ese plan.
- La pantalla de planes de la feature 14 se conserva, con su revisión antes de guardar. Ahora recibe uno o muchos archivos a la vez, identifica cada plan por su número y, cuando encuentra un caso dudoso, sugiere aplicar la misma regla que usa el comando. Quien revisa la acepta o elige otra opción.
- La carga de horarios lee la sede, el edificio, el salón y el docente de su propia columna del PDF, completos y sin repetir.
- En el computador, la semana se ve siempre completa, también con una materia abierta: los botones suben a la fila del nombre, cada hora ocupa solo lo que necesita y, si hace falta, la letra del calendario baja un poco. Las clases seguidas de un mismo grupo van en un solo cuadro.
- Los días de los grupos de una materia abierta también aparecen, y un bloque personal puede moverse a un día oculto.
- En el computador, el calendario queda siempre a la vista y las materias pasan a una columna a su izquierda, con las pestañas «Buscar materias» y «Mis materias».
- Una materia se abre y se cierra con un clic en su ficha, igual en las dos listas. Se quita el botón «Cambiar grupo».
- Los grupos se muestran en tarjetas, con el docente, la sede y una línea por clase con su día, sus horas y su salón.
- Buscar y filtrar se hace desde un solo campo, que acompaña a la lista al bajar y al subir. Los filtros se despliegan debajo del campo, sin tapar las materias: se marcan varios planes y varias sedes, cada uno en su lista con buscador, y cada filtro puesto se ve y se quita con un clic.
- La búsqueda del servidor recibe varias sedes y varias carreras o planes. Al elegir una carrera, solo se ofrecen las sedes donde ella tiene clases, según los horarios cargados del semestre.
- Agregar, quitar, cambiar de grupo, abrir y cerrar se ven como un movimiento corto, también en equipos lentos.
- El color se ve en el calendario antes de confirmarlo, y «Otro» tiene un selector propio con confirmar y cancelar.
- PNG, JPG y PDF salen en el modo que se está usando. Al imprimir se elige entre claro, que es el recomendado, y oscuro.
- Un bloque personal se crea y se edita en varios días a la vez, cada uno con sus horas, viéndolo en el calendario.
- El horario de invitado se guarda en la cuenta al registrarse o ingresar.
- Se crea una guía visual con las reglas de la interfaz, comprobada por una prueba, y la letra pasa a ser Archivo.
- Las etiquetas de los formularios dejan de responder fuera de su texto, las notas se guardan solas, y las esperas y los errores se indican bien.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `planner-web`: cambian R042 (días visibles), R081 (acomodo), R036 (fichas y grupos) y R028 (exportar), y se agregan R044 (horario de invitado), R160 (color), R161 (esperas, errores y notas), R162 (bloques personales en varios días) y R163 (buscar y filtrar).
- `academic-catalog`: cambian R011 (carreras y sus planes) y R014 (tipo de una materia), y se agregan R165 (varias sedes, carreras y planes en la búsqueda) y R166 (sedes de cada plan de estudios).
- `offer-administration`: cambian R041 (cargar un plan por su número), R130 (revisar uno o varios archivos, con sugerencias), R131 (créditos distintos), R132 (avisos y sugerencias) y R135 (tipo propedéutica), y se agregan R167 (armar los CSV desde el reporte oficial), R168 (cargarlos todos con un comando) y R169 (sede, salón y docente de cada clase).
- `design-system`: cambia R056 (etiquetas y listas desplegables) y se agregan R058 (movimiento) y R164 (guía visual).

## Impact

- web/src: cabecera, calendario, planificador, panel de búsqueda, bloques personales, exportación, componentes base, sesión, horario de invitado y vistas de administración, con sus pruebas.
- web: la guía visual y su prueba. La dependencia de la letra cambia de Geist a Archivo.
- src/offer-search y src/catalog: varias sedes y planes en la búsqueda, las sedes de cada plan y las carreras con sus planes por número. Con una sola sede y un solo plan, la respuesta no cambia.
- src/offer: la carga de planes de la feature 14, con los planes por número y las reglas nuevas, y un comando que la usa para cargarlos todos. Cambian dos rutas de administración, que reciben uno o varios archivos y el número de cada plan en lugar de la versión.
- src: un módulo que arma los CSV. Los CSV, las listas de planes y de carreras, y los dos scripts que guardan las páginas del SGA quedan en el repositorio.
- scripts/pdf-extractor y src/offer: la lectura de los PDF de horarios, por columnas, y cómo se arma el salón. La oferta ya cargada se corrige volviendo a cargarla.
- Base de datos: una migración, para guardar el número de cada plan, si es vigente y si está incompleto, y para admitir el tipo propedéutica. Los prerrequisitos ya tienen su tabla desde la feature 14, y una materia sin tipo se admite desde la 8. La carga de los horarios sigue uniendo sus materias con la carrera completa.
- Datos de referencia: la lista de carreras, con los códigos y los nombres de la universidad.
- Fuera de alcance: el docente por clase, guardar varios bloques en una sola petición, deshacer y rehacer, los demás filtros, cargar más resultados y elegir el plan vigente desde la pantalla de administración.
