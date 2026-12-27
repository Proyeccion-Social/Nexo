import { ApiError } from '../../api/client.ts';
import { history, stepsOf } from '../../state/history.ts';
import { planner, redo, send, undo } from '../../state/planner.ts';
import { toast } from '../../ui/Toast.tsx';

/** Avisa que el horario cambió y ofrece deshacerlo, si se puede (R038). */
export function changed(message: string): void {
  const { schedule } = planner.get();
  const reversible = schedule && stepsOf(history.get(), schedule).undo.length > 0;
  toast(message, reversible ? { action: { label: 'Deshacer', run: () => { void goBack(); } } } : {});
}

/**
 * Envía un cambio y avisa el resultado. Si se rechaza, el horario queda como estaba; si ya estaba así, no hay nada que avisar.
 *
 * @returns false solo si se rechazó.
 */
export async function run(operation: Parameters<typeof send>[0], message: string): Promise<boolean> {
  try {
    if (await send(operation)) changed(message);
    return true;
  } catch (error) {
    toast((error as Error).message, { problem: true });
    return false;
  }
}

/** Deshace el último cambio del horario abierto y lo avisa. Si no hay ninguno, no hace nada. */
export const goBack = (): Promise<void> => travel(undo, 'Cambio deshecho.', 'No se deshizo nada');
/** Rehace el último que se deshizo. */
export const goForward = (): Promise<void> => travel(redo, 'Cambio rehecho.', 'No se rehízo nada');

async function travel(step: () => Promise<boolean>, done: string, failed: string): Promise<void> {
  try {
    if (await step()) toast(done);
  } catch (error) {
    const { message } = error as Error;
    const why = error instanceof ApiError && error.code === 'SCHEDULE_CHANGED' ? `${message}. Aquí lo ves como quedó.` : message;
    toast(`${failed}: ${why}`, { problem: true });
  }
}
