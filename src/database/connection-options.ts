/**
 * Opciones de conexión PostgreSQL compartidas por la aplicación y los scripts (D027).
 * Funciones puras: no leen el entorno ni abren conexiones.
 */
export const POOL_SIZE = 5;
export const CONNECTION_TIMEOUT_MS = 10_000;
export const IDLE_TIMEOUT_MS = 10_000;

const TLS_MODES = new Set(['require', 'prefer', 'verify-ca', 'verify-full']);

/** TLS con verificación completa del certificado solo si la URL lo pide con sslmode. */
export function usesTls(url: string): boolean {
  try {
    const mode = new URL(url).searchParams.get('sslmode');
    return mode !== null && TLS_MODES.has(mode.toLowerCase());
  } catch {
    return false;
  }
}

export interface PostgresConnectionOptions {
  type: 'postgres';
  url: string;
  ssl: { rejectUnauthorized: true } | false;
  poolSize: number;
  connectTimeoutMS: number;
  extra: { max: number; idleTimeoutMillis: number; connectionTimeoutMillis: number };
}

export function connectionOptions(url: string): PostgresConnectionOptions {
  return {
    type: 'postgres',
    url,
    ssl: usesTls(url) ? { rejectUnauthorized: true } : false,
    poolSize: POOL_SIZE,
    connectTimeoutMS: CONNECTION_TIMEOUT_MS,
    extra: { max: POOL_SIZE, idleTimeoutMillis: IDLE_TIMEOUT_MS, connectionTimeoutMillis: CONNECTION_TIMEOUT_MS },
  };
}

/** Opciones para un `pg.Client` suelto (scripts de consola): mismo TLS y mismo timeout. */
export function clientOptions(url: string): {
  connectionString: string;
  ssl: { rejectUnauthorized: true } | false;
  connectionTimeoutMillis: number;
} {
  return {
    connectionString: url,
    ssl: usesTls(url) ? { rejectUnauthorized: true } : false,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
  };
}
