import { Inject, Injectable } from '@nestjs/common';
import { SQL_EXECUTOR, type SqlExecutor } from '../database/sql-executor.js';
import type { UserRole } from './user-role.js';

export interface Account {
  id: string;
  email: string;
  nickname: string;
  studentCode: string;
  /** Lo escribe la base a partir del código (D180 de la feature 15). */
  entrySemester: string;
  passwordHash: string;
  role: UserRole;
  active: boolean;
  emailVerified: boolean;
  /** Cuenta nueva sin verificar: no puede ingresar y se borra al vencer su plazo. */
  pending: boolean;
}

export type NewAccount = Pick<Account, 'email' | 'nickname' | 'studentCode' | 'passwordHash'>;

export type SignUp =
  | { kind: 'created'; id: string }
  | { kind: 'nickname' }
  | { kind: 'studentCode' }
  /** `pendingId`: la cuenta de ese correo es nueva y aún no se ha verificado. */
  | { kind: 'email'; pendingId: string | null };

const SELECT = `SELECT id::text AS id, email, nickname, student_code AS "studentCode", entry_semester AS "entrySemester",
  password_hash AS "passwordHash", role, active,
  email_verified_at IS NOT NULL AS "emailVerified", email_verified_at IS NULL AND verify_by IS NOT NULL AS pending FROM users`;

/** Cuentas en PostgreSQL (D068). */
@Injectable()
export class AccountRepository {
  constructor(@Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor) {}

  /**
   * Crea la cuenta nueva con su plazo de 24 horas, o reserva apodo y código si el correo o el código ya
   * existen: así un segundo intento no revela cuál de los dos casos fue (D077).
   */
  async signUp(user: NewAccount): Promise<SignUp> {
    return this.sql.transaction(async (tx) => {
      // Los registros van de uno en uno: la comprobación y la escritura no se pueden cruzar.
      await tx.query("SELECT pg_advisory_xact_lock(hashtext('signup'))");
      const [taken] = await tx.query<{ nickname: boolean; studentCode: boolean; emailId: string | null; pending: boolean }>(`SELECT
        EXISTS (SELECT 1 FROM users WHERE nickname = $2)
          OR EXISTS (SELECT 1 FROM signup_reservations WHERE nickname = $2 AND expires_at > now()) AS nickname,
        EXISTS (SELECT 1 FROM users WHERE student_code = $3)
          OR EXISTS (SELECT 1 FROM signup_reservations WHERE student_code = $3 AND expires_at > now()) AS "studentCode",
        (SELECT id::text FROM users WHERE email = $1) AS "emailId",
        EXISTS (SELECT 1 FROM users WHERE email = $1 AND email_verified_at IS NULL AND verify_by IS NOT NULL) AS pending`,
      [user.email, user.nickname, user.studentCode]);
      if (taken.nickname) return { kind: 'nickname' };
      if (taken.emailId || taken.studentCode) {
        await tx.query(`INSERT INTO signup_reservations (nickname, student_code, expires_at)
          VALUES ($1, $2, now() + interval '24 hours')`, [user.nickname, user.studentCode]);
        return taken.emailId ? { kind: 'email', pendingId: taken.pending ? taken.emailId : null } : { kind: 'studentCode' };
      }
      const [{ id }] = await tx.query<{ id: string }>(`INSERT INTO users
          (email, nickname, student_code, password_hash, role, active, verify_by)
        VALUES ($1, $2, $3, $4, 'ESTUDIANTE', TRUE, now() + interval '24 hours') RETURNING id::text AS id`,
      [user.email, user.nickname, user.studentCode, user.passwordHash]);
      return { kind: 'created', id };
    });
  }

  async findByEmail(email: string): Promise<Account | null> {
    return (await this.sql.query<Account>(`${SELECT} WHERE email = $1`, [email]))[0] ?? null;
  }

  async findById(id: string): Promise<Account | null> {
    return (await this.sql.query<Account>(`${SELECT} WHERE id = $1`, [id]))[0] ?? null;
  }
}
