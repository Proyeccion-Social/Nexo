import { BadRequestException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { SQL_EXECUTOR, type SqlExecutor, type SqlQuery } from '../database/sql-executor.js';
import { verificationMail } from '../mail/templates.js';
import { AccountRepository } from './account.repository.js';
import { Links } from './links.js';
import { LOGIN_REJECTED } from './login.service.js';
import { PASSWORD_HASHER, type PasswordHasher } from './password-hasher.js';
import { RateLimiter } from './rate-limit.js';
import { SessionService, type Grant } from './session.service.js';

export const invalidLink = () => new BadRequestException({ statusCode: 400, error: 'Bad Request', code: 'INVALID_LINK',
  message: 'El enlace no es válido, ya se usó o venció. Pide uno nuevo.' });

@Injectable()
export class VerificationService {
  constructor(
    @Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor,
    private readonly users: AccountRepository,
    @Inject(PASSWORD_HASHER) private readonly passwords: PasswordHasher,
    private readonly links: Links,
    private readonly limits: RateLimiter,
    private readonly sessions: SessionService,
  ) {}

  /**
   * Confirma el correo. Una cuenta nueva pide además su contraseña y queda con la sesión iniciada:
   * así, quien registre un correo ajeno no se queda con la cuenta. `null`: verificada, sin sesión.
   */
  async confirm(token: string, password: string | undefined, ip: string | undefined): Promise<Grant | null> {
    const owner = await this.links.find(token, 'VERIFY');
    if (!owner) throw invalidLink();
    if (!owner.pending) {
      await this.sql.transaction((tx) => this.markVerified(tx, token, owner.id));
      return null;
    }
    if (password === undefined) {
      throw new BadRequestException({ statusCode: 400, error: 'Bad Request', code: 'PASSWORD_REQUIRED',
        message: 'Escribe la contraseña de la cuenta para confirmar el correo.' });
    }
    const attempt = await this.limits.reserve('login', { email: owner.email, ip });
    if (!await this.passwords.verify(password, owner.passwordHash)) throw new UnauthorizedException(LOGIN_REJECTED);
    await this.limits.release(attempt);
    await this.sql.transaction((tx) => this.markVerified(tx, token, owner.id));
    return this.sessions.open(owner.id);
  }

  /** Reenvía el enlace si la cuenta existe y no está verificada. No alarga el plazo de la cuenta. */
  async resend(email: string): Promise<void> {
    const user = await this.users.findByEmail(email.toLowerCase());
    if (!user?.active || user.emailVerified) return;
    await this.links.send(verificationMail(user.email, await this.links.create(user.id, 'VERIFY')));
  }

  private async markVerified(tx: SqlQuery, token: string, userId: string): Promise<void> {
    if (!await this.links.consume(tx, token, 'VERIFY')) throw invalidLink();
    await tx.query('UPDATE users SET email_verified_at = now(), verify_by = NULL, updated_at = now() WHERE id = $1', [userId]);
  }
}
