import type { Group, Schedule, SlotTime } from '../api/types.ts';

/**
 * Días y horas que se dibujan de un horario. `toHour` no se incluye: con 18, la última fila es la de las 17.
 */
export interface Week {
  days: number[];
  fromHour: number;
  toHour: number;
}

/** Los siete días. Se muestran todos mientras se arrastra un bloque, para poder soltarlo en cualquiera. */
export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

/**
 * Del primer al último día ocupado, con los libres que queden en medio, o de lunes a viernes si no hay nada. Las horas van
 * de 7 a 18 y se amplían a lo ocupado (R042). Quien la llama decide qué cuenta como ocupado.
 */
export function visibleWeek(slots: SlotTime[]): Week {
  const used = slots.map(({ day }) => day);
  const [first, last] = used.length ? [Math.min(...used), Math.max(...used)] : [1, 5];
  return {
    days: ALL_DAYS.slice(first - 1, last),
    fromHour: Math.min(7, ...slots.map(({ startHour }) => startHour)),
    toHour: Math.max(18, ...slots.map(({ endHour }) => endHour)),
  };
}

/** Horas de la semana que no se usan ningún día. */
export function freeHours({ fromHour, toHour }: Week, slots: SlotTime[]): number[] {
  return Array.from({ length: toHour - fromHour }, (_, index) => fromHour + index)
    .filter((hour) => !slots.some(({ startHour, endHour }) => startHour <= hour && hour < endHour));
}

/** Todo lo que ocupa un horario, más las sesiones de otros grupos que se vayan a mostrar en él. */
export function scheduleSlots(schedule: Pick<Schedule, 'entries' | 'blocks'>, others: Group[] = []): SlotTime[] {
  return [...schedule.entries.flatMap(({ group }) => group.sessions), ...schedule.blocks,
    ...others.flatMap(({ sessions }) => sessions)];
}

/** Tramo de una clase. `crossed` dice si a esas horas ya hay otra cosa. */
export type Stretch<T> = T & { crossed: boolean };

/**
 * Parte una clase en los tramos que coinciden con algo de `taken` y los que no, para pintarlos distinto. Solo sirve para
 * dibujar: si un grupo se puede elegir o no, lo dice el servidor.
 */
export function stretches<T extends SlotTime>(slot: T, taken: SlotTime[]): Stretch<T>[] {
  const parts: Stretch<T>[] = [];
  for (let hour = slot.startHour; hour < slot.endHour; hour++) {
    const crossed = taken.some(({ day, startHour, endHour }) => day === slot.day && startHour <= hour && hour < endHour);
    const last = parts.at(-1);
    if (last?.crossed === crossed) last.endHour = hour + 1;
    else parts.push({ ...slot, startHour: hour, endHour: hour + 1, crossed });
  }
  return parts;
}
