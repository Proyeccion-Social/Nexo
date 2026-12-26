import { failureText } from '../../format/activity.ts';
import { HalfSaved } from '../../state/activity.ts';
import { send } from '../../state/planner.ts';
import { toast } from '../../ui/Toast.tsx';

/** Por qué falló un cambio, para mostrarlo tal cual. */
export const explain = (error: Error): string => failureText(error.message, error instanceof HalfSaved ? error.days : []);

/**
 * Envía un cambio y avisa el resultado. Si se rechaza, el horario queda como estaba; si ya estaba así, no hay nada que avisar.
 *
 * @returns false solo si se rechazó.
 */
export async function run(operation: Parameters<typeof send>[0], message: string): Promise<boolean> {
  try {
    if (await send(operation)) toast(message);
    return true;
  } catch (error) {
    toast(explain(error as Error), { problem: true });
    return false;
  }
}
