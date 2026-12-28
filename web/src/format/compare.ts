import type { Group, Schedule, Subject } from '../api/types.ts';
import { scheduleSubjects, type ScheduleSubject } from './subjects.ts';

/** Materia que no está igual en dos horarios. En cada lado, su grupo; null si está sin grupo, y undefined si no está. */
export interface Difference {
  subject: Subject;
  first?: Group | null;
  second?: Group | null;
}

type Subjects = Pick<Schedule, 'entries' | 'ungrouped'>;

/**
 * Materias que están solo en uno de los dos horarios, o en los dos con distinto grupo (R180), en el orden del primero y después
 * las que solo tiene el segundo. Tener grupo en uno y no en el otro también es una diferencia. Los bloques personales no cuentan.
 */
export function differences(first: Subjects, second: Subjects): Difference[] {
  const [here, there] = [scheduleSubjects(first), scheduleSubjects(second)];
  const same = (id: number) => ({ subject }: ScheduleSubject): boolean => subject.id === id;
  return [
    ...here.flatMap(({ subject, group }) => {
      const other = there.find(same(subject.id));
      if (!other) return [{ subject, first: group }];
      return other.group?.id === group?.id ? [] : [{ subject, first: group, second: other.group }];
    }),
    ...there.filter(({ subject }) => !here.some(same(subject.id))).map(({ subject, group }) => ({ subject, second: group })),
  ];
}

/** Lo que dicen en el calendario las clases que no están igual en el otro horario, por id de materia. */
export const differenceNotes = (found: Difference[]): Map<number, string> => new Map(found.map(({ subject, first, second }) =>
  [subject.id, first === undefined || second === undefined ? 'Solo aquí' : 'Otro grupo']));

/** Una diferencia en palabras, con el nombre de cada horario: «Grupo 020-81 en «Mañanas» y sin grupo en «Tardes»». */
export function differenceText({ first, second }: Difference, names: [string, string]): string {
  const groupOf = (group: Group | null): string => (group ? `grupo ${group.code}` : 'sin grupo');
  if (first === undefined || second === undefined) {
    const at = first === undefined ? 1 : 0;
    return `Solo en «${names[at]}», ${groupOf((at ? second : first) ?? null)}.`;
  }
  const text = `${groupOf(first)} en «${names[0]}» y ${groupOf(second)} en «${names[1]}».`;
  return text[0].toUpperCase() + text.slice(1);
}
