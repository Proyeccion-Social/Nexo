import { api, type Search } from '../api/client.ts';
import type { Campus, OfferedSubject, StudyPlan } from '../api/types.ts';
import { offer } from './offer.ts';
import { createStore } from './store.ts';

interface SearchState extends Search {
  /** Mientras busca, `results` conserva los de antes. */
  status: 'loading' | 'ready' | 'failed';
  results: OfferedSubject[];
  /** Texto con el que se encontraron. Mientras se escribe, `q` ya es otro. */
  searched: string;
  /** Cuántas materias se encontraron, aunque se muestren menos. */
  total: number;
  /** Sedes que se desmarcaron solas porque ningún plan elegido tiene clases en ellas. Se vacía con el siguiente cambio. */
  dropped: Campus[];
}

/**
 * Filtros y resultados de la búsqueda. Cambiar un filtro no busca por sí solo: de eso se encarga el
 * planificador.
 */
export const search = createStore<SearchState>({ q: '', campusIds: [], studyPlanIds: [], status: 'loading', results: [], searched: '', total: 0, dropped: [] });

// Número de la última búsqueda enviada.
let asked = 0;

/** Busca con los filtros actuales. No lanza: si falla deja el estado en `failed`. */
export async function runSearch(): Promise<void> {
  const turn = ++asked;
  const { q, campusIds, studyPlanIds } = search.get();
  search.set({ status: 'loading' });
  const outcome = await api.searchSubjects({ q, campusIds, studyPlanIds })
    .then(({ items, totals }) => ({ status: 'ready' as const, results: items, total: totals.subjects }), () => ({ status: 'failed' as const, results: [], total: 0 }));
  // Una respuesta que llega tarde no reemplaza a la de una búsqueda más nueva.
  if (turn === asked) search.set({ ...outcome, searched: q.trim() });
}

/** Sedes que ofrece el filtro según los planes marcados. */
export interface CampusChoices {
  campuses: Campus[];
  /** Planes marcados. */
  chosen: StudyPlan[];
  /** De los marcados, los que no tienen sedes conocidas. Si son todos, `campuses` trae todas las sedes. */
  unknown: StudyPlan[];
}

/** Junta las sedes de los planes marcados, que dice el servidor. Sin planes, o si no se conoce ninguna, son todas. */
export function campusChoices(campuses: Campus[], plans: StudyPlan[], studyPlanIds: number[]): CampusChoices {
  const chosen = plans.filter(({ id }) => studyPlanIds.includes(id));
  const known = new Set(chosen.flatMap(({ campusIds }) => campusIds));
  return {
    chosen, unknown: chosen.filter(({ campusIds }) => campusIds.length === 0),
    campuses: known.size ? campuses.filter(({ id }) => known.has(id)) : campuses,
  };
}

/** Deja marcadas solo esas sedes; vacío son todas. Elegir a mano cierra el aviso de las que se habían quitado. */
export function filterByCampus(campusIds: number[]): void {
  search.set({ campusIds, dropped: [] });
}

/** Cambia los planes y desmarca las sedes que ya no se ofrecen, sin callarlo: quedan en `dropped`. */
export function filterByPlan(studyPlanIds: number[]): void {
  const { campuses, plans } = offer.get();
  const offered = new Set(campusChoices(campuses, plans, studyPlanIds).campuses.map(({ id }) => id));
  const { campusIds } = search.get();
  search.set({ studyPlanIds, campusIds: campusIds.filter((id) => offered.has(id)),
    dropped: campuses.filter(({ id }) => campusIds.includes(id) && !offered.has(id)) });
}

/** Quita sedes y planes. Lo escrito en el campo se conserva. */
export function clearFilters(): void {
  search.set({ campusIds: [], studyPlanIds: [], dropped: [] });
}

/** Si la cuenta tiene un plan guardado, filtra por él, salvo que ya se haya elegido otro. */
export async function prefillPlan(): Promise<void> {
  const { studyPlan } = await api.myStudyPlan().catch(() => ({ studyPlan: null }));
  if (studyPlan && search.get().studyPlanIds.length === 0) filterByPlan([studyPlan.id]);
}
