// Respaldo y restauración de la base (R063, D185–D187 de la feature 15). El archivo es el SQL de pg_dump, comprimido, que termina
// comparando cada tabla con lo que tenía al respaldarla. Ningún mensaje repite la conexión ni datos de la base.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rootCertificates } from 'node:tls';
import { gunzipSync, gzipSync } from 'node:zlib';
import pg from 'pg';
import { clientOptions, usesTls } from '../../dist/database/connection-options.js';

export class BackupError extends Error {}

/** Se respaldan vacías: sesiones, enlaces de correo y contadores de intentos. Restaurar no debe revivirlos. */
export const EMPTIED = ['sessions', 'email_tokens', 'signup_reservations', 'auth_attempts'].map((name) => `public.${name}`);
const HEADER = '-- NEXO-RESPALDO 1';
const FOOTER = '-- NEXO-RESPALDO-COMPLETO';
// Códigos propios: con VERBOSITY=sqlstate, psql da el código del error y nada de los datos.
const NOT_EMPTY = 'NX001';
const MISMATCH = 'NX002';

/** Variables de libpq para pg_dump y psql. Van todas: a lo que falte, le pondrían un valor del equipo. */
export function connectionEnv(databaseUrl) {
  let url;
  try { url = new URL(databaseUrl); } catch { throw new BackupError('DATABASE_URL no es una URL válida.'); }
  const env = { PGHOST: url.hostname.replace(/^\[|\]$/g, ''), PGPORT: url.port || '5432', PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password), PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
    PGSSLMODE: usesTls(databaseUrl) ? 'verify-full' : 'disable', PGCONNECT_TIMEOUT: '10', PGCLIENTENCODING: 'UTF8' };
  if (!/^postgres(ql)?:$/.test(url.protocol) || !env.PGHOST || !env.PGUSER || !env.PGDATABASE) {
    throw new BackupError('DATABASE_URL debe incluir servidor, usuario y base.');
  }
  if (/-pooler\./.test(env.PGHOST)) throw new BackupError('Esa es la URL con pooler. Usa la URL directa de Neon.');
  return env;
}

/** Comprime el volcado con su encabezado y la marca de cierre. */
export const pack = (sql) => gzipSync(`${HEADER}\n${sql}\n${FOOTER}\n`);

/** Devuelve el SQL de un respaldo entero. Uno cortado o dañado se rechaza aquí, antes de tocar la base. */
export function unpack(file) {
  let text;
  try { text = gunzipSync(file).toString('utf8'); } catch { throw new BackupError('El archivo está dañado o incompleto. No se cambió nada.'); }
  if (!text.startsWith(`${HEADER}\n`)) throw new BackupError('El archivo no es un respaldo de Nexo. No se cambió nada.');
  if (!text.endsWith(`\n${FOOTER}\n`)) throw new BackupError('El respaldo está incompleto. No se cambió nada.');
  return text;
}

/** Número de filas y resumen del contenido de una tabla, sin importar el orden de las filas. */
const summary = (table) => `(SELECT count(*) || ':' || coalesce(md5(string_agg(h, '' ORDER BY h COLLATE "C")), '')
  FROM (SELECT md5(x::text) AS h FROM ${table} x) s)`;
// El texto de una fecha depende de estos ajustes: tienen que ser iguales en los dos lados.
const FORMAT = "SET timezone = 'UTC'; SET datestyle = 'ISO, MDY'; SET intervalstyle = 'postgres'; SET extra_float_digits = 1;";
const TABLES = `SELECT format('%I.%I', schemaname, tablename) AS name FROM pg_tables
  WHERE schemaname NOT IN ('pg_catalog', 'information_schema') ORDER BY 1`;
const REFUSE_IF_NOT_EMPTY = `DO $nexo$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg\\_%' AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f'))
  THEN RAISE EXCEPTION 'la base no está vacía' USING ERRCODE = '${NOT_EMPTY}'; END IF; END $nexo$;`;

async function connect(databaseUrl) {
  const client = new pg.Client(clientOptions(databaseUrl));
  client.on('error', () => {});
  try { await client.connect(); } catch (error) { throw new BackupError(`No se pudo conectar a la base (${error.code ?? 'sin respuesta'}).`); }
  return client;
}

/** Ejecuta `work` con un lanzador de pg_dump y psql ya configurado para esa base. */
async function withTools(databaseUrl, work) {
  const connection = connectionEnv(databaseUrl);
  const dir = await mkdtemp(join(tmpdir(), 'nexo-respaldo-'));
  try {
    const authorities = join(dir, 'ca.pem');
    if (connection.PGSSLMODE !== 'disable') await writeFile(authorities, rootCertificates.join('\n'));
    const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^PG(?!_BIN$)|^DATABASE_URL$/i.test(name)));
    const env = { ...inherited, ...connection, PGSSLROOTCERT: authorities };
    return await work(async (tool, args, input = '') => {
      const child = spawn(process.env.PG_BIN ? join(process.env.PG_BIN, tool) : tool, args, { env, windowsHide: true });
      const output = [];
      let errors = '';
      child.stdout.on('data', (chunk) => output.push(chunk));
      child.stderr.on('data', (chunk) => { errors += chunk; });
      child.stdin.on('error', () => {}); // psql se detiene en el primer error, sin leer el resto.
      child.stdin.end(input);
      const [code] = await once(child, 'close').catch(() => {
        throw new BackupError(`No se encontró ${tool}. Instala las herramientas de PostgreSQL o indica su carpeta en PG_BIN.`);
      });
      return { code, output: Buffer.concat(output).toString('utf8'), errors };
    });
  } finally { await rm(dir, { recursive: true, force: true }); }
}

