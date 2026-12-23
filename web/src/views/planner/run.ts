import type { Operation } from '../../guest/operations.ts';
import { send } from '../../state/planner.ts';
import { toast } from '../../ui/Toast.tsx';

/** Envía un cambio y avisa el resultado. Si se rechaza, el horario queda como estaba. */
export async function run(operation: Operation, message: string): Promise<boolean> {
  try {
    await send(operation);
    toast(message);
    return true;
  } catch (error) {
    toast((error as Error).message, { problem: true });
    return false;
  }
}
