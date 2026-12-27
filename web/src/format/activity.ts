import type { Block, Conflict } from '../api/types.ts';
import { hourRange } from './text.ts';

/**
 * Bloques personales con el mismo nombre y color. Para la persona son una sola actividad que se repite en la semana, aunque
 * en el horario cada hora sea un bloque aparte.
 */
export interface Activity {
  /** Sale del bloque más antiguo, para que sea el mismo aunque se agreguen o se muevan los demás. */
  key: string;
  label: string;
  color: string;
  /** Por día y hora. */
  blocks: Block[];
}

/** Con qué se cruza una hora. `own` es otra hora del mismo bloque que se está armando. */
export const crossingText = (crossing: Conflict['first'] | 'own'): string =>
  (crossing === 'own' ? 'Se cruza con otra hora de este mismo bloque.' : `Se cruza con ${crossing.label}, de ${hourRange(crossing)}.`);

const sameActivity = (a: Pick<Block, 'label' | 'color'>, b: Pick<Block, 'label' | 'color'>): boolean =>
  a.label === b.label && a.color.toUpperCase() === b.color.toUpperCase();

/** Actividades de un horario, en el orden de su primera hora de la semana. */
export function activities(blocks: Block[]): Activity[] {
  const found: Activity[] = [];
  for (const block of [...blocks].sort((a, b) => a.day - b.day || a.startHour - b.startHour)) {
    const known = found.find((activity) => sameActivity(activity, block));
    if (known) known.blocks.push(block);
    else found.push({ key: '', label: block.label, color: block.color, blocks: [block] });
  }
  return found.map((activity) => ({ ...activity, key: `a${Math.min(...activity.blocks.map(({ id }) => id))}` }));
}

/** Actividad a la que pertenece un bloque del mismo horario. */
export const activityOf = (blocks: Block[], block: Block): Activity =>
  activities(blocks).find(({ blocks: own }) => own.some(({ id }) => id === block.id))!;
