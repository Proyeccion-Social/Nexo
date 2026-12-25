import { Inject, Injectable } from '@nestjs/common';
import { LOCAL_APP_URL } from '../config/env.js';
import { SQL_EXECUTOR, type SqlExecutor, type SqlQuery } from '../database/sql-executor.js';
import { MAILER, type Mail, type Mailer } from '../mail/mailer.js';
import { newSecret, sha256 } from './secrets.js';

export type Purpose = 'VERIFY' | 'RESET';
const HOURS: Record<Purpose, number> = { VERIFY: 24, RESET: 1 };
const PAGES: Record<Purpose, string> = { VERIFY: 'verificar', RESET: 'restablecer' };

/** Dirección pública configurada: nunca la que venga en la solicitud (R084). */
export const appUrl = () => (process.env.APP_URL || LOCAL_APP_URL).replace(/\/+$/, '');

export interface LinkOwner {
  id: string;
  email: string;
  /** Cuenta nueva sin verificar: con plazo de borrado y sin poder ingresar. */
  pending: boolean;
  passwordHash: string;
}

/** Enlaces de un solo uso y el envío de los correos (D074). */
@Injectable()
export class Links {
  constructor(@Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor, @Inject(MAILER) private readonly mailer: Mailer) {}

  /** Crea un enlace que reemplaza a los anteriores y no dura más que la cuenta. */
  async create(userId: string, purpose: Purpose): Promise<string> {
    const token = newSecret();
    await this.sql.transaction(async (tx) => {
      await tx.query('DELETE FROM email_tokens WHERE user_id = $1 AND purpose = $2', [userId, purpose]);
      await tx.query(`INSERT INTO email_tokens (user_id, purpose, token_hash, expires_at)
        SELECT id, $2, $3, LEAST(now() + make_interval(hours => $4), verify_by) FROM users WHERE id = $1`,
      [userId, purpose, sha256(token), HOURS[purpose]]);
    });
    // Tras `#`: no llega a los registros del servidor ni a la cabecera Referer.
    return `${appUrl()}/${PAGES[purpose]}#token=${token}`;
  }

  /** Dueño de un enlace vigente, sin consumirlo. */
  async find(token: string, purpose: Purpose): Promise<LinkOwner | null> {
    const [owner] = await this.sql.query<LinkOwner>(`SELECT u.id::text AS id, u.email, u.password_hash AS "passwordHash",
        u.email_verified_at IS NULL AND u.verify_by IS NOT NULL AS pending
      FROM email_tokens t JOIN users u ON u.id = t.user_id
      WHERE t.token_hash = $1 AND t.purpose = $2 AND t.expires_at > now() AND u.active`, [sha256(token), purpose]);
    return owner ?? null;
  }

  /** Lo gasta dentro de la transacción que aplica su efecto; `false` si ya no vale. */
  async consume(tx: SqlQuery, token: string, purpose: Purpose): Promise<boolean> {
    const rows = await tx.query(`DELETE FROM email_tokens WHERE token_hash = $1 AND purpose = $2 AND expires_at > now()
      RETURNING user_id`, [sha256(token), purpose]);
    return rows.length === 1;
  }

  /** Un fallo del envío no cambia la respuesta: se registra sin datos del mensaje (R084). */
  async send(mail: Mail): Promise<void> {
    try {
      await this.mailer.send(mail);
    } catch (error) {
      console.error('No se pudo enviar un correo:', error instanceof Error ? error.name : 'error desconocido');
    }
  }
}
