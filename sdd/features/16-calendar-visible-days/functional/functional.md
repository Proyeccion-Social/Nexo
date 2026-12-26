# Especificación funcional — 16-calendar-visible-days

## Objetivo

La feature empezó con tres pedidos:

1. **Días del calendario:** se muestran solo los que el horario usa.
2. **Un CSV por cada plan de estudios**, con los créditos, el semestre, el tipo y los prerrequisitos de cada materia. El primero es el plan 335 de Ingeniería de Sistemas (020).
3. **Un módulo de Nexo** que lea los pensums oficiales, arme los CSV de todas las carreras y los cargue. Se usa prácticamente una vez, y otra solo si una carrera cambia su pensum. Nada se corrige a mano: cada caso dudoso tiene una regla, y al cargar desde la pantalla sale como sugerencia para que quien revisa la acepte o la cambie. Se pueden cargar uno o muchos planes a la vez. La carga se monta sobre la que ya trae la feature 14.

Después se sumaron las correcciones de la interfaz de la feature 11:

- Lo que hoy cambia de golpe se mueve con suavidad, también en equipos lentos.
- El calendario queda siempre a la vista, y a su izquierda una sola columna con «Buscar materias» y «Mis materias».
- Una materia se abre y se cierra con un clic en su ficha, igual en las dos listas, y sus grupos se ven en tarjetas ordenadas.
- Buscar y filtrar se hace desde un solo campo, que no desaparece de golpe al bajar. Se pueden marcar varias sedes y varios planes, y al elegir una carrera solo se ofrecen sus sedes.
- El color se ve en el calendario antes de confirmarlo.
- El horario se exporta en el modo que se está usando, claro u oscuro. Al imprimir se puede elegir.
- Un bloque personal se crea de una vez para varios días, cada uno con sus horas.
- El horario de invitado se conserva al crear la cuenta o al ingresar.
- Cada clase dice su sede, su salón y su docente completos y sin palabras repetidas, y la semana se ve completa en la pantalla, con los nombres reales y también con una materia abierta.
- Un archivo de coherencia visual deja por escrito cómo se ve y se comporta la interfaz, para que las features que siguen no se aparten de ella.

El identificador habla solo de los días porque se creó con el primer pedido, y no se cambia.

### Lo que se pidió y dónde quedó

| Pedido | Dónde está |
| --- | --- |
| Días visibles del calendario, también en celular, exportación e impresión | Decisiones 1 a 12 |
| Un CSV por plan de estudios, empezando por Ingeniería de Sistemas | 73 a 75 y 92 |
| Módulo para armar y cargar los CSV de todas las carreras | 76 a 98 |
| Montarse sobre la carga de planes de la feature 14, sin duplicarla | 100, 101, 104 y 105 |
| Que la revisión de una persona sugiera aplicar las reglas cuando encuentra algo | 78, 102 y 103 |
| Cargar uno o muchos planes a la vez | 87, 106 y 107 |
| Planes con pocos créditos, y códigos de carrera | 96 y 97 |
| Investigar el plan vigente de cada carrera | 93, y «Plan vigente de cada carrera» |
| Que nada de los CSV se modifique a mano | 78 a 81, 83, 90, 93 y 97 |
| Etiquetas de sede y plan que respondían al clic desde afuera | 49 |
| Movimientos menos bruscos, sin hacer lentos los equipos débiles | 35 a 38 |
| Revisión profunda del resto de la interfaz | 50 a 52, y «Otros hallazgos» |
| Fichas de los grupos, con todos los salones | 24 a 26 |
| Ver el color antes de confirmarlo | 39 a 41 |
| Conservar el horario del invitado | 44 a 48 |
| Exportar en el modo que se usa, y elegir al imprimir | 42 y 43 |
| Bloque personal en varios días | 57 a 63 |
| Menú a la izquierda y opciones centradas en la cabecera | 13 a 18 |
| Abrir las materias del horario con un clic, como en la búsqueda | 19 a 23 |
| Buscador que no se esconde de golpe, y filtros rehechos | 27 a 34 |
| Varias sedes y varios planes, y las sedes de cada carrera | 64 a 72 |
| Palabras repetidas en las sedes y los salones, como «EDIFICIO EDIFICIO» | 108 a 112 |
| Que la semana se vea completa siempre | 113 a 119 |
| Archivo de coherencia visual | 53 a 56 |

## Fuentes y precedencia

1. Pedidos del usuario del 22 al 26-dic-2026.
2. Specs vigentes: `planner-web` (R027, R028, R036, R042, R057, R060, R081 y R087), `design-system` (R056), `schedule-planner` (R016, R017, R018, R020 y R021), `academic-catalog` (R011, R013, R014, R029, R030, R033, R034, R061 y R134) y `offer-administration` (R041, R066, R067, R068, R070, R071, R130 a R132 y R135).
3. `documentacion/Modelo_Funcional_NexoUD.pdf`: INI-02, INI-03, HOR-01 a HOR-04, HOR-07, HOR-08, HOR-10, ADMIN-04, ADMIN-05, RF-2.4 a RF-2.7, RF-4.2, RF-4.3, RNF-1 y RNF-4.
4. `documentacion/nexo-1.0.md`: R029, R031, R041, R044, R058, HOR-16, HOR-17, HOR-19 y la guía visual.

Donde no coinciden, manda el pedido del usuario:

- **Planes de estudio:** la feature 14 ya hizo R041 y R130 a R135, y está en `develop`. Esta feature se monta sobre ella y cambia solo lo que contradice lo que pidió el usuario: los planes por número, que nada se corrija a mano y que se carguen uno o muchos (decisiones 100 a 107).
- **Planes por número:** R011, ya aprobado, dice que un plan es ANTIGUO o NUEVO, y R014, que hay tres tipos de materia. Los dos cambian aquí, por las decisiones 73 y 92.
- **Texto de los horarios:** la feature 6 dejó por fuera corregir lo que se extrae del PDF. Aquí se corrige, porque el error no es del PDF sino de cómo se lee.
- **Días:** RF-2.7 y HOR-03 piden los siete, y `nexo-1.0.md` pide de lunes a sábado.
- **Horario de invitado:** R044 dice que «se ofrece» importarlo. Aquí se guarda sin preguntar.
- **Exportar en modo oscuro:** R028 fijó en la feature 11 que el archivo sale siempre con fondo claro. HOR-04 pide exportar el horario con su personalización.
- **Búsqueda y calendario a la vez:** R081 pide que en pantallas anchas se vean juntos. Con las dos pestañas, la búsqueda se ve junto al calendario cuando su pestaña está abierta.
- **Letra:** la feature 11 propuso Geist y dejó los ajustes para la 15. Aquí se propone Archivo (decisión 54).
- **R044, R058 y una parte de R029 y R031** estaban previstos para la feature 12 y se adelantan. Lo que queda para ella está en Exclusiones.

La corrección de esos documentos va aparte, porque `documentacion/` no se edita aquí.

## Contexto observado

Base: `develop` en `d0332e2`, con la feature 11 archivada. Todo se midió en Chrome con la aplicación compilada. El 24-dic-2026 se trajo a la rama `develop` en `01dea50`, que suma la feature 8, y el 25-dic-2026 en `fc18cc7`, que suma la 9, la 10, la 13 y la 14. Lo medido en el planificador sigue valiendo: esas features no cambiaron el calendario, la búsqueda ni las materias.

### Días del calendario

Hoy siempre se ve de lunes a sábado, y el domingo solo si se usa. La regla nueva se probó en una copia temporal, fuera del repositorio:

| Prueba | Resultado con la regla sola |
| --- | --- |
| Un solo bloque, el miércoles, y flecha a la derecha | No se mueve: el miércoles es el único día que existe. Hoy pasa al jueves. |
| Un bloque que se lleva del viernes al miércoles | El viernes desaparece y el bloque ya no puede volver. Hoy sí vuelve. |
| Arrastrar un bloque a un día oculto | No hay columna donde soltarlo. |
| Pasar el cursor por un grupo del sábado, a 1024 × 768 | El sábado aparece y desaparece sin parar: al crecer el calendario, la lista baja y el cursor queda fuera del grupo. |
| Arrastrar con los siete días a la vista (decisión 8) | Llega al día elegido, pero quedó una hora antes. Hay que corregirlo al implementar. |

### Planes de estudio

Los PDF de horarios no traen créditos, semestre, tipo ni SNIES. Con la oferta real, esto es lo que pasa hoy:

| Dato que falta | Efecto en Nexo |
| --- | --- |
| Créditos | Cada materia vale 0, así que el tope de 21 créditos nunca se alcanza. |
| Semestre | Las materias de una carrera no se pueden ordenar por semestre. |
| Tipo | No se sabe cuál es obligatoria y cuál electiva. |
| Planes de cada carrera | Nexo solo admite un plan «nuevo» y uno «antiguo» por carrera. La oferta une todas las materias con el nuevo, y filtrar por el antiguo no trae nada. En la universidad, 38 carreras tienen más de un plan, y Arte Danzario tiene 16. |

Lo que ya se averiguó:

