import type { Group, NewBlock, Subject } from '../api/types.ts';

/** Cambio que una vista pide sobre el horario actual, guardado o de invitado. */
export type Operation =
  | { type: 'addGroup'; subject: Subject; group: Group; color: string }
  | { type: 'changeGroup'; subjectId: number; group: Group }
  | { type: 'recolorGroup'; groupId: number; color: string }
  | { type: 'removeGroup'; groupId: number }
  | { type: 'addBlock'; block: NewBlock }
  | { type: 'updateBlock'; blockId: number; changes: Partial<NewBlock> }
  | { type: 'removeBlock'; blockId: number }
  | { type: 'setNotes'; notes: string };
