import type { Group, Schedule, Subject } from '../api/types.ts';

/** Materia de un horario, tenga grupo o no. */
export interface ScheduleSubject {
  subject: Subject;
  color: string;
  /** null si todavía no tiene uno elegido (R170). */
  group: Group | null;
}

/** Todas las materias de un horario, en el orden de la lista. */
export function scheduleSubjects({ entries, ungrouped }: Pick<Schedule, 'entries' | 'ungrouped'>): ScheduleSubject[] {
  return [...entries, ...ungrouped.map((one) => ({ ...one, group: null }))].sort((a, b) => a.position - b.position)
    .map(({ subject, color, group }) => ({ subject, color, group }));
}