| Qué | Resultado |
| --- | --- |
| De dónde salen | Del reporte «Planes de Estudio» del Sistema de Gestión Académica (SGA). El 24-dic-2026 se guardaron en este equipo sus páginas: 66 carreras o institutos y 139 planes, con sus requisitos y la lista de electivos extrínsecos. |
| CSV de prueba | Ya se armaron 136, uno por plan, y uno más con 553 electivos extrínsecos. Suman 6.033 materias distintas. No están cargados en Nexo, y les falta el tipo en 668 filas, que se completa al implementar con la decisión 92. |
| Créditos | Los 1.177 semestres suman lo mismo que dice el SGA. Ningún código tiene créditos distintos de un plan a otro. |
| Comparación | Se compararon 8 planes con el documento que publica su propia carrera. Las 483 materias que coinciden tienen los mismos créditos, semestre y tipo. Esos documentos no traen prerrequisitos, así que los del SGA no se pudieron comparar. |
| Ingeniería de Sistemas | Tiene tres planes: 205, 325 y 335. El 335 trae 98 materias, y 46 con prerrequisitos. Reemplaza al borrador `plan-020-nuevo.csv`, que tenía 69 y un código mal: Ingeniería de Requerimientos es 26154. |
| Planes con pocos créditos | No son materias de nivelación. Son los planes nuevos de tres carreras, y el SGA solo tiene su comienzo: 17 de los 148 créditos del 362 (Archivística), 16 de los 136 del 350 (Biología) y 28 de los 140 del 367 (Física). Lo que trae es lo mismo que publica cada carrera para esos semestres. |
| De dónde salen esos planes | [Física](https://fnaturales.udistrital.edu.co/fisica/sites/fisica/files/formatos-tramites/2026-10/Plan_Transicion_F%C3%ADsica.pdf): Resolución 061 del 14-oct-2025 del Consejo Académico, para quienes entran desde 2026-III. [Biología](https://fnaturales.udistrital.edu.co/biologia/sites/biologia/files/2026-10/Plan_de_Estudios_350_Biologia_web.pdf): Resolución 060 de la misma fecha. [Archivística](https://fciencias.udistrital.edu.co/archivistica/sites/archivistica/files/2026-09/malla_curricular_148_creditos.pdf): baja de 160 a 148 créditos, según la [Resolución 015871](https://www.udistrital.edu.co/sites/default/files/acreditacion/registro-calificado/Res_015871_Rn%20RC_PAAGID.pdf) del 10-jun-2026 del Ministerio. |
| Precálculo y Fundamentos de Física | El documento de Física dice que se agregaron para reforzar las bases de quien entra. Aun así son materias del plan: dan créditos y son obligatorias. |
| Cuándo se completan | Al repetir la extracción, cuando la universidad agregue más semestres en el SGA. Las tres carreras ya publican su plan entero, pero no sirve para completarlo solo: únicamente el [de Física](https://fnaturales.udistrital.edu.co/fisica/sites/fisica/files/2026-10/Plan%20de%20Estudios%20de%20F%C3%ADsica%20%E2%80%94%20N%C3%BAmero%20367.pdf) trae códigos, con dos repetidos y una materia sin código que habría que arreglar a mano. |
| Créditos que declara cada plan | Al final de cada página, el SGA dice cuántos créditos tiene el plan según su coordinador. Lo dicen 132 planes. Los tres nuevos llegan al 11 %, al 12 % y al 20 %, y los otros 129, al 96 % o más. El 380, de Arte Danzario, pasa del 100 % porque junta sus cinco profundizaciones. |
| Oficinas que no son carreras | El ILUD (105), el IPAZUD (106), el PAIEP (134) y las oficinas 132 y 133 abren cursos, pero no forman una carrera, y el SGA no les declara un total de créditos. Las 21 materias del ILUD, todas de segunda lengua, están dentro de los planes de 61 carreras. De las 4 del PAIEP, 3 son cátedras que están en 60. Las de la 132 y la 133 no están en ninguna. |
| Planes vacíos | El 253, el 256 y el 294 no traen ninguna materia. El 294 es del IPAZUD. Las carreras de los otros dos, la 373 y la 573, tienen otro plan completo. |
| Prerrequisitos | 103 planes los traen, con 7.180 relaciones. En 33 el SGA no registra ninguno. |
| Tipos de materia | El [Acuerdo 009 de 2006](https://sgral.udistrital.edu.co/xdata/ca/acu_2006-009.pdf), artículo 10, define los tipos: obligatoria (básica o complementaria) y electiva, que solo puede ser intrínseca, de los temas de la profesión, o extrínseca, de interés del estudiante. |
| «Electivo» a secas | No es un tipo: es un dato que le falta al SGA en 578 materias de 19 planes. Se deduce por el lugar que ocupan. En los planes que sí lo dicen, los 369 espacios para extrínsecas mandan a la lista común y ninguno trae materias propias; las que están dentro del plan son siempre intrínsecas. Además, otros planes marcan 110 de las 578 como intrínsecas, y ninguna como extrínseca. |
| Componente propedéutico | Son las materias que unen una tecnología con su ingeniería: 79, en 12 planes de tecnología y 12 de ingeniería. El SGA dice «(Opcional)» en 9 de los de tecnología y en ninguno de los de ingeniería. La página de [Tecnología en Electrónica](https://ftecnologica.udistrital.edu.co/tecelectronica/index.php/programa/generalidades) lo confirma: no hacen falta para el título de tecnólogo, pero sí para seguir a la ingeniería. |
| Códigos de carrera | De los 66 de Nexo, 58 están en el SGA y 8 no. La lista de Nexo viene de un proyecto anterior, no de un documento oficial. La tabla que sigue muestra las diferencias. |
| SNIES | Es el código que el Ministerio de Educación le da a cada carrera, no a cada materia. El de Ingeniería de Sistemas es 918, según un informe de la facultad. |

Códigos de carrera que no coinciden:

| Código | En Nexo hoy | En la universidad |
| --- | --- | --- |
| 573 | Ingeniería Eléctrica (por ciclos) | Tecnología en Electrónica (por ciclos) |
| 031 | Tecnología en Levantamientos Topográficos | Tecnología en Topografía. Levantamientos Topográficos es la 131. |
| 145 | Licenciatura en Matemáticas | Licenciatura en Educación Básica con Énfasis en Matemáticas. Licenciatura en Matemáticas es la 245. |
| 155, 160, 165, 187 y 188 | El nombre nuevo de otras cinco licenciaturas | Su nombre anterior. El nuevo es de la 255, la 260, la 265, la 287 y la 288. |
| 131, 245, 255, 260, 287 y 288 | El nombre termina en «(plan 131)», «(plan 245)»… | El mismo nombre, sin eso. Ese número es el código de la carrera, no el de un plan. |
| 578 y 678 | Sistematización de Datos e Ingeniería en Telemática | Son los que usa la Facultad Tecnológica en [su formato de matrícula](https://ftecnologica.udistrital.edu.co/tecsistematizaciondatos/sites/tec-sistematizacion/files/formatos-tramites/2023-06/Formato%20Adicion%20Cancelacion%202018.pdf) y en sus listados de 2026. El SGA guarda esos planes con los códigos 078 y 378. |
| 030, 168, 169, 309, 675 y 676 | Topografía, Química, Física, Biología, Ingeniería Mecánica e Ingeniería de Producción | No están en el SGA. Esas carreras son la 031, la 108, la 107, la 109, la 375 y la 377, que también están en Nexo. |
| 072, 073, 074, 077, 097 y 383 | No están | Por su nombre, son los códigos anteriores de la 572, la 673, la 574, la 577, la 104 y la 583. |

Las 47 carreras que la universidad [ofrece hoy](https://www.udistrital.edu.co/admisiones/index.php/oferta/pregrado) tienen en el SGA al menos un plan completo.

### Lo que ya trae la feature 14

La pantalla «Planes de estudio» de administración recibe un CSV con las mismas siete columnas, muestra qué cambiaría y lo guarda al confirmar. Esto es lo que no coincide con lo que se pidió aquí:

| Tema | Feature 14 | Lo que se necesita |
| --- | --- | --- |
| Planes por carrera | Uno «nuevo» y uno «antiguo» | Todos, por su número. Con dos por carrera, 34 de los 136 planes no tendrían dónde guardarse. |
| Tipo «Propedéutica» | No existe | Está en los planes de las tecnologías. |
| Créditos distintos a los de Nexo | Hay que elegir uno por uno, sin ninguna sugerencia | Sugerir los de Nexo, y poder cambiarlo. |
| Código igual salvo por los ceros de la izquierda | Es un error y el plan no se carga | Sugerir que es la misma materia. Ni los 136 CSV que salen del SGA ni los horarios de Ingeniería del 2025-1 traen esos ceros, así que debería ser raro. |
| Requisitos en círculo | Rechaza el archivo | Sugerir cargarlos como están. Pasa en los planes 301 y 380, y así están en el SGA. |
| Materias que el CSV no trae | Se quedan en el plan | Sugerir sacarlas de ese plan. Si los horarios las traen, siguen en la carrera. |
| Nombre que no se parece en nada | Avisa y carga la fila. Si Nexo no tenía los créditos de esa materia, le quedan los de otra | Sugerir no cargar esa fila. Las demás sí. |
| La misma materia dos veces en el archivo, `913` y `0913`, sin que Nexo tenga ninguna | Crea las dos | Cargar una sola. |
| Horarios que llegan después con los ceros que el plan no traía | Crean otra materia: una queda con los créditos y otra con los grupos | Es la misma materia. |
| Cuántos planes a la vez | Uno, desde la pantalla | Uno o muchos en la pantalla, y todos con un comando. |

Se probaron los 136 CSV con las reglas de esa feature y pasan 133: los otros tres son los dos con requisitos en círculo y el 270, donde una materia se exige a sí misma. Luego se cargaron por su número en una base PostgreSQL temporal, que ya se borró: entran los de los círculos, solo queda por fuera el 270 y todo toma unos 3 segundos. Los casos de los ceros y del nombre se comprobaron igual, con horarios inventados. Los 136 archivos pesan juntos 0,7 MB, así que caben en una sola carga. Ese requisito imposible del 270 se quita al armar el CSV (decisión 98).

### Plan vigente de cada carrera

El SGA no dice cuál es. Se buscó para las 47 carreras que la universidad ofrece hoy, y en todas las que se pudo comprobar con otra fuente es el plan completo de número más alto. De ahí sale la regla de la decisión 93. Entre paréntesis va el código de la carrera.

| Cómo se comprobó | Carreras | Plan vigente |
| --- | --- | --- |
| Solo tienen un plan | 16 | (042) 381, (052) 360, (085) 246, (131) 343, (245) 355, (255) 351, (260) 354, (265) 353, (287) 357, (288) 352, (572) 235, (574) 338, (577) 305, (583) 254, (673) 252 y (678) 231 |
| Tiene los créditos que dice el [registro del Ministerio](https://www.datos.gov.co/resource/upr9-nkiz.json) (datos de enero de 2025) | 13 | (053) 361, (098) 313, 314 y 315, (104) 317 y 318, (107) 327, (109) 329, (135) 339, (140) 359, (150) 300, (167) 298, (372) 304, (373) 255, (375) 307 y (579) 330 |
| Coincide con lo que publica la carrera o el Consejo Académico | 15 | (001) 358, (005) 321, (007) 333, (010) 342, (015) 340, (016) 280, (020) 335, (025) 324, (032) 341, (081) 364, (102) 380, (108) 346, (181) 349, (377) 306 y (578) 239 |
| Hay indicios, pero ninguna fuente lo dice expresamente | 3 | (180) 347: la carrera publica el 347 y el 247, y su folleto es el del 347. (185) 345: publica el 345 y el 245, sin aclarar. (379) 334: solo se vio en un resultado de búsqueda. |

- **Los más claros:** [Gestión Ambiental](https://fambiental.udistrital.edu.co/tecgservis/index.php/programa/plan-estudios) titula «Plan de Estudios 364 (vigente)». [Forestal](https://fambiental.udistrital.edu.co/ingforestal/index.php/programa/plan-estudios) llama antiguo al 242. [Industrial](https://facingenieria.udistrital.edu.co/ingindustrial/index.php/publicacion/informacion-nuevo-plan) explica el cambio del 322 al 340.
- **Por contenido:** el pensum que enlaza [Ingeniería de Sistemas](https://facingenieria.udistrital.edu.co/ingsistemas/index.php) trae 91 de las 98 materias del 335, y solo 31 de las del 205. El de [Catastral](https://facingenieria.udistrital.edu.co/ingcatastral/index.php/programa/plan-estudios), llamado «vigente 2015-III», trae 53 materias con código, y las 53 están en el 324 con el mismo semestre y los mismos créditos. El de [Producción](https://ftecnologica.udistrital.edu.co/ingproduccion/index.php/programa/plan-estudios) trae 15 de las 18 materias que solo tiene el 306.
- **Química:** la [Resolución 062](https://sgral.udistrital.edu.co/xdata/ca/res_2025-062.pdf) del 14-oct-2025 aprueba el plan que en el SGA es el 346. El documento que tiene la página de la carrera, de 2023, se parece más al plan anterior.
- **Los menos firmes de la tercera fila:** en Artes Plásticas (016) y Arte Danzario (102) la resolución y el plan coinciden solo en parte, aunque más que con los planes anteriores.
- **Física, Biología y Archivística** ya aprobaron un plan más nuevo (367, 350 y 362), pero el SGA apenas tiene su comienzo. Mientras tanto se usa el anterior (decisión 96).
- **Las otras 14 carreras del SGA** ya no reciben estudiantes. Su vigente es el último plan que tuvieron.

### Movimiento

| Acción, a 1280 × 800 y con seis materias | Qué pasa hoy en un solo cuadro |
| --- | --- |
| Abrir los grupos de la primera materia | El calendario se mueve 246 px y se encoge 187 px. |
| Abrir los de la última | La materia salta al primer puesto. El calendario se mueve 609 px y se encoge 187 px. |
| Cerrar los grupos | El calendario crece de golpe y la fila salta hasta unos 600 px. |
| Agregar o quitar una materia | El bloque aparece o desaparece, y la tabla cambia 81 px de alto. |
| Abrir una materia en la búsqueda | La siguiente salta 290 px. |
| Cerrar un diálogo, una hoja o un popover | Desaparece de golpe. Al abrir sí hay animación. |

Con el procesador 6 veces más lento, abrir los grupos tarda hoy 144 ms en responder.

### Materias, búsqueda y filtros

| Dónde | Qué pasa hoy |
| --- | --- |
| Materias elegidas | Van en una tabla debajo del calendario. Para llegar a la última hay que bajar, y el calendario sale de la pantalla. |
| Abrir una materia | En la búsqueda se hace con un clic en la ficha. En la tabla hay que encontrar el botón «Cambiar grupo». |
| Filtros | Sede y plan ocupan dos campos fijos, siempre abiertos, antes del primer resultado. |
| Cantidad de resultados | La interfaz muestra 30 materias y no dice si hay más. Desde la feature 8, el servidor ya envía el total exacto, pero la interfaz no lo usa. |
| Buscador que se esconde (versión que trajo el usuario) | Al bajar desaparece completo, 95 px, en un solo cuadro, y al subir reaparece igual. |

### Sedes de cada carrera

| De dónde podrían salir | Qué se encontró |
| --- | --- |
| La base de datos | Ninguna tabla une una carrera con una sede. Cada sede guarda una sola facultad y no alcanza: Bosa Porvenir figura como de Ingeniería, y Enfermería tiene clases allá. |
| La página de la universidad | Publica las direcciones de las sedes, sin decir qué carreras hay en cada una. No se encontró una lista oficial por carrera. |
| **Los horarios del semestre** | **Sirven.** El código de cada grupo dice qué carrera lo abre (`020-81` es de Sistemas) y cada clase dice su sede. Según la feature 8, los 6.043 grupos del 2026-1 cumplen esa regla. |
| Las materias del plan, sin mirar quién abre el grupo | Mezcla carreras. En los datos de prueba, a Industrial se le suma Bosa solo porque Sistemas abrió allá una materia que comparten. |

El 16 % de las clases del 2026-1 no tiene sede reconocida: está por asignar, es virtual o es en un lugar que la carga no conoce.

### Bloques personales

| Qué se revisó | Cómo es hoy |
| --- | --- |
| Crear | La ventana pide un nombre, un solo día y una hora. Un gimnasio de lunes, martes y miércoles exige abrirla y llenarla tres veces. |
| Editar | Cada día es un bloque suelto. Cambiar el nombre o el color de la actividad exige repetirlo en cada uno. |
| Tabla | Cada día ocupa una fila, con el mismo nombre repetido. |
| Calendario | La ventana lo tapa: no se ve qué horas están libres mientras se eligen. |
| Servidor | Guarda cada día por separado y rechaza los cruces. No tiene cómo guardar varios de una vez ni cómo saber que son la misma actividad. |

### Sede y salón de cada clase

El PDF oficial trae Sede, Edificio, Salón y Docente en cuatro columnas. El extractor las pega en un solo texto, adivina dónde termina el salón y dónde empieza el docente, y si una celda ocupa varios renglones pierde los que siguen. Con el PDF de Ingeniería del 2025-1, de 1.035 grupos:

| Qué queda mal hoy | Grupos |
| --- | --- |
| La sede o el edificio repetidos: «EDIFICIO EDIFICIO CRISANTO LUQUE AULA 809», «CALLE 34 CALLE 34 AULA 301» | 487 |
| «LABORATORIO», sin decir cuál de los 18 | 133 |
| El docente con palabras del salón delante («DE MAQUINAS…») o sin docente aunque el PDF lo trae | 81 |
| El nombre del docente pegado al salón | 5 |

Leyendo cada columna por separado salen los mismos 1.035 grupos y las mismas 4.942 filas, sin ninguno de esos daños.

### Semana completa en la pantalla

Se armaron 80 horarios de seis materias, entre las 7 y las 18, con grupos reales de cinco carreras de Ingeniería, y 40 más difíciles, de siete materias entre las 6 y las 22. «Con una materia abierta» quiere decir que se tocó su ficha para ver sus grupos. Se contó en cuántos se ve la semana completa sin desplazar nada:

| Versión | 1280 × 800 | 1366 × 650 (portátil, con las barras del navegador) | 1280 × 800, con una materia abierta |
| --- | --- | --- | --- |
| Feature 11, con 40 de seis materias | 0 | 0 | Sin medir: los grupos iban debajo |
| Esta feature, hoy, con los mismos 40 | 12 | 4 | 4 |
| Con las decisiones 108 a 119, con los 120 | 120 | 120 | 120 |

Con una materia abierta también caben los 120 a 1024 × 768, 1280 × 650, 1366 × 620, 1366 × 650, 1536 × 730 y 1920 × 950. Hoy no caben por cuatro razones:

- Las palabras repetidas de la sede y el salón ocupan renglones.
- El nombre del horario, los botones y los créditos usan tres filas.
- El navegador reparte mal el alto: les da espacio a horas que no lo necesitan. Es lo que más pesa.
- Si dos horas seguidas de un grupo tienen salones distintos, salen como dos cuadros con el nombre repetido. Pasa en 57 de los 120 horarios.

La prueba de la feature 11 pasaba porque los datos de demostración tienen salones cortos, como «Salón 101».

La letra normal del calendario mide 13 px. La más pequeña que hizo falta en los 120 horarios fue esta:

| Pantalla | Seis materias | Seis materias, con una abierta | Siete materias, de 6 a 22 | Siete materias, con una abierta |
| --- | --- | --- | --- | --- |
| 1280 × 800 | 13 | 12 | 12 | 12 |
| 1366 × 650 | 12 | 10,5 | 10,5 | 10,5 |
| 1024 × 768 | 11 | 9 | 10 | 9 |

### Otros hallazgos

| Dónde | Qué pasa hoy |
| --- | --- |
| Sede y plan de estudios | La etiqueta ocupa los 331 px del panel aunque el texto mida 111. Un clic en ese espacio vacío abre la lista. Todos los formularios usan el mismo componente. Un segundo clic en el campo no cierra la lista. |
| Ficha de grupo | El docente y todos los salones van en una sola línea gris. |
| Reglas de diseño | Los colores y las medidas están en `web/src/ui/tokens.css`, pero no hay un documento que diga cuándo usar cada uno, cómo es una ficha o cómo se mueve algo. Cada vista nueva se resuelve de memoria. |
| Vista previa | Lleva el borde del color de la materia. En una materia rosada ese borde es casi rojo y parece un cruce. |
| Exportar | PNG, JPG, PDF e impresión salen siempre en claro, aunque se esté en modo oscuro. |
| PDF en modo oscuro (prueba aparte) | Con los márgenes de hoy, la hoja queda con un marco blanco. Con el margen dentro de la página, el fondo la cubre completa. |
| Color | El calendario no cambia hasta elegir. «Otro» abre el selector del navegador, que no tiene botón para confirmar. |
| Crear la cuenta siendo invitado | Desde la feature 9 hay que confirmar el correo antes de entrar. Al entrar dice «Aún no tienes horarios en este semestre». El horario no se borra: sigue en el navegador, pero escondido. Reaparece al cerrar sesión. |
| Cuenta anterior sin confirmar el correo | Puede entrar y ver, pero el servidor no le deja guardar nada hasta que lo confirme. |
| Ingresar siendo invitado | Se ve el horario que la cuenta ya tenía, y el armado como invitado queda escondido. |
| Sesión vencida | El planificador queda vacío, como invitado, con un aviso. |
| Notas | Si se cambia de vista sin guardar, el texto se pierde. |
| Búsqueda lenta | No se indica que está buscando. |
| Vista que tarda en descargarse | Sigue la anterior, sin ninguna señal. |
| Créditos y semestres, en administración | Tras un error, el mensaje sigue en pantalla aunque el siguiente intento funcione. |
| Avisos | Salen encima de la búsqueda y tapan resultados. |

## Alcance

| ID | Resultado esperado | Modelo Funcional |
| --- | --- | --- |
| R042 (modificado) | El calendario va del primer al último día ocupado, y un día oculto aparece cuando hace falta. | HOR-01, HOR-03, HOR-04, HOR-07; RF-2.7; RNF-4 |
| R081 (modificado) | En el computador, el calendario queda siempre a la vista, con las materias en una columna a su izquierda, y la semana se ve completa. | INI-01; RF-2.7; RNF-5 |
| R036 (modificado) | Una materia se abre con un clic en su ficha, igual en las dos listas, y sus grupos se ven en tarjetas. | HOR-02, HOR-03; HOR-16 |
| R028 (modificado) | El archivo exportado sale en el modo que se está usando. Al imprimir se elige, y el claro es el recomendado. | HOR-04; RF-2.3 |
| R044 (nuevo en las specs) | El horario de invitado se conserva al crear la cuenta o ingresar. | INI-02, INI-03, HOR-08; HOR-19 |
| R056 (modificado) | Solo el texto de la etiqueta y el campo responden al clic. | INI-01, HOR-02; RNF-4 |
| R058 (nuevo en las specs) | Los cambios de tamaño y posición son graduales, y no hacen lenta la interfaz. | HOR-03; RNF-1, RNF-4 |
| R160 (nuevo) | El color se ve en el calendario antes de confirmarlo. | HOR-03, HOR-10 |
| R161 (nuevo) | Las esperas se indican, los errores resueltos desaparecen y las notas no se pierden. | HOR-02, HOR-10, ADMIN; RNF-4 |
| R162 (nuevo) | Un bloque personal se crea y se edita en varios días a la vez, cada uno con sus horas. | HOR-03; HOR-17; RNF-4 |
| R163 (nuevo) | Buscar y filtrar se hace desde un solo campo, que acompaña a la lista. | HOR-02; RF-2.1; RNF-4 |
| R011 (modificado) | Las carreras tienen el código y el nombre que usa la universidad, y cada plan se distingue por su número. | HOR-02, ADMIN-04; RF-4.2 |
| R014 (modificado) | El tipo de una materia también puede ser propedéutica. | HOR-02; RF-2.4 |
| R165 (nuevo) | La búsqueda del servidor recibe varias sedes y varios planes. | HOR-02; RF-2.1 |
| R166 (nuevo) | Se sabe en qué sedes tiene clases cada carrera, según los horarios del semestre. | HOR-02; RF-2.1, RF-2.6 |
| R041 (modificado) | Se cargan uno o varios planes, cada uno desde su CSV y por su número, y en él queda solo lo que trae el archivo. | ADMIN-04; RF-2.4, RF-2.5, RF-4.2 |
| R130 (modificado) | Se revisan uno o varios archivos juntos. La vista previa sugiere cómo resolver cada caso y muestra también lo que sale del plan. | ADMIN-04 |
| R131 (modificado) | Si los créditos no coinciden se sugiere conservar los de Nexo, y se puede cambiar. | ADMIN-04 |
| R132 (modificado) | Los ceros a la izquierda, los nombres y los requisitos en círculo ya no detienen la carga: sale una sugerencia. | ADMIN-04; RF-2.5 |
| R135 (modificado) | El CSV admite el tipo propedéutica. | ADMIN-04 |
| R168 (nuevo) | Un comando carga todos los planes, las carreras y los electivos extrínsecos. | ADMIN-04; RF-4.2 |
| R167 (nuevo) | Un módulo arma el CSV de cada plan de estudios a partir de su fuente oficial. | ADMIN-04; RF-4.2 |
| R169 (nuevo) | Cada clase tiene la sede, el salón y el docente que dice el PDF, completos y sin repetir. | ADMIN-05, HOR-02; RF-4.3 |
| R164 (nuevo) | Existe una guía visual, y una prueba avisa si deja de coincidir con la interfaz. | INI-01; RNF-4 |

R160, R161 y R162 eran R086, R087 y R088 hasta la revisión 4. Esos números ya los usan las features 9 y 10, la 13 usa del R120 al R124 y la 14 del R130 al R135. Por eso esta feature numera desde el R160.

## Decisiones

Las marcadas con **(propuesta)** no las pidió el usuario tal cual. Se confirman al aprobar este documento.

### Días del calendario (R042)

1. Se ve desde el primer hasta el último día con clases o bloques personales.
2. Solo se ocultan los días vacíos de los extremos. Los intermedios se quedan.
3. Con el horario vacío se ve de lunes a viernes.
4. La vista previa de un grupo en un día oculto lo muestra mientras dure.
5. Es la misma regla en el celular, en lo que se exporta y en lo que se imprime.
6. **(propuesta) Cambia el punto 4:** el día aparece desde que se abre la materia, y al cerrarla el calendario se vuelve a ajustar. Así no cambia de tamaño al pasar el cursor, que es lo que causa el parpadeo.
7. **(propuesta)** Las flechas llevan un bloque a cualquier día. Si estaba oculto, aparece.
8. **(propuesta)** Al arrastrar un bloque se ven los siete días hasta soltarlo. Si solo cambia de día, conserva su hora.
9. **(propuesta)** En el celular, el selector ofrece los días del horario, y «Bloque personal» propone el día que se está viendo.
10. **(propuesta)** Al exportar o imprimir salen solo los días del horario, aunque haya una materia abierta.
11. **(propuesta)** El doble clic crea un bloque en los días visibles. El botón «Bloque personal» ofrece los siete.
12. **(propuesta)** El horario de ejemplo de la página de inicio sigue mostrando sus seis días.

### Dónde queda cada cosa (R081)

13. En el computador, desde 1024 px, hay una columna a la izquierda y el calendario a la derecha. La columna tiene dos pestañas iguales: «Buscar materias» y «Mis materias», esta con su número.
14. El calendario no se mueve al recorrer la columna ni al abrir una materia. Cada lado se desplaza por su cuenta.
15. «Planificador», «Mis horarios» y «Guía SGA» van centradas en la cabecera.
16. **(propuesta)** El contador de créditos va encima del calendario, y las notas al final de «Mis materias».
17. **(propuesta)** Con el horario vacío se abre primero «Buscar materias»; si ya tiene algo, «Mis materias».
18. **(propuesta)** En tabletas y celulares va primero el calendario y debajo «Mis materias». «Buscar materias» abre una hoja aparte.

### Fichas y grupos de una materia (R036)

19. Las dos listas usan la misma ficha: un clic en cualquier parte la abre y otro la cierra. Se quita el botón «Cambiar grupo». «Quitar» se queda.
20. **(propuesta)** El cuadro de color y «Quitar» conservan su propio clic. En un bloque personal, el clic en la ficha lo edita.
21. **(propuesta)** Se pueden dejar varias materias abiertas, como en la búsqueda. En tabletas y celulares se abre una a la vez, y en tabletas pasa al primer puesto para quedar junto al calendario.
22. **(propuesta)** Al abrir una ficha, la lista baja lo justo para que se vean sus grupos.
23. **(propuesta)** Un clic en una clase del calendario abre su materia en «Mis materias».
24. Los grupos se ven como tarjetas, sin textos grises: el docente, la sede y una línea por clase con su día, sus horas y su salón. El salón siempre aparece.
25. **(propuesta)** Lo que se repite se dice una vez: las clases del mismo docente y de la misma sede van juntas. Con dos docentes, la tarjeta tiene dos partes.
26. **(propuesta)** La vista previa de un grupo disponible va rellena con el color de la materia. El rojo queda solo para los cruces.

### Buscar y filtrar (R163)

27. Buscar y filtrar van en un solo campo: el texto, una «x» para borrarlo y un botón de filtros. Se quitan los dos campos fijos.
28. El campo y sus filtros son una sola pieza y se mueven juntos. Con los filtros cerrados, al bajar se va con la lista, a la misma velocidad, y al subir vuelve igual, sin tener que llegar arriba. Con los filtros abiertos se queda completa y pegada arriba, y se cierran desde ahí, sin subir. Nunca aparece ni desaparece de golpe.
29. **(propuesta)** Si está escondido y se enfoca o se escribe en él, vuelve de inmediato.
30. El botón de filtros los despliega debajo del campo, y las materias bajan para hacerles lugar: nada queda tapado. Hay un renglón para el plan de estudios y debajo otro para la sede, porque las sedes dependen del plan. Cada uno muestra lo elegido y, al tocarlo, abre su lista con un buscador. **Se pueden marcar varias sedes y varios planes.** La búsqueda trae las materias que tengan algún grupo en cualquiera de las sedes marcadas y que estén en cualquiera de los planes marcados. Las sedes no se muestran como etiquetas sueltas, porque son muchas: los filtros miden lo mismo con diez que con sesenta. Los planes van separados por facultad.
31. **(propuesta)** Cada marca se aplica al momento y la lista sigue abierta para seguir marcando. «Todas» o «Todos» quita las marcas de esa lista, y al volver a abrirla lo elegido sale primero. Se despliega una lista a la vez, y al bajar por las materias se recoge sola. Abajo, el botón «Cerrar y ver N materias» cierra los filtros, y «Limpiar» los quita.
32. **(propuesta)** El botón de filtros muestra cuántos hay puestos. Debajo del campo aparece cada uno, y se quita con un clic. Si son tres o más del mismo tipo, sale una sola etiqueta, por ejemplo «3 sedes», para no llenar la pantalla.
33. **(propuesta)** Se dice cuántas materias hay en total. Si son más de las que se muestran, también se dice: «69 materias, se muestran 30».
34. **(propuesta)** Si no hay resultados por culpa de los filtros, ahí mismo se pueden quitar.

### Movimiento (R058)

35. Se suaviza lo de la tabla «Movimiento»: agregar, quitar, cambiar de grupo, abrir y cerrar. Son movimientos cortos, de 150 a 300 ms, sin rebotes ni adornos.
36. Con el procesador 6 veces más lento, la interfaz responde en 200 ms o menos. Se comprueba con pruebas automáticas.
37. **(propuesta)** Se hace con las animaciones del propio navegador. `nexo-1.0.md` nombra la librería Motion, pero para esto no hace falta y haría más pesada la página.
38. **(propuesta)** Las clases y los bloques del calendario responden visualmente al pasar el cursor.

### Color (R160)

39. Al pasar el cursor por un color, o al enfocarlo con el teclado, el calendario lo muestra. Al retirarlo, vuelve el anterior.
40. «Otro» abre un selector propio de Nexo, con «Usar este color» y «Cancelar». El calendario cambia mientras se elige.
41. **(propuesta)** Un clic en un color de la paleta lo aplica de una vez, como hoy, y un aviso lo confirma. Escape o un clic afuera cancelan.

### Exportar (R028)

42. PNG, JPG y PDF salen en el modo que se está usando.
43. «Imprimir» pregunta si sale en claro o en oscuro. Siempre viene elegido el claro, marcado como recomendado porque gasta menos tinta, aunque la interfaz esté en modo oscuro.

### Horario de invitado (R044)

44. Al crear la cuenta o al ingresar, el horario armado como invitado queda guardado en la cuenta y abierto, con sus materias, grupos, colores, bloques y notas. Una cuenta nueva entra después de confirmar su correo, así que se guarda en ese momento. Mientras tanto sigue en el navegador.
45. **(propuesta)** Se guarda como un horario nuevo, «Mi horario». Los que la cuenta ya tenía no se tocan.
46. **(propuesta)** La copia del navegador se borra solo cuando todo quedó guardado. Si algo falla, no se pierde nada, no queda un horario a medias en la cuenta y se puede reintentar. Una cuenta anterior que no ha confirmado su correo no puede guardar: se le explica, y el horario se guarda en cuanto lo confirme.
47. **(propuesta)** Si la cuenta ya tiene cinco horarios, se avisa y el de invitado sigue en el navegador (HOR-08).
48. **(propuesta)** Si la sesión vence, se pasa a Ingresar con el motivo. Al entrar se abre el mismo horario.

### Formularios, esperas y avisos (R056 y R161)

49. Solo el texto de la etiqueta y el campo responden al clic, en todos los formularios. **(propuesta)** Un segundo clic en un campo o botón que abre una lista o un panel lo cierra.
50. **(propuesta)** Las notas se guardan solas al dejar de escribir o al salir, y se indica «Guardado».
51. **(propuesta)** Se indica cuándo se está buscando y cuándo una vista tarda en abrir. En administración, un error desaparece al volver a intentar.
52. **(propuesta)** Los avisos no tapan ni la columna de la izquierda ni las clases del calendario.

### Guía de coherencia visual (R164)

53. Se crea un archivo que dice cómo se ve y se comporta la interfaz. Se lee antes de hacer o cambiar una pantalla, y lo usa cualquier feature que siga. Contiene:
    - colores, y para qué sirve cada uno, en claro y en oscuro;
    - letra, tamaños, espacios, bordes, radios y sombras;
    - cada componente con sus estados: ficha, tarjeta de grupo, buscador, panel de filtros, botón, campo, etiqueta, diálogo, aviso y bloque del calendario;
    - movimiento: qué se mueve, cuánto dura y qué no se mueve;
    - cómo se escriben los textos, las horas, los créditos y los errores;
    - cómo se acomoda en computador, tableta y celular;
    - accesibilidad, lo que está prohibido y una lista corta para revisar una pantalla nueva.
54. **(propuesta)** La letra pasa de Geist a Archivo, la de los mockups. Es de licencia abierta, se sirve desde Nexo y se puede angostar sin deformarse, y por eso caben los nombres largos en el calendario. Pesa 90 KB; Geist pesa 29 KB.
55. **(propuesta)** El archivo vive junto al código de la interfaz, por ejemplo `web/GUIA-VISUAL.md`, y el README lo enlaza. El lugar exacto se decide en el técnico. Se escribe al implementar, con los valores que de verdad queden.
56. **(propuesta)** Los valores siguen saliendo de un solo lugar, `web/src/ui/tokens.css`. Una prueba falla si la guía dice un color, un tamaño o una duración distinta.

### Bloques personales (R162)

57. En un solo formulario se escribe el nombre, se marcan los días y se ajustan las horas de cada uno. Por ejemplo, «Gym»: lunes de 6 a 8, martes de 20 a 22 y miércoles de 14 a 16.
58. El botón «Bloque personal» va junto a «Exportar», y el formulario ocupa la columna de la izquierda, para que el calendario siga a la vista y muestre el bloque mientras se arma. En tabletas y celulares se abre como una hoja.
59. **(propuesta)** Cada día que se marca copia las últimas horas puestas, y un botón usa las mismas en todos. Un bloque de un solo día se crea tan rápido como hoy.
60. **(propuesta)** Un mismo día puede tener más de una hora, con el botón «+» de su fila.
61. **(propuesta)** Si una hora se cruza, se indica en su fila con qué materia o bloque. Mientras haya un cruce no se agrega ninguna: quedan todas o ninguna.
62. **(propuesta)** Los bloques con el mismo nombre y color cuentan como una sola actividad: una ficha en «Mis materias», y «Editar», el color y «Eliminar» valen para todos sus días. Para quitar un solo día, se desmarca al editar.
63. **(propuesta)** Arrastrar un bloque, o moverlo con las flechas, cambia solo ese día.

### Varias opciones y sedes de cada carrera (R165 y R166)

64. La búsqueda del servidor recibe varias sedes y varios planes. Se cambia en esta feature, de acuerdo con el compañero que la hizo.
65. Al elegir uno o varios planes, la lista de sedes muestra solo las de esas carreras. Con varias carreras, las de cualquiera de ellas. Sin plan elegido salen todas. Si la cuenta tiene guardada su carrera, la búsqueda abre con ella marcada, como hoy, y se puede quitar.
66. Las sedes de una carrera son aquellas donde tienen clase los grupos que ella misma abre en el semestre activo. Nadie las escribe a mano: salen de los horarios cargados, y cuando se cargue otro semestre cambian solas.
67. **(propuesta)** No cuentan las sedes donde es otra carrera la que abre una materia compartida. Por ejemplo, Industrial y Sistemas ven Cálculo, y Sistemas abre un grupo en Bosa: Bosa sale en la lista de Sistemas, no en la de Industrial. Ese grupo no se pierde: con Industrial elegida y la sede en «Todas», sigue saliendo.
68. **(propuesta)** Basta una clase para que la sede salga en la lista. No se esconde ninguna por tener pocas.
69. **(propuesta)** Si ya había una sede marcada y no es de la carrera que se elige, se quita y se avisa: «Se quitó Vivero: Ingeniería de Sistemas no tiene clases ahí».
70. **(propuesta)** Si de una carrera no se conoce ninguna sede, porque aún no tiene horarios o sus salones están por asignar, salen todas y se dice por qué.
71. **(propuesta)** Todos los planes de una carrera tienen las mismas sedes, porque los horarios se publican por carrera y no por plan.
72. **(propuesta)** Con un solo plan marcado, las materias van por semestre: primero las de primero, luego las de segundo. Con dos o más planes van por orden alfabético, porque la misma materia puede ser de segundo en una carrera y de cuarto en otra. Si está en los dos planes, sale una sola vez.

### Planes de estudio en CSV (R041 y R167)

73. Hay un archivo por cada plan de estudios, y cada plan se identifica por su número, como en el SGA. Los de Ingeniería de Sistemas son `plan-020-205.csv`, `plan-020-325.csv` y `plan-020-335.csv`. En vez de «nuevo» y «antiguo», cada carrera tiene marcado cuál es su plan vigente.
74. La primera fila es `codigo,nombre,snies,creditos,semestre,tipo,prerrequisitos`, en UTF-8, con una materia por fila y sin repetir códigos:
    - `codigo` y `nombre`, obligatorios: como los muestra Nexo, con los ceros de la izquierda;
    - `creditos`: de 1 a 30;
    - `semestre`: de 1 a 12, o vacío si la electiva no tiene uno fijo;
    - `tipo`: `NINGUNA` (obligatoria), `INTRINSECA` o `EXTRINSECA`, más `PROPEDEUTICA`, que propone la decisión 92, o vacío si no se sabe;
    - `prerrequisitos`: los códigos, separados por punto y coma.
75. Los datos salen del reporte oficial de la universidad, y queda escrito de qué plan y en qué fecha. Un dato que no aparece se deja vacío: no se supone. Lo único que se deduce es el tipo de las que dicen solo «Electivo» (decisión 92), y queda anotado.
76. Un módulo de Nexo arma los CSV de todas las carreras. Está hecho como el de los horarios: una parte lee las páginas, otra ordena los datos y otra los guarda. Como se usa prácticamente una vez, no recorre la web por su cuenta: lee las páginas del SGA que ya están guardadas.
77. Los CSV se cargan en Nexo. Con eso empiezan a funcionar el tope de 21 créditos, el orden por semestre, la marca de electiva y la búsqueda por cualquiera de los planes de una carrera.
78. **Nada se corrige a mano.** Cada caso dudoso tiene su regla escrita aquí. Al armar los CSV, el módulo la aplica solo. Al cargarlos desde la pantalla, la regla sale como sugerencia y una persona la acepta o la cambia (decisión 102). Los archivos que produce no se editan: si un dato cambia en la universidad, se repite el proceso y salen de nuevo.
79. **(propuesta)** Lo que una regla no pueda resolver no se carga, y todo lo demás sí. Sale en el resumen con su motivo, solo para que se sepa: no hay que responder nada para seguir.
80. **(propuesta)** No se leen los PDF de las carreras ni documentos escaneados. Todas las carreras están en el SGA, con los códigos de sus materias, y lo que saldría de esos documentos habría que transcribirlo o arreglarlo a mano. Solo se usaron para comprobar.
81. **(propuesta)** Lo que hace una persona es repetir los pasos, no decidir datos: abrir el SGA con su cuenta, usar los dos scripts y correr un comando para armar los CSV y otro para cargarlos. Las páginas ya están guardadas, así que hoy faltan solo los comandos. Quien baje el repositorio corre únicamente el de cargar.
82. Si un archivo tiene errores, no se cambia nada de ese plan y se muestran todos con su fila (ADMIN-04).
83. **(propuesta)** Manda el código, y el nombre sirve para comprobarlo. Si el nombre del CSV y el que Nexo tiene para ese código comparten al menos una palabra importante, es la misma materia y se conserva el de Nexo. Si no comparten ninguna, esa fila no se carga, las demás sí, y el resumen muestra los dos nombres. No se tienen en cuenta las tildes, las mayúsculas, las abreviaturas ni lo que va entre paréntesis, como «(RF 1)», que es la ruta de formación.
84. **(propuesta)** En un plan quedan solo las materias de su CSV. Las demás que los horarios traen para esa carrera no se pierden: siguen en la carrera, se encuentran al buscar y se listan al cargar. Así, buscar por el plan 335 no trae materias que son solo del 205. También se listan las del CSV que no se ofrecen este semestre. Un dato vacío no borra el que ya estaba.
85. **(propuesta)** Los créditos son de la materia, iguales en todas las carreras. Si dos planes traen el mismo código con créditos distintos, se conservan los que ya están y se avisa.
86. **(propuesta)** Los prerrequisitos se guardan por plan, en el lugar que ya les dio la feature 14. Mostrarlos en el planificador queda para la 12. Nunca bloquean una materia. El SGA dice en 26 casos que no hace falta haber aprobado el requisito: esos casos se listan, porque el CSV no los distingue.
87. Los planes se cargan de dos formas, con las mismas reglas:
    - **Desde la pantalla «Planes de estudio»:** uno o muchos a la vez, con una revisión antes de guardar.
    - **(propuesta) Con un comando:** todos de una vez, como hoy la oferta desde la consola. Aplica todas las sugerencias sin preguntar y termina con un resumen. Es el que además pone al día la lista de carreras y cuál es el plan vigente.
88. Se suben al repositorio todos los CSV, la lista de planes (decisión 93), la de carreras (decisión 97) y los dos scripts que guardan las páginas del SGA, `extraer-planes-sga.js` y `extraer-electivos-sga.js`. Así todo el equipo carga lo mismo y el proceso se puede repetir si una carrera cambia su plan. Las páginas guardadas no se suben, porque traen enlaces de la sesión de quien las abrió.
89. **(propuesta)** La única fuente es el reporte «Planes de Estudio» del SGA. Los dos scripts se usan en el navegador de quien tiene la sesión abierta, y solo guardan las páginas en una carpeta de su equipo: no piden ni leen su clave, y no envían nada a otro sitio. El módulo lee esas páginas y nunca entra al SGA.
90. **(propuesta)** El módulo se comprueba solo: el reporte dice cuántos créditos suma cada semestre, y si lo leído no da lo mismo, ese plan no se carga y el resumen dice en cuál. Hoy cuadran los 1.177 semestres.
91. **(propuesta)** La columna `snies` se conserva, pero queda vacía, porque el SNIES es de la carrera y no de la materia.
92. **(propuesta)** El tipo sigue la clasificación oficial de la universidad:
    - **Obligatoria**, básica o complementaria: `NINGUNA`.
    - **Electiva intrínseca o extrínseca**, cuando el SGA lo dice: `INTRINSECA` o `EXTRINSECA`.
    - **«Electivo» a secas, dentro del plan de una carrera:** `INTRINSECA`, porque las extrínsecas van en la lista común. Nueve de esas materias también están en la lista común. Quedan como intrínsecas en ese plan por la misma regla, igual que las otras 24 a las que el SGA sí les pone el tipo.
    - **Componente propedéutico:** en una ingeniería es obligatorio, así que va como `NINGUNA`. En una tecnología no es obligatorio ni electivo: lleva un tipo nuevo, `PROPEDEUTICA`, y se muestra como «Propedéutica», con la aclaración de que es opcional para el título de tecnólogo y necesaria para seguir a la ingeniería.
    - **Vacío:** solo si no hay cómo saberlo. Hoy son 11 materias de dos oficinas que no son carreras (133 y 134). Nexo las trata como «sin registrar», igual que desde la feature 8.
93. **(propuesta)** Una lista, `planes.csv`, dice de cada plan su carrera, su número, su nombre, si es vigente, la fecha en que se consultó y su estado: listo, incompleto, sin materias o con créditos que no cuadran. El vigente sale de una regla:
    - Es el plan completo de número más alto de la carrera.
    - Si la carrera se divide en énfasis, es el más nuevo de cada uno: Artes Musicales tiene tres (313, 314 y 315) y Artes Escénicas dos (317 y 318).
    - Si ya no recibe estudiantes, es el último que tuvo.
    - Las cinco oficinas que no son carreras no tienen.
94. **(propuesta)** En el filtro se puede elegir la carrera completa, que trae todas sus materias como hoy, o uno o varios de sus planes por número, con el vigente señalado. Con la carrera completa, las materias van por el semestre de su plan vigente, y al final las que no están en él. Si no tiene un único plan vigente, van por orden alfabético.
95. **(propuesta)** Los electivos extrínsecos van en un solo archivo, porque sirven para todas las carreras. De ahí salen sus créditos y la marca «Electiva extrínseca». Si una de esas materias también está en un plan, en ese plan manda lo que diga su CSV.
96. **(propuesta)** Un plan está incompleto cuando lo que trae el SGA suma menos del 90 % de los créditos que el mismo SGA declara para ese plan. Ya no se usa un número fijo de 90 créditos. Hoy son el 362, el 350 y el 367. No se dejan por fuera: se cargan con las materias que ya tienen, y en el filtro se dice hasta qué semestre llegan. Mientras estén así no se marcan como vigentes, y la carrera sigue ordenada por su plan anterior. Cuando la universidad agregue más semestres, basta con repetir el proceso: el plan se completa y pasa a ser el vigente sin que nadie lo marque.
97. **(propuesta)** El código de una carrera es el que la universidad usa para abrir sus grupos, y su nombre, el que la universidad le da a ese código. La lista de carreras se arma sola, comparando la de Nexo con la del SGA:
    - **El código está en las dos:** si el nombre dice lo mismo, se conserva el de Nexo, sin el «(plan …)». Si es distinto, queda el del SGA. Así se corrigen 8: 031, 145, 155, 160, 165, 187, 188 y 573.
    - **Solo está en el SGA**, y en Nexo hay una carrera con el mismo nombre y la misma facultad cuyo código no está en el SGA: es la misma, con otro código, y queda el de Nexo. Son el 578 (078 en el SGA) y el 678 (378).
    - **Solo está en el SGA**, y no hay ninguna así: se agrega. Son 072, 073, 074, 077, 097 y 383. Su facultad es la que ya tienen en Nexo las demás carreras de esa facultad del SGA.
    - **Solo está en Nexo**, y repite el nombre y la facultad de otra que sí está en las dos: se quita, si ningún grupo ni cuenta la usa. Son 030, 168, 169, 309, 675 y 676.
98. **(propuesta)** Un prerrequisito que no está en ese plan se guarda igual si la materia existe en Nexo. Si no existe, se avisa. Hay 54 así, en 19 planes. Una materia que se exige a sí misma queda sin ese requisito al armar el CSV, y se avisa: pasa una vez, en el plan 270.

### Sobre la carga de la feature 14 (R041, R130 a R132, R135 y R168)

100. No se hace otra carga aparte. Se conservan la pantalla, el lector de CSV y la tabla de prerrequisitos de la feature 14, y la pantalla y el comando usan las mismas reglas, escritas una sola vez.
101. Cada plan se identifica por su carrera y su número, en lugar de «Pensum nuevo» o «Pensum antiguo». Si esa carrera no tiene un plan con ese número, se crea.
102. **La revisión de una persona se conserva, y sugiere aplicar las reglas.** Cuando la vista previa encuentra uno de estos casos, muestra qué pasa, la sugerencia ya marcada y la otra opción. Se puede confirmar sin tocar nada, y así se aplican todas las sugerencias. **(propuesta)** Los casos son estos:

    | Lo que encuentra | Lo que sugiere | La otra opción |
    | --- | --- | --- |
    | Créditos distintos a los de Nexo | Conservar los de Nexo | Poner los del archivo |
    | Un código que solo cambia en los ceros: `913` y `0913` | Es la misma materia, con el código de Nexo | No cargar esa fila |
    | Un nombre que no se parece en nada al que Nexo tiene para ese código | No cargar esa fila | Cargarla, porque es la misma materia |
    | Requisitos en círculo | Guardarlos como vienen | Cargar las materias sin esos requisitos |
    | Una materia que se exige a sí misma | Cargarla sin ese requisito | No cargar esa fila |
    | Una materia que el plan tenía y el archivo no trae | Sacarla de ese plan | Dejarla |
    | La misma materia dos veces, con ceros y sin ellos | Cargar una sola: la que coincide con Nexo, o la primera | Cargar la otra |

    La feature 14 rechaza los códigos sin ceros para que Excel no cree materias repetidas. Con esta sugerencia tampoco se crean: ninguna de las opciones deja dos.
103. **(propuesta)** Lo demás solo se avisa, sin pedir una decisión: una materia que se va a crear, un nombre escrito de otra forma, un requisito que no existe y una materia que no se ofrece este semestre. Los errores del archivo siguen impidiendo cargar ese archivo, como hoy: un número imposible, un código repetido o un tipo desconocido. No tienen sugerencia, porque nadie puede saber cuál era el dato correcto.
104. **(propuesta)** Cargar un plan desde la pantalla no cambia cuál es el vigente. Eso sale de la lista de planes (decisión 93), y un plan que no está en ella queda sin marcar.
105. **(propuesta)** Lo que ya se haya cargado como «nuevo» o «antiguo» no se pierde: las materias, sus prerrequisitos y las cuentas quedan en la carrera completa. Si algo estaba en los dos, manda el «nuevo».
106. En la pantalla se eligen uno o muchos archivos a la vez. **(propuesta)** La carrera y el número salen del nombre del archivo, como `plan-020-335.csv`, que es como los deja el módulo. Si el nombre no los dice, la pantalla los pide para ese archivo.
107. **(propuesta)** Con muchos archivos hay una sola revisión y una sola confirmación:
    - Arriba dice cuántos planes se van a cargar, cuántos no y cuántos casos tienen sugerencia. Los planes con algo por revisar salen abiertos, y los demás cerrados, con su detalle a un clic.
    - Un archivo con errores se queda por fuera y los demás se pueden cargar.
    - Si se cambia una sugerencia, la revisión se actualiza antes de confirmar, porque puede afectar a otro plan con la misma materia.
    - Al confirmar se guarda todo lo que se mostró, o nada.
    - Hasta 200 archivos y 4 MB por carga. Los de todas las carreras caben juntos.

### Sede, salón y docente de cada clase (R169)

108. La sede, el edificio, el salón y el docente se leen cada uno de su columna del PDF, completos aunque ocupen varios renglones. Nada se adivina.
109. No se repite nada. La sede se guarda aparte, y el salón lleva el edificio solo si es distinto de la sede:

    | Sede, edificio y salón en el PDF | Lo que muestra Nexo |
    | --- | --- |
    | EDIFICIO CRISANTO LUQUE, EDIFICIO CRISANTO LUQUE, AULA 809 | Crisanto Luque, AULA 809 |
    | CALLE 34, CALLE 34, AULA 301 | Calle 34, AULA 301 |
    | CALLE 40, SABIO CALDAS, AULA 206 | Calle 40, SABIO CALDAS AULA 206 |
    | POR ASIGNAR, POR ASIGNAR, POR ASIGNAR | POR ASIGNAR |

110. **(propuesta)** Si Nexo no conoce la sede, su nombre queda en el salón para que no se pierda: «CALLE 42 AULA 101».
111. **(propuesta)** Los nombres quedan como los escribe la universidad, en mayúsculas y sin tildes. No se abrevian.
112. **(propuesta)** Lo que ya está cargado se corrige volviendo a cargar el mismo PDF. Los grupos siguen siendo los mismos, también los que el PDF trae sin código, y los horarios guardados los conservan.

### Que la semana quepa en la pantalla (R081 y R036)

113. Desde 1024 px, los botones «Bloque personal», «Exportar» y «Guardar horario» van en la misma fila que el nombre del horario, y «Guardado solo en este navegador» va debajo del nombre, en letra pequeña. **(propuesta)** Desde 1280 px, los créditos también van en esa fila. Si el nombre es muy largo se acorta con «…», y se ve completo en «Mis horarios». El aviso de materias sin créditos registrados se conserva completo.
114. **La semana se ve completa siempre, con materias abiertas o sin ellas.** El calendario le da a cada hora solo el alto que necesita. Si así cabe con la letra normal, la letra no cambia. Si no, baja poco a poco, solo lo necesario. Nunca se corta un texto ni se quita un salón.
115. La vista previa de un grupo siempre lleva el nombre de la materia, el grupo, la sede y el salón. Cabe dentro de sus propias horas, sin tapar otras clases y sin mover el calendario. Si le falta espacio usa una letra más pequeña. Se propuso quitar el nombre, y el usuario lo descartó.
116. Una palabra del salón no se parte si cabe entera en su columna. Hoy «LABORATORIO» puede quedar en dos renglones, como «LABORATOR» e «IO».
117. **(propuesta)** Las clases seguidas de un mismo grupo se ven como un solo cuadro, con el nombre una vez y cada hora con su salón: «6:00 SABIO CALDAS AULA 804», «7:00 POR ASIGNAR». Es igual en la vista previa, en el celular, en lo que se exporta y en lo que se imprime.
118. **(propuesta)** La columna de materias se angosta 20 px en pantallas de 1280 a 1439 px, y 24 px en las de 1024 a 1279 px, para darle ese ancho al calendario.
119. **(propuesta)** La letra no baja de 9 px. Si ni así cabe, porque la ventana es muy pequeña, se desplaza solo el calendario. En ninguna de las pantallas medidas hizo falta. En tabletas y celulares sigue como en la decisión 18.

## Suposiciones registradas

- **Número 16:** el contrato de sdd-kit asignaría el 12, y `nexo-1.0.md` reserva del 8 al 15. Falta el issue de reserva que pide el README.
- **Feature 12:** empieza cuando esta esté en `develop`, porque las dos cambian el calendario, la búsqueda y las materias. Parte de R029, R031, R042, R044 y R058 como queden aquí. El filtro por tipo tiene que incluir «Propedéutica».
- **Feature 14:** ya está en `develop`, y esta cambia una parte de lo que hizo: su pantalla recibe uno o muchos archivos y pide el número del plan en lugar de la versión, y ante cada caso dudoso sugiere la regla, en lugar de detener la carga o solo avisar. Una de esas cosas, rechazar los códigos sin ceros, fue una decisión tomada a propósito después de terminarla. **Quien la hizo tiene que saberlo antes de que se programe.** El extractor de horarios como función aparte pasó a la feature 15.
- **Base:** la rama salió de `develop` en `d0332e2`. El 24-dic-2026 se trajo `develop` en `01dea50`, con la feature 8, y el 25-dic-2026 en `fc18cc7`, con la 9, la 10, la 13 y la 14. Las dos veces, sin conflictos.
- **Mockup elegido:** `mockups/16-planeador/planeador.html`, el del menú a la izquierda, solo local. El otro acomodo se conserva en `mockups/antes` y no se implementa. En `mockups/guardados/filtros-varias-opciones` queda la versión anterior de los filtros, con varias opciones y en una ventana flotante.
- **Lo que el mockup muestra y esta feature no trae:** «Deshacer», cuántos grupos son compatibles antes de abrir la materia y buscar por docente. Dependen de la feature 12 (ver Exclusiones).
- **Cambios en el servidor:** solo lo necesario para R011, R014, R041, R130 a R132, R135, R165, R166, R168 y R169: la carga y la identificación de los planes, la lectura de los PDF de horarios, la búsqueda, el catálogo y la parte de la interfaz que los llama (`web/src/api/`, `web/src/state/search.ts` y la pantalla de planes). El compañero que trabaja ahí aceptó el cambio de la búsqueda. Falta contarle que también entran las sedes por carrera, los cambios a su carga de planes y la lectura de los PDF de horarios.
- **Códigos y nombres de las materias:** los de los CSV coinciden con los de los horarios. Se comparó con el PDF de horarios de Ingeniería del 2025-1, que trajo el usuario: de sus 288 materias, 287 tienen el mismo código en los CSV, 286 de esas tienen también el mismo nombre, y ningún código empieza por cero. Faltan las demás facultades y la oferta completa del 2026-1, que no están en este equipo. No hace falta para seguir: la decisión 83 resuelve cada caso sola. Entre planes del SGA, ninguno de los 6.033 códigos tiene dos nombres distintos, y dos materias tomadas al azar comparten una palabra importante solo en el 3,9 % de los casos.
- **Códigos repetidos:** no se encontró ninguna prueba de que la universidad use el 030, el 168, el 169, el 309, el 675 o el 676. Al cargar se mira si alguno tiene grupos o cuentas. Si los tiene, se conserva.
- **Por qué el SGA tiene solo el comienzo de tres planes:** es una deducción. El documento de Física dice que las materias del plan nuevo se ofrecen de forma progresiva desde 2026-III, y los otros dos planes están igual.
- **Rutas de formación del plan 335:** sus 20 materias van como obligatorias, porque así las clasifica el SGA, aunque cada estudiante cursa una sola ruta.
- **Electivas deducidas:** 14 de los 19 planes no tienen un espacio aparte para extrínsecas, así que alguna de sus materias podría serlo. La única señal que hay es que esté en la lista común, y son nueve. Se aplica la misma regla que el SGA usa con las otras 24 que están en los dos lados.
- **Regla del plan vigente:** supone que la universidad numera los planes en orden, y así fue en todos los que se pudieron comprobar. Si algún día publica como vigente un plan de número menor, habría que cambiar la regla, no un archivo.
- **Mockup del filtro de planes:** todavía muestra un plan nuevo y uno antiguo. Falta actualizarlo con la decisión 94.
- **Planes ya guardados en Nexo:** hoy hay uno «nuevo» por carrera, con todas las materias de la oferta, y puede haber uno «antiguo». Quedan como la carrera completa (decisión 105), así que las cuentas y las búsquedas guardadas no cambian. Los detalles van en el técnico.
- **Sedes reales:** la regla se probó con los datos de prueba, no con los horarios oficiales, que no están en este equipo. Al implementar se revisa con el 2026-1 que las sedes de cada carrera tengan sentido. No hay que registrar nada: salen de los horarios.
- **Tiempo de las sedes por carrera:** calcularlas para todas las carreras tomó unos 19 ms en una base en memoria con la cantidad real de grupos y clases, con datos inventados. No hace falta una tabla nueva. R061 (300 ms) se vuelve a medir al implementar, con varias sedes y varios planes.
- **Lectura del PDF por columnas:** se probó solo con el PDF de Ingeniería del 2025-1, que es el único que hay en este equipo. Las columnas se ubican por sus títulos, no por una medida fija, así que debería servir para las demás facultades. Falta comprobarlo con otro PDF. Si no trae esos títulos, la carga falla con un mensaje y no cambia nada (R067).
- **La semana en la pantalla:** se midió con un prototipo sobre la aplicación, solo con horarios de Ingeniería. Las medidas se repiten en la aplicación ya programada, con los mismos 120 horarios. Con una letra de 9 a 10,5 px se lee todo, pero es pequeña: a 1366 × 650 y con una materia abierta, 109 de los 120 quedan en 12 px o más.
- **Sedes del mockup:** son inventadas, solo para mostrar cómo funciona.
- **Tipo de electiva con varios planes:** depende del plan. Con varios marcados, se muestra solo si es el mismo en todos los que tienen la materia.
- **Medidas en el mockup:** el buscador se mueve lo mismo que la lista en cada cuadro, sin saltos, al bajar y al subir. Con el procesador 6 veces más lento, abrir una materia tomó una mediana de 213 ms en este equipo, igual que antes del cambio (206 ms). El límite de 200 ms se comprueba en la aplicación.
- **Guardar varios días:** el servidor guarda un día por petición. La interfaz valida primero el conjunto completo, luego guarda cada día y, si uno falla, deshace los anteriores. Si además se cae la conexión mientras deshace, puede quedar una parte: en ese caso se dice cuáles quedaron. Evitarlo del todo exige que el servidor los reciba juntos.

## Exclusiones

- **Un docente por clase** (teoría y práctica). El PDF lo trae, pero la carga de la oferta guarda solo el primero: en Ingeniería del 2025-1, 112 grupos tienen dos o más. Exige cambiar la base de datos y lo que responde el servidor, y la feature 14 no lo trajo. Queda para una posterior. La tarjeta ya está preparada para mostrarlos.
- **Elegir el plan vigente desde la pantalla de administración** y cargar ahí las listas de carreras y de planes, que quedan para el comando. Tampoco entran mostrar los prerrequisitos en el planificador y avisar si faltan, ni los pensums de posgrado.
- El resto de `src/` y `web/src/api/`, donde trabaja otro compañero, y el extractor de horarios como función aparte (feature 15).
- **Ofrecer solo los planes de una sede**, que es el camino contrario, y escribir a mano las sedes de una carrera desde administración.
- **Reconocer los lugares que la carga no conoce** (472 clases del 2026-1, como Casa Autónoma o los Sótanos). Mientras no estén en la lista de sedes, no aparecen en el filtro.
- **Guardar varios bloques en una sola petición**, y que el servidor sepa que son la misma actividad. Exige cambiar `src/` y la base de datos.
- **Lo que queda para la feature 12:** deshacer y rehacer (R038), la canasta, el contador de créditos animado y las transiciones entre vistas. En la búsqueda: los demás filtros (días, franja, docente, tipo y sin choque), cargar más resultados, guardar la búsqueda en la dirección, y decir cuántos grupos son compatibles sin abrir la materia, que hoy exigiría una consulta por cada resultado. El panel de filtros queda listo para recibirlos.
- **Otras vistas de los mockups:** la página de inicio con la muestra de un cruce, las miniaturas de «Mis horarios», administración en dos columnas y la página no encontrada. Aquí solo reciben la letra y los componentes que cambian.
- El cambio de día en el celular sigue siendo inmediato.
- La regla de las horas del calendario, y elegir a mano qué días se ven.
- Editar `documentacion/`.

## Propuesta OpenSpec

El siguiente bloque es la fuente de la proyección proposal.md:

```markdown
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
```

## Contratos por capacidad

### planner-web

```markdown
# Spec Delta

## MODIFIED Requirements

### Requirement: R042 - Días y horas del calendario
El calendario SHALL mostrar desde el primer hasta el último día con clases o bloques personales, incluidos los días vacíos intermedios, y SHALL ocultar los días vacíos de los extremos. Con el horario vacío SHALL mostrar de lunes a viernes. Mientras estén a la vista los grupos de una materia, SHALL mostrar también los días de esos grupos, salvo en la vista de un día. Un bloque personal SHALL poder moverse a un día oculto, con el teclado y arrastrándolo. La imagen exportada y la impresión SHALL mostrar los días del horario según la misma regla. El calendario SHALL caber sin desplazamiento horizontal desde 1024 píxeles de ancho. Las horas SHALL ajustarse al rango ocupado y cubrir al menos de 7 a 18. Fuentes: HOR-01, HOR-03, HOR-04, HOR-07, RF-2.7 y RNF-4.

#### Scenario: Días vacíos en los extremos
- **WHEN** el horario solo tiene clases el martes y el jueves
- **THEN** el calendario muestra martes, miércoles y jueves

#### Scenario: Horario vacío
- **WHEN** el horario no tiene clases ni bloques personales
- **THEN** el calendario muestra de lunes a viernes

#### Scenario: Sin actividades el domingo
- **WHEN** el horario tiene clases de lunes a sábado y nada el domingo
- **THEN** el calendario muestra seis días

#### Scenario: Domingo ocupado
- **WHEN** el horario tiene clases el viernes y una persona crea un bloque personal en domingo
- **THEN** viernes, sábado y domingo aparecen en el calendario y en lo que se exporta o imprime, y al eliminar el bloque queda solo el viernes

#### Scenario: Vista previa en un día oculto
- **WHEN** una persona abre una materia que tiene un grupo en un día oculto y pasa el cursor por ese grupo
- **THEN** ve la vista previa en ese día, sin que el calendario cambie de tamaño al pasar de un grupo a otro, y al cerrar la materia el calendario se vuelve a ajustar

#### Scenario: Mover un bloque con el teclado a un día oculto
- **WHEN** una persona lleva un bloque personal con las flechas más allá del último día visible
- **THEN** ese día aparece con el bloque, que conserva el foco, y puede volver de la misma forma

#### Scenario: Arrastrar un bloque a un día oculto
- **WHEN** una persona arrastra un bloque personal
- **THEN** ve los siete días hasta soltarlo, el bloque queda en el día elegido sin cambiar de hora si solo se movió de día, y el calendario se vuelve a ajustar

#### Scenario: Vista de un día
- **WHEN** se abre a 360 píxeles un horario con clases solo el martes y el jueves
- **THEN** se puede elegir martes, miércoles o jueves, y un bloque personal nuevo propone el día que se está viendo

#### Scenario: Exportar e imprimir
- **WHEN** se exporta o se imprime un horario con clases solo el martes y el jueves, con una materia abierta que tiene un grupo el sábado
- **THEN** el resultado muestra martes, miércoles y jueves

#### Scenario: Horas fuera del rango mínimo
- **WHEN** el horario tiene una clase de 6 a 8 y otra de 20 a 22
- **THEN** el calendario se extiende de 6 a 22

### Requirement: R081 - Adaptación a la pantalla
Todas las funciones de la interfaz SHALL estar disponibles en una misma dirección, sin desplazamiento horizontal ni pérdida de contenido, en anchos de 360 a 1920 píxeles. Desde 1024 píxeles, el planificador SHALL mostrar el calendario siempre a la vista y, a su izquierda, una columna con las pestañas «Buscar materias» y «Mis materias», que se desplaza por su cuenta. La semana SHALL verse completa, sin desplazar la página ni el calendario, con materias abiertas o sin ellas. Para lograrlo, el calendario SHALL dar a cada hora el alto que necesita y, solo si no alcanza, SHALL reducir la letra poco a poco hasta 9 píxeles, sin cortar ni omitir ningún texto; solo si ni así cabe SHALL desplazarse por dentro. En anchos menores SHALL mostrar primero el calendario, luego las materias del horario, y abrir la búsqueda en una hoja. Fuentes: INI-01, RF-2.7 y RNF-5.

#### Scenario: Pantalla angosta
- **WHEN** se abre cada vista a 360 píxeles de ancho
- **THEN** no hay desplazamiento horizontal y todas sus acciones se pueden usar

#### Scenario: Calendario en el móvil
- **WHEN** una persona abre el calendario a 360 píxeles
- **THEN** ve un día a la vez y puede elegir cualquiera de los días visibles del horario

#### Scenario: Pantalla ancha
- **WHEN** se abre el planificador entre 1024 y 1920 píxeles, en cualquiera de las dos pestañas
- **THEN** la columna y todos los días visibles del calendario se ven a la vez, sin desplazamiento horizontal

#### Scenario: Semana completa con salones reales
- **WHEN** una persona con seis materias de lunes a sábado, entre las 7 y las 18 horas y con los salones como los trae el PDF oficial, abre el planificador en una pantalla de 1280 por 800 o de 1366 por 650 píxeles
- **THEN** ve la semana completa sin desplazar nada, con letra de 12 píxeles o más, y cada clase muestra entero su nombre, su grupo, su sede y su salón, sin partir una palabra que quepa en su columna

#### Scenario: Semana completa con una materia abierta
- **WHEN** abre cualquiera de sus materias en esas pantallas, aunque tenga grupos desde las 6 o hasta las 22 horas
- **THEN** sigue viendo la semana completa, con esas horas incluidas y sin desplazar nada

#### Scenario: Horario muy cargado
- **WHEN** una persona con siete materias entre las 6 y las 22 horas abre el planificador en una pantalla de 1366 por 650 píxeles
- **THEN** ve la semana completa sin desplazar nada y sin textos cortados, aunque la letra sea más pequeña

#### Scenario: Semana que ya cabe
- **WHEN** la semana cabe con la letra normal
- **THEN** el calendario usa la letra normal

#### Scenario: Clases seguidas de un mismo grupo
- **WHEN** un grupo tiene clase de 6 a 7 en un salón y de 7 a 8 en otro, o por asignar, el mismo día
- **THEN** el calendario muestra un solo cuadro de 6 a 8, con el nombre una vez y cada hora con su salón

#### Scenario: Botones junto al nombre
- **WHEN** se abre el planificador en una pantalla de 1024 píxeles o más, como invitado o con una cuenta
- **THEN** el nombre del horario y sus botones están en la misma fila

#### Scenario: Recorrer la columna
- **WHEN** una persona baja hasta el final de cualquiera de las dos pestañas en una pantalla de 1024 píxeles o más
- **THEN** el calendario no se mueve ni cambia de tamaño

#### Scenario: Pestaña inicial
- **WHEN** se abre el planificador con el horario vacío, y luego con uno que ya tiene materias
- **THEN** la primera vez se ve «Buscar materias» y la segunda «Mis materias», con su cantidad

#### Scenario: Cabecera centrada
- **WHEN** se abre cualquier vista con una pantalla de 1024 píxeles o más
- **THEN** los enlaces a las vistas principales quedan en el centro de la cabecera, con sesión o sin ella

### Requirement: R036 - Elegir un grupo con vista previa
La interfaz SHALL mostrar cada materia del horario y cada resultado de la búsqueda con la misma ficha, que SHALL abrir y cerrar sus grupos con un clic en cualquier parte, salvo en el color y en «Quitar». Los grupos SHALL indicar cuál está elegido, cuáles se pueden elegir y por qué no los demás. Cada grupo SHALL ser una tarjeta con el docente, la sede y una línea por clase con el día, las horas y el salón. SHALL mostrar la vista previa de un grupo en el calendario al pasar el cursor o al enfocarlo con el teclado, y SHALL cambiar de grupo con un clic, sin quitar la materia. Fuentes: HOR-02, HOR-03 y HOR-16.

#### Scenario: Abrir los grupos de una materia
- **WHEN** una persona hace clic en cualquier parte de una ficha, en «Mis materias» o en la búsqueda, y luego otra vez
- **THEN** con el primer clic ve todos los grupos del semestre de esa materia, con su docente, sede, horarios, salones y estado, y con el segundo se cierran

#### Scenario: Color y quitar
- **WHEN** hace clic en el cuadro de color o en «Quitar» de una ficha
- **THEN** se abre el selector de color o se quita la materia, y la ficha no se abre

#### Scenario: Ficha con el teclado
- **WHEN** enfoca una ficha con el teclado y pulsa Enter
- **THEN** se abre, se anuncia que está abierta y el foco se conserva en ella

#### Scenario: Varias materias abiertas
- **WHEN** abre dos materias en una pantalla de 1024 píxeles o más, y luego hace lo mismo a 800 píxeles
- **THEN** en la primera quedan abiertas las dos, y en la segunda solo la última, que pasa al primer puesto

#### Scenario: Clase del calendario
- **WHEN** hace clic en una clase del calendario
- **THEN** su materia queda abierta y a la vista en «Mis materias»

#### Scenario: Tarjeta con varias clases
- **WHEN** un grupo tiene tres clases a la semana, cada una en un salón distinto
- **THEN** la sede y el docente compartidos aparecen una sola vez, cada clase tiene su línea con su salón, y ningún texto se corta ni se sale de la tarjeta, aunque los nombres sean largos

#### Scenario: Tarjeta en el celular
- **WHEN** una persona abre los grupos de una materia a 360 píxeles
- **THEN** la materia conserva su puesto y las tarjetas aparecen debajo de ella, una por renglón

#### Scenario: Vista previa
- **WHEN** pasa el cursor sobre un grupo que se puede elegir
- **THEN** el calendario lo dibuja con el color de la materia, como vista previa, con el nombre de la materia, el grupo, la sede y el salón completos y dentro de sus horas, sin tapar otras clases, y atenúa el grupo actual, y al retirar el cursor vuelve a quedar como estaba

#### Scenario: Cambiar con un clic
- **WHEN** elige otro grupo que se puede elegir, desde «Mis materias» o desde la búsqueda
- **THEN** la materia queda con el grupo nuevo y el mismo color, sin pasos intermedios

#### Scenario: Grupo que se cruza
- **WHEN** un grupo se cruza con otra materia o con un bloque personal
- **THEN** se indica con qué se cruza, el día y las horas, la vista previa lo distingue y elegirlo no cambia el horario

#### Scenario: Grupos junto al calendario
- **WHEN** una persona con seis materias entre las 7 y las 18 horas, con los salones como los trae el PDF oficial, abre la última de ellas en una pantalla de 1280 por 800 píxeles
- **THEN** ve sin desplazar la página el calendario completo y el primer grupo de esa materia, y el calendario no cambia de lugar

### Requirement: R028 - Export and print
La interfaz SHALL exportar el horario visible como imagen PNG o JPG y como PDF mediante el diálogo de impresión del navegador, en el modo claro u oscuro que se está usando. SHALL imprimirlo en papel carta horizontal, en claro o en oscuro según elija la persona, y SHALL proponer siempre el claro como recomendado por su menor gasto de tinta. Fuentes: HOR-04 y RF-2.3.

#### Scenario: Export image
- **WHEN** una persona elige exportar el horario como imagen PNG
- **THEN** el navegador descarga un PNG con el calendario semanal y sus clases y bloques

#### Scenario: Exportar JPG
- **WHEN** una persona elige exportar el horario como imagen JPG
- **THEN** el navegador descarga un JPG con el mismo contenido y los mismos colores que el PNG

#### Scenario: Exportar en modo oscuro
- **WHEN** se exporta un horario como PNG, JPG o PDF con la interfaz en modo oscuro
- **THEN** el archivo sale con el fondo y los colores del modo oscuro, el texto legible y, en el PDF, sin marco blanco

#### Scenario: Exportar en modo claro
- **WHEN** se exporta un horario como PNG, JPG o PDF con la interfaz en modo claro
- **THEN** el archivo sale con fondo blanco y texto legible

#### Scenario: Print
- **WHEN** una persona elige «Imprimir», con la interfaz en cualquiera de los dos modos, y confirma sin cambiar nada
- **THEN** la impresión usa papel carta horizontal, muestra solo el horario y sale en claro, y al terminar la interfaz sigue en el modo que tenía

#### Scenario: Imprimir en oscuro
- **WHEN** una persona elige «Imprimir» y cambia la opción a oscuro
- **THEN** ve que gasta mucha tinta antes de confirmar, la impresión sale con los colores del modo oscuro, y la próxima vez el claro vuelve a estar elegido

## ADDED Requirements

### Requirement: R044 - Conservar el horario de invitado
Al entrar a una cuenta, sea al ingresar o al confirmar el correo de una cuenta nueva, la interfaz SHALL guardar en ella el horario que la persona armó como invitada en el semestre activo, como un horario nuevo, y SHALL dejarlo abierto. SHALL NOT modificar los horarios que la cuenta ya tenía ni borrar la copia del navegador antes de que todo quede guardado. Fuentes: INI-02, INI-03, HOR-08 y HOR-19.

#### Scenario: Crear la cuenta
- **WHEN** un invitado con materias, colores, un bloque personal y notas crea su cuenta, confirma su correo y entra
- **THEN** el planificador muestra ese mismo horario, ya guardado en la cuenta, y sigue ahí al recargar la página

#### Scenario: Correo por confirmar
- **WHEN** un invitado pide su cuenta y todavía no confirma el correo
- **THEN** sigue viendo su horario en ese navegador y puede cambiarlo

#### Scenario: Cuenta anterior sin confirmar
- **WHEN** un invitado con materias ingresa a una cuenta que aún no ha confirmado su correo
- **THEN** se explica que falta confirmarlo para guardar, el horario sigue en el navegador, y se guarda en cuanto lo confirma

#### Scenario: Ingresar a una cuenta con horarios
- **WHEN** un invitado con materias ingresa a una cuenta que ya tiene un horario
- **THEN** se abre el que armó como invitado, como un horario nuevo, y el que ya existía no cambia

#### Scenario: Invitado sin nada armado
- **WHEN** un invitado con el horario vacío entra a su cuenta
- **THEN** no se crea ningún horario

#### Scenario: Cuenta con cinco horarios
- **WHEN** la cuenta ya tiene cinco horarios en el semestre
- **THEN** se explica que no se pudo guardar, el horario de invitado sigue en el navegador y los cinco no cambian

#### Scenario: Falla al guardar
- **WHEN** el servidor falla o rechaza una parte mientras se guarda el horario de invitado
- **THEN** se explica el motivo, no queda un horario incompleto en la cuenta, la copia del navegador se conserva y se puede reintentar

#### Scenario: Sesión vencida
- **WHEN** la sesión vence mientras una persona usa un horario guardado
- **THEN** llega a la vista de ingreso con el motivo, y al ingresar se abre ese mismo horario

### Requirement: R160 - Color con vista previa
La interfaz SHALL mostrar en el calendario el color de una materia o de un bloque personal antes de aplicarlo, y SHALL ofrecer un selector de color propio que se confirma o se cancela con un botón. Todo el recorrido SHALL poder hacerse con el teclado. Fuentes: HOR-03, HOR-10 y RNF-4.

#### Scenario: Ver un color de la paleta
- **WHEN** una persona pasa el cursor por un color de la paleta o lo enfoca con el teclado
- **THEN** todas las clases de esa materia lo muestran en el calendario, y al retirar el cursor o el foco vuelven a su color

#### Scenario: Aplicar un color de la paleta
- **WHEN** hace clic en un color de la paleta
- **THEN** el color queda aplicado y un aviso lo confirma

#### Scenario: Elegir otro color
- **WHEN** abre «Otro color» y ajusta el tono o la intensidad
- **THEN** el calendario cambia mientras elige, ve el color anterior junto al nuevo, y el cambio queda al confirmarlo

#### Scenario: Cancelar
- **WHEN** cancela, pulsa Escape o hace clic afuera sin confirmar
- **THEN** el calendario vuelve al color anterior y no se guarda nada

### Requirement: R161 - Esperas, errores y notas
La interfaz SHALL indicar cuándo está buscando o abriendo una vista, SHALL retirar un mensaje de error cuando la acción se vuelve a intentar y SHALL conservar las notas escritas sin exigir un botón para guardarlas. Los avisos SHALL NOT tapar la columna de materias ni las clases del calendario. Fuentes: HOR-02, HOR-10, RNF-1 y RNF-4.

#### Scenario: Búsqueda lenta
- **WHEN** una búsqueda tarda más de 300 milisegundos
- **THEN** se indica que está buscando, sin borrar los resultados anteriores hasta que lleguen los nuevos

#### Scenario: Vista que tarda en abrir
- **WHEN** una vista tarda más de 300 milisegundos en descargarse
- **THEN** se indica que está cargando

#### Scenario: Notas sin guardar
- **WHEN** una persona escribe una nota y cambia de vista o deja de escribir
- **THEN** la nota queda guardada, se indica que se guardó y sigue ahí al volver

#### Scenario: Nota que no se pudo guardar
- **WHEN** el servidor no guarda la nota
- **THEN** se explica el motivo y el texto escrito no se pierde

#### Scenario: Error resuelto
- **WHEN** un administrador vuelve a intentar una acción que había fallado y ahora funciona
- **THEN** el mensaje de error ya no aparece

#### Scenario: Aviso en el planificador
- **WHEN** aparece un aviso en el planificador con una pantalla de 1024 píxeles o más
- **THEN** no tapa la columna de materias ni las clases del calendario

### Requirement: R162 - Bloques personales en varios días
La interfaz SHALL crear y editar en un solo formulario un bloque personal que se repite en varios días de la semana, con un nombre, un color y horas propias para cada día, y SHALL permitir más de una hora en el mismo día. SHALL indicar en cada hora si se cruza y con qué, y SHALL agregar todas las horas o ninguna. SHALL tratar los bloques con el mismo nombre y color como una sola actividad en «Mis materias», al editarla, al cambiar su color y al eliminarla. Fuentes: HOR-03, HOR-17, R017, R020 y RNF-4.

#### Scenario: Varios días con horas distintas
- **WHEN** una persona crea «Gym» el lunes de 6 a 8, el martes de 20 a 22 y el miércoles de 14 a 16, y esas horas están libres
- **THEN** los tres bloques aparecen en el calendario con el mismo nombre y color, y «Mis materias» los muestra en una sola ficha con sus tres horarios

#### Scenario: Un solo día
- **WHEN** abre el formulario, escribe el nombre y confirma sin cambiar el día ni las horas propuestas
- **THEN** se crea un solo bloque en ese día

#### Scenario: Mismas horas todos los días
- **WHEN** marca varios días, o pide usar las mismas horas en todos
- **THEN** cada día nuevo toma las últimas horas puestas, o todos quedan con las mismas, y se pueden cambiar por separado

#### Scenario: Dos horas el mismo día
- **WHEN** agrega otra hora a un día que ya tiene una
- **THEN** ese día queda con las dos, y si se cruzan entre sí se indica antes de agregar

#### Scenario: Ver el bloque mientras se arma
- **WHEN** marca días o cambia horas en una pantalla de 1024 píxeles o más
- **THEN** el calendario sigue a la vista y muestra cada hora elegida, también en un día que estaba oculto, y si cancela vuelve a quedar como estaba

#### Scenario: Una hora se cruza
- **WHEN** una de las horas elegidas se cruza con una materia o con otro bloque y la persona confirma
- **THEN** no se agrega ninguna, se indica el día y con qué se cruza, y lo que escribió se conserva para corregirlo

#### Scenario: Falla al guardar varios días
- **WHEN** el servidor falla después de guardar una parte
- **THEN** se deshace lo guardado y se explica el motivo, y si no se pudo deshacer se indica qué días quedaron

#### Scenario: Editar la actividad
- **WHEN** abre un bloque de «Gym» y cambia el nombre, desmarca un día y agrega otro
- **THEN** al guardar, todos sus días tienen el nombre nuevo, el día desmarcado desaparece y el agregado aparece

#### Scenario: Eliminar la actividad
- **WHEN** elimina «Gym» desde el formulario de edición
- **THEN** desaparecen todos sus días, y las materias y los demás bloques no cambian

#### Scenario: Mover un solo día
- **WHEN** arrastra uno de los bloques de «Gym» o lo mueve con las flechas
- **THEN** cambia solo ese bloque, y los demás días conservan su lugar

#### Scenario: Bloques en el celular
- **WHEN** crea un bloque en varios días a 360 píxeles
- **THEN** puede marcar los siete días, ajustar cada hora y confirmar, sin desplazamiento horizontal

### Requirement: R163 - Buscar y filtrar desde un solo campo
La interfaz SHALL ofrecer la búsqueda y sus filtros en una sola pieza: un campo con un botón que borra el texto y otro que despliega debajo los filtros de sede y de plan de estudios. Al desplegarse SHALL correr las materias hacia abajo, sin taparlas. Cada filtro SHALL permitir elegir varias opciones a la vez, SHALL mostrar lo elegido y SHALL abrir una lista en la que se puede buscar, y el tamaño de los filtros SHALL NOT depender de cuántas opciones existan. SHALL traer las materias que cumplan cualquiera de las opciones de un mismo filtro y, a la vez, todos los filtros puestos. Con uno o varios planes elegidos, el filtro de sede SHALL ofrecer solo las sedes de esas carreras (R166) y SHALL decir de cuáles son. SHALL aplicar cada cambio al hacerlo, SHALL mostrar cuáles están puestos y SHALL permitir quitarlos uno por uno o todos. SHALL decir cuántas materias se encontraron en total y, si no se muestran todas, cuántas se ven. Con los filtros cerrados, la pieza SHALL desplazarse junto con la lista y SHALL reaparecer al subir, sin mostrarse ni ocultarse de golpe. Con los filtros abiertos, SHALL quedarse completa en la parte de arriba hasta que se cierren. Fuentes: HOR-02, RF-2.1 y RNF-4.

#### Scenario: Abrir los filtros
- **WHEN** una persona abre los filtros, al comienzo o en la mitad de los resultados
- **THEN** aparecen de a poco debajo del campo y las materias bajan al mismo tiempo, pegadas a su borde, sin que ninguna quede tapada

#### Scenario: Bajar con los filtros abiertos
- **WHEN** baja o sube por los resultados con los filtros abiertos
- **THEN** el campo y los filtros se quedan juntos y completos en la parte de arriba, y si había una lista de opciones desplegada, se recoge

#### Scenario: Cerrar los filtros sin subir
- **WHEN** los cierra desde la mitad de los resultados
- **THEN** las materias suben a ocupar su lugar, el campo sigue a la vista y la lista no vuelve al comienzo

#### Scenario: Bajar por la lista
- **WHEN** una persona baja por los resultados con los filtros cerrados, poco a poco o rápido
- **THEN** el campo sale de la vista a la misma velocidad que la lista, sin saltos

#### Scenario: Subir un poco
- **WHEN** sube un poco desde la mitad de los resultados
- **THEN** el campo vuelve a verse al mismo paso que la lista, sin tener que llegar arriba

#### Scenario: Escribir con el campo escondido
- **WHEN** enfoca el campo con el teclado, o escribe en él, mientras está fuera de la vista
- **THEN** el campo se ve de inmediato y la lista no cambia de lugar hasta que llegan los resultados nuevos

#### Scenario: Elegir una sede
- **WHEN** abre los filtros, toca «Sede», escribe parte del nombre sin tildes y marca una, con el cursor o con el teclado
- **THEN** los resultados cambian al momento, la lista de sedes sigue abierta, y los filtros muestran la sede elegida y cuántas materias quedan

#### Scenario: Varias sedes
- **WHEN** marca Macarena A y Vivero
- **THEN** ve las materias con algún grupo en cualquiera de las dos, cada materia una sola vez, y al desmarcar una quedan solo las de la otra

#### Scenario: Varios planes con una sede
- **WHEN** marca dos planes y una de sus sedes
- **THEN** ve las materias que están en alguno de esos planes y además tienen un grupo en esa sede

#### Scenario: Sedes de la carrera
- **WHEN** elige un plan de estudios y abre la lista de sedes
- **THEN** ve solo las sedes donde esa carrera tiene clases en el semestre, se dice de qué carrera son, y al buscar por nombre no aparecen otras

#### Scenario: Sedes de varias carreras
- **WHEN** marca un segundo plan
- **THEN** la lista suma las sedes de esa carrera, sin repetir ninguna, y al quitar los dos planes vuelven todas

#### Scenario: Carrera guardada en la cuenta
- **WHEN** una persona con su carrera guardada en la cuenta abre la búsqueda
- **THEN** su carrera ya está marcada, la lista de sedes es la de su carrera, y puede quitarlo

#### Scenario: Sede que no es de la carrera
- **WHEN** hay una sede marcada y elige un plan que no tiene clases ahí
- **THEN** la marca se quita, se avisa cuál fue y por qué, y los resultados son los del plan elegido

#### Scenario: Carrera sin sedes conocidas
- **WHEN** elige un plan del que no se conoce ninguna sede en el semestre
- **THEN** la lista muestra todas las sedes y dice que las de esa carrera aún no se conocen

#### Scenario: Volver a todas
- **WHEN** elige «Todas» en la lista de sedes con alguna marcada
- **THEN** se quitan las marcas de sede y los planes marcados se conservan

#### Scenario: Muchos filtros puestos
- **WHEN** quedan marcadas tres o más sedes
- **THEN** debajo del campo aparece una sola etiqueta con la cantidad, y al quitarla se quitan todas las sedes

#### Scenario: Muchas sedes
- **WHEN** la oferta tiene sesenta sedes y se abre su lista
- **THEN** los filtros miden lo mismo que con diez, y las demás se alcanzan bajando por la lista o escribiendo

#### Scenario: Una lista a la vez
- **WHEN** abre la lista de planes con la de sedes abierta
- **THEN** la de sedes se cierra y conserva lo elegido

#### Scenario: Encontrar un plan de estudios
- **WHEN** abre la lista de planes y escribe parte del nombre de una carrera, sin tildes, o su código
- **THEN** ve solo los planes que coinciden, agrupados por facultad y carrera, distingue la carrera completa de cada uno de sus planes, ve cuál es el vigente y puede marcar una o varias opciones con el cursor o con el teclado

#### Scenario: Plan incompleto
- **WHEN** la lista muestra un plan que la universidad todavía no tiene completo, como el 350 de Biología
- **THEN** dice que está incompleto y hasta qué semestre llega, y se puede elegir igual que los demás

#### Scenario: Quitar un filtro
- **WHEN** hace clic en uno de los filtros que aparecen debajo del campo, o en «Limpiar»
- **THEN** se quita ese filtro, o todos, los resultados se actualizan y el foco no se pierde

#### Scenario: Sin resultados por los filtros
- **WHEN** ninguna materia cumple la búsqueda y hay filtros puestos
- **THEN** se explica y se ofrece quitar los filtros ahí mismo

#### Scenario: Más resultados de los que se muestran
- **WHEN** la búsqueda encuentra 69 materias y la lista muestra 30
- **THEN** se dice que son 69 y que se muestran 30

#### Scenario: Filtros en cualquier pantalla
- **WHEN** se abren los filtros a 360, 800 y 1366 píxeles de ancho
- **THEN** caben completos, con sus botones a la vista, y se cierran con Escape, con su botón de cerrar o con el mismo que los abrió
```

### academic-catalog

```markdown
# Spec Delta

## MODIFIED Requirements

### Requirement: R011 - Public reference catalog
La aplicación SHALL listar, sin pedir una cuenta, los semestres con el único activo señalado, las sedes, y las carreras con su código, su nombre, su facultad y sus planes de estudio. El código de una carrera SHALL ser el que la universidad usa para abrir sus grupos, y su nombre, el que la universidad le da a ese código. De cada plan SHALL decir su número, si es vigente y, si está incompleto, hasta qué semestre llega. SHALL NOT haber dos carreras con el mismo código, ni dos planes con el mismo número en una carrera. Fuentes: HOR-02, ADMIN-04 y RF-4.2.

#### Scenario: List reference data without credentials
- **WHEN** alguien pide los semestres, las sedes y las carreras sin haber ingresado
- **THEN** la respuesta los trae, exactamente un semestre está activo, y cada plan dice su número y si es vigente

#### Scenario: Same plan code in two versions
- **WHEN** la carrera 020 tiene los planes 205, 325 y 335
- **THEN** salen los tres por separado, y la carrera sale una sola vez

#### Scenario: Código y nombre de una carrera
- **WHEN** se piden las carreras después de cargar la lista de planes
- **THEN** la 573 es Tecnología en Electrónica, la 678 es Ingeniería en Telemática, y la carrera de Química sale solo con el código 108

### Requirement: R014 - Subject identification and elective type
Cada materia que devuelve la búsqueda SHALL traer su código, su código SNIES, sus créditos y, si se pide un plan de estudios, su tipo en ese plan: INTRINSECA, EXTRINSECA, PROPEDEUTICA o NINGUNA. Un tipo que nunca se registró SHALL ser null y SHALL NOT informarse como NINGUNA. Fuentes: HOR-02, RF-2.4 y RF-4.2.

#### Scenario: Subject fields with a plan
- **WHEN** se busca con un plan de estudios
- **THEN** cada materia trae su código, su código SNIES, sus créditos y su tipo en ese plan

#### Scenario: Type not registered
- **WHEN** una materia se cargó de los horarios, que no dicen su tipo
- **THEN** su tipo es null

#### Scenario: Materia propedéutica
- **WHEN** se busca con el plan 239, y una materia es de su componente propedéutico
- **THEN** su tipo es PROPEDEUTICA

## ADDED Requirements

### Requirement: R165 - Varias sedes y varios planes en la búsqueda
La búsqueda de materias SHALL recibir una o varias sedes y uno o varios planes de estudio, y como plan SHALL aceptar también una carrera completa. Una carrera completa SHALL traer las materias que los horarios le asignan y las de todos sus planes, y un plan SHALL traer solo las suyas. Con una carrera completa que tenga un único plan vigente SHALL ordenar las materias por su semestre en ese plan, con las que no están en él al final, y sin un único plan vigente SHALL ordenarlas por nombre. Con varias sedes SHALL traer los grupos que tengan al menos una clase en cualquiera de ellas. Con varios planes SHALL traer las materias que estén en cualquiera de ellos. SHALL combinar estos filtros con todos los demás, y SHALL NOT repetir una materia ni contarla más de una vez en los totales. Con varios planes SHALL ordenar las materias por nombre, y su tipo de electiva y su semestre SHALL ser los que tengan en esos planes si coinciden en todos los que la incluyen, o null si no coinciden. El filtro por tipo SHALL traer las materias que tengan ese tipo en al menos uno de los planes pedidos. Con una sola sede y un solo plan, la respuesta SHALL ser la misma que antes de este cambio. Fuentes: HOR-02 y RF-2.1.

#### Scenario: Varias sedes
- **WHEN** se busca con las sedes Macarena A y Vivero
- **THEN** cada grupo devuelto tiene al menos una clase en alguna de las dos, y no falta ninguno que la tenga

#### Scenario: Materia que está en dos planes
- **WHEN** se busca con dos planes que comparten una materia
- **THEN** la materia sale una sola vez, con todos sus grupos, y los totales la cuentan una vez

#### Scenario: Carrera completa
- **WHEN** se busca por la carrera 020, que tiene los planes 205, 325 y 335
- **THEN** salen las materias ofrecidas de los tres y las que los horarios le asignan a la carrera, sin repetir ninguna

#### Scenario: Un plan por su número
- **WHEN** se busca por el plan 335 de la carrera 020
- **THEN** salen solo las materias ofrecidas de ese plan, y ninguna que sea solo del 205

#### Scenario: Tipo distinto en cada plan
- **WHEN** una materia es obligatoria en uno de los planes pedidos y electiva en el otro
- **THEN** su tipo es null, y la materia aparece al filtrar por cualquiera de los dos tipos

#### Scenario: Recorrer todas las páginas
- **WHEN** se busca con varias sedes y varios planes y se sigue el cursor hasta el final
- **THEN** cada materia que cumple sale exactamente una vez y la cantidad coincide con el total

#### Scenario: Clases en otra sede
- **WHEN** se busca con dos sedes y un grupo tiene clases en las dos y en una tercera
- **THEN** solo la clase de la tercera se marca como en otra sede

#### Scenario: Una sola opción
- **WHEN** se repite una búsqueda anterior con una sola sede y un solo plan
- **THEN** los resultados, su orden y los totales son los mismos de antes

### Requirement: R166 - Sedes de cada plan de estudios
El catálogo SHALL decir, sin pedir una cuenta, en qué sedes tiene clases cada plan de estudios en un semestre, por defecto el activo. SHALL obtenerlas de las clases de los grupos que abre el proyecto curricular del plan, sin contar los que abren otros proyectos, y SHALL reflejar siempre la oferta cargada, sin que nadie las registre a mano. Todos los planes de una carrera SHALL tener las mismas sedes. Una clase sin sede conocida SHALL NOT aportar ninguna. Fuentes: HOR-02, RF-2.1 y RF-2.6.

#### Scenario: Carrera con clases en dos sedes
- **WHEN** los grupos que abre una carrera tienen clases en Calle 40 y una sola en Macarena A
- **THEN** sus sedes son esas dos

#### Scenario: Materia compartida con otra carrera
- **WHEN** otra carrera abre en Bosa Porvenir un grupo de una materia que las dos comparten
- **THEN** Bosa Porvenir es sede de la carrera que abrió el grupo y no de la otra

#### Scenario: Horarios nuevos
- **WHEN** se carga de nuevo la oferta y una carrera pasa todas sus clases de una sede a otra
- **THEN** sus sedes cambian sin ningún paso adicional

#### Scenario: Otro semestre
- **WHEN** se activa un semestre en el que la carrera tiene clases en otras sedes
- **THEN** sus sedes son las del semestre activo

#### Scenario: Varios planes de una carrera
- **WHEN** la carrera 020 tiene los planes 205, 325 y 335
- **THEN** los tres tienen las mismas sedes

#### Scenario: Plan sin sedes conocidas
- **WHEN** una carrera no tiene grupos en el semestre, o todas sus clases están por asignar o son virtuales
- **THEN** su lista de sedes está vacía y no se inventa ninguna
```

### offer-administration

```markdown
# Spec Delta

## MODIFIED Requirements

### Requirement: R041 - Plan de estudios desde un CSV
El sistema SHALL permitir a un administrador cargar uno o varios planes de estudio, cada uno desde su CSV e identificado por el código de su carrera y su número: SNIES, créditos, semestre, tipo y prerrequisitos de cada materia. Un campo vacío SHALL conservar el dato que hubiera, y una materia sin tipo SHALL NOT registrarse como obligatoria. En cada plan SHALL quedar solo lo que trae su CSV, salvo lo que el administrador elija dejar, sin quitar materias de la carrera, grupos ni horarios guardados. Esta carga SHALL NOT cambiar cuál es el plan vigente. (ADMIN-04, RF-2.4, RF-4.2)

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
- **WHEN** la carrera 020 no tiene un plan 335 y se carga con ese número
- **THEN** la vista previa dice que se creará, y al confirmar queda creado con el nombre y la facultad de la carrera, sin marcarlo como vigente

#### Scenario: Sin permiso
- **WHEN** un estudiante o alguien sin sesión usa estas rutas
- **THEN** la respuesta es 403 o 401

#### Scenario: Otro plan de la misma carrera
- **WHEN** se carga el plan 205 de la carrera 020 con el 335 ya cargado
- **THEN** buscar por el 205 trae sus materias ofrecidas en el semestre, y el 335 no cambia

#### Scenario: Materia que el CSV no trae
- **WHEN** los horarios traen para la carrera 020 una materia que no está en el CSV del plan 335
- **THEN** sigue saliendo al buscar por la carrera y no sale al buscar por el plan 335

#### Scenario: Materia propedéutica
- **WHEN** el CSV de una tecnología trae una materia con el tipo `PROPEDEUTICA`
- **THEN** se muestra como «Propedéutica», con la aclaración de que es opcional para el título de tecnólogo y necesaria para seguir a la ingeniería, y no cuenta como obligatoria ni como electiva

#### Scenario: Materia sin tipo
- **WHEN** el CSV trae una materia con el tipo vacío y Nexo tampoco lo tenía
- **THEN** no se registra como obligatoria ni como electiva

#### Scenario: Materia que no se ofrece
- **WHEN** el CSV trae una materia sin grupos en el semestre
- **THEN** queda registrada en el plan, y si un semestre posterior la ofrece ya tiene sus créditos

#### Scenario: Planes cargados antes de este cambio
- **WHEN** una carrera tenía cargadas las versiones `NUEVO` y `ANTIGUO`, y una cuenta usaba la antigua
- **THEN** las materias de las dos, con sus prerrequisitos, quedan en la carrera completa, y la cuenta queda con esa carrera

### Requirement: R135 - Formato del archivo
El archivo SHALL ser UTF-8, con o sin BOM, separado por coma o punto y coma, con las columnas `codigo`, `nombre`, `snies`, `creditos` (1 a 30), `semestre` (1 a 12), `tipo` (`NINGUNA`, `INTRINSECA`, `EXTRINSECA` o `PROPEDEUTICA`) y `prerrequisitos`, separados por punto y coma. Los códigos SHALL conservar sus ceros a la izquierda. (ADMIN-04)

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
El sistema SHALL permitir revisar uno o varios archivos a la vez, cada uno de un plan, y SHALL mostrar por cada plan, sin guardar nada, las materias que entran, las que salen, los datos que cambian con su valor anterior y los errores con su número de línea. En cada caso de R131 y R132 que se pueda resolver de más de una forma SHALL sugerir lo que dice la regla, ya marcado, y SHALL permitir que el administrador elija otra opción. MUST NOT cargar un archivo con errores, y SHALL permitir cargar los demás. Al confirmar SHALL aplicar exactamente lo mostrado, todo o nada, y repetir la carga MUST NOT cambiar nada. (ADMIN-04)

#### Scenario: Errores por línea
- **WHEN** el archivo tiene créditos de 45 en la línea 3 y un código repetido en la 8
- **THEN** la vista previa señala las dos líneas y ese archivo no se puede cargar

#### Scenario: Algo cambió desde la vista previa
- **WHEN** otro administrador modifica un plan o sus materias entre la vista previa y la confirmación
- **THEN** la respuesta es 409 `PLAN_PREVIEW_CHANGED`, no se guarda nada y hay que volver a revisar

#### Scenario: Falla a la mitad
- **WHEN** ocurre un error mientras se aplican uno o varios planes
- **THEN** todos los planes, las materias y sus créditos quedan como estaban

#### Scenario: Repetir
- **WHEN** se carga otra vez el mismo archivo
- **THEN** la vista previa no anuncia cambios, y un caso que ya se había decidido vuelve a salir con su sugerencia

#### Scenario: Materias que salen del plan
- **WHEN** el plan 335 tiene una materia que el archivo nuevo ya no trae
- **THEN** la vista previa sugiere sacarla de ese plan y permite dejarla; si sale y los horarios la traen, sigue en la carrera

#### Scenario: Varios archivos
- **WHEN** el administrador elige `plan-020-205.csv`, `plan-020-325.csv` y `plan-020-335.csv` a la vez
- **THEN** ve una sola revisión con los tres planes, y con una confirmación quedan cargados los tres

#### Scenario: Un archivo con errores entre varios
- **WHEN** elige tres archivos y uno tiene errores
- **THEN** la revisión muestra cuál no se cargará y por qué, y puede confirmar los otros dos

#### Scenario: Materia compartida entre archivos
- **WHEN** un archivo exige una materia que solo trae otro de los archivos elegidos
- **THEN** el prerrequisito queda registrado, sin importar en qué orden se eligieron

#### Scenario: El nombre no dice el plan
- **WHEN** elige un archivo llamado `sistemas.csv`
- **THEN** la pantalla pide la carrera y el número de ese archivo antes de revisarlo

#### Scenario: Dos archivos del mismo plan
- **WHEN** elige dos archivos del plan 335 de la carrera 020
- **THEN** se señalan los dos y no se cargan hasta que quite uno

#### Scenario: Aceptar las sugerencias
- **WHEN** la revisión encuentra casos y el administrador confirma sin cambiar ninguno
- **THEN** cada caso se resuelve como dice su sugerencia

#### Scenario: Cambiar una sugerencia
- **WHEN** elige otra opción en uno de los casos
- **THEN** la revisión se actualiza con lo que implica, también en los demás archivos, antes de confirmar

### Requirement: R131 - Créditos que se contradicen
Los créditos SHALL ser de la materia y no del plan. Cuando el archivo traiga unos créditos distintos de los ya registrados, el sistema SHALL mostrar los dos valores con los planes que comparten la materia, SHALL sugerir conservar los registrados y SHALL permitir elegir los del archivo. MUST NOT sobrescribirlos en silencio. (ADMIN-04, R070)

#### Scenario: Sin decidir
- **WHEN** se confirma sin cambiar la sugerencia en una materia con créditos distintos
- **THEN** se aplica el resto del archivo y quedan los créditos de Nexo

#### Scenario: Conservar los de Nexo
- **WHEN** el administrador elige los de Nexo
- **THEN** se aplica el resto del archivo y los créditos no cambian

#### Scenario: Elegir los del archivo
- **WHEN** el administrador elige los del archivo y confirma
- **THEN** la materia queda con esos créditos en todos los planes que la incluyen

### Requirement: R132 - Avisos y ciclos
El sistema SHALL avisar, sin impedir la carga ni pedir una decisión, cuando el nombre esté escrito de otra forma en Nexo, cuando la materia no exista o no esté en la oferta del semestre activo, y cuando un prerrequisito no exista ni en Nexo ni en los archivos; ese prerrequisito no se guarda. SHALL sugerir una solución, y ofrecer la otra, cuando un código solo se diferencie de uno de Nexo o del archivo en los ceros a la izquierda, cuando el nombre no comparta ninguna palabra importante con el que Nexo tiene para ese código, cuando una materia se exija a sí misma y cuando los prerrequisitos formen un ciclo, contando los que ya tenía el plan. MUST NOT crear una materia que solo se diferencie de otra en los ceros a la izquierda. (ADMIN-04, RF-2.5)

#### Scenario: Ciclo
- **WHEN** el archivo dice que A requiere B y el plan ya decía que B requiere A
- **THEN** la vista previa muestra el recorrido completo, sugiere guardarlos como vienen y permite cargar las materias sin esos prerrequisitos

#### Scenario: Materia nueva
- **WHEN** el código no existe en Nexo, ni otro que solo se diferencie en los ceros a la izquierda
- **THEN** la vista previa avisa que se creará; si no trae nombre, es un error

#### Scenario: Ceros que quitó Excel
- **WHEN** el archivo trae `913`, como código o como prerrequisito, y Nexo solo tiene `0913`
- **THEN** la vista previa muestra los dos códigos, sugiere tomarlo como la materia `0913` y permite no cargar esa fila o ese prerrequisito

#### Scenario: Código exacto con otro parecido
- **WHEN** Nexo tiene `913` y `0913`, y el archivo trae `913`
- **THEN** se usa `913`, sin error

#### Scenario: Varios códigos parecidos
- **WHEN** el archivo trae `913` y Nexo tiene `0913` y `00913`, pero no `913`
- **THEN** se sugiere la única cuyo nombre comparte una palabra importante, y si no hay una sola se sugiere no cargar la fila; en los dos casos se puede elegir cuál es

#### Scenario: La misma materia dos veces
- **WHEN** el archivo trae `913` en una línea y `0913` en otra
- **THEN** se sugiere cargar la que tiene el código igual al de Nexo, o la primera si Nexo no tiene ninguna, y nunca quedan las dos

#### Scenario: Nombre escrito de otra forma
- **WHEN** el archivo dice «Física II: Electromagnetismo» y Nexo tiene «FISICA II» para ese código
- **THEN** es la misma materia, se carga y conserva el nombre de Nexo

#### Scenario: Código de otra materia
- **WHEN** el nombre de una fila y el que Nexo tiene para ese código no comparten ninguna palabra importante, sin contar tildes, mayúsculas ni lo que va entre paréntesis
- **THEN** se muestran los dos nombres, se sugiere no cargar esa fila y se permite cargarla si es la misma materia; las demás del plan sí se cargan

#### Scenario: Materia que se exige a sí misma
- **WHEN** una fila trae su propio código entre los prerrequisitos
- **THEN** se sugiere cargarla sin ese prerrequisito y se permite no cargarla

## ADDED Requirements

### Requirement: R167 - Armar los CSV desde el reporte oficial
La aplicación SHALL tener un módulo que arme un CSV por cada plan de estudios, con el formato de R135, y uno con los electivos extrínsecos, a partir de las páginas ya guardadas del reporte de planes de estudio del Sistema de Gestión Académica de la universidad. SHALL NOT entrar a ese sistema, pedir credenciales ni modificar la base de datos. SHALL resolver cada caso con reglas, sin que una persona corrija, complete ni confirme datos: lo que una regla no resuelva SHALL quedar por fuera con su motivo, y SHALL NOT detener lo demás. SHALL terminar con una lista de carreras y una lista de planes que diga el número, el nombre, el estado y la fecha de consulta de cada uno, y cuáles son vigentes. SHALL dar por vigente el plan completo de número más alto de cada carrera, o el de cada énfasis si la carrera se divide en ellos. SHALL tratar como incompleto un plan cuyas materias sumen menos del 90 % de los créditos que el reporte declara para él, y SHALL NOT darlo por vigente. Un dato que no aparezca SHALL quedar vacío, y un tipo deducido SHALL quedar anotado. SHALL NOT conservar datos de la persona que obtuvo las páginas. Los scripts con los que se guardan SHALL estar en el repositorio, SHALL NOT pedir, leer ni guardar una clave y SHALL NOT enviar datos a otro sitio. Con las mismas páginas SHALL dar siempre el mismo resultado. Fuentes: ADMIN-04 y RF-4.2.

#### Scenario: Reporte de la universidad
- **WHEN** se le entrega la página guardada del plan 345, que dice 18 créditos en el primer semestre
- **THEN** arma su CSV con todas las materias, y las del primer semestre suman 18 créditos

#### Scenario: Créditos que no cuadran
- **WHEN** las materias leídas de un semestre no suman el total que dice el reporte
- **THEN** ese plan no se da por listo, la lista dice el semestre y los dos valores, y los demás planes se arman

#### Scenario: Requisitos
- **WHEN** se le entrega también la página de requisitos de ese plan
- **THEN** el CSV trae los códigos de los prerrequisitos de cada materia

#### Scenario: Datos personales
- **WHEN** la página guardada trae datos o enlaces de la sesión de quien la abrió
- **THEN** ninguno de los archivos que produce los contiene

#### Scenario: Varios planes de una carrera
- **WHEN** se le entregan los planes 205, 325 y 335 de la carrera 020, los tres completos
- **THEN** arma un archivo para cada uno, con el número del plan en su nombre, y el vigente es el 335

#### Scenario: Carrera con énfasis
- **WHEN** se le entregan los planes 317 y 318 de Artes Escénicas, uno por énfasis, y los anteriores 311 y 312 de los mismos énfasis
- **THEN** los vigentes son el 317 y el 318

#### Scenario: Plan incompleto
- **WHEN** el reporte trae 16 créditos del plan 350 y declara que tiene 136
- **THEN** arma su CSV con esas materias, y en la lista de planes queda incompleto, hasta el semestre 1 y sin marcar como vigente

#### Scenario: Plan que se completa
- **WHEN** se repite el proceso y las páginas nuevas ya traen completo el plan 367, que estaba incompleto
- **THEN** pasa a ser el vigente de su carrera, y el 327 deja de serlo, sin ningún paso adicional

#### Scenario: Oficina que no es una carrera
- **WHEN** el reporte trae el plan 292 del ILUD, que no declara un total de créditos
- **THEN** arma su CSV con todas sus materias, y no lo trata como incompleto

#### Scenario: Plan vacío
- **WHEN** el reporte trae un plan sin ninguna materia
- **THEN** no arma un CSV, y la lista de planes dice que no trae materias

#### Scenario: Carrera con otro código
- **WHEN** el reporte trae Ingeniería en Telemática con el código 378, que no está en Nexo, y Nexo tiene una sola carrera con ese nombre en esa facultad, la 678, que no está en el reporte
- **THEN** sus planes quedan en la carrera 678, y la lista de carreras conserva el código del reporte

#### Scenario: Carrera nueva
- **WHEN** el reporte trae la carrera 097, y en Nexo no hay ninguna con ese nombre y esa facultad que falte en el reporte
- **THEN** la lista de carreras la agrega con el nombre del reporte y su facultad

#### Scenario: Carrera repetida
- **WHEN** Nexo tiene Química con el código 168, que no está en el reporte, y también con el 108, que sí está
- **THEN** la lista de carreras dice que el 168 repite al 108

#### Scenario: Electiva sin aclarar
- **WHEN** el reporte clasifica como «Electivo», sin más, una materia del plan 335
- **THEN** su tipo en el CSV es `INTRINSECA`, y queda anotado que se dedujo

#### Scenario: Electiva que también está en la lista común
- **WHEN** esa materia aparece además en la lista de electivos extrínsecos
- **THEN** en ese plan queda como `INTRINSECA`, y en la lista común sigue estando

#### Scenario: Propedéutico de una tecnología
- **WHEN** el reporte trae «Bases de Datos Avanzadas» en el componente propedéutico del plan 239, que es de una tecnología
- **THEN** su tipo en el CSV es `PROPEDEUTICA`

#### Scenario: Propedéutico de una ingeniería
- **WHEN** esa materia está en el componente propedéutico del plan 231, que es de una ingeniería
- **THEN** su tipo en el CSV es `NINGUNA`

#### Scenario: Guardar las páginas
- **WHEN** una persona con su sesión del SGA abierta usa los dos scripts y elige una carpeta
- **THEN** las páginas de los planes, sus requisitos y los electivos extrínsecos quedan en esa carpeta de su equipo, y no se envían a ningún otro sitio

#### Scenario: Dato que no aparece
- **WHEN** el reporte no dice el semestre o los prerrequisitos de una materia
- **THEN** ese campo queda vacío

#### Scenario: Repetirlo
- **WHEN** se usa otra vez con las mismas páginas
- **THEN** los archivos quedan idénticos

### Requirement: R168 - Cargar todos los planes con un comando
La aplicación SHALL ofrecer un comando que cargue todos los CSV de R167, o solo los que se le indiquen, con las reglas de R041, R130 a R132 y R135, y SHALL aplicar todas las sugerencias sin preguntar. SHALL registrar cuáles planes son vigentes y cuáles están incompletos según la lista de planes. SHALL dejar las carreras con el código, el nombre y la facultad de la lista de carreras: SHALL agregar las que falten y SHALL quitar las repetidas, salvo que un grupo o una cuenta las use. SHALL cargar los electivos extrínsecos. SHALL revisar cada archivo completo antes de guardarlo: si uno tiene errores, SHALL NOT cambiar nada de ese plan y SHALL cargar los demás. SHALL terminar con un resumen, SHALL NOT exigir que una persona corrija ni confirme datos, y repetirlo SHALL dejar el mismo resultado. (ADMIN-04, RF-4.2)

#### Scenario: Cargar un plan
- **WHEN** un operador carga `plan-020-335.csv` sobre una base con la oferta del semestre
- **THEN** las materias del plan 335 de la carrera 020 quedan con sus créditos, semestre y tipo, y el resumen dice cuántas se cargaron

#### Scenario: Plan vigente
- **WHEN** la lista de planes marca el 335 como vigente de la carrera 020
- **THEN** el catálogo lo señala como vigente y no señala el 205 ni el 325

#### Scenario: Plan incompleto
- **WHEN** se carga el plan 350, que la lista de planes marca como incompleto hasta el semestre 1
- **THEN** quedan sus materias, el catálogo dice hasta qué semestre llega, y no queda como vigente

#### Scenario: Nombre de una carrera
- **WHEN** la lista de carreras dice que la 573 es Tecnología en Electrónica, y en el catálogo tiene otro nombre
- **THEN** queda con el nombre de la lista, y sus grupos no cambian

#### Scenario: Carrera que falta
- **WHEN** la lista de carreras trae la 097, que no está en el catálogo
- **THEN** se agrega con su nombre y su facultad

#### Scenario: Carrera repetida
- **WHEN** la lista de carreras dice que el código 168 repite al 108
- **THEN** se quita del catálogo si ningún grupo ni cuenta lo usa, y si alguno lo usa se conserva y aparece en el resumen

#### Scenario: Electivos extrínsecos
- **WHEN** se carga el archivo de electivos extrínsecos
- **THEN** esas materias quedan con sus créditos y se muestran como electivas extrínsecas, salvo en los planes cuyo CSV diga otra cosa

#### Scenario: Créditos distintos en dos planes
- **WHEN** dos planes traen el mismo código con créditos distintos
- **THEN** se conservan los créditos ya registrados, y el resumen dice qué planes no coinciden

#### Scenario: Archivo con errores
- **WHEN** un archivo trae una materia con 31 créditos, un código repetido y un tipo desconocido
- **THEN** no cambia nada de ese plan, y se informan los tres errores con su línea

#### Scenario: Varios archivos
- **WHEN** se cargan tres archivos y uno tiene errores
- **THEN** los otros dos quedan cargados, y el resumen dice cuál no y por qué

#### Scenario: Prerrequisito que se carga después
- **WHEN** un plan exige una materia que solo está en otro archivo que se carga más tarde
- **THEN** al terminar, el prerrequisito queda registrado

#### Scenario: Qué dice el resumen
- **WHEN** hay filas que no se cargaron, materias sin tipo, materias que no se ofrecen en el semestre o materias de la carrera que no están en ningún plan
- **THEN** el resumen las lista, sin pedir ninguna respuesta

#### Scenario: Repetir la carga
- **WHEN** se carga dos veces lo mismo
- **THEN** la segunda no duplica ni cambia nada

#### Scenario: Horarios que llegan después
- **WHEN** un plan creó la materia `913` y luego los horarios la traen como `0913`
- **THEN** es la misma materia, queda con el código de los horarios y conserva sus créditos y sus planes

### Requirement: R169 - Sede, salón y docente de cada clase
La carga de horarios SHALL tomar la sede, el edificio, el salón y el docente de cada clase de su propia columna del PDF, completos aunque ocupen varios renglones. El salón SHALL decir el edificio solo cuando es distinto de la sede, y SHALL conservar el nombre de una sede que Nexo no conoce. Volver a cargar un semestre SHALL corregir lo ya guardado sin cambiar los grupos. Fuentes: ADMIN-05, HOR-02 y RF-4.3.

#### Scenario: Sede y edificio iguales
- **WHEN** el PDF trae una clase en la sede EDIFICIO CRISANTO LUQUE, edificio EDIFICIO CRISANTO LUQUE y salón AULA 809
- **THEN** la clase queda en la sede Edificio Crisanto Luque, con el salón «AULA 809»

#### Scenario: Edificio distinto de la sede
- **WHEN** el PDF trae una clase en la sede CALLE 40, edificio SABIO CALDAS y salón AULA 206
- **THEN** la clase queda en la Sede Ingeniería (Calle 40), con el salón «SABIO CALDAS AULA 206»

#### Scenario: Celda de varios renglones
- **WHEN** el salón de una clase es LABORATORIO DE INSTRUMENTACION ELECTRONICA y en el PDF ocupa dos renglones
- **THEN** el salón queda completo, y el docente lleva solo su nombre

#### Scenario: Sede que Nexo no conoce
- **WHEN** el PDF trae una clase en la sede CALLE 42, edificio CALLE 42 y salón AULA 101
- **THEN** la clase queda sin sede conocida, con el salón «CALLE 42 AULA 101»

#### Scenario: Clase por asignar
- **WHEN** la sede, el edificio y el salón dicen POR ASIGNAR
- **THEN** la clase queda sin sede y su salón dice «POR ASIGNAR» una sola vez

#### Scenario: Corregir una oferta ya cargada
- **WHEN** se vuelve a cargar el PDF de un semestre cuyos salones se guardaron con palabras repetidas, y hay horarios guardados con grupos que el PDF trae sin código
- **THEN** los salones y los docentes quedan corregidos, no aparecen grupos repetidos y cada horario conserva sus grupos

#### Scenario: PDF sin esas columnas
- **WHEN** el PDF no trae los títulos de las columnas de sede, edificio, salón y docente
- **THEN** la carga termina con un mensaje de error y la oferta no cambia
```

### design-system

```markdown
# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: R058 - Movimiento
La interfaz SHALL mostrar de forma gradual, entre 150 y 300 milisegundos, los cambios de tamaño y de posición que causa una acción de la persona: agregar o quitar una materia o un bloque, cambiar de grupo, abrir o cerrar los grupos, y abrir o cerrar diálogos, hojas y popovers. El movimiento SHALL NOT impedir la acción siguiente ni agregar esperas, y SHALL desactivarse cuando el sistema pide reducirlo. Fuentes: HOR-03, RNF-1 y RNF-4.

#### Scenario: Agregar una materia
- **WHEN** una persona agrega una materia
- **THEN** sus clases aparecen gradualmente en el calendario y la lista crece sin saltos

#### Scenario: Abrir y cerrar los grupos
- **WHEN** abre o cierra los grupos de cualquier materia, esté arriba o abajo en la lista
- **THEN** la materia y las demás fichas llegan juntas a su lugar, pasando por posiciones intermedias, y desde 1024 píxeles el calendario no se mueve

#### Scenario: Cambiar de grupo
- **WHEN** elige otro grupo
- **THEN** las clases pasan gradualmente a su nuevo lugar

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
```

## Historial del documento

**Revisión 1** (22-dic-2026): versión inicial, solo con los días del calendario (R042).

**Revisión 2** (22-dic-2026): se agregan las correcciones que pidió el usuario y los hallazgos de la revisión de la interfaz: R036, R044, R056, R058, R160 y R161.

**Revisión 3** (23-dic-2026): el usuario eligió las tarjetas y pidió refinarlas, que la materia abierta siga pasando al primer puesto y que el calendario no quede fijo. Se agrega exportar en el modo actual (R028).

**Revisión 4** (23-dic-2026): el usuario pidió poder imprimir en oscuro, con el claro por defecto y recomendado (R028), y crear un bloque personal para varios días con horas distintas (R162).

**Revisión 5** (24-dic-2026): el usuario eligió el mockup del menú a la izquierda y pidió centrar las opciones de la cabecera, arreglar el buscador que se escondía de golpe, rehacer la búsqueda y los filtros, abrir las materias del horario con un clic como en la búsqueda, y crear un archivo de coherencia visual. Cambian R036, R056 y R058, y entran R081, R163 y R164. R086, R087 y R088 pasan a ser R160, R161 y R162. Se retiran las decisiones que ponían las materias debajo del calendario. Se propone la letra Archivo.

**Revisión 6** (24-dic-2026): el usuario pidió otra forma de elegir la sede, porque son demasiadas para mostrarlas como etiquetas. Ahora la sede y el plan se eligen igual: un renglón con lo elegido que abre su lista con buscador (R163).

**Revisión 7** (24-dic-2026): el usuario pidió que los filtros no limiten a una sola opción. Se pueden marcar varias sedes y varios planes (R163). La API recibe uno de cada uno, y queda por decidir quién hace ese cambio.

**Revisión 8** (24-dic-2026): el usuario pidió que las materias bajen al abrir los filtros y que el buscador y los filtros se muevan como una sola pieza, con un botón para cerrarlos sin subir (R163). La opción de marcar varias sedes y planes se conserva, y se habilita en la aplicación cuando la búsqueda del servidor los reciba.

**Revisión 9** (24-dic-2026): se acordó con el compañero que hizo la búsqueda que el servidor reciba varias sedes y varios planes, y ese cambio entra en esta feature (R165). El usuario pidió que, al elegir una carrera, solo salgan sus sedes, tomadas de los horarios del semestre (R166). El plan pasa a ir antes que la sede. Se retira lo escrito en la revisión 8 para cuando el servidor recibiera una sola opción.

**Revisión 10** (24-dic-2026): se revisó el documento completo contra todos los pedidos del usuario. Faltaban dos de los tres pedidos con los que empezó la feature: el CSV por plan de estudios y el programa que arma y carga los de todas las carreras. No estaban en ninguna revisión anterior. Entran como R041 y R167. Además, se usa el total exacto que ya envía la búsqueda, se aclara que la carrera guardada en la cuenta llega marcada, y se explican mejor las decisiones 67 y 72.

**Revisión 11** (24-dic-2026): lo que arma los CSV es un módulo de Nexo, no un programa aparte, y se usa prácticamente una vez. Después de buscar a fondo, la primera fuente pasa a ser el reporte de planes de estudio del SGA, que tiene un solo formato, y no las páginas de cada carrera. Cambian las decisiones 76, 78, 80, 81 y 88, y se agregan de la 89 a la 91. Se corrige lo que decía la revisión 10: el sitio de Medio Ambiente sí funciona, y que un PDF tenga texto no significa que se pueda leer bien.

**Revisión 12** (24-dic-2026): cada plan se identifica por su número, como en la universidad, y ya no como «nuevo» o «antiguo», porque 38 carreras tienen más de un plan. El usuario aprobó ese cambio. Ya están guardadas las páginas del SGA, así que las cuentas de la revisión 11 se reemplazan por las reales. Cambian las decisiones 71, 73, 74, 77, 81, 83, 84, 86, 88 y 89, y se agregan de la 92 a la 98.

**Revisión 13** (24-dic-2026): el usuario decidió que todos los CSV y los dos scripts se suban al repositorio, y se quitó la decisión 99. Se investigaron los tipos de materia en el acuerdo de la universidad y en las páginas del SGA: las que dicen solo «Electivo» son intrínsecas, y las del componente propedéutico son obligatorias en las ingenierías y opcionales en las tecnologías. Cambian las decisiones 74, 75, 76, 88, 89, 92 y 96. Se corrige la revisión 12: Nexo ya no guarda como obligatoria una materia sin tipo, porque lo cambió la feature 8, y los prerrequisitos del SGA no se compararon con otra fuente.

**Revisión 14** (24-dic-2026): el usuario pidió investigar los planes con menos de 90 créditos y los códigos de carrera. Los planes cortos no son nivelación: son los planes nuevos de tres carreras, y el SGA solo tiene su comienzo. En vez de dejarlos por fuera, se cargan con lo que hay y se dice hasta dónde llegan. Un plan se considera incompleto por los créditos que él mismo declara, no por un número fijo. Se compararon los 66 códigos de carrera con los del SGA, y se propone qué hacer con cada diferencia. Cambian las decisiones 93, 96 y 97, y los requisitos R041, R163 y R167. Además se corrige un olvido de las revisiones 12 y 13: R011 y R014, ya aprobados, decían que un plan es ANTIGUO o NUEVO y que hay tres tipos de materia, y ahora cambian aquí.

**Revisión 15** (24-dic-2026): el usuario pidió investigar el plan vigente de cada carrera y que en los CSV nada se modifique a mano. Se revisaron las 47 carreras que la universidad ofrece hoy, y el vigente pasa a salir de una regla. Se retiran la revisión de una persona, la lista de dudas, las correcciones y confirmaciones a mano, los PDF y los documentos transcritos, y completar el plan 367 con el documento de Física. Cambian las decisiones 75, 76, 78 a 81, 83, 88 a 90, 92, 93, 96 y 97, y los requisitos R041 y R167. También se corrigen los títulos de tres escenarios de R011 y R036, que deben ser iguales a los de las specs vigentes para poder archivar.

**Revisión 16** (25-dic-2026): `develop` recibió las features 9, 10, 13 y 14, y la 14 ya trae una carga de planes desde un CSV, con dos planes por carrera y casos que decide una persona. El usuario aprobó que esta feature se monte sobre ella: conserva su pantalla, su lector y su tabla de prerrequisitos, y agrega los planes por número, el tipo propedéutica y el comando que los carga todos por regla. Se agregan las decisiones 100 a 105 (la 99 se había quitado en la revisión 13) y cambian la 85, la 86, la 87 y la 98. R041 pasa de nuevo a modificado, cambian R130, R131, R132 y R135, y lo que hace el comando queda en R168. Además, el horario de invitado se guarda al confirmar el correo, porque desde la feature 9 una cuenta nueva no entra antes (decisiones 44 y 46, y R044). Nada más cambia.

**Revisión 17** (25-dic-2026): el usuario pidió conservar la revisión de una persona que trae la feature 14 y que ahí se sugiera aplicar nuestras reglas cuando se encuentre algo, y que se puedan cargar uno o muchos planes a la vez. Cambian las decisiones 78, 87, 101, 102 y 103, se agregan la 106 y la 107, y cambian R041, R130, R131, R132 y R168. El comando sigue igual: aplica las sugerencias sin preguntar. También se anotan tres casos que se comprobaron con el código de la feature 14. Nada más cambia.

**Revisión 18** (25-dic-2026): se anota la comparación de los CSV con un PDF real de horarios, el de Ingeniería del 2025-1. No cambia ninguna decisión ni ningún requisito.
