import type { SlotTime } from './time-slot.js';

/**
 * Reglas que se revisan con solo mirar el contenido de un horario. Las otras de RuleCode dependen de cuántos
 * horarios hay (SCHEDULE_LIMIT_REACHED) o del semestre (SEMESTER_CLOSED).
 */
export type ViolationCode =
  | 'SCHEDULE_CONFLICT'
  | 'CREDIT_LIMIT_EXCEEDED'
  | 'SUBJECT_ALREADY_IN_SCHEDULE'
  | 'GROUP_NOT_IN_SEMESTER';

/** Grupo o bloque que participa en un cruce, con el nombre que ve la persona. */
export interface SlotRef {
  kind: 'group' | 'block';
  /** Id del grupo ofertado o del bloque; null si el bloque aún no se guarda. */
  id: number | null;
  label: string;
}

/** Dos franjas del mismo día que se pisan. Cada una conserva su horario completo, no solo el tramo común. */
export interface Conflict {
  day: number;
  first: SlotRef & SlotTime;
  second: SlotRef & SlotTime;
}

/** Regla incumplida, con un mensaje listo para mostrar. */
export interface Violation {
  code: ViolationCode;
  message: string;
}

/** Resultado de revisar un horario completo. */
export interface Evaluation {
  valid: boolean;
  /** Suma de los créditos registrados; las asignaturas con 0 no aportan (R072). */
  totalCredits: number;
  maxCredits: number;
  /** Detalle de la violación SCHEDULE_CONFLICT: un elemento por cada par que se cruza. */
  conflicts: Conflict[];
  violations: Violation[];
}

/** CHOSEN: es el grupo actual. AVAILABLE: se puede elegir. BLOCKED: una regla lo impide. */
export type OptionStatus = 'CHOSEN' | 'AVAILABLE' | 'BLOCKED';

/** Si un grupo se puede elegir para su asignatura (R035, R036). */
export interface GroupOption {
  groupId: number;
  status: OptionStatus;
  /** Mensaje de la regla que lo impide; null si no está bloqueado. */
  reason: string | null;
}
