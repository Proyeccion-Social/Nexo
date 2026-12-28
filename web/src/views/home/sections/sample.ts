import type { Entry, Schedule } from '../../../api/types.ts';

// Nombre, grupo, color y sesiones como [día, hora de inicio]. Todas duran dos horas.
const SUBJECTS: [string, string, string, [number, number][]][] = [
  ['Cálculo', '81', '#CFB9FF', [[1, 8], [3, 8]]], ['Física I', '12', '#ABEBC6', [[2, 10], [4, 10]]],
  ['Química', '05', '#FAE9B7', [[1, 14], [4, 14]]], ['Álgebra', '33', '#D7D1FF', [[3, 10], [5, 8]]],
  ['Inglés I', '02', '#DAFFAA', [[6, 8]]],
];

/** Horario inventado que ilustra la presentación. */
export const SAMPLE: Pick<Schedule, 'entries' | 'blocks'> = {
  entries: SUBJECTS.map(([name, code, color, slots], id): Entry => ({
    groupId: id, color, position: id,
    subject: { id, name, internalCode: '', sniesCode: null, credits: 0, electiveType: null, level: null },
    group: { id, code, teacher: '', semesterId: 0,
      sessions: slots.map(([day, startHour]) => ({ day, startHour, endHour: startHour + 2, campus: null, room: '' })) },
  })),
  blocks: [{ id: 0, label: 'Trabajo', color: '#E8E8E8', day: 5, startHour: 14, endHour: 17 }],
};
