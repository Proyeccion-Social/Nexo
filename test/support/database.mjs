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

let sequence = 0;
/** Inserta un estudiante activo y devuelve su id como texto. Verificado, salvo que se pida lo contrario. */
export async function insertStudent(executor, nickname = `Alumno_${++sequence}`, { verified = true } = {}) {
  const code = `2023${1}${String(515 + sequence).padStart(3, '0')}${String(sequence % 299 + 1).padStart(3, '0')}`;
  const [row] = await executor.query(`INSERT INTO users (email, nickname, password_hash, student_code, entry_semester, role, active, email_verified_at)
    VALUES ($1, $2, 'x', $3, '2023-1', 'ESTUDIANTE', TRUE, CASE WHEN $4 THEN now() END) RETURNING id::text AS id`,
  [`${nickname.toLowerCase()}@udistrital.edu.co`, nickname, code, verified]);
  return row.id;
}
