import type { Schedule } from '../api/types.ts';
import { sendNotes } from './planner.ts';
import { createStore } from './store.ts';

/** Pausa después de la última tecla antes de guardar, en milisegundos (D189 de la feature 16). */
const PAUSE_MS = 800;

interface Draft {
  text: string;
  /** `written` todavía no se ha enviado; `failed` se envió y no se pudo guardar. */
  status: 'written' | 'saving' | 'saved' | 'failed';
  /** Motivo, si el estado es `failed`. */
  error: string | null;
}

/**
 * Notas escritas en esta visita, por id de horario. Viven fuera de la vista: si no se pudieron guardar, el texto sigue ahí
 * al volver, y las de un horario no pasan a otro.
 */
export const notes = createStore<{ drafts: Record<string, Draft> }>({ drafts: {} });

const timers = new Map<Schedule['id'], ReturnType<typeof setTimeout>>();

function put(id: Schedule['id'], draft: Draft): void {
  notes.set({ drafts: { ...notes.get().drafts, [id]: draft } });
}

/** Anota lo escrito y lo guarda solo, cuando la persona deja de escribir. */
export function writeNote(id: Schedule['id'], text: string): void {
  put(id, { text, status: 'written', error: null });
  clearTimeout(timers.get(id));
  timers.set(id, setTimeout(() => { void saveNote(id); }, PAUSE_MS));
}

/** Guarda ya lo que falte. No lanza: si falla, el estado queda en `failed` con el texto. */
export async function saveNote(id: Schedule['id'], leaving = false): Promise<void> {
  clearTimeout(timers.get(id));
  const draft = notes.get().drafts[id];
  if (!draft || draft.status === 'saved' || draft.status === 'saving') return;
  const saving: Draft = { ...draft, status: 'saving', error: null };
  put(id, saving);
  const outcome = await sendNotes(id, draft.text, leaving)
    .then((): Draft => ({ text: draft.text, status: 'saved', error: null }), (error: Error): Draft => ({ text: draft.text, status: 'failed', error: error.message }));
  // Si se siguió escribiendo, manda lo nuevo, que se guardará en su momento.
  if (notes.get().drafts[id] === saving) put(id, outcome);
}

/** Al dejar de ver unas notas ya guardadas, vuelven a mandar las del horario, que pudieron cambiar en otro equipo. */
export function forgetSavedNote(id: Schedule['id']): void {
  const { [id]: draft, ...others } = notes.get().drafts;
  if (draft?.status === 'saved') notes.set({ drafts: others });
}

/** Guarda todo lo que esté pendiente porque la página se va a cerrar o a ocultar. */
export function saveNotesOnLeave(): void {
  for (const id of Object.keys(notes.get().drafts)) void saveNote(id === 'guest' ? id : Number(id), true);
}
