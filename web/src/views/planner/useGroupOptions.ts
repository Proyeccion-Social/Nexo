import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import type { GroupOption, Schedule } from '../../api/types.ts';
import { groupOptions } from '../../state/planner.ts';
import { PATIENCE_MS } from '../../ui/useLate.ts';

/** Grupos de una materia con su estado, y en qué va la solicitud que los trae. */
export interface Options {
  /** `late` es que todavía no llegan y ya pasó un rato: hay que decirlo. */
  status: 'loading' | 'late' | 'ready' | 'failed';
  /** Los de la última respuesta: mientras llega una nueva, la lista no parpadea. */
  groups: GroupOption[];
}

/** Con qué se preguntó. */
interface Asked {
  schedule: Schedule | null;
  campusIds: number[];
}

/** Recién abierta: todavía no hay respuesta ni ha pasado un rato. */
export const WAITING: Options = { status: 'loading', groups: [] };

/**
 * Estado de los grupos de las materias abiertas. Se pide al abrirlas y otra vez cuando cambia el horario o las sedes buscadas,
 * que deciden qué clases se señalan.
 *
 * @param schedule null si la cuenta no tiene ninguno: los grupos llegan como si estuviera vacío.
 */
export function useGroupOptions(subjectIds: number[], schedule: Schedule | null, campusIds: number[]) {
  const [version, redraw] = useReducer((count: number) => count + 1, 0);
  // Lo que se entrega es el mismo objeto mientras no cambie, para que su ficha no se dibuje otra vez.
  const cache = useRef(new Map<number, { options: Options; asked: Asked }>());
  const asking = useMemo((): Asked => ({ schedule, campusIds }), [schedule, campusIds]);

  const load = useCallback((id: number, current: Asked): void => {
    const previous = cache.current.get(id)?.options;
    const answer = (options: Options): void => {
      clearTimeout(patience);
      // Si el horario cambió mientras tanto, esta respuesta ya no sirve.
      if (cache.current.get(id)?.asked !== current) return;
      cache.current.set(id, { options, asked: current });
      redraw();
    };
    const waiting = previous?.status !== 'ready';
    const shown = waiting ? WAITING : previous;
    cache.current.set(id, { options: shown, asked: current });
    // Una que no se había pedido ya se ve en espera: dibujar otra vez para lo mismo frenaría el movimiento al abrirla.
    if (previous && previous !== shown) redraw();
    const patience = waiting ? setTimeout(() => answer({ status: 'late', groups: [] }), PATIENCE_MS) : undefined;
    groupOptions(id, current.campusIds).then((groups) => answer({ status: 'ready', groups }), () => answer({ status: 'failed', groups: [] }));
  }, []);

  const ids = subjectIds.join();
  useEffect(() => {
    for (const id of ids ? ids.split(',').map(Number) : []) {
      const known = cache.current.get(id);
      if (known?.asked !== asking || known.options.status === 'failed') load(id, asking);
    }
  }, [ids, asking, load]);

  const latest = useRef(asking);
  useEffect(() => { latest.current = asking; }, [asking]);
  return {
    /** Cambia cada vez que llega algo. */
    version,
    optionsOf: (id: number): Options => cache.current.get(id)?.options ?? WAITING,
    retry: useCallback((id: number): void => load(id, latest.current), [load]),
  };
}
