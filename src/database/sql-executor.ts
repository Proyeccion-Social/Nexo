import { ServiceUnavailableException } from '@nestjs/common';
import type { DataSource } from 'typeorm';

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

export class TypeOrmSqlExecutor implements SqlExecutor {
  constructor(private readonly dataSource: DataSource) {}

  query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    return this.dataSource.query(sql, params);
  }

  async transaction<T>(work: (tx: SqlQuery) => Promise<T>): Promise<T> {
    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    try {
      await runner.startTransaction();
      const result = await work({ query: (sql, params = []) => runner.query(sql, params) });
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
