import { useCallback, useEffect, useReducer, useRef } from 'react';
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

/** Recién abierta: todavía no hay respuesta ni ha pasado un rato. */
export const WAITING: Options = { status: 'loading', groups: [] };

/** Estado de los grupos de las materias abiertas. Se pide al abrirlas y otra vez cuando cambia el horario. */
export function useGroupOptions(subjectIds: number[], schedule: Schedule | null) {
  const [version, redraw] = useReducer((count: number) => count + 1, 0);
  // Lo que se entrega es el mismo objeto mientras no cambie, para que su ficha no se dibuje otra vez.
  const cache = useRef(new Map<number, { options: Options; schedule: Schedule }>());

  const load = useCallback((id: number, current: Schedule): void => {
    const previous = cache.current.get(id)?.options;
    const answer = (options: Options): void => {
      clearTimeout(patience);
      // Si el horario cambió mientras tanto, esta respuesta ya no sirve.
      if (cache.current.get(id)?.schedule !== current) return;
      cache.current.set(id, { options, schedule: current });
      redraw();
    };
    const waiting = previous?.status !== 'ready';
    const shown = waiting ? WAITING : previous;
    cache.current.set(id, { options: shown, schedule: current });
    // Una que no se había pedido ya se ve en espera: dibujar otra vez para lo mismo frenaría el movimiento al abrirla.
    if (previous && previous !== shown) redraw();
    const patience = waiting ? setTimeout(() => answer({ status: 'late', groups: [] }), PATIENCE_MS) : undefined;
    groupOptions(id).then((groups) => answer({ status: 'ready', groups }), () => answer({ status: 'failed', groups: [] }));
  }, []);

  const ids = subjectIds.join();
  useEffect(() => {
    if (!schedule) return;
    for (const id of ids ? ids.split(',').map(Number) : []) {
      const known = cache.current.get(id);
      if (known?.schedule !== schedule || known.options.status === 'failed') load(id, schedule);
    }
  }, [ids, schedule, load]);

  const latest = useRef(schedule);
  useEffect(() => { latest.current = schedule; }, [schedule]);
  return {
    /** Cambia cada vez que llega algo. */
    version,
    optionsOf: (id: number): Options => cache.current.get(id)?.options ?? WAITING,
    retry: useCallback((id: number): void => {
      if (latest.current) load(id, latest.current);
    }, [load]),
  };
}
