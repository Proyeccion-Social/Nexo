import type { SqlQuery } from '../database/sql-executor.js';

/**
 * Deja pasar de a una las escrituras de asignaturas y planes: oferta, plan de estudios y créditos (D164). Dura lo
 * que la transacción, así que también sirve detrás de un pooler.
 */
export async function lockCatalog(tx: SqlQuery): Promise<void> {
  await tx.query("SELECT pg_advisory_xact_lock(hashtext('catalog'))");
}
