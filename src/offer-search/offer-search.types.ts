import type { LocatedSessionView } from '../catalog/campus-status.js';
import type { GroupView, SemesterView, SubjectInfo } from '../catalog/catalog.types.js';
import type { GroupCount } from '../planner/domain/evaluation.js';
import type { Section } from './offer-search-rules.js';

export interface SearchGroupView extends GroupView {
  sessions: LocatedSessionView[];
}

export interface SearchSubjectView extends SubjectInfo {
  section: Section | null;
  /** Solo está en otros planes de la carrera, y no en el vigente (R033). Su `section` es UNPLACED. */
  outsidePlan: boolean;
  /** Solo los que cumplen los filtros. */
  groups: SearchGroupView[];
  /** Sobre todos los grupos de la materia en el semestre, cumplan o no los filtros; null si no se pidió (R174). */
  counts: GroupCount | null;
}

export interface OfferSearchResult {
  semester: SemesterView;
  totals: { subjects: number; groups: number };
  nextCursor: string | null;
  items: SearchSubjectView[];
}
