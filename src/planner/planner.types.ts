// Respuestas de la API de horarios. La interfaz las repite en web/src/api/types.ts: un cambio aquí va también
// allá.

import type { GroupView, SemesterView, SubjectInfo } from '../catalog/catalog.types.js';
import type { OptionStatus } from './domain/evaluation.js';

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
  subject: SubjectInfo;
  group: GroupView;
}

/** Horario completo. Es también la respuesta a cualquier cambio, para no tener que pedirlo otra vez. */
export interface ScheduleView {
  id: number;
  name: string;
  notes: string;
  semester: SemesterView;
  /** Verdadero si su semestre ya no es el activo (HOR-10). */
  readOnly: boolean;
  /** Suma de los créditos registrados; las asignaturas con 0 no aportan (R072). */
  totalCredits: number;
  maxCredits: number;
  createdAt: Date;
  updatedAt: Date;
  /** En el orden en que se agregaron. Cambiar de grupo no mueve la asignatura. */
  entries: ScheduleEntryView[];
  blocks: ScheduleBlockView[];
}

/** Grupo de una asignatura y si se puede elegir en un horario (R035, R036). */
export interface GroupOptionView extends GroupView {
  status: OptionStatus;
  /** Regla que impide elegirlo; null si se puede o si ya es el elegido. */
  reason: string | null;
}

/** Horario sin su contenido, para las listas. */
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
