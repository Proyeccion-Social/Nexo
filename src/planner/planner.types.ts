// Respuestas de la API de horarios. La interfaz las repite en web/src/api/types.ts: un cambio aquí va también
// allá.

import type { LocatedSessionView } from '../catalog/campus-status.js';
import type { GroupView, SemesterView, SubjectInfo } from '../catalog/catalog.types.js';
import type { CreditSummary } from './domain/credits.js';
import type { RuleCode } from './domain/errors.js';
import type { Conflict, GroupCount, OptionStatus } from './domain/evaluation.js';

/** Bloque personal ya guardado. */
export interface ScheduleBlockView {
  id: number;
  label: string;
  day: number;
  startHour: number;
  endHour: number;
  color: string;
}

/** Asignatura del horario con el grupo elegido y todo lo que se muestra de ellos. */
export interface ScheduleEntryView {
  groupId: number;
  color: string;
  /** Puesto en la lista de materias, que comparte con las que no tienen grupo. Puede haber saltos. */
  position: number;
  subject: SubjectInfo;
  group: GroupView;
}

/** Materia del horario sin grupo elegido (R170). No sale en el calendario ni suma créditos. */
export interface UngroupedSubjectView {
  color: string;
  position: number;
  subject: SubjectInfo;
}

/** Horario completo. Es también la respuesta a cualquier cambio, para no tener que pedirlo otra vez. */
export interface ScheduleView {
  id: number;
  name: string;
  notes: string;
  semester: SemesterView;
  /** Verdadero si su semestre ya no es el activo (HOR-10). */
  readOnly: boolean;
  /** Sube con cada cambio de materias o bloques. Se envía al reemplazar el contenido (D223). */
  version: number;
  /** Créditos de las materias con grupo; las que tienen 0 no aportan (R072). */
  totalCredits: number;
  maxCredits: number;
  credits: CreditSummary;
  createdAt: Date;
  updatedAt: Date;
  /** Materias con grupo, por su puesto. Cambiar de grupo no mueve la asignatura. */
  entries: ScheduleEntryView[];
  ungrouped: UngroupedSubjectView[];
  blocks: ScheduleBlockView[];
}

/** Grupo de una asignatura y si se puede elegir en un horario (R035, R036). */
export interface GroupOptionView extends GroupView {
  sessions: LocatedSessionView[];
  status: OptionStatus;
  /** Regla que impide elegirlo; null si se puede o si ya es el elegido. */
  reason: string | null;
  /** Código de esa regla; null si se puede o si ya es el elegido. */
  blockedBy: RuleCode | null;
  /** Con qué se cruza; vacío si la regla es otra. */
  conflicts: Conflict[];
}

/** Cuántos grupos de una materia se pueden elegir en un horario (R174). */
export interface SelectableView extends GroupCount {
  subjectId: number;
}

/** Horario sin su contenido, para las listas. Los créditos y los grupos no cuentan las materias sin grupo. */
export interface ScheduleSummary {
  id: number;
  name: string;
  semester: SemesterView;
  readOnly: boolean;
  totalCredits: number;
  groupCount: number;
  blockCount: number;
  updatedAt: Date;
}
