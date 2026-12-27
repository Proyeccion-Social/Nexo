import { planner, rememberSchedule } from './planner.ts';
import { endSession, leaveSession, session } from './session.ts';
import { createStore } from './store.ts';
import { movedOn, watchVisits } from './visit.ts';

/** Por qué hay que volver a ingresar, o null. Mientras tenga un motivo se muestra «Ingresar» sobre cualquier vista (D188 de la feature 16). */
export const expired = createStore<{ reason: string | null }>({ reason: null });
const EXPIRED = 'Tu sesión venció. Ingresa de nuevo para seguir donde estabas.';

/**
 * El servidor dejó de aceptar la sesión. El horario que estaba abierto se anota, para volver a él al ingresar.
 *
 * @param replaced la cookie ya es de otra persona, que ingresó en otra pestaña: esta se limpia sin tocar lo de ella (D250).
 */
export function expireSession(replaced = false): void {
  if (replaced || movedOn()) leaveSession();
  else {
    const { schedule } = planner.get();
    if (schedule && schedule.id !== 'guest') rememberSchedule(schedule.id);
    endSession('expired');
  }
  expired.set({ reason: EXPIRED });
}

/** Cuando la sesión termina en otra pestaña, esta también la deja. */
export function followSessions(): void {
  watchVisits((ending) => {
    const had = session.get().user !== null;
    leaveSession();
    if (had && ending === 'expired') expired.set({ reason: EXPIRED });
  });
}