async function requireVersion(run, tool, client) {
  const version = Number((await run(tool, ['--version'])).output.match(/(\d+)(?:\.\d+)?/)?.[1]);
  const server = Math.floor((await client.query('SHOW server_version_num')).rows[0].server_version_num / 10000);
  if (!(version >= server)) throw new BackupError(`${tool} es de la versión ${version} y la base, de la ${server}. Usa la ${server} o una mayor.`);
}

/** Guarda la base en `path`. Devuelve cuántas tablas y filas quedaron. */
export async function backup(databaseUrl, path) {
  if (!path.endsWith('.sql.gz')) throw new BackupError('El archivo debe terminar en .sql.gz: así Git lo ignora.');
  if (existsSync(path)) throw new BackupError('Ese archivo ya existe. Elige otro nombre.');
  return withTools(databaseUrl, async (run) => {
    const client = await connect(databaseUrl);
    try {
      await requireVersion(run, 'pg_dump', client);
      await client.query(FORMAT);
      // El resumen y el volcado ven la base en el mismo instante, aunque alguien la esté usando.
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const { rows: [{ snapshot }] } = await client.query('SELECT pg_export_snapshot() AS snapshot');
      const tables = (await client.query(TABLES)).rows.map(({ name }) => name);
      if (!tables.includes('public.schema_migrations')) throw new BackupError('Esa base no tiene las tablas de Nexo.');
      const checks = [];
      let rows = 0;
      for (const table of tables) {
        const expected = EMPTIED.includes(table) ? '0:' : (await client.query(`SELECT ${summary(table)} AS value`)).rows[0].value;
        rows += Number(expected.split(':')[0]);
        checks.push(`IF ${summary(table)} <> '${expected}' THEN RAISE EXCEPTION 'no coincide' USING ERRCODE = '${MISMATCH}'; END IF;`);
      }
      const dump = await run('pg_dump', ['--no-password', '--no-owner', '--no-privileges', `--snapshot=${snapshot}`,
        ...EMPTIED.map((table) => `--exclude-table-data=${table}`)]);
      if (dump.code !== 0) throw new BackupError('pg_dump no pudo leer la base. No se guardó ningún respaldo.');
      const partial = `${path}.tmp`;
      try {
        await writeFile(partial, pack(`${dump.output}\n${FORMAT}\nDO $nexo$ BEGIN\n${checks.join('\n')}\nEND $nexo$;`), { flag: 'wx', mode: 0o600 });
        await rename(partial, path);
      } catch (error) {
        if (error.code !== 'EEXIST') await rm(partial, { force: true });
        throw new BackupError(`No se pudo escribir el archivo (${error.code}).`);
      }
      return { tables: tables.length, rows };
    } finally { await client.end().catch(() => {}); }
  });
}

/** Restaura en una base vacía, en una sola transacción: o queda todo igual, o no cambia nada. */
export async function restore(databaseUrl, path) {
  const sql = unpack(await readFile(path).catch(() => { throw new BackupError('No se pudo leer el archivo.'); }));
  return withTools(databaseUrl, async (run) => {
    const client = await connect(databaseUrl);
    try {
      await requireVersion(run, 'psql', client);
      const result = await run('psql', ['--no-psqlrc', '--no-password', '--quiet', '--single-transaction',
        '--set=ON_ERROR_STOP=1', '--set=VERBOSITY=sqlstate', '--file=-'], `${REFUSE_IF_NOT_EMPTY}\n${sql}`);
      if (result.code !== 0) {
        if (result.errors.includes(NOT_EMPTY)) throw new BackupError('La base no está vacía. No se cambió nada.');
        if (result.errors.includes(MISMATCH)) throw new BackupError('El contenido no coincide con el respaldado. La base quedó vacía.');
        const state = result.errors.match(/ERROR:\s+([0-9A-Z]{5})\b/)?.[1];
        throw new BackupError(`La restauración falló${state ? ` (${state})` : ''}. La base quedó vacía.`);
      }
      const tables = (await client.query(TABLES)).rows.map(({ name }) => name);
      const { rows: [{ rows }] } = await client.query(`SELECT ${tables.map((table) => `(SELECT count(*) FROM ${table})`).join(' + ')} AS rows`);
      return { tables: tables.length, rows: Number(rows) };
    } finally { await client.end().catch(() => {}); }
  });
}

/** Punto de entrada de los dos comandos. */
export async function runCommand(usage, work) {
  const [path, ...rest] = process.argv.slice(2).filter((arg) => arg !== '--');
  if (!process.env.DATABASE_URL || !path || rest.length) {
    console.error(usage);
    process.exitCode = 1;
    return;
  }
  try { await work(process.env.DATABASE_URL, path); } catch (error) {
    console.error(error instanceof BackupError ? error.message : `Error inesperado: ${error.code ?? error.name}`);
    process.exitCode = 1;
  }
}
