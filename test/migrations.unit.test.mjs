import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import {
  checksumOf, loadMigrations, markApplied, migrate, MigrationError, stripOuterTransaction,
} from '../scripts/lib/migrations.mjs';

const REAL_DIR = new URL('../migrations/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

async function withDir(files, run) {
  const dir = await mkdtemp(join(tmpdir(), 'nexo-mig-'));
  try {
    for (const [name, sql] of Object.entries(files)) await writeFile(join(dir, name), sql);
    return await run(dir);
  } finally { await rm(dir, { recursive: true, force: true }); }
}
const tables = async (db) => (await db.query(
  "SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY 1")).rows.map((r) => r.table_name);
const count = async (db) => (await db.query('SELECT count(*)::int AS n FROM schema_migrations')).rows[0].n;

test('base vacía: aplica de la 0001 a la 0009 y las registra', async () => {
  const db = new PGlite();
  const result = await migrate(db, await loadMigrations(REAL_DIR));
  assert.deepEqual(result.applied, ['0001_create_users.sql', '0002_academic_planner.sql', '0003_offer_search.sql', '0004_accounts.sql', '0005_subjects_without_group.sql', '0006_reports.sql', '0007_study_plan_and_offer_import.sql', '0008_study_plan_numbers.sql', '0009_entry_semester.sql']);
  assert.equal(await count(db), 9);
  assert.ok((await tables(db)).includes('schedules'));
});

test('segunda ejecución: no aplica nada y no cambia la base', async () => {
  const db = new PGlite();
  const migrations = await loadMigrations(REAL_DIR);
  await migrate(db, migrations);
  const second = await migrate(db, migrations);
  assert.deepEqual(second, { applied: [], unchanged: 9 });
  assert.equal(await count(db), 9);
});

test('una migración que falla se revierte por completo y no ejecuta las siguientes', async () => {
  await withDir({
    '0001_ok.sql': 'BEGIN;\nCREATE TABLE a (id INT);\nCOMMIT;\n',
    '0002_mala.sql': 'CREATE TABLE b (id INT);\nINSERT INTO tabla_inexistente VALUES (1);\n',
    '0003_nunca.sql': 'CREATE TABLE c (id INT);\n',
  }, async (dir) => {
    const db = new PGlite();
    await assert.rejects(migrate(db, await loadMigrations(dir)), /0002_mala\.sql falló y se revirtió/);
    assert.deepEqual(await tables(db), ['a', 'schema_migrations']);
    assert.equal(await count(db), 1);
  });
});

test('base creada a mano: se detiene con instrucciones y no cambia nada', async () => {
  const db = new PGlite();
  await db.exec('CREATE TABLE users (id INT)');
  await assert.rejects(migrate(db, await loadMigrations(REAL_DIR)),
    (error) => error instanceof MigrationError && /--mark-applied 0002/.test(error.message));
  assert.deepEqual(await tables(db), ['users']);
});

test('--mark-applied registra sin ejecutar y luego migrate no repite nada', async () => {
  const db = new PGlite();
  const migrations = await loadMigrations(REAL_DIR);
  for (const migration of migrations.slice(0, 2)) await db.exec(migration.body); // base creada a mano, antes de 0003
  assert.deepEqual(await markApplied(db, migrations, '0002'), ['0001_create_users.sql', '0002_academic_planner.sql']);
  assert.equal(await count(db), 2);
  assert.deepEqual((await migrate(db, migrations)).applied, ['0003_offer_search.sql', '0004_accounts.sql', '0005_subjects_without_group.sql', '0006_reports.sql', '0007_study_plan_and_offer_import.sql', '0008_study_plan_numbers.sql', '0009_entry_semester.sql']);
  assert.deepEqual((await migrate(db, migrations)).applied, []);
});

test('--mark-applied 0001 marca solo la primera y luego migrate aplica la 0002', async () => {
  const db = new PGlite();
  const migrations = await loadMigrations(REAL_DIR);
  await db.exec(migrations[0].body);
  assert.deepEqual(await markApplied(db, migrations, '0001'), ['0001_create_users.sql']);
  assert.deepEqual((await migrate(db, migrations)).applied, ['0002_academic_planner.sql', '0003_offer_search.sql', '0004_accounts.sql', '0005_subjects_without_group.sql', '0006_reports.sql', '0007_study_plan_and_offer_import.sql', '0008_study_plan_numbers.sql', '0009_entry_semester.sql']);
});

test('--mark-applied con una tabla ausente no marca nada', async () => {
  const db = new PGlite();
  const migrations = await loadMigrations(REAL_DIR);
  await db.exec(migrations[0].body); // existe users, falta schedules
  await assert.rejects(markApplied(db, migrations, '0002'), /Falta la tabla schedules/);
  assert.equal((await db.query("SELECT to_regclass('public.schema_migrations') IS NOT NULL AS ok")).rows[0].ok, false);
});

test('--mark-applied se rechaza si la tabla de control ya tiene registros', async () => {
  const db = new PGlite();
  const migrations = await loadMigrations(REAL_DIR);
  await migrate(db, migrations);
  await assert.rejects(markApplied(db, migrations, '0002'), /ya tiene 9 registro/);
  assert.equal(await count(db), 9);
});

test('--mark-applied exige un número válido y existente', async () => {
  const db = new PGlite();
  const migrations = await loadMigrations(REAL_DIR);
  await assert.rejects(markApplied(db, migrations, undefined), /número de migración/);
  await assert.rejects(markApplied(db, migrations, '0099'), /No existe la migración 0099/);
});

test('un archivo aplicado que cambió detiene el comando', async () => {
  await withDir({ '0001_a.sql': 'CREATE TABLE a (id INT);\n' }, async (dir) => {
    const db = new PGlite();
    await migrate(db, await loadMigrations(dir));
    await writeFile(join(dir, '0001_a.sql'), 'CREATE TABLE a (id INT, extra INT);\n');
    await assert.rejects(migrate(db, await loadMigrations(dir)), /0001_a\.sql cambió después de aplicarse/);
  });
});

test('el checksum es igual con CRLF y con LF, y distinto si cambia el contenido', async () => {
  const lf = 'CREATE TABLE a (id INT);\nSELECT 1;\n';
  assert.equal(checksumOf(lf), checksumOf(lf.replace(/\n/g, '\r\n')));
  assert.notEqual(checksumOf(lf), checksumOf(`${lf}SELECT 2;\n`));
  await withDir({ '0001_a.sql': lf }, async (dir) => {
    const db = new PGlite();
    await migrate(db, await loadMigrations(dir));
    await writeFile(join(dir, '0001_a.sql'), lf.replace(/\n/g, '\r\n'));
    assert.deepEqual((await migrate(db, await loadMigrations(dir))).applied, []);
  });
});

test('retira BEGIN/COMMIT externos y rechaza otros controles de transacción', () => {
  assert.equal(stripOuterTransaction('x.sql', '-- c\nBEGIN;\nSELECT 1;\nCOMMIT;\n').trim(), '-- c\nSELECT 1;');
  assert.throws(() => stripOuterTransaction('x.sql', 'BEGIN;\nSELECT 1;\nCOMMIT;\nBEGIN;\nSELECT 2;\nCOMMIT;\n'),
    /control de transacción interno/);
});

test('R046: 0004 deja las cuentas anteriores sin verificar, sin plazo y con sus horarios', async () => {
  const db = new PGlite();
  const migrations = await loadMigrations(REAL_DIR);
  for (const migration of migrations.slice(0, 3)) await db.exec(migration.body);
  await db.exec(`
    INSERT INTO users (email, nickname, password_hash, student_code, entry_semester, active)
      VALUES ('antes@udistrital.edu.co', 'Antes_1', 'x', '20231515001', '2023-1', TRUE);
    INSERT INTO semesters (code, active) VALUES ('2026-1', TRUE);
    INSERT INTO schedules (user_id, semester_id, name) SELECT u.id, s.id, 'Mi horario' FROM users u, semesters s;`);
  await db.exec(migrations[3].body);
  const { rows } = await db.query(`SELECT u.email_verified_at, u.verify_by, count(h.id)::int AS schedules
    FROM users u LEFT JOIN schedules h ON h.user_id = u.id GROUP BY u.id`);
  assert.deepEqual(rows, [{ email_verified_at: null, verify_by: null, schedules: 1 }]);
});

test('R170: 0005 conserva los horarios guardados, también si llega después de la 0008', async () => {
  const migrations = await loadMigrations(REAL_DIR);
  const late = migrations.find(({ number }) => number === '0005');
  // Tres materias agregadas en un orden distinto al de sus ids, y las dos primeras en el mismo instante.
  const fill = `
    INSERT INTO users (email, nickname, password_hash, student_code, entry_semester, active)
      VALUES ('antes@udistrital.edu.co', 'Antes_1', 'x', '20231515001', '2023-1', TRUE);
    INSERT INTO semesters (code, active) VALUES ('2026-1', TRUE);
    INSERT INTO subjects (id, internal_code, name, credits) SELECT i, 'M' || i, 'Materia ' || i, 3 FROM generate_series(1, 4) AS i;
    INSERT INTO course_groups (id, semester_id, subject_id, code) SELECT 10 * i, 1, i, 'G-' || i FROM generate_series(1, 4) AS i;
    INSERT INTO schedules (user_id, semester_id, name, notes) VALUES (1, 1, 'Mi horario', 'Mis notas');
    INSERT INTO schedule_groups (schedule_id, group_id, subject_id, color, added_at) VALUES (1, 30, 3, '#333333', '2026-01-01'),
      (1, 20, 2, '#222222', '2026-01-01'), (1, 10, 1, '#111111', '2026-01-02');
    INSERT INTO schedule_blocks (schedule_id, label, day, start_hour, end_hour) VALUES (1, 'Trabajo', 3, 14, 18);`;
  const row = async (db, sql) => (await db.query(sql)).rows;
  const schema = (db) => row(db, `SELECT table_name, column_name, data_type, is_nullable, column_default FROM information_schema.columns
    WHERE table_name IN ('schedules', 'schedule_groups') ORDER BY 1, 2`);
  const constraints = (db) => row(db, `SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
    WHERE conrelid IN ('schedules'::regclass, 'schedule_groups'::regclass) ORDER BY 1`);

  const old = new PGlite();
  for (const migration of migrations.filter((m) => m !== late)) await old.exec(migration.body);
  await old.exec(fill);
  const before = await row(old, 'SELECT * FROM schedule_blocks');
  await old.exec(late.body);
  assert.deepEqual(await row(old, 'SELECT subject_id::int AS subject, group_id::int AS "group", color, position FROM schedule_groups ORDER BY position'),
    [{ subject: 2, group: 20, color: '#222222', position: 1 }, { subject: 3, group: 30, color: '#333333', position: 2 }, { subject: 1, group: 10, color: '#111111', position: 3 }]);
  assert.deepEqual(await row(old, 'SELECT name, notes, version FROM schedules'), [{ name: 'Mi horario', notes: 'Mis notas', version: 0 }]);
  assert.deepEqual(await row(old, 'SELECT * FROM schedule_blocks'), before);

  const fresh = new PGlite();
  await migrate(fresh, migrations);
  assert.deepEqual(await schema(old), await schema(fresh));
  assert.deepEqual(await constraints(old), await constraints(fresh));

  const insert = (subject, group) => old.query('INSERT INTO schedule_groups (schedule_id, subject_id, group_id) VALUES (1, $1, $2)', [subject, group]);
  await insert(4, null);
  await assert.rejects(insert(4, 40), { code: '23505' }, 'una materia repetida');
  await assert.rejects(insert(99, null), { code: '23503' }, 'una materia que no existe');
  await assert.rejects(old.query('UPDATE schedule_groups SET group_id = 10 WHERE subject_id = 4'), { code: '23503' }, 'el grupo de otra');
});

test('R041: 0008 pasa las dos versiones a la carrera, con sus cuentas, materias y prerrequisitos', async () => {
  const db = new PGlite();
  const migrations = await loadMigrations(REAL_DIR);
  const last = migrations.findIndex(({ number }) => number === '0008');
  for (const migration of migrations.slice(0, last)) await db.exec(migration.body);
  // La carrera 1 tiene las dos versiones; la 2, solo la antigua, y la 3, solo la nueva.
  await db.exec(`
    INSERT INTO study_plans (id, code, name, faculty, version) VALUES (1, '1', 'Uno', 'F', 'NUEVO'), (2, '1', 'Uno', 'F', 'ANTIGUO'),
      (3, '2', 'Dos', 'F', 'ANTIGUO'), (4, '3', 'Tres', 'F', 'NUEVO');
    INSERT INTO subjects (id, internal_code, name, credits) SELECT i, 'M' || i, 'Materia ' || i, i FROM generate_series(1, 4) AS i;
    INSERT INTO plan_subjects (study_plan_id, subject_id, elective_type, level) VALUES (1, 1, 'NINGUNA', 1), (1, 2, NULL, NULL),
      (2, 2, 'INTRINSECA', 5), (2, 3, 'EXTRINSECA', NULL), (2, 1, 'NINGUNA', 9), (3, 3, 'NINGUNA', 2), (4, 4, NULL, NULL);
    INSERT INTO plan_prerequisites VALUES (1, 1, 4), (2, 1, 3), (2, 3, 1), (3, 3, 4);
    INSERT INTO users (id, email, nickname, password_hash, student_code, entry_semester, active) SELECT i, i || '@udistrital.edu.co', 'Cuenta_' || i, 'x',
      '2023151500' || i, '2023-1', TRUE FROM generate_series(1, 3) AS i;
    INSERT INTO user_study_plans (user_id, study_plan_id) VALUES (1, 1), (2, 2), (3, 3);`);
  const rows = async (sql) => (await db.query(sql, [], { rowMode: 'array' })).rows.map((row) => row.map((value) => typeof value === 'bigint' ? Number(value) : value));
  await db.exec(migrations[last].body);
  assert.deepEqual(await rows('SELECT id, code, number, is_current FROM study_plans ORDER BY id'), [[1, '1', null, false], [3, '2', null, false], [4, '3', null, false]]);
  // Lo que estaba en las dos queda como en la nueva; lo que solo tenía la antigua, como estaba.
  assert.deepEqual(await rows('SELECT study_plan_id, subject_id, elective_type, level FROM plan_subjects ORDER BY 1, 2'),
    [[1, 1, 'NINGUNA', 1], [1, 2, null, null], [1, 3, 'EXTRINSECA', null], [3, 3, 'NINGUNA', 2], [4, 4, null, null]]);
  assert.deepEqual(await rows('SELECT * FROM plan_prerequisites ORDER BY 1, 2, 3'), [[1, 1, 4], [1, 3, 1], [3, 3, 4]]);
  assert.deepEqual(await rows('SELECT user_id, study_plan_id FROM user_study_plans ORDER BY 1'), [[1, 1], [2, 1], [3, 3]]);
  assert.deepEqual(await rows('SELECT internal_code, credits FROM subjects ORDER BY id'), [['M1', 1], ['M2', 2], ['M3', 3], ['M4', 4]]);
});

test('una migración que llega tarde, con un número menor, también se aplica', async () => {
  // La 0005 es de otra feature y puede fusionarse después de la 0006 (D120).
  const files = { '0001_a.sql': 'CREATE TABLE a (id INT);\n', '0006_c.sql': 'CREATE TABLE c (id INT);\n' };
  const db = new PGlite();
  await withDir(files, async (dir) => {
    await migrate(db, await loadMigrations(dir));
    await writeFile(join(dir, '0005_b.sql'), 'CREATE TABLE b (id INT);\n');
    assert.deepEqual(await migrate(db, await loadMigrations(dir)), { applied: ['0005_b.sql'], unchanged: 2 });
    assert.deepEqual((await migrate(db, await loadMigrations(dir))).applied, []);
  });
});

test('R140: la 0009 corrige el semestre de las cuentas existentes y no toca nada más', async () => {
  const db = new PGlite();
  const migrations = await loadMigrations(REAL_DIR);
  const last = migrations.findIndex(({ number }) => number === '0009');
  for (const migration of migrations.slice(0, last)) await db.exec(migration.body);
  const insert = (nickname, code, semester) => db.query(`INSERT INTO users (email, nickname, password_hash, student_code, entry_semester, active)
    VALUES ($1, $2, 'x', $3, $4, TRUE)`, [`${nickname.toLowerCase()}@udistrital.edu.co`, nickname, code, semester]);
  const rows = async () => (await db.query('SELECT * FROM users ORDER BY id')).rows;
  await insert('Segundo', '20243020001', '2024-2');
  await insert('Primero', '20241020001', '2024-1');
  const before = await rows();
  await db.exec(migrations[last].body);
  assert.deepEqual(await rows(), [{ ...before[0], entry_semester: '2024-3' }, before[1]]);
  // La versión anterior de la API sigue registrando con -2 hasta que se publique la nueva.
  await insert('Durante', '20253020001', '2025-2');
  assert.equal((await rows())[2].entry_semester, '2025-3');
});
