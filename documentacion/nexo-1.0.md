# Nexo 1.0 — Requerimientos, arquitectura y hoja de ruta

Dec 16, 2026 · @Tomas

## Resumen

Nexo 1.0 es un planeador de horarios para estudiantes de la Universidad Distrital: buscar la oferta, armar y comparar horarios sin cruces, guardarlos con una cuenta y reportar errores de la oferta. Deja de ser una rama demo y se vuelve la continuación del proyecto: misma arquitectura NestJS + PostgreSQL del README, flujo SDD (sdd\_kit + OpenSpec) y requerimientos RF/RNF del documento de estado.

**Decisiones que fija este documento:**

- **Alcance de la fase 1:** planeador, cuentas, horarios guardados y feedback. El módulo de Progreso queda postergado: su API se conserva, pero la pestaña se oculta.
- **Identidad visual:** se conserva la paleta de Atlas (morado `#8751ff`, verde lima `#cdff8e`, neutros `#1a1a1a`). Todo lo demás es propio de Nexo: se quitan la firma «By: Proyección Social», la letra manuscrita Caveat, la navegación en píldora flotante y el estilo de tarjetas de Atlas.
- **Feedback:** solo usuarios con sesión iniciada pueden reportar. Cada reporte puede apuntar a un grupo o a una sesión concreta, y un administrador lo revisa en una bandeja.
- **Interfaz:** se rediseña alrededor de tres acciones que hoy cuestan trabajo: quitar un bloque desde el calendario, cambiar de grupo sin quitar la materia y ver los choques antes de agregar.
- **Filtros:** se corrigen en el backend (paginación, conteos) y en la interfaz (filtros por día, franja, docente, tipo y «sin choque»).
- **Motion:** A2UI no sirve para esto; se usa la View Transitions API nativa y la librería Motion en modo JavaScript (ver Referentes).

**Actualización del 16-dic-2026 (noche):** el *Modelo Funcional de Nexo UD* (casos de uso INI, HOR, ESTUD y ADMIN) pasa a ser la fuente funcional oficial, y este documento la complementa con la parte visual, la arquitectura y el plan de trabajo. El despliegue se alinea con Atlas: backend NestJS en Vercel, PostgreSQL en Neon y correos por SQS → Lambda → SES, todo bajo `proysocial.org`.

## Relación con el Modelo Funcional

El *Modelo Funcional de Nexo UD* (16-dic-2026) es un buen documento base y se adopta como fuente funcional. Tiene jerarquía de actores, requerimientos por módulo, 32 casos de uso con pre y poscondiciones, una matriz de trazabilidad hecha en Enterprise Architect y un alcance 1.0 coherente con este plan. Le faltan tres cosas: la sección 5 (navegación y bocetos), algunos casos de uso que el planeador nuevo necesita y una ronda de correcciones.

### Correcciones al Modelo Funcional

| Ubicación | Problema | Propuesta |
| --- | --- | --- |
| RF-1.1 | Quedó una nota informal entre corchetes (“esta en colorcitos… meh”). | Borrar la nota y nombrar los roles: Estudiante, Administrador y Radicador (con especialidad). |
| RF-1.3 e INI-02 | Solo piden correo y contraseña, pero el registro actual también exige apodo y código estudiantil de 11 dígitos (README). | Decidido (23-dic-2026): se conservan. RF-1.3 e INI-02 deben incluir apodo y código estudiantil. |
| INI-02 e INI-06 | Uno habla de “mensaje para confirmar” y el otro de “enlace”. | Unificar en enlace con token de un solo uso, como ya lo hace Atlas (`email-verification-token`, `password-reset-token`). |
| INI-02 e INI-06 | Piden informar al usuario que el correo ya está registrado (INI-02) o que no lo está (INI-06), lo que permite averiguar quién tiene cuenta. | No informar si un correo existe: responder siempre igual y avisar al dueño por correo (decisión del 23-dic-2026). |
| RF-2.12 | La descripción dice “portal de inicio” (copiada de RF-1.6). | Cambiar por “planificador de horarios”. |
| HOR-03 y HOR-09 | Incluyen siempre HOR-05 (rutas), que queda fuera de la 1.0; además RF-2.8 tiene prioridad Alta aunque RF-46 y RF-47 se descartaron en la revisión entidad-relación. | Cambiar «include» por «extend» y bajar RF-2.8 a Baja (versión 1.3). |
| RF-2.5 | “Validación de prerrequisitos” puede leerse como bloqueo, pero RF-27 dice que es manual. | Renombrar a “Información de prerrequisitos”: se muestran si el plan cargado los trae y nunca bloquean. |
| RF-2.2 y RF-2.11 | No quedan explícitas las reglas ya implementadas: tope de 21 créditos, una asignatura por horario, 5 horarios por semestre activo e histórico de solo lectura. | Escribirlas como reglas del RF o como poscondiciones de HOR-03, HOR-08 y HOR-10. |
| HOR-15 y RF-2.12 | El actor es Usuario, pero en la 1.0 solo reporta quien tiene sesión. | Actor: Estudiante. |
| ADMIN-05 | Exige el plan cargado (ADMIN-04), pero la oferta hoy se importa de los PDF sin plan. | Dejar el plan como opcional: sin plan, las asignaturas entran con créditos sin registrar. |
| ESTUD-04 | Borra horarios y progreso. | Agregar reportes y sesiones (borrado en cascada, Ley 1581). |
| RNF-9 | No menciona el aviso de plataforma no oficial (RF-59). | Agregarlo junto al descargo de responsabilidad. |
| RNF-3 | 1 MB por página y 5 s en 3G. | Mantenerlo y sumar la meta de este documento: 200 KB en la carga inicial. |
| Sección 6 | La última frase queda cortada (“…y HOR-15”). | Completarla. |
| Varias | “inferiores u promedio”, “avisos u noticias”, “mostrara”. | Corregir. |
| RF-2.7 y HOR-03 | Piden mostrar siempre los siete días. | Mostrar desde el primer hasta el último día con clases; ocultar solo los días vacíos de los extremos (decisión del 22-dic-2026). |

### Casos de uso que faltan para la 1.0

El planeador nuevo necesita seis casos de uso que el modelo no tiene. Se proponen con el prefijo de su módulo para que tu compañero los agregue en Enterprise Architect.

| ID propuesto | Caso de uso | Actor | Relación | Requerimiento aquí |
| --- | --- | --- | --- | --- |
| HOR-16 | Cambiar grupo de una asignatura | Usuario | «extend» de HOR-03 | R035, R036 |
| HOR-17 | Gestionar bloques personales (crear, mover, borrar) | Usuario | «extend» de HOR-03 | R020 (ya implementado) |
| HOR-18 | Duplicar y comparar horarios | Estudiante | «extend» de HOR-09 | R039 |
| HOR-19 | Importar horario de invitado al registrarse | Estudiante | «extend» de INI-02 e INI-03 | R044 |
| ESTUD-06 | Consultar mis reportes | Estudiante | «extend» de ESTUD-01 | R052 |
| ADMIN-07 | Gestionar reportes (revisar, cambiar estado, anotar) | Administrador | «extend» de ADMIN-01 | R053 |

