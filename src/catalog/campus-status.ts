import type { SessionView } from './catalog.types.js';

/** Dónde queda una clase respecto de las sedes buscadas. UNKNOWN: los horarios no dicen la sede. */
export type CampusStatus = 'REQUESTED' | 'OTHER' | 'UNKNOWN';

/** Clase comparada con las sedes buscadas; `campusStatus` es null si no se buscó por sede. */
export interface LocatedSessionView extends SessionView {
  campusStatus: CampusStatus | null;
}

/** Dónde queda una clase respecto de las sedes buscadas (R034, R165); null si no se buscó por sede. */
export function campusStatus(sessionCampusId: number | null, requestedCampusIds: number[] | undefined): CampusStatus | null {
  if (requestedCampusIds === undefined) return null;
  if (sessionCampusId === null) return 'UNKNOWN';
  return requestedCampusIds.includes(sessionCampusId) ? 'REQUESTED' : 'OTHER';
}
