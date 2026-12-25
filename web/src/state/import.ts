import { api } from '../api/client.ts';
import type { ImportJob, ImportReport } from '../api/types.ts';
import { loadOffer } from './offer.ts';
import { createStore } from './store.ts';

const POLL_MS = 3000;

interface OfferImport {
  status: 'idle' | 'processing' | 'done' | 'failed';
  report: ImportReport | null;
  error: string | null;
  /** Cuándo terminó, según el servidor. */
  finishedAt: string | null;
}

/** Carga de oferta en curso. Vive fuera de la vista para seguir aunque se cambie de página. */
export const offerImport = createStore<OfferImport>({ status: 'idle', report: null, error: null, finishedAt: null });

/** Sube los PDF. Lanza si la carga no empieza; el resto del avance queda en `offerImport`. */
export async function uploadOffer(form: FormData): Promise<void> {
  const { id } = await api.admin.upload(form);
  offerImport.set({ status: 'processing', report: null, error: null, finishedAt: null });
  void follow(id);
}

/**
 * Recupera la última carga al abrir la vista, por si la página se recargó (R133). Si la consulta falla no avisa:
 * las demás de la vista fallarán igual y ya lo dicen.
 */
export async function resumeImport(): Promise<void> {
  if (offerImport.get().status !== 'idle') return;
  const job = await api.admin.latestJob().catch(() => null);
  if (!job || offerImport.get().status !== 'idle') return;
  if (job.status !== 'processing') return show(job);
  offerImport.set({ status: 'processing' });
  void follow(job.id);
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
    show(job);
  } catch (error) {
    offerImport.set({ status: 'failed', error: (error as Error).message });
  }
}

function show(job: Exclude<ImportJob, { status: 'processing' }>): void {
  offerImport.set({ status: job.status, finishedAt: job.finishedAt, ...(job.status === 'done' ? { report: job.report } : { error: job.error }) });
}
