import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { SQL_EXECUTOR, type SqlExecutor } from '../database/sql-executor.js';
import { signingSecret } from './secrets.js';
import { SESSION_ID } from './session.service.js';
import type { AuthenticatedUser } from './login.service.js';

export interface Identity extends AuthenticatedUser { emailVerified: boolean }

/** Quién envía una cabecera Authorization. Lo usan el guard y las rutas públicas que a veces piden sesión. */
@Injectable()
export class AccessTokenService {
  constructor(private readonly jwt: JwtService, @Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor) {}

  /** Usuario activo con la sesión del token Bearer; sin él, o si no vale, responde 401. */
  async authenticate(authorization: string | undefined): Promise<Identity> {
    const match = /^Bearer (\S+)$/i.exec(authorization ?? '');
    if (!match) throw new UnauthorizedException('Se requiere un token Bearer');
    const secret = signingSecret();
    let claims: { sub?: unknown; sid?: unknown };
    try {
      claims = await this.jwt.verifyAsync(match[1], { secret, algorithms: ['HS256'] });
    } catch {
      throw new UnauthorizedException('Token inválido o vencido');
    }
    if (typeof claims.sub !== 'string' || typeof claims.sid !== 'string' || !SESSION_ID.test(claims.sid)) {
      throw new UnauthorizedException('Token inválido o vencido');
    }
    // La sesión se lee en cada solicitud: cerrarla surte efecto al instante (D069).
    const [user] = await this.sql.query<Identity>(`SELECT u.id::text AS id, u.email, u.nickname, u.role,
        u.email_verified_at IS NOT NULL AS "emailVerified"
      FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = $1 AND u.id::text = $2 AND s.expires_at > now() AND u.active`, [claims.sid, claims.sub]);
    if (!user) throw new UnauthorizedException('La sesión ya no es válida');
    return user;
  }
}
