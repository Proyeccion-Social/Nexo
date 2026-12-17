import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Conflict, Evaluation } from './planner-rules.js';

export type PlannerErrorCode =
  | 'SCHEDULE_LIMIT_REACHED'
  | 'CREDIT_LIMIT_EXCEEDED'
  | 'SCHEDULE_CONFLICT'
  | 'SUBJECT_ALREADY_IN_SCHEDULE'
  | 'SEMESTER_CLOSED'
  | 'GROUP_NOT_IN_SEMESTER';

/** 409 con un código estable para que la interfaz pueda reaccionar a cada regla. */
export class PlannerRuleException extends ConflictException {
  constructor(code: PlannerErrorCode, message: string, conflicts?: Conflict[]) {
    super({ statusCode: 409, error: 'Conflict', code, message, ...(conflicts?.length ? { conflicts } : {}) });
  }
}

export function rejectIfInvalid(evaluation: Evaluation): void {
  const [first] = evaluation.violations;
  if (!first) return;
  throw new PlannerRuleException(first.code, first.message,
    first.code === 'SCHEDULE_CONFLICT' ? evaluation.conflicts : undefined);
}

export function assertHourRange(startHour: number, endHour: number): void {
  if (startHour >= endHour) throw new BadRequestException('La hora de inicio debe ser menor que la de fin');
}
