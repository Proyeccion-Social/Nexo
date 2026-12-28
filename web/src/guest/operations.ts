import type { Block, Group, NewBlock, Schedule, Subject } from '../api/types.ts';

/** Lo que tiene un horario: lo que se puede deshacer. El nombre y las notas no están. */
export type Content = Pick<Schedule, 'entries' | 'ungrouped' | 'blocks'>;

/** Cambio de una actividad personal completa: todo se aplica junto o no se aplica nada. */
export interface ActivityChange {
  remove: Block[];
  /** Bloques que siguen en su lugar, con otro nombre o color. */
  update: { block: Block; changes: Partial<NewBlock> }[];
  create: NewBlock[];
}

/**
 * Cambio que una vista pide sobre el horario actual, guardado o de invitado. Las notas van aparte (`sendNotes`), porque pueden
 * ser de un horario que ya no está abierto.
 */
export type Operation =
  | { type: 'addGroup'; subject: Subject; group: Group; color: string }
  /** Agrega la materia sin elegirle grupo (R170). */
  | { type: 'addSubject'; subject: Subject; color: string }
  /** También le elige uno a la que no tenía. */
  | { type: 'changeGroup'; subjectId: number; group: Group }
  /** Saca la materia del calendario: queda en el horario, sin grupo. */
  | { type: 'releaseGroup'; subjectId: number }
  | { type: 'recolorSubject'; subjectId: number; color: string }
  | { type: 'removeSubject'; subjectId: number }
  | { type: 'updateBlock'; blockId: number; changes: Partial<NewBlock> }
  | { type: 'changeActivity'; change: ActivityChange }
  /** Deja el horario como en `content`. `version` es la que tiene ahora: si ya cambió en otra ventana, se rechaza. */
  | { type: 'restore'; content: Content; version: number }
  | { type: 'setNotes'; notes: string };

/** Bloques de un horario después de cambiar una actividad. Los nuevos van al final y sin id. Lo que ya no está se pasa por alto. */
export function changedBlocks(blocks: Block[], { remove, update, create }: ActivityChange): (NewBlock & { id?: number })[] {
  const kept = blocks.filter(({ id }) => !remove.some((block) => block.id === id))
    .map((block) => ({ ...block, ...update.find((one) => one.block.id === block.id)?.changes }));
  return [...kept, ...create];
}
