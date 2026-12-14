// Carga el catálogo de demostración (migrations/seed/demo_catalog.sql) en DATABASE_URL.
// Requiere las migraciones 0001 y 0002 aplicadas. Es idempotente.
import { readFile } from 'node:fs/promises';
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Define DATABASE_URL antes de cargar el seed.');
  process.exitCode = 1;
} else {
  const sql = await readFile(new URL('../migrations/seed/demo_catalog.sql', import.meta.url), 'utf8');
  const client = new pg.Client({ connectionString: url });
  try {
    await client.connect();
    await client.query(sql);
    const { rows } = await client.query(`SELECT
      (SELECT code FROM semesters WHERE active) AS active_semester,
      (SELECT count(*)::int FROM study_plans) AS plans,
      (SELECT count(*)::int FROM subjects) AS subjects,
      (SELECT count(*)::int FROM course_groups) AS groups`);
    console.log(`Seed de demostración cargado: semestre activo ${rows[0].active_semester}, `
      + `${rows[0].plans} planes, ${rows[0].subjects} asignaturas, ${rows[0].groups} grupos.`);
  } catch (error) {
    console.error('No se pudo cargar el seed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}
