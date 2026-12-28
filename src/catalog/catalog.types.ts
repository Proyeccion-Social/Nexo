/**
 * Tipo de una materia en un plan. NINGUNA es obligatoria. PROPEDEUTICA es opcional para el título de tecnólogo y necesaria
 * para seguir a la ingeniería. Sin registrar es null, nunca NINGUNA (R014).
 */
export type ElectiveType = 'INTRINSECA' | 'EXTRINSECA' | 'NINGUNA' | 'PROPEDEUTICA';

export interface SemesterView {
  id: number;
  code: string;
  active: boolean;
}

export interface CampusView {
  id: number;
  name: string;
  faculty: string;
  address: string | null;
}

/** Una carrera completa, o uno de sus planes de estudio (R011, D169). */
export interface StudyPlanView {
  id: number;
  /** Código de la carrera, con el que abre sus grupos. */
  code: string;
  name: string;
  faculty: string;
  /** Número del plan; null es la carrera completa: lo que le asignan los horarios más todos sus planes. */
  number: number | null;
  /** Si es un plan vigente. La carrera completa nunca lo es. */
  current: boolean;
  /** Último semestre que trae un plan sin terminar; null si está completo. */
  incompleteTo: number | null;
}

export interface StudyPlanListItem extends StudyPlanView {
  /** Sedes donde la carrera tiene clases en el semestre pedido, iguales en todos sus planes. Vacía si no se conoce ninguna. */
  campusIds: number[];
}

export interface SubjectInfo {
  id: number;
  internalCode: string;
  sniesCode: string | null;
  name: string;
  /** 0 es «sin registrar»: no cuenta para el tope del horario. */
  credits: number;
  /**
   * Tipo en los planes consultados; null si no se conoce, no pertenece a ellos o no coinciden. Sin plan solo se sabe que es
   * EXTRINSECA, por la lista común de electivos (D170).
   */
  electiveType: ElectiveType | null;
  /** Semestre en esos planes, con la misma regla. */
  level: number | null;
}

/** Materia de un plan con sus prerrequisitos registrados. Solo informan (RF-2.5); una lista vacía es «sin datos». */
export interface PlanSubjectView extends SubjectInfo {
  prerequisites: PrerequisiteView[];
}

export interface PrerequisiteView {
  id: number;
  internalCode: string;
  name: string;
}

/** Prerrequisitos de una materia en un plan o en una carrera completa. La lista nunca está vacía. */
export interface PlanPrerequisitesView {
  studyPlan: Pick<StudyPlanView, 'id' | 'code' | 'name' | 'number'>;
  prerequisites: PrerequisiteView[];
}

/** Una clase a la semana de un grupo. */
export interface SessionView {
  /** 1 es lunes. */
  day: number;
  startHour: number;
  /** No se incluye: una clase de 6 a 8 deja libre la hora de las 8. */
  endHour: number;
  /** null si los horarios no dicen una sede conocida. */
  campus: { id: number; name: string } | null;
  room: string;
}

/** Carrera que ofrece un grupo (R033). */
export interface ProjectView {
  code: string;
  name: string;
  faculty: string;
}

export interface GroupView {
  id: number;
  /** Con el código de la carrera que lo abre: `020-81`. */
  code: string;
  teacher: string;
  semesterId: number;
  /** null si el código no es de una carrera conocida. */
  project: ProjectView | null;
  sessions: SessionView[];
  /** Tiene un reporte de horario sin cerrar (R054). No dice cuántos ni de quién. */
  openReport: boolean;
}

export interface GroupDetail {
  group: GroupView;
  subject: SubjectInfo;
}
