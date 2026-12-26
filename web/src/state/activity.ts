import { api } from '../api/client.ts';
import type { Block, Conflict, NewBlock, Schedule, SlotTime } from '../api/types.ts';
import { MAX_BLOCKS } from '../guest/limits.ts';
import type { ActivityChange } from '../guest/operations.ts';

// Nombre con el que viajan las horas que se revisan, para reconocerlas en la respuesta: todavía no tienen id.
const DRAFT = 'nexo:hora:';

/** Con qué se cruza una hora: algo del horario, u otra hora del mismo bloque que se está armando (`own`). */
export type Crossing = Conflict['first'] | 'own';

/** Un cambio de varios bloques falló y tampoco se pudo deshacer completo. `days` son los que quedaron cambiados. */
export class HalfSaved extends Error {
  readonly days: number[];

  constructor(message: string, days: number[]) {
    super(message);
    this.days = days;
  }
}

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
  const { conflicts } = await api.validate(entries.map(({ groupId }) => groupId),
    [...others.map((block) => slot(block, block.label)), ...hours.map((hour, index) => slot(hour, DRAFT + index))]);
  return hours.map((_hour, index) => {
    const conflict = conflicts.find(({ first, second }) => [first.label, second.label].includes(DRAFT + index));
    if (!conflict) return null;
    const other = conflict.first.label === DRAFT + index ? conflict.second : conflict.first;
    return other.label.startsWith(DRAFT) ? 'own' : other;
  });
}

/** Lo que se guarda de un bloque; sin su id, que lo pone el servidor. */
const plain = ({ label, color, day, startHour, endHour }: Block): NewBlock => ({ label, color, day, startHour, endHour });

/** Algo que ya quedó guardado y cómo se devuelve. */
interface Done {
  day: number;
  undo: () => Promise<Schedule>;
}

/**
 * Guarda una actividad en un horario de la cuenta. El servidor recibe los bloques de uno en uno, así que primero borra,
 * luego cambia y al final crea: en ese orden, los bloques de la misma actividad no se cruzan entre ellos. Si algo falla,
 * deshace lo que alcanzó a guardar y lanza el motivo; si tampoco se puede deshacer, lanza `HalfSaved`.
 *
 * `show` recibe el horario como haya quedado, también cuando falla: los bloques que se vuelven a crear tienen otro id.
 */
export async function saveActivity(id: number, { remove, update, create }: ActivityChange, show: (schedule: Schedule) => void): Promise<void> {
  const done: Done[] = [];
  let latest: Schedule | null = null;
  try {
    for (const block of remove) {
      latest = await api.removeBlock(id, block.id);
      done.push({ day: block.day, undo: () => api.addBlock(id, plain(block)) });
    }
    for (const { block, changes } of update) {
      latest = await api.updateBlock(id, block.id, changes);
      done.push({ day: block.day, undo: () => api.updateBlock(id, block.id, plain(block)) });
    }
    for (const block of create) {
      const { blocks }: Schedule = latest = await api.addBlock(id, block);
      // El servidor numera los bloques en orden: el nuevo es el mayor.
      const added = Math.max(...blocks.map((one) => one.id));
      done.push({ day: block.day, undo: () => api.removeBlock(id, added) });
    }
  } catch (reason) {
    try {
      while (done.length) {
        latest = await done.at(-1)!.undo();
        done.pop();
      }
    } catch { /* lo que sigue en `done` no se pudo deshacer */ }
    if (latest) show(latest);
    const days = [...new Set(done.map(({ day }) => day))].sort((a, b) => a - b);
    throw days.length ? new HalfSaved((reason as Error).message, days) : reason;
  }
  if (latest) show(latest);
}
