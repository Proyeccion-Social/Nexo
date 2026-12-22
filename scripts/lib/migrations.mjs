// Ejecutor de migraciones SQL (D028, D029). La lógica trabaja sobre un cliente mínimo
//   { query(sql, params) -> { rows }, exec(sql) -> Promise<void> }
// para poder probarla con PGlite; scripts/migrate.mjs lo conecta a `pg`.
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const CONTROL_TABLE = 'schema_migrations';
const LOCK_SQL = "SELECT pg_advisory_xact_lock(hashtext('nexo:schema_migrations'))";

/** Tabla cuya existencia prueba que la migración ya está aplicada (solo para --mark-applied). */
export const REPRESENTATIVE_TABLES = { '0001': 'users', '0002': 'schedules' };

export class MigrationError extends Error {}

export function checksumOf(sql) {
  return createHash('sha256').update(sql.replace(/\r\n?/g, '\n')).digest('hex');
}

/** Retira el BEGIN; inicial y el COMMIT; final; rechaza cualquier otro control de transacción. */
export function stripOuterTransaction(filename, sql) {
  const lines = sql.replace(/\r\n?/g, '\n').split('\n');
  const isNoise = (line) => /^\s*(--.*)?$/.test(line);
  const first = lines.findIndex((line) => !isNoise(line));
  if (first !== -1 && /^\s*BEGIN\s*;\s*$/i.test(lines[first])) lines.splice(first, 1);
  let last = lines.length - 1;
  while (last >= 0 && isNoise(lines[last])) last -= 1;
  if (last >= 0 && /^\s*COMMIT\s*;\s*$/i.test(lines[last])) lines.splice(last, 1);
  const body = lines.join('\n');
  if (/^\s*(BEGIN|COMMIT|END|ROLLBACK|START\s+TRANSACTION|SAVEPOINT)\b/im.test(body)) {
    throw new MigrationError(
      `${filename}: contiene control de transacción interno; el ejecutor ya envuelve cada archivo en una transacción.`);
  }
  return body;
}

export async function loadMigrations(dir) {
  const names = (await readdir(dir)).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort();
  const migrations = [];
  for (const filename of names) {
    const raw = await readFile(join(dir, filename), 'utf8');
    migrations.push({ filename, number: filename.slice(0, 4), body: stripOuterTransaction(filename, raw),
      checksum: checksumOf(raw) });
  }
  return migrations;
}

const tableExists = async (client, name) =>
  (await client.query('SELECT to_regclass($1) IS NOT NULL AS ok', [`public.${name}`])).rows[0].ok === true;

const CREATE_CONTROL = `CREATE TABLE IF NOT EXISTS ${CONTROL_TABLE} (
  filename TEXT PRIMARY KEY,
  checksum TEXT NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;

async function inTransaction(client, work) {
  await client.exec('BEGIN');
  try {
    await client.query(LOCK_SQL);
    const result = await work();
    await client.exec('COMMIT');
    return result;
  } catch (error) {
    await client.exec('ROLLBACK').catch(() => {});
    throw error;
  }
}

/** Aplica en orden las migraciones pendientes. Devuelve { applied, unchanged }. */
export async function migrate(client, migrations, log = () => {}) {
  await inTransaction(client, async () => {
    if (!(await tableExists(client, CONTROL_TABLE))) {
      if (await tableExists(client, 'users')) {
        throw new MigrationError(
          'La base ya tiene tablas pero no la tabla de control schema_migrations. No se cambió nada.\n'
          + 'Si el esquema se creó a mano con las migraciones existentes, regístralas sin ejecutarlas:\n'
          + '  pnpm run db:migrate -- --mark-applied 0002\n'
          + '(usa 0001 si solo aplicaste la primera) y vuelve a ejecutar pnpm run db:migrate.');
      }
      await client.exec(CREATE_CONTROL);
    }
  });

  const recorded = new Map((await client.query(
    `SELECT filename, checksum FROM ${CONTROL_TABLE}`)).rows.map((row) => [row.filename, row.checksum]));
  const known = new Map(migrations.map((migration) => [migration.filename, migration]));
  for (const [filename, checksum] of recorded) {
    const local = known.get(filename);
    if (!local) throw new MigrationError(`${filename} está registrada en la base pero ya no existe en migrations/.`);
    if (local.checksum !== checksum) {
      throw new MigrationError(`${filename} cambió después de aplicarse (checksum distinto). `
        + 'Las migraciones aplicadas no se editan: crea una migración nueva.');
    }
  }

  const applied = [];
  for (const migration of migrations) {
    if (recorded.has(migration.filename)) continue;
    const ran = await inTransaction(client, async () => {
      const done = await client.query(`SELECT 1 FROM ${CONTROL_TABLE} WHERE filename = $1`, [migration.filename]);
      if (done.rows.length > 0) return false; // otra ejecución simultánea ya la aplicó
      try {
        await client.exec(migration.body);
      } catch (error) {
        throw new MigrationError(`${migration.filename} falló y se revirtió: ${error.message}`);
      }
      await client.query(`INSERT INTO ${CONTROL_TABLE} (filename, checksum) VALUES ($1, $2)`,
        [migration.filename, migration.checksum]);
      return true;
    });
    if (ran) { applied.push(migration.filename); log(`aplicada ${migration.filename}`); }
  }
  return { applied, unchanged: migrations.length - applied.length };
}

/** Registra como aplicadas, sin ejecutarlas, las migraciones hasta `upTo` (p. ej. "0002"). */
export async function markApplied(client, migrations, upTo, log = () => {}) {
  if (!/^\d{4}$/.test(upTo ?? '')) throw new MigrationError('Indica el número de migración, p. ej. --mark-applied 0002.');
  const selected = migrations.filter((migration) => migration.number <= upTo);
  if (!selected.some((migration) => migration.number === upTo)) {
    throw new MigrationError(`No existe la migración ${upTo} en migrations/.`);
  }
  return inTransaction(client, async () => {
    if (await tableExists(client, CONTROL_TABLE)) {
      const count = (await client.query(`SELECT count(*)::int AS n FROM ${CONTROL_TABLE}`)).rows[0].n;
      if (count > 0) {
        throw new MigrationError(`${CONTROL_TABLE} ya tiene ${count} registro(s); --mark-applied solo sirve para una base sin control. No se marcó nada.`);
      }
    }
    for (const migration of selected) {
      const table = REPRESENTATIVE_TABLES[migration.number];
      if (!table) throw new MigrationError(`No hay tabla representativa para ${migration.filename}; no se puede comprobar. No se marcó nada.`);
      if (!(await tableExists(client, table))) {
        throw new MigrationError(`Falta la tabla ${table} de ${migration.filename}; el esquema no coincide. No se marcó nada.`);
      }
    }
    await client.exec(CREATE_CONTROL);
    for (const migration of selected) {
      await client.query(`INSERT INTO ${CONTROL_TABLE} (filename, checksum) VALUES ($1, $2)`,
        [migration.filename, migration.checksum]);
      log(`marcada ${migration.filename}`);
    }
    return selected.map((migration) => migration.filename);
  });
}
