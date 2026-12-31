// Formas de las respuestas de la API. Copian a mano las de src/planner/planner.types.ts,
// src/catalog/catalog.types.ts, src/feedback/report.types.ts y src/offer, porque web/ no importa código del servidor (D039). Si una cambia
// allá, hay que cambiarla aquí.

/** Tipo de electiva según el plan de estudios. NINGUNA es una asignatura obligatoria; sin registrar llega null. */
export type ElectiveType = 'NINGUNA' | 'INTRINSECA' | 'EXTRINSECA' | 'PROPEDEUTICA';
/** CHOSEN: es el grupo actual. AVAILABLE: se puede elegir. BLOCKED: una regla lo impide. */
export type OptionStatus = 'CHOSEN' | 'AVAILABLE' | 'BLOCKED';

/** Persona con la sesión iniciada. */
export interface User {
  id: string;
  email: string;
  nickname: string;
  studentCode: string;
  /** Semestre de ingreso, como «2024-1». Sale del código estudiantil. */
  entrySemester: string;
  role: 'ESTUDIANTE' | 'ADMINISTRADOR';
  createdAt: string;
  /** Sin verificar se puede entrar y ver, pero no guardar. */
  emailVerified: boolean;
}

/** Semestre académico. `code` tiene la forma «2026-1» o «2026-3», y solo uno está activo. */
export interface Semester {
  id: number;
  code: string;
  active: boolean;
}

export interface Campus {
  id: number;
  name: string;
  faculty: string;
  address: string | null;
}

/** Una carrera completa o uno de sus planes de estudio. */
export interface StudyPlan {
  id: number;
  /** De la carrera. Sus planes tienen el mismo. */
  code: string;
  name: string;
  faculty: string;
  /** null es la carrera completa. */
  number: number | null;
  current: boolean;
  /** Último semestre que trae un plan incompleto; null si está completo o no se sabe. */
  incompleteTo: number | null;
  /** Sedes donde la carrera tiene clases en el semestre activo. Vacía si no se conoce ninguna. */
  campusIds: number[];
}
/** Lo que hace falta para nombrar un plan. */
export type PlanRef = Pick<StudyPlan, 'code' | 'name' | 'number'>;

/** Asignatura, sin sus grupos. */
export interface Subject {
  id: number;
  internalCode: string;
  sniesCode: string | null;
  name: string;
  /** 0 significa «sin registrar». */
  credits: number;
  /** Según el plan consultado; null si no se indicó uno o la asignatura no le pertenece. Igual para `level`. */
  electiveType: ElectiveType | null;
  level: number | null;
}

/** Día y horas en punto. La hora de fin no se incluye: de 7 a 9 son dos horas. */
export interface SlotTime {
  /** 1 = lunes … 7 = domingo. */
  day: number;
  startHour: number;
  endHour: number;
}

/** Clase semanal de un grupo. La sede es null y el salón queda vacío si la oferta no los trae. */
export interface Session extends SlotTime {
  campus: { id: number; name: string } | null;
  room: string;
  /** Respecto de las sedes buscadas. UNKNOWN: la oferta no dice la sede. null o ausente si no se buscó por sede. */
  campusStatus?: 'REQUESTED' | 'OTHER' | 'UNKNOWN' | null;
}

/** Carrera que ofrece un grupo. */
export interface Project {
  code: string;
  name: string;
  faculty: string;
}

export interface Group {
  id: number;
  code: string;
  teacher: string;
  semesterId: number;
  sessions: Session[];
  /** null si no se conoce. No está en los horarios de invitado que se guardaron antes de conocerla. */
  project?: Project | null;
  /** Tiene un reporte de horario sin resolver. No está en un horario de invitado: cambia, y por eso no se guarda. */
  openReport?: boolean;
}

/** Grupo y si se puede elegir en un horario; `reason` es el mensaje de la regla que lo impide y `blockedBy`, su código. */
export interface GroupOption extends Group {
  status: OptionStatus;
  reason: string | null;
  blockedBy: string | null;
  /** Con qué se cruza, si es por eso que no se puede elegir. */
  conflicts: Conflict[];
}

/** Prerrequisitos de una materia en un plan. La lista nunca está vacía: sin registrar, el plan no viene. */
export interface PlanPrerequisites {
  studyPlan: PlanRef & { id: number };
  prerequisites: { id: number; internalCode: string; name: string }[];
}

/** Cuántos grupos de una materia se pueden elegir en un horario, contando el elegido (R174). */
export interface GroupCount {
  /** Todos los que tiene en el semestre, cumplan o no los filtros. */
  total: number;
  selectable: number;
  /** Código de la regla que los impide todos; null si alguno sirve. */
  blockedBy: string | null;
}

