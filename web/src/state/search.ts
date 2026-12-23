import { api, type Search } from '../api/client.ts';
import type { OfferedSubject } from '../api/types.ts';
import { createStore } from './store.ts';

interface SearchState extends Search {
  status: 'loading' | 'ready' | 'failed';
  results: OfferedSubject[];
}

/**
 * Filtros y resultados de la búsqueda. Cambiar un filtro no busca por sí solo: de eso se encarga el
 * planificador.
 */
export const search = createStore<SearchState>({ q: '', campusId: null, studyPlanId: null, status: 'loading', results: [] });

// Número de la última búsqueda enviada.
let asked = 0;

/** Busca con los filtros actuales. No lanza: si falla deja el estado en `failed`. */
export async function runSearch(): Promise<void> {
  const turn = ++asked;
  const { q, campusId, studyPlanId } = search.get();
  const outcome = await api.searchSubjects({ q, campusId, studyPlanId })
    .then((results) => ({ status: 'ready' as const, results }), () => ({ status: 'failed' as const, results: [] }));
  // Una respuesta que llega tarde no reemplaza a la de una búsqueda más nueva.
  if (turn === asked) search.set(outcome);
}

/** Si la cuenta tiene un plan guardado, filtra por él, salvo que ya se haya elegido otro. */
export async function prefillPlan(): Promise<void> {
  const { studyPlan } = await api.myStudyPlan().catch(() => ({ studyPlan: null }));
  if (studyPlan && search.get().studyPlanId === null) search.set({ studyPlanId: studyPlan.id });
}
