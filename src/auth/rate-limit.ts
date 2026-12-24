import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Inject, Injectable } from '@nestjs/common';
import { SQL_EXECUTOR, type SqlExecutor } from '../database/sql-executor.js';
import { hmac } from './secrets.js';

type By = 'email+ip' | 'email' | 'ip';
interface Rule { by: By; max: number; minutes: number }

/** Ventanas móviles. Amplias por IP porque muchos estudiantes comparten la red de la universidad (D079). */
export const LIMITS = {
  login: [{ by: 'email+ip', max: 5, minutes: 15 }, { by: 'email', max: 20, minutes: 60 }, { by: 'ip', max: 50, minutes: 15 }],
  register: [{ by: 'ip', max: 20, minutes: 60 }],
  mail: [{ by: 'email', max: 3, minutes: 60 }, { by: 'ip', max: 20, minutes: 60 }],
  confirm: [{ by: 'ip', max: 30, minutes: 15 }],
} satisfies Record<string, Rule[]>;

export type Action = keyof typeof LIMITS;

/** 429 con código estable; el filtro global añade `Retry-After`. */
export class RateLimited extends HttpException {
  constructor(readonly retryAfter: number, code: string, message: string) {
    super({ statusCode: 429, error: 'Too Many Requests', code, message }, 429);
  }
}

export class TooManyAttempts extends RateLimited {
  constructor(retryAfter: number) {
    const minutes = Math.ceil(retryAfter / 60);
    super(retryAfter, 'TOO_MANY_ATTEMPTS',
      `Demasiados intentos. Vuelve a intentarlo en ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}.`);
  }
}

@Catch(RateLimited)
export class RateLimitedFilter implements ExceptionFilter {
  catch(error: RateLimited, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<{
      setHeader(name: string, value: string): void; status(code: number): { json(body: unknown): void };
    }>();
    response.setHeader('Retry-After', String(error.retryAfter));
    response.status(429).json(error.getResponse());
  }
}

@Injectable()
export class RateLimiter {
  constructor(@Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor) {}

  /**
   * Cuenta el intento y devuelve su id, o lanza 429. Se apunta antes de hacer el trabajo para que
   * varias solicitudes a la vez, en cualquier instancia, no superen el límite.
   */
  async reserve(action: Action, { email, ip }: { email?: string; ip?: string }): Promise<string> {
    const hashes = { email: email === undefined ? null : hmac(email.toLowerCase()), ip: hmac(ip ?? '') };
    return this.sql.transaction(async (tx) => {
      // Siempre en el mismo orden (correo, IP), para que dos solicitudes no se bloqueen entre sí.
      for (const key of [hashes.email && `${action}:email:${hashes.email}`, `${action}:ip:${hashes.ip}`]) {
        if (key) await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [key]);
      }
      let retryAfter = 0;
      for (const { by, max, minutes } of LIMITS[action] as Rule[]) {
        const filters = by.split('+') as ('email' | 'ip')[];
        if (filters.some((column) => hashes[column] === null)) continue;
        // El intento número `max` más reciente dentro de la ventana: si existe, no cabe otro hasta que salga de ella.
        const [row] = await tx.query<{ wait: number }>(`SELECT ceil(extract(epoch FROM at + make_interval(mins => $1) - now()))::int AS wait
          FROM auth_attempts WHERE action = $2 AND at > now() - make_interval(mins => $1)
          ${filters.map((column, index) => `AND ${column}_hash = $${index + 3}`).join(' ')}
          ORDER BY at DESC OFFSET ${max - 1} LIMIT 1`, [minutes, action, ...filters.map((column) => hashes[column])]);
        if (row) retryAfter = Math.max(retryAfter, row.wait, 1);
      }
      if (retryAfter) throw new TooManyAttempts(retryAfter);
      const [{ id }] = await tx.query<{ id: string }>(
        'INSERT INTO auth_attempts (action, email_hash, ip_hash) VALUES ($1, $2, $3) RETURNING id::text AS id',
        [action, hashes.email, hashes.ip]);
      return id;
    });
  }

  /** El intento no cuenta: un ingreso correcto no gasta el límite de fallos. */
  async release(id: string): Promise<void> {
    await this.sql.query('DELETE FROM auth_attempts WHERE id = $1', [id]);
  }
}
