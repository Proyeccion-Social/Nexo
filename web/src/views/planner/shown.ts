import type { SlotTime } from '../../api/types.ts';
import { createStore } from '../../state/store.ts';
import type { Preview } from '../schedule/preview.ts';

/** Bloque personal que se está armando. */
export interface Draft {
  label: string;
  color: string;
  slots: SlotTime[];
  /** Bloques que reemplaza. Mientras se editan, el calendario muestra las horas nuevas y no las de ellos. */
  blockIds: number[];
  /** Ya se revisó y se está guardando. Desde que llega el horario nuevo hasta que se cierra el formulario, no se cruza consigo mismo. */
  saving: boolean;
}

/** Lo que el calendario muestra sin que esté en el horario. */
interface Shown {
  /** Grupo bajo el cursor. El color lo pone el calendario, porque depende del horario. */
  preview: Omit<Preview, 'color'> | null;
  /** Grupo de «Ver en mi horario» (D243). Se queda hasta que se elige o se vuelve, y tiene prioridad sobre `preview`. */
  held: Omit<Preview, 'color'> | null;
  /** Color en prueba. `key` es `subjectKey` de la materia o la clave de la actividad. */
  trial: { key: string; color: string } | null;
  draft: Draft | null;
}

const NOTHING: Shown = { preview: null, held: null, trial: null, draft: null };

/**
 * Va aparte del estado del planificador para que pasar el cursor por un grupo o por un color dibuje otra vez solo el
 * calendario, y no todas las fichas.
 */
export const shown = createStore<Shown>(NOTHING);

/** Al salir del planificador no queda nada a medias. */
export const showNothing = (): void => shown.set(NOTHING);

/** Identifica una materia entre lo que se dibuja en el calendario; las actividades tienen su propia clave. */
export const subjectKey = (subjectId: number): string => `s${subjectId}`;
