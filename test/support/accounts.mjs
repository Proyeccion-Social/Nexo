import { hash } from 'bcrypt';

export const PASSWORD = 'ClaveSegura123';
let sequence = 0;

/**
 * Cuenta con contraseña real. `pending`: nueva sin verificar (con plazo); `legacy`: anterior a la 0004;
 * `verified`: ya confirmada.
 */
export async function insertAccount(sql, kind = 'verified') {
  const n = ++sequence;
  const email = `cuenta${n}@udistrital.edu.co`;
  const [{ id }] = await sql.query(`INSERT INTO users (email, nickname, password_hash, student_code, entry_semester, active,
      email_verified_at, verify_by)
    VALUES ($1, $2, $3, $4, '2023-1', TRUE, CASE WHEN $5 = 'verified' THEN now() END,
      CASE WHEN $5 = 'pending' THEN now() + interval '24 hours' END) RETURNING id::text AS id`,
  [email, `Cuenta_${n}`, await hash(PASSWORD, 4), `20231515${String(n).padStart(3, '0')}`, kind]);
  return { id, email, nickname: `Cuenta_${n}`, studentCode: `20231515${String(n).padStart(3, '0')}` };
}
