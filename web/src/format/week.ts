import type { Group, Schedule, SlotTime } from '../api/types.ts';

/**
 * Días y horas que se dibujan de un horario. `toHour` no se incluye: con 18, la última fila es la de las 17.
 */
export interface Week {
  days: number[];
  fromHour: number;
  toHour: number;
}

const SUNDAY = 7;

/** De lunes a sábado y de 7 a 18; el domingo y las demás horas aparecen solo si algo los ocupa (R042). */
export function visibleWeek(slots: SlotTime[]): Week {
  const days = [1, 2, 3, 4, 5, 6];
  if (slots.some(({ day }) => day === SUNDAY)) days.push(SUNDAY);
  return {
    days,
    fromHour: Math.min(7, ...slots.map(({ startHour }) => startHour)),
    toHour: Math.max(18, ...slots.map(({ endHour }) => endHour)),
  };
}

/** Todo lo que ocupa un horario, más las sesiones de otros grupos que se vayan a mostrar en él. */
export function scheduleSlots(schedule: Pick<Schedule, 'entries' | 'blocks'>, others: Group[] = []): SlotTime[] {
  return [...schedule.entries.flatMap(({ group }) => group.sessions), ...schedule.blocks,
    ...others.flatMap(({ sessions }) => sessions)];
}
