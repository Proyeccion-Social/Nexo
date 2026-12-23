import { useEffect, useReducer, useRef } from 'react';
import type { GroupOption, Schedule } from '../../api/types.ts';
import { groupOptions } from '../../state/planner.ts';

/** Grupos de una materia con su estado, y en qué va la solicitud que los trae. */
export interface Options {
  status: 'loading' | 'ready' | 'failed';
  /** Los de la última respuesta: mientras llega una nueva, la lista no parpadea. */
  groups: GroupOption[];
}

const WAITING: Options = { status: 'loading', groups: [] };

/** Estado de los grupos de las materias abiertas. Se pide al abrirlas y otra vez cuando cambia el horario. */
export function useGroupOptions(subjectIds: number[], schedule: Schedule | null) {
  const [, redraw] = useReducer((count: number) => count + 1, 0);
  const cache = useRef(new Map<number, Options & { schedule: Schedule }>());

  function load(id: number, current: Schedule): void {
    const previous = cache.current.get(id);
    const answer = (options: Options) => {
      // Si el horario cambió mientras tanto, esta respuesta ya no sirve.
      if (cache.current.get(id)?.schedule !== current) return;
      cache.current.set(id, { ...options, schedule: current });
      redraw();
    };
    cache.current.set(id, { status: previous?.status === 'ready' ? 'ready' : 'loading', groups: previous?.groups ?? [], schedule: current });
    groupOptions(id).then((groups) => answer({ status: 'ready', groups }), () => answer({ status: 'failed', groups: [] }));
  }

  const ids = subjectIds.join();
  useEffect(() => {
    if (!schedule) return;
    for (const id of ids ? ids.split(',').map(Number) : []) {
      const known = cache.current.get(id);
      if (known?.schedule !== schedule || known.status === 'failed') load(id, schedule);
    }
    redraw();
  }, [ids, schedule]);

  return {
    optionsOf: (id: number): Options => cache.current.get(id) ?? WAITING,
    retry: (id: number): void => {
      if (!schedule) return;
      load(id, schedule);
      redraw();
    },
  };
}
