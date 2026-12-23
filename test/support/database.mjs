// Base PostgreSQL en memoria (PGlite) con las migraciones reales y el catálogo de prueba.
import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const sqlFile = (path) => readFile(new URL(`../../${path}`, import.meta.url), 'utf8');

export async function createTestDatabase({ seed = true } = {}) {
  const db = new PGlite();
  const migrations = (await readdir(new URL('../../migrations/', import.meta.url))).filter((name) => name.endsWith('.sql')).sort();
  for (const path of [...migrations.map((name) => `migrations/${name}`), ...(seed ? ['test/fixtures/demo_catalog.sql'] : [])]) {
    await db.exec(await sqlFile(path));
  }
  const executor = {
    async query(sql, params = []) { return (await db.query(sql, params)).rows; },
    transaction(work) {
      return db.transaction((tx) => work({ query: async (sql, params = []) => (await tx.query(sql, params)).rows }));
    },
  };
  return { db, executor };
}

/** USER_REPOSITORY sobre la misma base, para que el guard JWT lea usuarios reales. */
export function sqlUsers(executor) {
  const select = 'SELECT id::text AS id, email, nickname, role, active FROM users';
  return {
    async exists() { return null; },
    async save() { throw new Error('No usado en estas pruebas'); },
    async findByEmail(email) { return (await executor.query(`${select} WHERE email = $1`, [email]))[0] ?? null; },
    async findById(id) { return (await executor.query(`${select} WHERE id = $1`, [id]))[0] ?? null; },
  };
}

let sequence = 0;
/** Inserta un estudiante activo y devuelve su id como texto. */
export async function insertStudent(executor, nickname = `Alumno_${++sequence}`) {
  const code = `2023${1}${String(515 + sequence).padStart(3, '0')}${String(sequence % 299 + 1).padStart(3, '0')}`;
  const [row] = await executor.query(`INSERT INTO users (email, nickname, password_hash, student_code, entry_semester, role, active)
    VALUES ($1, $2, 'x', $3, '2023-1', 'ESTUDIANTE', TRUE) RETURNING id::text AS id`,
  [`${nickname.toLowerCase()}@udistrital.edu.co`, nickname, code]);
  return row.id;
}
