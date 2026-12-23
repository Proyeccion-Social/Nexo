import { api } from '../api/client.ts';
import type { Campus, Semester, StudyPlan } from '../api/types.ts';
import { createStore } from './store.ts';

interface Offer {
  status: 'loading' | 'ready' | 'failed';
  semester: Semester | null;
  campuses: Campus[];
  plans: StudyPlan[];
}

/** Semestre activo y listas para filtrar la oferta. */
export const offer = createStore<Offer>({ status: 'loading', semester: null, campuses: [], plans: [] });

/** Carga las listas. No lanza: si algo falla deja el estado en `failed`. */
export async function loadOffer(): Promise<void> {
  try {
    const [semesters, campuses, plans] = await Promise.all([api.semesters(), api.campuses(), api.studyPlans()]);
    offer.set({ status: 'ready', semester: semesters.find(({ active }) => active) ?? null, campuses, plans });
  } catch {
    offer.set({ status: 'failed' });
  }
}