### Trazabilidad de la versión 1.0

| Caso de uso (1.0) | Requerimientos de este documento | Feature |
| --- | --- | --- |
| INI-01 Inicializar GUI | R056, R059; RNF-4 (menos de 3 clics al planificador) | 11, 12 |
| INI-02, INI-03, INI-06 | R045–R047 | 9 |
| HOR-01, HOR-07 | R042, R043 | 12 |
| HOR-02 Buscar y seleccionar | R029–R034 | 8 (API), 12 (interfaz) |
| HOR-03, HOR-16, HOR-17 | R035–R038, R040, R072 | 12 |
| HOR-04 Exportar (agregar JPG) | R028 | 12 |
| HOR-08 a HOR-11, HOR-18, HOR-19 | R016, R039, R044 | 12 |
| HOR-15, ESTUD-06, ADMIN-07 | R049–R054 | 10 (API), 13 (interfaz; R122–R124), 12 (abrirlo desde un grupo y mostrar R054) |
| ESTUD-01, ESTUD-02, ESTUD-04 | R048 | 9 (API), 13 (pantalla Mi cuenta); R120 y R121 |
| ADMIN-01, ADMIN-04, ADMIN-05 | R041, R065–R073, R130–R135 | 6 (carga local), 14 (CSV de planes y estado de la carga en PostgreSQL), 17 (extractor en Vercel) |

## Diagnóstico de la versión actual

La base técnica es sólida (reglas en el servidor, pruebas con PGlite, migraciones SQL). Lo que falla es la experiencia de planear y los filtros. Hallazgos de la revisión del 16-dic-2026 sobre `localhost:3000/app/` con la oferta real 2026-1 cargada:

| Área | Problema observado | Efecto en el estudiante |
| --- | --- | --- |
| Filtros | La interfaz pide `limit: 30` y la API acepta como máximo 50, sin `offset` ni cursor. Sin texto, cualquier filtro (sede, plan o ambos) devuelve exactamente las primeras 30 materias en orden alfabético. | Una materia que empieza por S o T nunca aparece al filtrar por plan: hay que adivinar su nombre y escribirlo. |
| Filtros | No hay conteo de resultados, chips de filtros activos ni botón de limpiar. | El estudiante no sabe si la lista está completa ni qué la está recortando. |
| Filtros | No se puede filtrar por día, franja horaria, docente, tipo de materia ni «solo grupos que no chocan». | Cálculo Diferencial (cód. 1) tiene 70 grupos: hay que revisarlos uno a uno. |
| Filtros | El filtro de sede deja pasar un grupo si al menos una sesión está en esa sede, pero no marca las sesiones que están en otra. | Un grupo «en Calle 40» puede tener clase en Bosa sin que se note. |
| Resultados | Cuatro materias se llaman «CALCULO DIFERENCIAL» (códigos 1, 24306, 25207, 25941) y la tarjeta solo muestra el código. | No se sabe cuál es la del propio proyecto curricular. |
| Datos | Todas las materias muestran «créditos sin registrar»; los PDF no traen créditos. | El contador «0 de 21» no sirve y la regla de 21 créditos no se aplica. |
| Datos | Hay códigos de grupo generados como `016-S5f5c79` y salones de texto muy largo. | Ruido visual y desconfianza en el dato. |
| Calendario | Quitar una materia exige abrir el bloque (modal) o bajar a la tabla inferior. No hay «cambiar de grupo»: hay que quitar y volver a buscar. | Comparar grupos es lento y propenso a errores. |
| Calendario | Bloques de 2 horas cortan el texto; sábado y domingo quedan detrás de un scroll horizontal. | Información escondida. |
| Calendario | Un choque solo se descubre al intentar agregar (respuesta 409 y un toast). | Prueba y error en vez de ver los grupos compatibles. |
| Lista | La lista de materias y el calendario compiten por el mismo scroll; los grupos de una materia se muestran como párrafos largos. | Mucho desplazamiento y lectura pesada. |
| Identidad | Se copió Atlas casi literal: firma «By: Proyección Social» en Caveat, navegación en píldora y CTA verde «Crear cuenta». | Nexo no se reconoce como producto propio. |
| Sesión | El token se guarda en `sessionStorage` y dura 1 hora, sin renovación. | Al cerrar la pestaña se pierde la sesión, justo cuando lo importante es volver al horario guardado. |
| Feedback | No existe. NEXO-UD tenía un módulo de reportes (Java) que no se migró. | Los errores de la oferta no llegan al equipo. |

## Referentes

### PAWUD — planificador web de la UD

