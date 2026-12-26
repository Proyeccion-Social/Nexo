import type { Block, Group, NewBlock, Subject } from '../api/types.ts';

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
  | { type: 'changeGroup'; subjectId: number; group: Group }
  | { type: 'recolorGroup'; groupId: number; color: string }
  | { type: 'removeGroup'; groupId: number }
  | { type: 'updateBlock'; blockId: number; changes: Partial<NewBlock> }
  | { type: 'changeActivity'; change: ActivityChange }
  | { type: 'setNotes'; notes: string };
