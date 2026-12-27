import { api } from '../api/client.ts';
import type { Conflict, Schedule, SlotTime } from '../api/types.ts';
import { MAX_BLOCKS } from '../guest/limits.ts';

// Nombre con el que viajan las horas que se revisan, para reconocerlas en la respuesta: todavía no tienen id.
const DRAFT = 'nexo:hora:';

/** Con qué se cruza una hora: algo del horario, u otra hora del mismo bloque que se está armando (`own`). */
export type Crossing = Conflict['first'] | 'own';

/**
 * Pregunta al servidor si unas horas caben en el horario y, por cada una, devuelve con qué se cruza o null. `replaced` son los
 * bloques que se van a reemplazar, que no cuentan. Lanza si no hay conexión o si con ellas se pasa del máximo de bloques.
 */
export async function checkHours({ entries, blocks }: Schedule, replaced: number[], hours: SlotTime[]): Promise<(Crossing | null)[]> {
  const others = blocks.filter(({ id }) => !replaced.includes(id));
  if (others.length + hours.length > MAX_BLOCKS) {
    throw new Error(`Un horario puede tener hasta ${MAX_BLOCKS} bloques personales, contando cada hora de cada día. Quita alguno.`);
  }
  if (hours.length === 0) return [];
  const slot = ({ day, startHour, endHour }: SlotTime, label: string) => ({ label, day, startHour, endHour });
  const { conflicts } = await api.validate({
    // Las materias sin grupo no ocupan ninguna hora.
    groupIds: entries.map(({ groupId }) => groupId), subjectIds: [],
    blocks: [...others.map((block) => slot(block, block.label)), ...hours.map((hour, index) => slot(hour, DRAFT + index))],
  });
  return hours.map((_hour, index) => {
    const conflict = conflicts.find(({ first, second }) => [first.label, second.label].includes(DRAFT + index));
    if (!conflict) return null;
    const other = conflict.first.label === DRAFT + index ? conflict.second : conflict.first;
    return other.label.startsWith(DRAFT) ? 'own' : other;
  });
}
