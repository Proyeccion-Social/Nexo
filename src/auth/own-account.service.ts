import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { SQL_EXECUTOR, type SqlExecutor } from '../database/sql-executor.js';
import { PASSWORD_HASHER, type PasswordHasher } from './password-hasher.js';
import { RateLimiter } from './rate-limit.js';
import { hmac } from './secrets.js';
import type { UserRole } from './user-role.js';

export interface OwnAccount {
  id: string;
  email: string;
  nickname: string;
  studentCode: string;
  entrySemester: string;
  role: UserRole;
  createdAt: Date;
  emailVerified: boolean;
}

/** Lo que cada persona puede consultar y borrar de sí misma (ESTUD-02, ESTUD-04). */
@Injectable()
export class OwnAccountService {
  constructor(
    @Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor,
    @Inject(PASSWORD_HASHER) private readonly passwords: PasswordHasher,
    private readonly limits: RateLimiter,
  ) {}

  async view(userId: string): Promise<OwnAccount> {
    const [account] = await this.sql.query<OwnAccount>(`SELECT id::text AS id, email, nickname, student_code AS "studentCode",
        entry_semester AS "entrySemester", role, created_at AS "createdAt", email_verified_at IS NOT NULL AS "emailVerified"
      FROM users WHERE id = $1`, [userId]);
    return account;
  }

  /** Borra la cuenta y toda fila suya. La contraseña mala responde 403: un 401 cerraría la sesión en la web. */
  async remove(userId: string, password: string, ip: string | undefined): Promise<void> {
    const [user] = await this.sql.query<{ email: string; nickname: string; studentCode: string; passwordHash: string }>(
      `SELECT email, nickname, student_code AS "studentCode", password_hash AS "passwordHash" FROM users WHERE id = $1`, [userId]);
    const attempt = await this.limits.reserve('login', { email: user.email, ip });
    if (!await this.passwords.verify(password, user.passwordHash)) {
      throw new ForbiddenException({ statusCode: 403, error: 'Forbidden', code: 'WRONG_PASSWORD', message: 'La contraseña no coincide.' });
    }
    await this.limits.release(attempt);
    await this.sql.transaction(async (tx) => {
      // Horarios, progreso, sesiones y enlaces caen en cascada; esto otro no depende de la fila del usuario.
      await tx.query('DELETE FROM users WHERE id = $1', [userId]);
      await tx.query('DELETE FROM auth_attempts WHERE email_hash = $1', [hmac(user.email)]);
      await tx.query('DELETE FROM signup_reservations WHERE nickname = $1 OR student_code = $2', [user.nickname, user.studentCode]);
    });
  }
}