/** Parte de la lista donde sale una materia: su semestre, las electivas o las que no tienen semestre registrado. */
export type Section = number | 'ELECTIVES' | 'UNPLACED';

/** Resultado de la búsqueda, solo con los grupos que cumplen los filtros. */
export interface OfferedSubject extends Subject {
  groups: Group[];
  /** null si la lista no se separa por semestres. */
  section: Section | null;
  /** Solo está en otros planes de la carrera, y no en el vigente. */
  outsidePlan: boolean;
  /** null si no se comparó con un horario. */
  counts: GroupCount | null;
}

/** Materia de un horario con el grupo elegido. */
export interface Entry {
  groupId: number;
  color: string;
  /** Puesto en la lista de materias, que comparte con las que no tienen grupo. Puede haber saltos. */
  position: number;
  subject: Subject;
  group: Group;
}

/** Materia de un horario sin grupo elegido (R170). No sale en el calendario ni suma créditos. */
export interface Ungrouped {
  color: string;
  position: number;
  subject: Subject;
}

/** Bloque personal sin guardar. */
export interface NewBlock extends SlotTime {
  label: string;
  color: string;
}

export interface Block extends NewBlock {
  id: number;
}

/** NORMAL: hasta 17. NEAR: de 18 a 20. FULL: 21. EXCEEDED: más de 21. */
export type CreditStatus = 'NORMAL' | 'NEAR' | 'FULL' | 'EXCEEDED';

/** Lo que se dice de los créditos de un horario, además del total (R172). */
export interface Credits {
  /** Lo decide el servidor. null en un horario de invitado mientras responde, o si no hay conexión. */
  status: CreditStatus | null;
  ungroupedSubjects: number;
  /** Los que sumarían las materias sin grupo. */
  ungroupedCredits: number;
}

/** Todo lo que tiene un horario, para reemplazarlo de una vez. Las materias van en el orden de la lista. */
export interface Contents {
  /** La del horario que se reemplaza. Si ya cambió, el servidor lo rechaza con SCHEDULE_CHANGED. */
  version: number;
  subjects: { subjectId: number; groupId: number | null; color: string }[];
  /** Sin id, o con el de uno que ya no está, se crea un bloque nuevo. */
  blocks: (NewBlock & { id?: number })[];
}

/** Horario tal como lo usan las vistas, guardado en el servidor o en el navegador. */
export interface Schedule {
  id: number | 'guest';
  name: string;
  notes: string;
  semester: Semester;
  readOnly: boolean;
  /** Sube con cada cambio de materias o de bloques. El nombre y las notas no la cambian. */
  version: number;
  /** De las materias con grupo. */
  totalCredits: number;
  maxCredits: number;
  credits: Credits;
  /** Materias con grupo, en orden de `position`. */
  entries: Entry[];
  ungrouped: Ungrouped[];
  blocks: Block[];
}

/** Horario guardado, sin su contenido. */
export interface ScheduleSummary {
  id: number;
  name: string;
  semester: Semester;
  readOnly: boolean;
  totalCredits: number;
  groupCount: number;
  blockCount: number;
  updatedAt: string;
}

/** Dos franjas que se cruzan. El id es null en un bloque que aún no se guarda. */
export interface Conflict {
  day: number;
  first: SlotTime & { kind: 'group' | 'block'; id: number | null; label: string };
  second: SlotTime & { kind: 'group' | 'block'; id: number | null; label: string };
}

/** Validación de un horario de invitado. La API responde más datos; aquí están los que se usan. */
export interface Validation {
  valid: boolean;
  credits: Credits;
  /** Uno por cada par de clases o bloques que se cruzan. */
  conflicts: Conflict[];
  violations: { code: string; message: string }[];
}

/** Resumen de una carga de oferta terminada. */
export interface ImportReport {
  semester: string;
  subjects: number;
  groups: number;
  sessions: number;
  removedGroups: number;
  subjectsWithoutCredits: number;
}

/** Estado de una carga de oferta, que el servidor procesa en segundo plano. */
export type ImportJob =
  | { id: string; status: 'processing' }
  | { id: string; status: 'done'; report: ImportReport; finishedAt: string }
  | { id: string; status: 'failed'; error: string; finishedAt: string };

/** Semestre con el tamaño de su oferta. */
export interface AdminSemester extends Semester {
  subjects: number;
  groups: number;
}

export interface CreditItem {
  internalCode: string;
  credits: number;
}

export type PlanField = 'snies' | 'credits' | 'level' | 'type' | 'prerequisites';

