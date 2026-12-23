import { api } from '../api/client.ts';
import type { ImportReport } from '../api/types.ts';
import { loadOffer } from './offer.ts';
import { createStore } from './store.ts';

const POLL_MS = 3000;

interface OfferImport {
  status: 'idle' | 'processing' | 'done' | 'failed';
  report: ImportReport | null;
  error: string | null;
}

/** Carga de oferta en curso. Vive fuera de la vista para seguir aunque se cambie de página. */
export const offerImport = createStore<OfferImport>({ status: 'idle', report: null, error: null });

/** Sube los PDF. Lanza si la carga no empieza; el resto del avance queda en `offerImport`. */
export async function uploadOffer(form: FormData): Promise<void> {
  const { id } = await api.admin.upload(form);
  offerImport.set({ status: 'processing', report: null, error: null });
  void follow(id);
}

/**
 * Pregunta por la carga hasta que termina y entonces recarga la oferta, que pudo cambiar de semestre. Si una
 * consulta falla, la carga se muestra como fallida aunque el servidor siga con ella.
 */
async function follow(id: string): Promise<void> {
  try {
    let job = await api.admin.job(id);
    while (job.status === 'processing') {
      await new Promise((resolve) => { setTimeout(resolve, POLL_MS); });
      job = await api.admin.job(id);
    }
    if (job.status === 'done') await loadOffer();
    offerImport.set(job.status === 'done' ? { status: 'done', report: job.report } : { status: 'failed', error: job.error });
  } catch (error) {
    offerImport.set({ status: 'failed', error: (error as Error).message });
  }
}
