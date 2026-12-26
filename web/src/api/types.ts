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
}

export interface Group {
  id: number;
  code: string;
  teacher: string;
  semesterId: number;
  sessions: Session[];
}

/** Grupo y si se puede elegir en un horario; `reason` es el mensaje de la regla que lo impide. */
export interface GroupOption extends Group {
  status: OptionStatus;
  reason: string | null;
}

/** Resultado de la búsqueda. Si se filtra por sedes, trae solo los grupos con clase en alguna de ellas. */
export interface OfferedSubject extends Subject {
  groups: Group[];
}

/** Materia de un horario con el grupo elegido. */
export interface Entry {
  groupId: number;
  color: string;
  subject: Subject;
  group: Group;
}

/** Bloque personal sin guardar. */
export interface NewBlock extends SlotTime {
  label: string;
  color: string;
}

export interface Block extends NewBlock {
  id: number;
}

/** Horario tal como lo usan las vistas, guardado en el servidor o en el navegador. */
export interface Schedule {
  id: number | 'guest';
  name: string;
  notes: string;
  semester: Semester;
  readOnly: boolean;
  totalCredits: number;
  maxCredits: number;
  entries: Entry[];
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
