import { randomUUID } from 'node:crypto';
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { SQL_EXECUTOR, sqlState, type SqlExecutor } from '../database/sql-executor.js';
import { OFFER_EXTRACTOR, type OfferExtractor, type OfferPdf } from './extractor.js';
import { importOfferIn, type ImportReport } from './offer-import.js';

const HEARTBEAT_MS = 5_000;
/** Sin señal de vida en este tiempo, la carga se da por interrumpida. */
const STALE = "interval '30 seconds'";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** 409 con código estable, con el mismo formato que las reglas del planeador (D016). */
export class ImportInProgressException extends ConflictException {
  constructor() {
    super({ statusCode: 409, error: 'Conflict', code: 'IMPORT_IN_PROGRESS', message: 'Ya hay una carga en proceso' });
  }
}

export interface ImportJob {
  id: string;
  semester: string;
  status: 'processing' | 'done' | 'failed';
  report: ImportReport | null;
  error: string | null;
  createdAt: Date;
  finishedAt: Date | null;
}

export interface ImportOptions { semester: string; activate: boolean; prune: boolean }

const COLUMNS = 'id, semester, status, report, error, created_at AS "createdAt", finished_at AS "finishedAt"';

/** Cargas de oferta en segundo plano. El estado está en PostgreSQL: sobrevive a un reinicio y vale entre procesos (D165). */
@Injectable()
export class ImportJobs {
  constructor(
    @Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor,
    @Inject(OFFER_EXTRACTOR) private readonly extractor: OfferExtractor,
  ) {}

  async find(id: string): Promise<ImportJob> {
    if (UUID.test(id)) {
      await this.failInterrupted();
      const [job] = await this.sql.query<ImportJob>(`SELECT ${COLUMNS} FROM offer_imports WHERE id = $1`, [id]);
      if (job) return job;
    }
    throw new NotFoundException('Carga no encontrada');
  }

  /** La última que se inició, para retomar su avance al volver a la vista (D166). */
  async latest(): Promise<ImportJob | null> {
    await this.failInterrupted();
    const [job] = await this.sql.query<ImportJob>(`SELECT ${COLUMNS} FROM offer_imports ORDER BY created_at DESC LIMIT 1`);
    return job ?? null;
  }

  async start(files: OfferPdf[], options: ImportOptions): Promise<ImportJob> {
    await this.failInterrupted();
    try {
      const [job] = await this.sql.query<ImportJob>(`INSERT INTO offer_imports (id, semester) VALUES ($1, $2) RETURNING ${COLUMNS}`,
        [randomUUID(), options.semester]);
      void this.process(job.id, files, options);
      return job;
    } catch (error) {
      if (sqlState(error) === '23505') throw new ImportInProgressException();
      throw error;
    }
  }

  /** Las que están guardando su resultado tienen la fila bloqueada: siguen vivas y se omiten. */
  private async failInterrupted(): Promise<void> {
    await this.sql.query(`UPDATE offer_imports SET status = 'failed', finished_at = now(),
        error = 'La carga se interrumpió porque el servidor se detuvo. La oferta no cambió: puedes repetirla.'
      WHERE id IN (SELECT id FROM offer_imports WHERE status = 'processing' AND heartbeat_at < now() - ${STALE}
        FOR UPDATE SKIP LOCKED)`);
  }

  private async process(id: string, files: OfferPdf[], { semester, activate, prune }: ImportOptions): Promise<void> {
    const heartbeat = setInterval(() => {
      this.sql.query("UPDATE offer_imports SET heartbeat_at = now() WHERE id = $1 AND status = 'processing'", [id])
        .catch((error: unknown) => console.error('Carga de oferta, señal de vida:', error));
    }, HEARTBEAT_MS);
    heartbeat.unref();
    try {
      const raw = await this.extractor.extract(files).finally(() => clearInterval(heartbeat));
      await this.sql.transaction(async (tx) => {
        // Si la carga ya se dio por interrumpida, no se aplica: pudo empezar otra.
        const alive = await tx.query("SELECT 1 FROM offer_imports WHERE id = $1 AND status = 'processing' FOR UPDATE", [id]);
        if (!alive.length) throw new Error('La carga ya se había dado por interrumpida.');
        const report = await importOfferIn(tx, semester, raw, activate, prune);
        await tx.query("UPDATE offer_imports SET status = 'done', report = $2, finished_at = now() WHERE id = $1", [id, JSON.stringify(report)]);
      });
    } catch (error) {
      console.error('Carga de oferta:', error);
      const message = error instanceof Error && /horarios|PDF/.test(error.message) ? error.message.slice(0, 500) : 'No se pudo cargar la oferta.';
      await this.sql.query("UPDATE offer_imports SET status = 'failed', error = $2, finished_at = now() WHERE id = $1 AND status = 'processing'",
        [id, message]).catch((failure: unknown) => console.error('Carga de oferta, sin poder guardar el fallo:', failure));
    }
  }
}
