import { createContext, useContext } from 'react';
import type { Group, Schedule, Subject } from '../../api/types.ts';
import type { Options } from './useGroupOptions.ts';

/** Lo que comparten la búsqueda y la tabla: el horario actual, elegir un grupo y ver cómo quedaría. */
export interface Planning {
  schedule: Schedule | null;
  optionsOf: (subjectId: number) => Options;
  retry: (subjectId: number) => void;
  /** Cambia de grupo si la materia ya está en el horario; si no, la agrega. */
  choose: (subject: Subject, group: Group, reason?: string | null) => void;
  showPreview: (subject: Subject, group: Group, blocked: boolean) => void;
  hidePreview: () => void;
}

export const PlanningContext = createContext<Planning | null>(null);

/** Solo funciona dentro del planificador, que es quien provee el contexto. */
export function usePlanning(): Planning {
  return useContext(PlanningContext)!;
}
