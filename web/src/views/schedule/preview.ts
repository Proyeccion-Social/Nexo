import type { Group, SlotTime, Subject } from '../../api/types.ts';
import { meetings, sessionText, type ItemText } from '../../format/items.ts';
import { stretches } from '../../format/week.ts';

/** Grupo que se dibuja en el calendario sin haberlo elegido. `blocked` dice si una regla impide elegirlo. */
export interface Preview {
  subject: Subject;
  group: Group;
  color: string;
  blocked: boolean;
}

/** Tramo que se dibuja encima del calendario sin estar en el horario. El que se cruza va en rojo. */
export interface Ghost extends SlotTime, ItemText {
  key: string;
  color: string;
  crossed: boolean;
  /** Es de un bloque personal que se está armando. */
  personal?: boolean;
  /** Aclaración que no sale del cruce, como «No se puede». */
  note?: string;
}

/**
 * Tramos de un grupo que se está comparando, con sus clases seguidas en uno solo. `taken` es lo que ocupa el resto del
 * horario. Si el grupo está bloqueado y no se cruza con nada, como cuando pasa el tope de créditos, lo dice con palabras.
 */
export function groupGhosts({ subject, group, color, blocked }: Preview, taken: SlotTime[]): Ghost[] {
  return meetings(group.sessions).flatMap((meeting) => {
    const pieces = stretches(meeting, blocked ? taken : []);
    return pieces.map(({ day, startHour, endHour, crossed, parts }) => ({
      key: `${day}-${startHour}`, day, startHour, endHour, crossed, color,
      // Un tramo dice solo los salones de sus horas.
      ...sessionText(subject.name, group, parts.filter((part) => part.startHour < endHour && startHour < part.endHour)
        .map((part) => ({ ...part, startHour: Math.max(part.startHour, startHour) }))),
      ...(blocked && !pieces.some((piece) => piece.crossed) && { note: 'No se puede' }),
    }));
  });
}
