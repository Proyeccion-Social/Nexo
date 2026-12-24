import { Inject, Injectable } from '@nestjs/common';
import { SQL_EXECUTOR, type SqlExecutor } from '../database/sql-executor.js';

/**
 * Sin tareas programadas, lo vencido se borra antes de cada operación de cuentas (D073).
 * Las cuentas anteriores a la 0004 no tienen `verify_by`: esto nunca las alcanza.
 */
@Injectable()
export class AccountCleanup {
  constructor(@Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor) {}

  async purge(): Promise<void> {
    await this.sql.query('DELETE FROM users WHERE email_verified_at IS NULL AND verify_by < now()');
    await this.sql.query('DELETE FROM sessions WHERE expires_at < now()');
    await this.sql.query('DELETE FROM email_tokens WHERE expires_at < now()');
    await this.sql.query('DELETE FROM signup_reservations WHERE expires_at < now()');
    // La ventana más larga de los límites es de una hora.
    await this.sql.query("DELETE FROM auth_attempts WHERE at < now() - interval '1 day'");
  }
}
