import type { Schedule } from '../api/types.ts';
import type { Content } from '../guest/operations.ts';
import { createStore } from './store.ts';

const HISTORY_KEY = 'nexo.history';
/** Cuántos cambios se pueden deshacer en cada horario. */
const MAX_STEPS = 50;

/** Cambios de un horario. El último de cada lista es el que sigue. */
interface Steps {
  /** La que dejó el último cambio hecho aquí. Con otra, el horario cambió en otra parte y esto ya no vale. */
  version: number;
  undo: Content[];
  redo: Content[];
}
type History = Record<string, Steps>;

/**
 * Lo que se puede deshacer y rehacer, por id de horario (D229). Vive en `sessionStorage`: se conserva al recargar y se borra al
 * cerrar la pestaña del navegador.
 */
export const history = createStore<{ of: History }>({ of: read() });

function read(): History {
  try {
    return (JSON.parse(sessionStorage.getItem(HISTORY_KEY) ?? 'null') as History | null) ?? {};
  } catch {
    return {};
  }
}

function write(of: History): void {
  history.set({ of });
  try {
    sessionStorage.setItem(HISTORY_KEY, JSON.stringify(of));
  } catch {
    // No cabe: se sigue pudiendo deshacer, pero no después de recargar.
    sessionStorage.removeItem(HISTORY_KEY);
  }
}

const NOTHING: Omit<Steps, 'version'> = { undo: [], redo: [] };

/** Pasos de un horario; vacíos si cambió en otra ventana desde el último que se anotó. */
export function stepsOf({ of }: { of: History }, { id, version }: Pick<Schedule, 'id' | 'version'>): Omit<Steps, 'version'> {
  const steps = of[id];
  return steps?.version === version ? steps : NOTHING;
}

const contentOf = ({ entries, ungrouped, blocks }: Schedule): Content => ({ entries, ungrouped, blocks });

/**
 * Anota un cambio que ya se aceptó. `kind` dice si fue uno nuevo, que borra lo que se podía rehacer, o si fue deshacer o rehacer.
 * Si no cambió nada, no anota. Si entre los dos hubo un cambio de otra ventana, lo olvida todo: deshacer borraría lo de allá.
 */
export function record(before: Schedule, after: Schedule, kind: 'change' | 'undo' | 'redo'): void {
  if (after.version === before.version) return;
  const { undo, redo } = stepsOf(history.get(), before);
  const was = contentOf(before);
  const steps = after.version !== before.version + 1 ? NOTHING
    : kind === 'undo' ? { undo: undo.slice(0, -1), redo: [...redo, was] }
      : { undo: [...undo, was].slice(-MAX_STEPS), redo: kind === 'redo' ? redo.slice(0, -1) : [] };
  write({ ...history.get().of, [before.id]: { version: after.version, ...steps } });
}

/** Olvida los cambios de un horario que ya no existe. */
export function forgetHistory(id: Schedule['id']): void {
  const { [id]: gone, ...others } = history.get().of;
  if (gone) write(others);
}

/** Al salir de la cuenta no queda nada de sus horarios en el navegador. Lo del invitado se conserva. */
export function forgetAccountHistory(): void {
  const { guest } = history.get().of;
  write(guest ? { guest } : {});
}
