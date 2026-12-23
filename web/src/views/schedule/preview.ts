import type { Group, Subject } from '../../api/types.ts';

/**
 * Grupo que se dibuja en el calendario sin haberlo elegido. Si una regla impide elegirlo, `blocked` lo pinta en
 * rojo.
 */
export interface Preview {
  subject: Subject;
  group: Group;
  color: string;
  blocked: boolean;
}
