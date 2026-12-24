import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { SQL_EXECUTOR, type SqlExecutor } from '../database/sql-executor.js';
import { newSecret, sha256, signingSecret } from './secrets.js';

export const ACCESS_SECONDS = 15 * 60;
export const SESSION_DAYS = 7;
/** Margen para dos solicitudes que renuevan a la vez con la misma cookie (D070). */
const GRACE_SECONDS = 10;

export const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AccessToken { accessToken: string; tokenType: 'Bearer'; expiresIn: number }
export interface Grant extends AccessToken {
  /** Valor nuevo de la cookie; sin él, la cookie que hay sigue valiendo. */
  refresh?: string;
}

/** La cookie es `<id de sesión>.<secreto>`; cualquier otra forma no es una sesión. */
function parse(value: string | undefined): { id: string; hash: string } | null {
  const [id, secret, extra] = (value ?? '').split('.');
  return SESSION_ID.test(id ?? '') && secret && extra === undefined ? { id, hash: sha256(secret) } : null;
}

@Injectable()
export class SessionService {
  constructor(@Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor, private readonly jwt: JwtService) {}

  async open(userId: string): Promise<Grant> {
    const secret = newSecret();
    const [{ id }] = await this.sql.query<{ id: string }>(`INSERT INTO sessions (user_id, token_hash, expires_at)
      VALUES ($1, $2, now() + make_interval(days => $3)) RETURNING id`, [userId, sha256(secret), SESSION_DAYS]);
    return { ...await this.access(userId, id), refresh: `${id}.${secret}` };
  }

  /** Cambia el token de renovación. `null` si no vale; reutilizar uno reemplazado cierra la sesión. */
  async refresh(cookie: string | undefined): Promise<Grant | null> {
    const session = parse(cookie);
    if (!session) return null;
    const result = await this.sql.transaction(async (tx) => {
      const [row] = await tx.query<{ userId: string; current: boolean; recent: boolean }>(`SELECT s.user_id::text AS "userId",
          s.token_hash = $2 AS current,
          COALESCE(s.previous_hash = $2 AND s.rotated_at > now() - make_interval(secs => $3), FALSE) AS recent
        FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.id = $1 AND s.expires_at > now() AND u.active FOR UPDATE OF s`, [session.id, session.hash, GRACE_SECONDS]);
      if (!row) return null;
      if (row.current) {
        const secret = newSecret();
        await tx.query(`UPDATE sessions SET previous_hash = token_hash, token_hash = $2, rotated_at = now(),
          expires_at = now() + make_interval(days => $3) WHERE id = $1`, [session.id, sha256(secret), SESSION_DAYS]);
        return { userId: row.userId, refresh: `${session.id}.${secret}` };
      }
      if (row.recent) return { userId: row.userId };
      await tx.query('DELETE FROM sessions WHERE id = $1', [session.id]);
      return null;
    });
    return result && { ...await this.access(result.userId, session.id), ...(result.refresh && { refresh: result.refresh }) };
  }

  async close(cookie: string | undefined): Promise<void> {
    const session = parse(cookie);
    if (session) {
      await this.sql.query('DELETE FROM sessions WHERE id = $1 AND (token_hash = $2 OR previous_hash = $2)', [session.id, session.hash]);
    }
  }

  private async access(userId: string, sessionId: string): Promise<AccessToken> {
    const accessToken = await this.jwt.signAsync({ sub: userId, sid: sessionId },
      { secret: signingSecret(), expiresIn: ACCESS_SECONDS, algorithm: 'HS256' });
    return { accessToken, tokenType: 'Bearer', expiresIn: ACCESS_SECONDS };
  }
}
