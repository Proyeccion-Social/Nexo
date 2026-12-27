import { createContext, useContext } from 'react';
import type { Conflict, Group, Subject } from '../../api/types.ts';
import type { Activity } from '../../format/activity.ts';

/** Grupo que se quiere ver en el horario antes de elegirlo. `reason` dice por qué no se puede elegir; null si se puede. */
export interface Tryout {
  subject: Subject;
  group: Group;
  reason: string | null;
  /** Con qué se cruza, si es por eso. */
  conflicts: Conflict[];
}

/**
 * Lo que se puede hacer desde una ficha, esté en la búsqueda o en «Mis materias». Son siempre las mismas funciones: así una
 * ficha solo se vuelve a dibujar si cambia lo que muestra.
 */
export interface Planning {
  /** Cambia de grupo si la materia ya está en el horario; si no, la agrega. Con `reason`, solo dice por qué no se puede. */
  choose: (subject: Subject, group: Group, reason: string | null) => void;
  /** «Ver en mi horario». Solo está por debajo de 1024 px, donde el calendario y los grupos no se ven a la vez. */
  tryOut?: (tryout: Tryout) => void;
  /** Agrega una materia sin elegirle grupo; si solo uno se puede elegir, entra con ese (R175). */
  addSubject: (subject: Subject) => void;
  /** Saca sus clases del calendario. La materia sigue en el horario, sin grupo. */
  releaseGroup: (subject: Subject) => void;
  removeSubject: (subject: Subject) => void;
  recolorSubject: (subject: Subject, color: string) => void;
  recolorActivity: (activity: Activity, color: string) => void;
  editActivity: (activity: Activity) => void;
  /** Abre o cierra los grupos de una materia. */
  toggleMine: (subjectId: number) => void;
  toggleFound: (subjectId: number) => void;
  /** Vuelve a pedir los grupos de una materia. */
  retry: (subjectId: number) => void;
}

/** null fuera del planificador; se lee con `usePlanning`. */
export const PlanningContext = createContext<Planning | null>(null);

/** Solo funciona dentro del planificador, que es quien provee el contexto. */
export function usePlanning(): Planning {
  return useContext(PlanningContext)!;
}
