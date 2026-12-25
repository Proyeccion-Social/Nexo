import { Inject, Injectable } from '@nestjs/common';
import { SQL_EXECUTOR, type SqlExecutor } from '../database/sql-executor.js';
import { resetMail } from '../mail/templates.js';
import { AccountRepository } from './account.repository.js';
import { Links } from './links.js';
import { PASSWORD_HASHER, type PasswordHasher } from './password-hasher.js';
import { hmac } from './secrets.js';
import { invalidLink } from './verification.service.js';

@Injectable()
export class RecoveryService {
  constructor(
    @Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor,
    private readonly users: AccountRepository,
    @Inject(PASSWORD_HASHER) private readonly passwords: PasswordHasher,
    private readonly links: Links,
  ) {}

  /** Envía el enlace solo si la cuenta existe; quien pregunta no lo puede saber (R085). */
  async forgot(email: string): Promise<void> {
    const user = await this.users.findByEmail(email.toLowerCase());
    if (!user?.active) return;
    await this.links.send(resetMail(user.email, await this.links.create(user.id, 'RESET')));
  }

  /**
   * Cambia la contraseña, da por verificado el correo (el enlace llegó a él) y cierra todas las
   * sesiones de la cuenta (D075).
   */
  async reset(token: string, password: string): Promise<void> {
    const owner = await this.links.find(token, 'RESET');
    if (!owner) throw invalidLink();
    const passwordHash = await this.passwords.hash(password);
    await this.sql.transaction(async (tx) => {
      if (!await this.links.consume(tx, token, 'RESET')) throw invalidLink();
      await tx.query(`UPDATE users SET password_hash = $2, email_verified_at = COALESCE(email_verified_at, now()),
        verify_by = NULL, updated_at = now() WHERE id = $1`, [owner.id, passwordHash]);
      await tx.query('DELETE FROM sessions WHERE user_id = $1', [owner.id]);
      await tx.query('DELETE FROM email_tokens WHERE user_id = $1', [owner.id]);
      await tx.query("DELETE FROM auth_attempts WHERE action = 'login' AND email_hash = $1", [hmac(owner.email)]);
    });
  }
}
