import type { Conflict, Schedule } from '../api/types.ts';
import { activityOf } from './activity.ts';
import { daysByHours } from './groupCard.ts';

/** Una materia o un bloque personal con el que se cruza un grupo. */
export interface Crossing {
  key: string;
  name: string;
  /** null si ya no está en el horario. */
  color: string | null;
  /** «Mar y Jue, 16:00 a 18:00»; con horas distintas, cada una se dice una vez y se separan con un punto. */
  when: string;
}

type Side = Conflict['first'];

/** De quién es ese lado del cruce. Los días de un bloque personal son una sola actividad, como en «Mis materias». */
function owner({ kind, id, label, startHour, endHour }: Side, day: number, { entries, blocks }: Pick<Schedule, 'entries' | 'blocks'>): Omit<Crossing, 'when'> {
  if (kind === 'block') {
    // En un horario de invitado el servidor no conoce el id de los bloques: se reconocen por su hora.
    const block = blocks.find((one) => (id === null ? one.label === label && one.day === day && one.startHour === startHour && one.endHour === endHour : one.id === id));
    if (!block) return { key: `b${id ?? label}`, name: label, color: null };
    const { key, color } = activityOf(blocks, block);
    return { key, name: block.label, color };
  }
  const entry = entries.find(({ group }) => group.id === id);
  return { key: `g${id}`, name: entry?.subject.name ?? label, color: entry?.color ?? null };
}

/**
 * Los cruces de un grupo que no se puede elegir, uno por materia o bloque y no uno por clase (R036). Las horas son las de lo que ya está
 * en el horario, que es lo que se ve en el calendario.
 */
export function crossings(conflicts: Conflict[], groupId: number, schedule: Pick<Schedule, 'entries' | 'blocks'>): Crossing[] {
  const found = new Map<string, { who: Omit<Crossing, 'when'>; slots: Side[] }>();
  for (const { day, first, second } of conflicts) {
    const other = first.kind === 'group' && first.id === groupId ? second : first;
    const who = owner(other, day, schedule);
    const known = found.get(who.key) ?? { who, slots: [] };
    known.slots.push({ ...other, day });
    found.set(who.key, known);
  }
  return [...found.values()].map(({ who, slots }) => ({ ...who, when: daysByHours(slots).map(({ days, hours }) => `${days}, ${hours}`).join(' · ') }));
}
