import type { Conflict } from './evaluation.js';

/**
 * Código de cada regla. La API lo envía para que un cliente la reconozca sin leer el mensaje: los mensajes
 * pueden cambiar, los códigos no.
 */
export type RuleCode =
  | 'SCHEDULE_LIMIT_REACHED'
  | 'CREDIT_LIMIT_EXCEEDED'
  | 'SCHEDULE_CONFLICT'
  | 'SUBJECT_ALREADY_IN_SCHEDULE'
  | 'SUBJECT_LIMIT_REACHED'
  | 'SEMESTER_CLOSED'
  | 'GROUP_NOT_IN_SEMESTER'
  | 'SCHEDULE_CHANGED';

/** El cambio pedido incumple una regla del horario. */
export class RuleViolation extends Error {
  /** @param conflicts Cruces que causaron el rechazo; vacío si la regla incumplida es otra. */
  constructor(readonly code: RuleCode, message: string, readonly conflicts: Conflict[] = []) {
    super(message);
  }
}

/** El cambio se refiere a algo que no está en el horario. */
export class NotInSchedule extends Error {}

/** Un dato del cambio no tiene sentido por sí solo, sin mirar el horario. */
export class InvalidValue extends Error {}
