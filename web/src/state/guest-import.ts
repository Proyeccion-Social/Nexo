import { api, ApiError } from '../api/client.ts';
import type { Semester, User } from '../api/types.ts';
import { clearGuest, hasGuestSchedule, readGuest } from '../guest/guest.ts';
import { forgetSavedNote, saveNote } from './notes.ts';
import { offer } from './offer.ts';
import { forgetHistory } from './history.ts';
import { contentsOf, loadPlanner, planner, rememberSchedule } from './planner.ts';
import { session } from './session.ts';
import { createStore } from './store.ts';

/** Horario que se está llenando y su cuenta. Si la página se cierra a la mitad, por aquí se sabe cuál quedó incompleto. */
const UNFINISHED_KEY = 'nexo.guestImport';

/** Paso del horario de invitado a la cuenta (D187 de la feature 16). `error` es el motivo cuando el estado es `failed`. */
export const guestImport = createStore<{ status: 'idle' | 'saving' | 'saved' | 'failed'; error: string | null }>({ status: 'idle', error: null });

let running: Promise<void> = Promise.resolve();

/** Desde aquí se guarda en la cuenta lo armado como invitado cada vez que entra alguien con el correo confirmado. */
export function startGuestImport(): void {
  let last: string | null = null;
  const check = (): void => {
    const { user } = session.get();
    const { semester } = offer.get();
    const now = user?.emailVerified && semester ? user.id : null;
    if (now === last) return;
    last = now;
    if (now) running = saveGuest(user!, semester!);
    else guestImport.set({ status: 'idle', error: null });
  };
  session.subscribe(check);
  offer.subscribe(check);
  check();
}

/** Abre el horario con el que se va a trabajar, después de guardar el de invitado si hacía falta. `wanted`, como en `loadPlanner`. */
export async function openPlanner(wanted?: number): Promise<void> {
  await running;
  await loadPlanner(wanted);
}

/** Vuelve a intentar después de una falla. */
export async function retryGuestImport(): Promise<void> {
  const { user } = session.get();
  const { semester } = offer.get();
  if (!user || !semester || guestImport.get().status === 'saving') return;
  running = saveGuest(user, semester);
  await openPlanner();
}

/** No lanza: el resultado queda en `guestImport`. */
async function saveGuest(user: User, semester: Semester): Promise<void> {
  if (!hasGuestSchedule(semester) && !unfinished(user)) return;
  guestImport.set({ status: 'saving', error: null });
  // El que se estaba viendo era el de invitado: hasta que se abra uno de la cuenta no hay ninguno.
  planner.set({ status: 'loading' });
  try {
    // Lo último que se escribió puede no haberse guardado todavía.
    await saveNote('guest');
    const saved = await withLock(() => copyToAccount(user, semester));
    guestImport.set({ status: saved ? 'saved' : 'idle' });
  } catch (error) {
    guestImport.set({ status: 'failed', error: (error as Error).message });
  }
}

/** Dos pestañas abiertas no lo guardan dos veces. */
const withLock = <T>(work: () => Promise<T>): Promise<T> =>
  (navigator.locks ? navigator.locks.request(UNFINISHED_KEY, work) as Promise<T> : work());

/** Copia el horario de invitado en uno nuevo. Devuelve `false` si no había nada que copiar. */
async function copyToAccount(user: User, semester: Semester): Promise<boolean> {
  const abandoned = unfinished(user);
  if (abandoned) await discard(abandoned);
  if (!hasGuestSchedule(semester)) return false;
  const guest = readGuest(semester);
  const { id: created, version } = await api.createSchedule('Mi horario', guest.notes);
  const id = created as number;
  localStorage.setItem(UNFINISHED_KEY, JSON.stringify({ userId: user.id, id }));
  try {
    // Los ids de los bloques son de este navegador: en la cuenta reciben otros.
    await api.replaceContents(id, contentsOf({ ...guest, blocks: guest.blocks.map(({ id: _own, ...block }) => block) }, version));
  } catch (error) {
    // Si tampoco se puede borrar, queda anotado y se borra en el próximo intento.
    await discard(id).catch(() => {});
    throw error;
  }
  rememberSchedule(id);
  // En este orden: si la página se cierra aquí, lo peor que pasa es que se guarde otra vez, no que se pierda.
  localStorage.removeItem(UNFINISHED_KEY);
  clearGuest(guest);
  forgetSavedNote('guest');
  forgetHistory('guest');
  return true;
}

/** Id del horario que quedó a medias en esa cuenta, o null. */
function unfinished(user: User): number | null {
  try {
    const { userId, id } = JSON.parse(localStorage.getItem(UNFINISHED_KEY) ?? '{}') as { userId?: string; id?: number };
    return userId === user.id && id ? id : null;
  } catch {
    return null;
  }
}

async function discard(id: number): Promise<void> {
  await api.deleteSchedule(id).catch((error: unknown) => {
    // Si ya no está, no hay nada que borrar.
    if (!(error instanceof ApiError && error.status === 404)) throw error;
  });
  localStorage.removeItem(UNFINISHED_KEY);
}
