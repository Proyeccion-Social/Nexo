import { planner, rememberSchedule } from './planner.ts';
import { endSession } from './session.ts';
import { createStore } from './store.ts';

/** Por qué hay que volver a ingresar, o null. Mientras tenga un motivo se muestra «Ingresar» sobre cualquier vista (D188 de la feature 16). */
export const expired = createStore<{ reason: string | null }>({ reason: null });

/** El servidor dejó de aceptar la sesión. El horario que estaba abierto se anota, para volver a él al ingresar. */
export function expireSession(): void {
  const { schedule } = planner.get();
  if (schedule && schedule.id !== 'guest') rememberSchedule(schedule.id);
  endSession();
  expired.set({ reason: 'Tu sesión venció. Ingresa de nuevo para seguir donde estabas.' });
}
