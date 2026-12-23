import { RuleViolation } from './errors.js';
import { scheduleName } from './schedule.js';

/** Horarios que un estudiante puede tener en un mismo semestre (HOR-08). */
export const MAX_SCHEDULES = 5;

/** Horario vacío que aún no se guarda. */
export interface NewSchedule {
  semesterId: number;
  name: string;
  notes: string;
}

/** Cupo de horarios de un estudiante en un semestre (HOR-08). Solo sabe cuántos hay, no qué contienen. */
export class SemesterPlan {
  constructor(
    private readonly semester: { id: number; code: string },
    private readonly scheduleCount: number,
  ) {}

  /**
   * Prepara un horario nuevo. Lanza RuleViolation si el cupo está lleno e InvalidValue si el nombre queda
   * vacío.
   */
  open(name: string, notes = ''): NewSchedule {
    if (this.scheduleCount >= MAX_SCHEDULES) {
      throw new RuleViolation('SCHEDULE_LIMIT_REACHED',
        `Ya tienes ${MAX_SCHEDULES} horarios en el semestre ${this.semester.code}; elimina uno para crear otro`);
    }
    return { semesterId: this.semester.id, name: scheduleName(name), notes };
  }
}
