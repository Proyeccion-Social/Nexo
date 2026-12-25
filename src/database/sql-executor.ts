import { ServiceUnavailableException } from '@nestjs/common';
import type { DataSource, QueryRunner } from 'typeorm';

export const SQL_EXECUTOR = Symbol('SQL_EXECUTOR');

/** Ejecuta SQL parametrizado; nunca interpolar valores en el texto de la consulta. */
export interface SqlQuery {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}

export interface SqlExecutor extends SqlQuery {
  /** Ejecuta `work` en una transacción; hace rollback si lanza un error. */
  transaction<T>(work: (tx: SqlQuery) => Promise<T>): Promise<T>;
}

/** Código SQLSTATE de un error del driver (`pg` o PGlite), si existe. */
export function sqlState(error: unknown): string | undefined {
  const candidate = error as { code?: unknown; driverError?: { code?: unknown } } | null;
  const code = candidate?.driverError?.code ?? candidate?.code;
  return typeof code === 'string' ? code : undefined;
}

/**
 * Sin el resultado estructurado, TypeORM devuelve `[filas, conteo]` en un UPDATE o DELETE en lugar de
 * las filas. PGlite no pasa por aquí: esto solo lo cubre `test:db` (D089).
 */
async function rowsOf<T>(runner: QueryRunner, sql: string, params: unknown[]): Promise<T[]> {
  return (await runner.query(sql, params, true)).records;
}

export class TypeOrmSqlExecutor implements SqlExecutor {
  constructor(private readonly dataSource: DataSource) {}

  async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const runner = this.dataSource.createQueryRunner();
    try {
      return await rowsOf<T>(runner, sql, params);
    } finally {
      await runner.release();
    }
  }

  async transaction<T>(work: (tx: SqlQuery) => Promise<T>): Promise<T> {
    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    try {
      await runner.startTransaction();
      const result = await work({ query: (sql, params = []) => rowsOf(runner, sql, params) });
      await runner.commitTransaction();
      return result;
    } catch (error) {
      if (runner.isTransactionActive) await runner.rollbackTransaction();
      throw error;
    } finally {
      await runner.release();
    }
  }
}

export class UnavailableSqlExecutor implements SqlExecutor {
  private unavailable(): never {
    throw new ServiceUnavailableException('DATABASE_URL no está configurada');
  }

  async query<T>(): Promise<T[]> { return this.unavailable(); }
  async transaction<T>(): Promise<T> { return this.unavailable(); }
}
