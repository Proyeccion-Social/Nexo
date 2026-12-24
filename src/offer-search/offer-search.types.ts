import type { GroupView, SemesterView, SessionView, SubjectInfo } from '../catalog/catalog.types.js';
import type { CampusStatus } from './offer-search-rules.js';

/** Proyecto curricular que ofrece un grupo (R033). */
export interface ProjectView {
  code: string;
  name: string;
  faculty: string;
}

export interface SearchSessionView extends SessionView {
  campusStatus: CampusStatus | null;
}

export interface SearchGroupView extends GroupView {
  project: ProjectView | null;
  sessions: SearchSessionView[];
  /** Tiene un reporte de horario sin cerrar (R054). No dice cuántos ni de quién. */
  openReport: boolean;
}

export interface SearchSubjectView extends SubjectInfo {
  groups: SearchGroupView[];
}

export interface OfferSearchResult {
  semester: SemesterView;
  totals: { subjects: number; groups: number };
  nextCursor: string | null;
  items: SearchSubjectView[];
}