[PAWUD](https://pawud.com.co/planificador-web) resuelve bien la parte mecánica de elegir grupos y deja huecos en la información.

| Qué hace bien (tomar la idea) | Qué le falta (oportunidad para Nexo) |
| --- | --- |
| Empieza preguntando la carrera, con un buscador: el resto de la pantalla ya viene filtrado por ese plan. | No muestra docente, sede ni salón en el calendario; los bloques solo dicen materia y grupo. |
| Cada materia elegida es una tarjeta con su lista de grupos tipo «radio»: tocar otro grupo lo cambia al instante en el calendario. | No avisa de choques: un grupo que choca simplemente no aparece en el calendario. |
| El calendario muestra los 7 días sin scroll horizontal y se actualiza en vivo. | Los bloques se parten hora por hora en vez de un bloque continuo. |
| Colores distintos por materia y botón de quitar (×) en cada tarjeta. | Flujo de 3 pasos en una página larga; no guarda horarios ni compara alternativas. |

### A2UI y motion design

A2UI no es una librería de animación: es un framework open source (Apache 2.0) para que agentes de IA generen pantallas a partir de un catálogo de componentes, y su sitio no documenta capacidades de animación. No aporta nada a un planeador hecho a mano, así que no se adopta.

Para el motion de Nexo se usan dos piezas livianas que funcionan sin React:

- **View Transitions API** (nativa, 0 KB): las transiciones dentro del mismo documento funcionan en Chrome/Edge 111+, Safari 18+ y Firefox 144+. Sirve para cambiar de pestaña, abrir el detalle de una materia y transformar una tarjeta en su vista expandida.
- **[Motion](https://motion.dev/)** (MIT): su función `animate` mini pesa unos 3 KB, y `animateLayout()` anima cambios de tamaño y posición en JavaScript puro. Sirve para bloques que aparecen o se reacomodan en el calendario, el contador de créditos y los toasts.

Regla: toda animación respeta `prefers-reduced-motion` y dura 150–300 ms. El motion informa (dónde aterrizó el bloque, qué cambió); no es decorativo.

## Cómo planifica un estudiante

Un estudiante no busca materias al azar: llega con una lista corta de su semestre, quiere ver qué grupos le encajan y comparar dos o tres combinaciones. El planeador se organiza en dos momentos, **elegir materias** y **elegir grupos**, con el calendario siempre visible.

### Principios

1. **El calendario es el centro.** Todo lo que se agrega, quita o cambia se ve ahí al instante, sin bajar a una tabla.
2. **Materia primero, grupo después.** Agregar una materia la pone en una "canasta". Su grupo se elige o se cambia con un clic, y cambiar de grupo nunca obliga a quitar la materia.
3. **Ver antes de decidir.** Al pasar el cursor sobre un grupo (o mantenerlo presionado en móvil) se ve su vista previa fantasma en el calendario. Los grupos que chocan aparecen marcados y explican con qué chocan.
4. **Acciones donde está el dato.** Cada bloque del calendario tiene sus acciones a un clic: cambiar grupo, quitar, color, reportar error.
5. **Toda la información de la materia a la vista:** código, SNIES, créditos, tipo (obligatoria/electiva), facultad o proyecto dueño, y por grupo: docente, días, horas, sede y salón.
6. **Nada se pierde.** Todo cambio se puede deshacer (Ctrl+Z y botón en el toast), y el horario del invitado se conserva al crear cuenta.
7. **Filtros honestos.** Siempre se muestra cuántos resultados hay, qué filtros están activos y cómo limpiarlos.

### Flujo principal

1. **Bienvenida (primera vez):** "¿Qué estudias?" con buscador de carrera (como PAWUD). Se guarda el plan; se puede omitir.
2. **Panel de oferta (izquierda):** buscador + chips de filtro. Con un plan elegido, las materias se agrupan por semestre del plan y luego por electivas.
3. **Agregar materia:** botón `+` en la tarjeta. La materia entra a la canasta y, si tiene un solo grupo compatible, este se selecciona automáticamente.
4. **Elegir grupo:** la tarjeta de la canasta despliega sus grupos como opciones únicas (radio), ordenados con los compatibles primero, con un filtro rápido por sede, día y docente. Pasar el cursor muestra la vista previa; hacer clic lo fija.
5. **Ajustar en el calendario:** clic en un bloque → popover con detalle y acciones. Los bloques personales se arrastran como hoy.
6. **Comparar:** pestañas de horarios (A, B, C… hasta 5) sobre el calendario; duplicar un horario para probar una variante.
7. **Guardar y exportar:** como invitado, un botón "Guardar en mi cuenta" lleva al registro y migra el horario local. Luego: PNG, PDF o imprimir.
8. **Reportar:** desde un bloque o un grupo, "¿Algo está mal?" abre el formulario de feedback con la materia y el grupo ya llenos.

### Distribución de pantalla

- **Escritorio (≥1024 px):** tres zonas. Panel de oferta de 360 px a la izquierda, calendario en el centro, y la canasta con el resumen (créditos, materias, acciones) en una columna derecha plegable. El calendario muestra desde el primer hasta el último día con clases, sin scroll horizontal; los días vacíos de los extremos se ocultan.
- **Tablet:** la canasta pasa a una barra inferior desplegable.
- **Móvil (desde 360 px):** navegación inferior con "Oferta · Horario · Canasta". El calendario se ve día por día con un selector deslizable, más una vista de semana compacta. Los paneles son hojas inferiores (bottom sheets) y los toques deben tener al menos 44 px.

## Mapa de navegación y guía visual

Esta sección es la que le falta al Modelo Funcional (su sección 5) y puede copiarse allí tal cual. El planificador es la pantalla de inicio: un usuario nuevo llega a armar su horario con cero clics (RNF-4 pide menos de 3).

*Diagram: Todo parte del planificador, que es la pantalla de inicio (mapa de navegación de Nexo 1.0 · 3 roles)*

Los carriles son acumulativos: el estudiante ve todo lo público, y el administrador todo lo del estudiante. Las rutas usan historial real (`/horarios`, `/cuenta`), no `#/`, para que los enlaces de los correos y el botón Atrás funcionen.

### Guía visual

Nexo conserva solo la paleta de Atlas; tipografía, forma, iconos y logotipo son propios.

| Token | Valor | Uso |
| --- | --- | --- |
| `--primary` | `#8751ff` (hover `#6c41cc`) | Acción principal, foco, selección |
| `--primary-tint` | `#f3edff` · `#e7dcff` · `#cfb9ff` | Fondos de selección, vista previa de grupo |
| `--accent` | `#cdff8e` (tintes `#e6ffc7`, `#daffaa`) | Confirmaciones y “compatible”; solo como fondo |
| `--ink` | `#1a1a1a` · `#3c3c3c` · `#5f5f5f` | Texto principal, secundario, terciario |
| `--line` | `#c6c6c6` · `#e8e8e8` | Bordes y fondos sutiles |
| `--danger` | `#f02d3a` | Choques y errores |
| `--success` | `#25a35a` | Guardado, reporte enviado |
| `--warning` | `#f2c94c` | Créditos cerca del límite, créditos sin registrar |

- **Tipografía:** una sola familia propia y self-hosted, por ejemplo Geist o Plus Jakarta Sans (licencia SIL OFL), con cifras tabulares para horas y créditos. No se usan Open Sauce Two, Cabinet Grotesk ni Caveat, que son las de Atlas. Escala: 28 / 20 / 16 / 14 / 12 px.
- **Forma:** radio de 10 px en tarjetas y 6 px en controles, espaciado en múltiplos de 4, sombras solo en elementos flotantes (popover, hoja, toast). No se usan píldoras flotantes, collages ni texturas de papel.
- **Logotipo:** símbolo propio (por ejemplo, nodos unidos que evocan “nexo”), sin escudo ni nombre registrado de la universidad (RNF-10) y sin la firma de Proyección Social en la cabecera. El crédito al proyecto va en el pie.
- **Materias en el calendario:** cada materia toma un tinte de la paleta y un borde izquierdo de 3 px en su tono fuerte. El tipo de materia se marca con ícono y texto (“Electiva intrínseca”), nunca solo con color (RF-2.4).
- **Estados de grupo:** *compatible* (fondo lima), *choca* (borde rojo y texto “Choca con Cálculo, lun 7–9”), *seleccionado* (relleno morado), *vista previa* (contorno punteado morado en el calendario).
- **Modo oscuro:** los mismos tokens sobre `#121214` y `#1a1a1a`, con el morado aclarado a `#9f74ff` para mantener el contraste 4.5:1.

### Movimiento

| Evento | Animación | Duración |
| --- | --- | --- |
| Agregar grupo | El bloque aparece desde su vista previa (escala 0.96 → 1, opacidad) | 200 ms |
| Cambiar de grupo | El bloque se desplaza a su nueva posición (`animateLayout`) | 250 ms |
| Quitar | El bloque se encoge y se desvanece; el toast ofrece “Deshacer” | 150 ms |
| Choque | El grupo que choca tiembla 2 px y se resalta el bloque con el que choca | 300 ms |
| Cambiar de vista o pestaña | View Transition de fundido cruzado | 200 ms |
| Contador de créditos | El número cuenta hasta el nuevo valor y la barra cambia de color | 250 ms |

Con `prefers-reduced-motion` todo pasa a un cambio instantáneo o a un fundido de 100 ms.

## Requerimientos v1.0

Los IDs siguen la numeración del proyecto (R001–R028 ya archivados). La columna Origen cita el *Modelo Funcional*: requerimientos con punto (RF-2.1), RNF de un dígito y casos de uso; “Propio” indica que el Modelo no lo pide. Los códigos sin punto (RF-01 a RF-62) que quedan en otras secciones son del documento anterior, `requerimientos_estado.pdf`. "Debe" significa que bloquea la 1.0; "Debería", que entra si no retrasa el lanzamiento.

### Catálogo y filtros

| ID | Requerimiento | Prioridad | Origen (Modelo Funcional) |
| --- | --- | --- | --- |
| R029 | La búsqueda de oferta es paginada con cursor (`limit` ≤ 50 + `cursor`) y devuelve `total`. La interfaz carga más resultados al hacer scroll y muestra "N materias · M grupos". | Debe | RF-2.1 · HOR-02 |
| R030 | Filtros combinables: sede, plan, facultad, día(s), franja (mañana 6–12, tarde 12–18, noche 18–22), docente, grupo, tipo (obligatoria, electiva intrínseca, electiva extrínseca) y "solo grupos sin choque con el horario actual". Se aplican en el servidor y los de grupo se cumplen en un mismo grupo. | Debe | RF-2.1, RF-2.2, RF-2.4 · HOR-02 |
| R031 | Los filtros activos se ven como chips removibles, con "Limpiar filtros", y se reflejan en la URL para que la búsqueda se pueda compartir y recargar. | Debe | RNF-4 · HOR-02 |
| R032 | El selector de plan es un combobox con búsqueda (nombre o código, sin tildes), agrupado por facultad, que distingue "pensum antiguo". El plan elegido se recuerda. | Debe | RNF-4 · HOR-02 |
| R033 | Con un plan elegido, las materias se agrupan por semestre del plan (columna `level` de `plan_subjects`) y luego por electivas. Sin plan, se ordenan alfabéticamente con el proyecto curricular dueño visible para distinguir homónimas. | Debe | RF-2.1, RF-2.4, RF-2.6 · HOR-02 |
| R034 | Al filtrar por sede, cada sesión que esté en otra sede se marca en el grupo ("1 sesión en Bosa"). | Debería | RF-2.1 · HOR-02 |

### Planeador

| ID | Requerimiento | Prioridad | Origen (Modelo Funcional) |
| --- | --- | --- | --- |
| R035 | Canasta de materias: agregar una materia sin grupo, y elegir o cambiar su grupo con un clic. El cambio de grupo es una operación atómica en el servidor (`PUT /schedules/:id/subjects/:subjectId/group`). | Debe | RF-2.2, RF-2.6 · HOR-03, HOR-16 |
| R036 | Cada grupo se marca como compatible o con choque antes de agregarlo, y el choque nombra la materia, el día y las horas. Pasar el cursor sobre un grupo muestra su vista previa en el calendario. | Debe | RF-2.2 · HOR-03, HOR-16 |
| R037 | Clic en un bloque del calendario → popover con detalle completo y acciones (cambiar grupo, quitar, color, reportar). El bloque muestra al menos materia, salón y sede sin cortar texto. | Debe | RF-2.1, RF-2.7 · HOR-03 |
| R038 | Deshacer y rehacer para agregar, quitar, cambiar grupo y mover bloques (Ctrl+Z, Ctrl+Shift+Z y botón en el toast). | Debe | RNF-4 · HOR-03, HOR-10 |
| R039 | Comparar horarios: pestañas sobre el calendario y "duplicar horario", respetando el máximo de 5. | Debe | RF-2.11 · HOR-18 |
| R040 | Contador de créditos visible y fijo, con estados (normal, cerca del límite, excedido) y aviso claro cuando hay materias con créditos sin registrar. | Debe | RF-2.2 · HOR-03 |
| R041 | Los créditos y el semestre de las materias de los planes de ingeniería se cargan desde los pensums oficiales (CSV importable por el administrador). | Debe | RF-4.2 · ADMIN-04 |
| R042 | El calendario muestra desde el primer hasta el último día con clases o bloques personales. Los días vacíos de los extremos se ocultan y los intermedios se conservan. Con el horario vacío muestra lunes a viernes. La vista previa de un grupo en un día oculto lo muestra mientras dura. Sin scroll horizontal. Las horas se ajustan al rango ocupado (mínimo 7–18). | Debe | RF-2.7 (se ajusta), RNF-5 · HOR-03 |
| R043 | Vista móvil por día + semana compacta, con navegación inferior y hojas deslizables. | Debe | RNF-5 · HOR-01, HOR-07 |
| R044 | Al registrarse o iniciar sesión, el horario de invitado se ofrece para importarlo como horario guardado. | Debe | RF-2.11 · HOR-19 |

### Cuentas y sesión

| ID | Requerimiento | Prioridad | Origen (Modelo Funcional) |
| --- | --- | --- | --- |
| R045 | Sesión persistente: token de acceso corto (15 min) + token de renovación en cookie `HttpOnly`, `Secure`, `SameSite=Lax`, con rotación y cierre de sesión que la invalida. | Debe | RF-1.1 · INI-03 |
| R046 | Verificación del correo institucional con un enlace de un solo uso antes de poder guardar horarios o enviar feedback. | Debe | RF-1.2 · INI-02 |
| R047 | Recuperación de contraseña por correo. | Debería | RF-1.4 · INI-06 |
| R048 | Eliminar la cuenta borra horarios, reportes y tokens (cascada). | Debe | RF-3.1 · ESTUD-04 |

### Feedback (solo con sesión iniciada)

| ID | Requerimiento | Prioridad | Origen (Modelo Funcional) |
| --- | --- | --- | --- |
| R049 | Un usuario verificado envía un reporte con tipo (error de horario, cambio de salón, información incorrecta, fallo de la app, sugerencia) y descripción de 10 a 2000 caracteres. Opcionalmente lo asocia a una materia, un grupo o una sesión del semestre activo. | Debe | RF-2.12 · HOR-15 |
| R050 | El reporte guarda automáticamente el contexto: ruta de la app, versión de la app, navegador y tamaño de pantalla. Nunca guarda el token ni el contenido del horario. | Debe | RF-2.12 · HOR-15 |
| R051 | Límite de 10 reportes por usuario cada 24 h (respuesta 429 con `code`). | Debe | Propio · HOR-15 |
| R052 | "Mis reportes": el usuario ve el estado de sus reportes (pendiente, en revisión, resuelto, descartado) y la nota del administrador. | Debe | Propio · ESTUD-06 |
| R053 | Bandeja de administración: listar y filtrar por estado, tipo y materia; cambiar el estado con una nota; cada cambio queda en un log de auditoría (quién, cuándo, de qué estado a cuál). | Debe | Propio · ADMIN-07 |
| R054 | Los grupos con reportes de horario abiertos muestran un aviso discreto ("Hay un reporte en revisión"). | Debería | RNF-9 |
| R055 | Adjuntar foto como evidencia. | Fase 1.1 | RF-2.12 · HOR-15 |

### Identidad, accesibilidad y motion

| ID | Requerimiento | Prioridad | Origen (Modelo Funcional) |
| --- | --- | --- | --- |
| R056 | Sistema de diseño propio de Nexo, con la paleta de Atlas como única herencia: tokens en CSS, modo claro y oscuro, tipografía, iconos, logotipo y componentes propios. Sin firma de Proyección Social ni recursos visuales de Atlas. | Debe | RNF-10 · INI-01 |
| R057 | Accesibilidad WCAG 2.2 AA: contraste 4.5:1, todo operable con teclado (incluido mover bloques con flechas), foco visible, `aria-live` para cambios del horario y lectura completa de cada bloque. | Debe | Propio |
| R058 | Motion con View Transitions y Motion: entrada y salida de bloques, cambio de grupo animado, contador animado y transición entre vistas, todo desactivado con `prefers-reduced-motion`. | Debe | Propio, apoya RNF-4 |
| R059 | Avisos legales (no oficial, descargo de errores, términos) en una sola franja descartable + pie de página y términos en el registro. | Debe | RNF-9 · INI-01, INI-02 |

### No funcionales

| ID | Requerimiento | Origen (Modelo Funcional) |
| --- | --- | --- |
| R060 | Carga inicial ≤ 200 KB comprimidos sin fuentes, y LCP ≤ 2.5 s en 4G lenta. Las fuentes se sirven desde el propio servidor (no desde CDN). | RNF-3 |
| R061 | La búsqueda de oferta responde en ≤ 300 ms (p95) con la oferta completa de un semestre, con índices `sobre la columna generada name_search (por ejemplo pg_trgm)`. | RNF-1 |
| R062 | HTTPS obligatorio, cabeceras de seguridad (CSP sin `unsafe-inline`, HSTS), rate limiting en login, registro, verificación y reportes. | RNF-7 |
| R063 | Respaldos diarios de PostgreSQL con prueba de restauración documentada. | RNF-8 |
| R064 | Pruebas e2e del navegador (Playwright) para los flujos críticos: buscar, filtrar, agregar, cambiar grupo, choque, guardar, reportar. | Propio |

**Fuera de la 1.0:** Progreso académico (la API se conserva y la pestaña se oculta), avisos, bienestar, sedes con mapas y fotos, calendario de festivos, tutoriales en video y roles de radicador (RF-11 a RF-24, RF-55). Siguen descartados RF-26, RF-33, RF-46 y RF-47; RF-35 sigue pendiente.

## Arquitectura y despliegue

Nexo se despliega igual que Atlas ([Proyeccion-Social/Atlas](https://github.com/Proyeccion-Social/Atlas)), para que el mismo equipo lo opere bajo `proysocial.org`. Atlas corre su backend NestJS en Vercel (despliegues de Preview y Production), usa PostgreSQL en Neon y envía correos con una cola SQS que consume una Lambda en Python con SES v2. Nexo conserva lo que ya tiene bien: TypeScript ESM, reglas puras, migraciones SQL numeradas y pruebas con PGlite.

*Diagram: Nexo se despliega como Atlas, bajo proysocial.org (despliegue de Nexo 1.0 en la infraestructura de Atlas)*

El navegador solo habla con `nexo.proysocial.org`. Vercel sirve la interfaz estática y reescribe `/api/*` hacia la función de NestJS, así que todo es del mismo origen: no hace falta CORS y la cookie de refresh funciona sin trucos.

### Qué se toma de Atlas

| Pieza | Atlas | Nexo 1.0 |
| --- | --- | --- |
| Backend | NestJS en Vercel, sin configuración especial (sin `vercel.json`) | Igual, en el equipo de Vercel de Proyección Social: Preview por PR, `develop` → dev, `main` → producción |
| Base de datos | Neon, `NEON_DATABASE_URL` con SSL | Igual, con la URL del pooler. Las migraciones SQL de Nexo se aplican desde GitHub Actions, no con `synchronize` |
| Correo | `SQS_QUEUE_URL` → Lambda `handler.py` → SES v2 desde `no-reply@proysocial.org` | Reutilizar la misma Lambda; decidir si se comparte la cola o se crea una para Nexo |
| Configuración | `@nestjs/config` con validación Joi (`env.config.ts`) | Adoptar el mismo patrón: el arranque falla si falta una variable |
| API | Prefijo global `api/v1` y health en la raíz | Mover las rutas a `/api/v1`; `/ping` sigue como health |
| Autenticación | Sesiones de refresh, `audit-log`, tokens de verificación y de reset, `@nestjs/throttler` | Usarlo como implementación de referencia (no copiar: Nexo usa ESM y `node:test`) |
| CI y tareas | Lint, build y pruebas en Actions; limpieza nocturna con `psql` sobre Neon | Igual, más aplicar migraciones y limpiar tokens y códigos vencidos |
| Local | `docker-compose.yml` con Postgres 16 | Igual para desarrollo; PGlite sigue para las pruebas |

### Qué cambia en Nexo por correr en Vercel

1. **La interfaz sale de Nest.** Pasa a un segundo proyecto de Vercel con Root Directory `web/`. Esto reemplaza la decisión D009: Nest ya no sirve `/app/` en producción (puede seguir haciéndolo en local).
2. **El extractor de PDF no puede ser un subproceso.** La función de Node no trae Python. Pasa a una función Python aparte (Vercel admite funciones Python de hasta 500 MB) que recibe un PDF y devuelve JSON; Nest importa ese JSON. Se hace en la feature 17; hasta entonces sigue como subproceso local detrás de su interfaz. Cada solicitud admite hasta 4,5 MB de cuerpo, así que los PDF se suben de a uno (o por Vercel Blob si alguno pesa más).
3. **El estado compartido va a Postgres.** Varias instancias atienden a la vez, así que los límites (10 reportes al día, intentos de login) se cuentan en la base y no en memoria.
4. **Tiempo y tamaño.** En el plan Hobby una invocación dura como máximo 300 s y las respuestas no pasan de 4,5 MB. La importación se hace por lotes y la búsqueda siempre pagina.
5. **Conexiones.** Se usa `pg` con el pooler de Neon y un pool pequeño por instancia (máximo 5). Las transacciones con `SELECT … FOR UPDATE` siguen funcionando.
6. **Respaldos (RNF-8).** El restore a un punto en el tiempo de Neon más un respaldo diario con 30 días de retención. Los comandos y su prueba son de la feature 15; programarlo, de la 17. No puede guardarse como artefacto de Actions: el repositorio es público y cualquiera podría descargarlo. Hay que verificar cuántos días de historial da el plan de Neon que use Proyección Social.
7. **Versión de Node.** Nexo fija Node 24 y Atlas usa 22. Antes de desplegar hay que confirmar que Vercel ofrece 24.x, o ampliar `engines` a 22.

### Módulos backend

| Módulo | Estado | Cambios para la 1.0 |
| --- | --- | --- |
| `config` | Nuevo | Validación de variables con Joi; perfiles local, test y production. |
| `auth` | Implementado (feature 9) | Sesiones de refresh en tabla (`sessions`), verificación y reset por enlace, límites en Postgres, eliminación de cuenta. |
| `mail` | Implementado (feature 9), sin probar con SQS y SES reales | Interfaz `Mailer`: en producción publica en SQS; en local registra el correo en el log. |
| `catalog` | Existe | Cursor + `total`; filtros `days`, `timeBand`, `teacher`, `type` y `compatibleWith`; proyecto dueño en cada materia. |
| `planner` | Existe | Cambio de grupo atómico, duplicar horario, importar horario de invitado, materia sin grupo (canasta). |
| `feedback` | Implementado (feature 10; pantallas en la 13) | `POST /reports`, `GET /me/reports`, `GET /admin/reports`, `PATCH /admin/reports/:id` y la marca `openReport` en la búsqueda. |
| `offer` | Existe | Importa JSON del extractor y CSV de planes (créditos, semestre, tipo, prerrequisitos). |
| `progress` | Existe | Sin cambios; oculto con `FEATURE_PROGRESS=false`. |

### Modelo de datos del feedback (migración 0006)

Propuesta original. La feature 10 la aplicó con cambios (D120): sin `semester_id`, `session_id`, `admin_note` ni `updated_at`; con `target` (copia de lo reportado) aparte de `context`, y con `version` para detectar cambios simultáneos.

```sql
CREATE TABLE reports (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(30) NOT NULL CHECK (type IN ('ERROR_HORARIO','CAMBIO_SALON','INFORMACION_INCORRECTA','FALLO_APP','SUGERENCIA')),
  description VARCHAR(2000) NOT NULL,
  semester_id BIGINT REFERENCES semesters(id),
  subject_id BIGINT REFERENCES subjects(id) ON DELETE SET NULL,
  group_id BIGINT REFERENCES course_groups(id) ON DELETE SET NULL,
  session_id BIGINT REFERENCES course_sessions(id) ON DELETE SET NULL,
  context JSONB NOT NULL DEFAULT '{}',
  status VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE' CHECK (status IN ('PENDIENTE','EN_REVISION','RESUELTO','DESCARTADO')),
  admin_note VARCHAR(1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE report_events (
  id BIGSERIAL PRIMARY KEY,
  report_id BIGINT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  actor_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  from_status VARCHAR(20), to_status VARCHAR(20) NOT NULL,
  note VARCHAR(1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_reports_status ON reports (status, created_at DESC);
CREATE INDEX ix_reports_user ON reports (user_id, created_at DESC);
```

Recargar la oferta puede recrear grupos y sesiones, así que `target` guarda una copia de lo que el usuario vio: código del grupo, docente, día, horas, sede y salón.

## Pasos a seguir

Cada paso es una feature SDD con su rama `feature/<id>` desde `develop`, y recorre `sdd_kit.init` → `approve_functional` → `approve_technical` → `implement` → `archive`. Cierra con una PR con squash a `develop` que pasa el gate `sdd-gate.yml` y tiene una aprobación humana.

**Antes de empezar:** la rama `feature/5-academic-schedule-planner` tiene cambios sin commit (`app.js`, `styles.css`, `admin.js`, `import-offer.mjs`, `reference.sql` y la carpeta `documentacion/`). Hay que cerrarla y archivarla primero para que la 1.0 parta de un `develop` limpio. También hay que revisar que ningún `.env` de NEXO-UD (`nexo-backend/.env`, `nexo-frontend/.env`) termine en el repositorio de Nexo.

| # | Feature (rama) | Casos de uso · requerimientos | Depende de | Está lista cuando |
| --- | --- | --- | --- | --- |
| 6 | `6-official-offer-import` | ADMIN-01, ADMIN-05, parte de ADMIN-04; R065–R073 | 5 | Formaliza lo hecho después de archivar la 5: la carga de los 8 PDF reales es idempotente, las pruebas están en verde y el técnico marca como provisionales el subproceso Python, el estado en memoria y la identidad visual de Atlas. |
| 7 | `7-platform-atlas-alignment` | Despliegue; R074–R080 | 6 | Entran `documentacion/` y `CLAUDE.md`. Configuración con Joi, rutas bajo `/api/v1`, Neon conectado, migraciones aplicadas desde Actions y un Preview en Vercel que responde `/ping`. |
| 8 | `8-offer-search-pagination` | HOR-02; R029–R034, R061 | 7 | Con el plan 020 y sin texto se recorren todas las materias del plan. Cada filtro tiene prueba e2e, y la búsqueda tarda ≤ 300 ms p95 con la oferta 2026-1. |
| 9 | `9-accounts-session-verification` | INI-02, INI-03, INI-06, ESTUD-02, ESTUD-04; R045–R048; R062 (límite de intentos) | 7 | La sesión sobrevive a cerrar el navegador. Una cuenta sin verificar no reporta. Los correos salen por la cola SQS. Borrar la cuenta deja cero filas del usuario. |
| 10 | `10-feedback-reports` | HOR-15, ESTUD-06, ADMIN-07 (API); R049–R054 | 9 | Un usuario verificado reporta un grupo, el admin cambia su estado, queda el evento, y el reporte 11 del día responde 429. |
| 11 | `11-web-app-and-design-system` | INI-01; R056, R057, R059, R060 | 7 | `web/` se despliega como proyecto aparte con la reescritura `/api/*`. Hay tokens, tipografía propia y componentes base, y no queda nada visual de Atlas salvo la paleta. |
| 12 | `12-planner-experience` | HOR-01 a HOR-04, HOR-07 a HOR-11, HOR-16 a HOR-19; R035–R044, R058 | 8, 11, 16 | Lo que queda después de la 16, según las Exclusiones de su funcional: deshacer y rehacer (R038), la canasta, el contador de créditos animado y las transiciones entre vistas; en la búsqueda, los demás filtros (días, franja, docente, tipo y sin choque), cargar más resultados, guardar la búsqueda en la dirección y decir cuántos grupos son compatibles sin abrir la materia. |
| 13 | `13-account-and-feedback-ui` | ESTUD-01, ESTUD-02, ESTUD-04, ESTUD-06, ADMIN-07, HOR-15 (interfaz); R120–R124 | 9, 10 | "Mi cuenta", "Mis reportes" y la bandeja de admin funcionan con teclado, y el formulario se puede abrir ya lleno. Se hizo antes que la 12, que lo conecta con "¿Algo está mal?" (ver el README). |
| 14 | `14-study-plan-and-offer-import` | ADMIN-01, ADMIN-04, ADMIN-05; R041, R130–R135 | 6, 7 | Un CSV por plan carga créditos, semestre, tipo y prerrequisitos con vista previa y confirmación, y el estado de la carga de oferta vive en Postgres. Probado con planes ficticios: cargar los pensums oficiales queda en manos del administrador. |
| 15 | `15-release-readiness` | RNF-7, RNF-8, ESTUD-02; R062–R064, R140–R145 | 13, 14 | Todo en local: CSP y HSTS, un respaldo restaurado de prueba, los flujos críticos en tres motores, la demo con un comando y la guía de despliegue. El semestre de ingreso se muestra como `2024-3`, igual que en la oferta. |
| 16 | `16-calendar-visible-days` | HOR-02, HOR-03, HOR-17, ADMIN-04; R044, R058, R160–R169 | 14 | El calendario muestra solo los días que se usan y se ve completo, la búsqueda filtra por varias sedes y planes, y los planes oficiales de todas las carreras están en `data/study-plans` y se cargan con un comando. |
| 17 | `17-production-release` | RNF-1 a RNF-11; R057, R080 | 12, 15 | El extractor de PDF corre como función Python aparte (venía de la 14), el respaldo se hace cada día, axe no encuentra errores en la interfaz final y `nexo.proysocial.org` está en producción. Luego `release/1.0` → `main`. |

La 6 se insertó el 16-dic-2026 para formalizar trabajo ya hecho, así que las demás corrieron un número. Después de ella va la 7, porque cambia dónde corre todo: con Preview desde el inicio, cada PR se puede probar en Vercel. Luego 8, 9, 11 y 14 pueden avanzar en paralelo. La 12 es la más grande, así que conviene dividir su `tasks.json` por zona (panel de oferta, canasta, calendario, móvil y motion) para revisarla por partes.

## Hoja de ruta después de la 1.0

Cada versión reactiva un bloque de requerimientos del documento de estado que no entra en la fase 1 (los marcados para replantear o por confirmar se revisan antes de abrir su feature), sobre la misma infraestructura de Vercel y Neon.

*Diagram: Cada versión después de la 1.0 suma un módulo de requerimientos (hoja de ruta después de la 1.0 · 4 versiones)*

- **1.1 Progreso:** se reactiva la pestaña Progreso. Se agregan fotos de evidencia en los reportes (requiere definir dónde se guardan los archivos) y se amplía la guía de inscripción en el SGA.
- **1.2 Avisos:** módulo de avisos por facultad y universidad, apartado de asambleas, calendario de festivos y paros, y el rol "Radicador de Avisos" (RF-05).
- **1.3 Sedes y bienestar:** sedes por facultad con mapa general, laboratorios y fotos de salones, apoyo alimentario y becas. RF-17 a RF-19 siguen eliminados.
- **2.0 Escala:** preparar RNF-01 (10.000 concurrentes) y RNF-02 (99,9 % en inscripciones) con caché de la oferta, réplicas de lectura y pruebas de carga. También RF-35 (ciclos propedéuticos), si el equipo lo confirma. Como propuesta: un generador de combinaciones sin choques a partir de la canasta, que encaja aquí porque reutiliza las reglas puras de `planner-rules.ts`.

## Decisiones pendientes

Ocho decisiones frenan alguna feature. Conviene cerrarlas antes del `approve_technical` de cada una. El hosting ya quedó decidido: Vercel + Neon + SQS/Lambda/SES, como Atlas.

| Decisión | Opciones | Recomendación | Bloquea |
| --- | --- | --- | --- |
| Acceso a la infraestructura de Proyección Social | Equipo de Vercel, proyecto en Neon, cola SQS, DNS de `proysocial.org` | Pedir a quien administra Atlas que agregue a Nexo al equipo de Vercel y cree el subdominio `nexo.proysocial.org`. | 7, 16 |
| Cola de correos | Compartir la de Atlas · cola propia con la misma Lambda | Cola propia (`nexo-emails`) consumida por la misma Lambda, para no mezclar reintentos ni métricas. | 9 |
| Versión de Node | 24 (Nexo) · 22 (Atlas) | Confirmar que Vercel ofrece 24.x; si no, ampliar `engines` a 22. | 7 |
| Campos del registro | Correo + contraseña (Modelo Funcional) · + apodo y código (implementado) | Conservar apodo y código y actualizar RF-1.3 e INI-02. | 9 |
| Base de la interfaz | React + Radix · Preact + compat · vanilla + Web Components | React + Radix: el equipo ya lo usó en NEXO-UD. | 11 |
| Quién atiende los reportes | `ADMINISTRADOR` · nuevo rol de moderador | `ADMINISTRADOR` en la 1.0; el moderador se define en la 1.2 con los radicadores. | 10 |
| Fuente de créditos, semestres y prerrequisitos | CSV por plan · carga manual | Un CSV por plan con código, créditos, semestre, tipo y prerrequisitos, empezando por Ingeniería. | 14 |
| Logotipo de Nexo | Diseño propio · encargo | Símbolo propio con la paleta, sin escudo ni nombre registrado de la universidad. | 11 |

Quedan abiertas desde la revisión entidad-relación, sin afectar la 1.0: quién publica en bienestar, si `RADICADOR_CALENDARIO` entra a RF-05, y RF-35 (ciclos propedéuticos).

## Prompts para Claude Code

El trabajo va por pasos: un archivo de contexto permanente y luego un prompt corto por feature. Cada feature recorre las etapas de `sdd_kit`, y tú apruebas entre etapa y etapa.

### Antes de empezar

1. Copia en `Nexo/documentacion/` el PDF del Modelo Funcional y este documento exportado a Markdown como `nexo-1.0.md`.
2. Crea `Nexo/CLAUDE.md` con el bloque de abajo. Claude Code lo lee solo en cada sesión, así que no hace falta repetir el contexto en cada prompt.
3. Clona Atlas al lado de Nexo (`nexodefinitivo/Atlas`) como referencia de solo lectura.

**Modelo:** usa **Opus** para este proyecto. Cada feature exige leer specs archivadas, el Modelo Funcional, este documento y el código de Atlas a la vez, y luego escribir funcionales y técnicos que tú vas a aprobar. Ahí un error de criterio cuesta más que el ahorro. Sonnet sirve para tareas mecánicas sueltas fuera del flujo SDD: corregir lint, renombrar o ajustar textos. Si el límite de uso aprieta, el orden para ceder es: Opus en `init` y `approve_functional`/`approve_technical`, y Sonnet en `implement` de las features pequeñas (8, 11, 13).

### CLAUDE.md (contexto permanente)

```markdown
# Nexo — contexto para Claude Code

Nexo es un planificador de horarios para estudiantes de la Universidad Distrital. No es
oficial. Vamos de la rama demo a la versión 1.0, que se desplegará en nexo.proysocial.org
con la misma infraestructura que Atlas.

## Fuentes (léelas antes de proponer nada)
- documentacion/Modelo_Funcional_NexoUD.pdf: casos de uso INI, HOR, ESTUD y ADMIN (fuente funcional).
- documentacion/nexo-1.0.md: requerimientos R029–R064, correcciones al modelo, casos de uso
  nuevos (HOR-16 a HOR-19, ESTUD-06, ADMIN-07), guía visual, arquitectura y orden de features.
- documentacion/requerimientos_estado.pdf y Revision_modelos_entidad_relacion.pdf.
- README.md, sdd/specs/*, openspec/specs/* y sdd/features/5-academic-schedule-planner (D001–D010).
- ../Atlas (solo lectura): referencia de despliegue (Vercel + Neon + SQS/Lambda/SES), config con
  Joi, prefijo api/v1, auth con sesiones, audit log y tokens de verificación y reset. No copies
  archivos tal cual: Nexo es ESM, usa node:test y migraciones SQL.
- ../NEXO-UD (solo lectura): versión anterior en Java + React; su módulo report sirve de referencia.

## Forma de trabajo
- Skill sdd-kit: una feature por vez en feature/<id> desde develop:
  init -> approve_functional -> approve_technical -> implement -> archive.
  Nunca saltes una aprobación. No hagas commit, push ni merge: lo hace el usuario.
- Artefactos en español; encabezados de OpenSpec y SHALL/MUST en inglés.
- Cada requisito nuevo cita su caso de uso (por ejemplo HOR-16) y su R-ID.
- Esquema solo con migraciones SQL numeradas (0003+), synchronize: false.
- Reglas de negocio en funciones puras con pruebas; violaciones = 409 con code estable.
- Pruebas: node:test + PGlite para HTTP; Playwright para el navegador.
- Nada de innerHTML con datos del servidor. Nunca subas .env ni secretos.
- Si algo de estas fuentes contradice el código o una spec archivada, detente y pregunta.

## Despliegue (como Atlas)
- Backend NestJS como una sola función de Vercel, rutas bajo /api/v1, health en /ping.
- Interfaz web/ como proyecto aparte de Vercel; reescribe /api/* al backend (mismo origen).
- Neon PostgreSQL con pooler y SSL; migraciones aplicadas desde GitHub Actions.
- Correo: Nest publica en SQS; la Lambda de Atlas envía por SES desde no-reply@proysocial.org.
- Extractor de PDF en Python como función aparte (no subproceso). Cuerpos de hasta 4,5 MB y
  invocaciones de hasta 300 s. Límites y contadores en Postgres, no en memoria.

## Producto
- El planificador es la pantalla de inicio. El calendario semanal siempre está visible.
- Materia primero, grupo después: la canasta guarda materias y el grupo se elige o cambia con
  un clic. Cambiar de grupo nunca obliga a quitar la materia.
- Antes de agregar, cada grupo dice si es compatible o con qué choca; al pasar el cursor se
  dibuja la vista previa en el calendario.
- Clic en un bloque abre un popover con todo el detalle y las acciones (cambiar grupo, quitar,
  color, reportar). Deshacer y rehacer en todo. Pestañas A–E y duplicar horario.
- Filtros: hoy están rotos (limit 30 sin paginación). Deben paginar con cursor y total, y
  combinar sede, plan, días, franja, docente, tipo y "sin choque", con chips, limpiar,
  estado en la URL y proyecto dueño visible para distinguir materias homónimas.
- Feedback solo con sesión y correo verificado: 10 reportes al día, contexto automático,
  "Mis reportes" y bandeja de admin con auditoría.
- Progreso, avisos, rutas entre sedes y recomendaciones quedan fuera de la 1.0.

## Identidad visual
- Solo la paleta viene de Atlas: #8751ff (hover #6c41cc), tintes #f3edff #e7dcff #cfb9ff,
  lima #cdff8e (solo como fondo), texto #1a1a1a #3c3c3c #5f5f5f, bordes #c6c6c6 #e8e8e8,
  #f02d3a error, #25a35a éxito, #f2c94c aviso.
- Prohibido: "By: Proyección Social" en la cabecera, Caveat, Open Sauce Two, Cabinet
  Grotesk, píldoras flotantes, collages y texturas de papel. Tampoco escudo ni nombre
  registrado de la universidad.
- Tipografía propia self-hosted, radios de 10/6 px, espaciado de 4 px, modo claro y oscuro.
- Motion: View Transitions + motion (motion.dev), de 150 a 300 ms, con prefers-reduced-motion.
  No uses A2UI.
- WCAG 2.2 AA; carga inicial ≤ 200 KB sin fuentes.
```

### Paso 0 — cerrar la feature 5

```text
Estamos en feature/5-academic-schedule-planner con cambios sin commit. Revisa git status y
explícame qué cambió desde el último commit. Ejecuta pnpm run test:e2e y test:unit y reporta
resultados. Propón cómo dejar la feature lista para archivar (sdd_kit.archive) y qué archivos
no deben entrar al repositorio. No hagas commit: dime los comandos y yo los ejecuto.
```

### Prompts de cada feature

Desde el 16-dic-2026 los prompts de cada etapa se envían por el chat, ya ajustados a la respuesta anterior de Claude Code, en lugar de quedar fijos aquí. Cada feature empieza con `sdd_kit.init` y sigue con `sdd_kit.approve_functional`, `sdd_kit.approve_technical`, `sdd_kit.implement` y `sdd_kit.archive`. Se revisa cada salida antes de aprobar.

## Fuentes

- Repositorio Nexo: `README.md`, `sdd/specs/*`, `sdd/features/5-academic-schedule-planner/*`, `migrations/0001`–`0002`, `public/app/*`.
- `documentacion/requerimientos_estado.pdf` y `documentacion/Revision_modelos_entidad_relacion.pdf` (15-oct-2026).
- NEXO-UD: módulo `report` del backend Java y `BugReportButton.tsx` del frontend.
- Prueba de la app en `localhost:3000/app/` con la oferta 2026-1 (16-dic-2026).
- [PAWUD — Planificador Académico Web](https://pawud.com.co/planificador-web)
- [A2UI](https://a2ui.org/)
- [Motion — layout animations](https://motion.dev/docs/layout-animations) y [comparativa de funciones](https://motion.dev/docs/feature-comparison)
- [View Transition API — Chrome for Developers](https://developer.chrome.com/docs/web-platform/view-transitions)

* *Modelo Funcional de Nexo UD* (16-dic-2026), 30 páginas.
* [Proyeccion-Social/Atlas](https://github.com/Proyeccion-Social/Atlas): `src/config/env.config.ts`, `src/main.ts`, `src/modules/auth`, `lambda/handler.py`, `.github/workflows/*` y el historial de despliegues en Vercel.
* [NestJS on Vercel](https://vercel.com/docs/frameworks/backend/nestjs) y [Vercel Functions Limits](https://vercel.com/docs/functions/limitations).
