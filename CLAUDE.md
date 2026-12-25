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
- Al archivar una feature, actualiza documentacion/seguimiento.md en la misma rama: su estado
  («En `develop`», que será cierto al fusionarla), lo que falta para la 1.0 y una línea en la bitácora.
  Comprueba que coincide con el repositorio y que no tiene datos sensibles.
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