/** Datos de una asignatura que cambiarían en el plan. `before` es null si Nexo no lo tenía. */
export interface PlanSubjectChange {
  line: number;
  code: string;
  name: string;
  changes: { field: PlanField; before: string | number | string[] | null; after: string | number | string[] }[];
}

/** Lo que se puede resolver de más de una forma en un archivo. */
export type PlanCaseKind = 'CREDITS' | 'ZEROS' | 'PREREQUISITE_ZEROS' | 'DUPLICATE' | 'NAME' | 'SELF' | 'CYCLE' | 'LEAVING';

/** La API sugiere una opción y ya la trae elegida; aquí solo se puede elegir otra (R130). */
export interface PlanCase {
  id: string;
  kind: PlanCaseKind;
  /** null si no sale de una línea del archivo. */
  line: number | null;
  code: string;
  name: string;
  message: string;
  options: { value: string; text: string }[];
  suggested: string;
  chosen: string;
}

export interface PlanWarning {
  line: number;
  kind: 'NEW_SUBJECT' | 'NAME' | 'NOT_OFFERED' | 'UNKNOWN_PREREQUISITE';
  message: string;
}

/** Cuántas asignaturas entran al plan, cambian, salen o ya estaban igual. */
export interface PlanTotals {
  added: number;
  changed: number;
  removed: number;
  unchanged: number;
  warnings: number;
}

export interface PlanDetail {
  added: PlanSubjectChange[];
  changed: PlanSubjectChange[];
  warnings: PlanWarning[];
}

/** Qué cambiaría un archivo. Con errores no se carga, y los demás sí. */
export interface PlanPreview {
  /** Posición en la que se envió. */
  file: number;
  /** null si no se sabe a qué plan va. `isNew`: se crea al aplicar. */
  plan: PlanRef & { isNew: boolean } | null;
  totals: PlanTotals;
  cases: PlanCase[];
  /** `line` null: el problema es de todo el archivo. */
  errors: { line: number | null; message: string }[];
  /** Solo viene el del archivo que se pide, o el único que haya. */
  detail: PlanDetail | null;
}

export interface PlansPreview {
  plans: PlanPreview[];
  /** Cuántos planes cambiarían al aplicar. */
  ready: number;
  /** Se devuelve al aplicar: la API comprueba que nada cambió desde la vista previa. */
  token: string;
}

export interface PlansImported {
  plans: (PlanTotals & { plan: PlanRef })[];
  /** Archivos que no se cargaron por tener errores. */
  skipped: number;
}

export type ReportType = 'ERROR_HORARIO' | 'CAMBIO_SALON' | 'INFORMACION_INCORRECTA' | 'FALLO_APP' | 'SUGERENCIA';
export type ReportStatus = 'PENDIENTE' | 'EN_REVISION' | 'RESUELTO' | 'DESCARTADO';

/** Reporte sin enviar. Lo reportado es una asignatura, o un grupo con o sin una de sus sesiones. */
export interface NewReport {
  type: ReportType;
  description: string;
  subjectId?: number;
  groupId?: number;
  session?: { day: number; startHour: number };
  /** Lista cerrada: la API rechaza cualquier otro dato (R050). */
  context: { path: string; appVersion: string; screen: { width: number; height: number } };
}

/** Copia de lo reportado, como estaba en la oferta al enviarlo. */
export interface ReportedOffer {
  kind: 'SUBJECT' | 'GROUP' | 'SESSION';
  semester: string;
  subject: { code: string; name: string };
  group?: { code: string; teacher: string };
  sessions?: (SlotTime & { campus: string | null; room: string })[];
}

/** Reporte tal como lo ve quien lo envió. */
export interface Report {
  id: number;
  type: ReportType;
  description: string;
  target: ReportedOffer | null;
  status: ReportStatus;
  createdAt: string;
  /** Última nota del administrador y su fecha; null si nadie lo ha atendido. */
  note: string | null;
  updatedAt: string | null;
}

/** Lo que ve un administrador. La API no dice quién lo envió. */
export interface AdminReport extends Report {
  context: { path: string; appVersion: string; browser: string; screen: { width: number; height: number } };
  /** Cambia con cada atención; al guardar se envía la que se estaba viendo. */
  version: number;
}

export interface AdminReportDetail extends AdminReport {
  /** `by` es null si el administrador borró su cuenta. */
  events: { from: ReportStatus; to: ReportStatus; note: string; at: string; by: string | null }[];
}

/** Página de una lista; `nextCursor` es null en la última. */
export interface Page<T> {
  total: number;
  nextCursor: number | null;
  items: T[];
}
