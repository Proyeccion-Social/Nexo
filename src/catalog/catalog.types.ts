export type ElectiveType = 'INTRINSECA' | 'EXTRINSECA' | 'NINGUNA';
export type PlanVersion = 'ANTIGUO' | 'NUEVO';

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

export interface StudyPlanView {
  id: number;
  code: string;
  name: string;
  faculty: string;
  version: PlanVersion;
}

export interface SubjectInfo {
  id: number;
  internalCode: string;
  sniesCode: string | null;
  name: string;
  credits: number;
  /** Tipo de electiva respecto del plan consultado; null si no se indicó plan o no pertenece a él. */
  electiveType: ElectiveType | null;
  level: number | null;
}

export interface SessionView {
  day: number;
  startHour: number;
  endHour: number;
  campus: { id: number; name: string } | null;
  room: string;
}

export interface GroupView {
  id: number;
  code: string;
  teacher: string;
  semesterId: number;
  sessions: SessionView[];
}

export interface OfferedSubject extends SubjectInfo {
  groups: GroupView[];
}

export interface GroupDetail {
  group: GroupView;
  subject: SubjectInfo;
}

export interface OfferSearch {
  semesterId: number;
  q?: string;
  campusId?: number;
  studyPlanId?: number;
  limit: number;
}
