// R063: respaldo y restauración en PostgreSQL real, con bases temporales propias. Necesita pg_dump y psql.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import pg from 'pg';
import { createApplication } from '../dist/app.js';
import { insertAccount, PASSWORD } from './support/accounts.mjs';
import { call } from './support/cookies.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'nexo-backup-'));
const file = join(dir, 'prueba.sql.gz');
const created = [];
let admin;

before(async () => {
  assert.equal(new URL(process.env.DATABASE_URL).pathname, '/nexo_integration_test', 'Solo se usa el servidor de la base aislada');
  process.env.JWT_SECRET = 'integration-test-secret-with-at-least-32-bytes';
  admin = new pg.Client(process.env.DATABASE_URL);
  await admin.connect();
});
after(async () => {
  for (const name of created) await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await admin.end();
  rmSync(dir, { recursive: true, force: true });
});

async function newDatabase() {
  const name = `nexo_respaldo_${randomBytes(4).toString('hex')}`;
  await admin.query(`CREATE DATABASE ${name} TEMPLATE template0`);
  created.push(name);
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = `/${name}`;
  return url.href;
}
async function query(url, sql, params) {
  const client = new pg.Client(url);
  await client.connect();
  try { return (await client.query(sql, params)).rows; } finally { await client.end(); }
}
const run = (script, url, path) => spawnSync(process.execPath, [`scripts/${script}.mjs`, path],
  { cwd: root, env: { ...process.env, DATABASE_URL: url }, encoding: 'utf8', timeout: 60_000, windowsHide: true });
const tables = (url) => query(url, "SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = 'public'").then(([{ n }]) => n);

async function withApi(url, work) {
  process.env.DATABASE_URL = url;
  const app = await createApplication();
  app.useLogger(false);
  await app.listen(0, '127.0.0.1');
  try { return await work(`http://127.0.0.1:${app.getHttpServer().address().port}`); } finally { await app.close(); process.env.DATABASE_URL = original; }
}
const original = process.env.DATABASE_URL;

test('ida y vuelta: queda igual, se puede ingresar y guardar, y las sesiones anteriores no sirven', async () => {
  const source = await newDatabase();
  assert.equal(run('migrate', source).status, 0);
  await query(source, readFileSync(join(root, 'test/fixtures/demo_catalog.sql'), 'utf8'));
  const sql = { query: (text, params) => query(source, text, params) };
  const person = await insertAccount(sql);
  await insertAccount(sql, 'pending');
  const [{ id: groupId }] = await query(source, 'SELECT id::int FROM course_groups WHERE semester_id = (SELECT id FROM semesters WHERE active) ORDER BY id LIMIT 1');
  const credentials = { body: { email: person.email, password: PASSWORD } };
  const cookie = await withApi(source, async (base) => {
    const { body: { accessToken: token }, cookie: session } = await call(base, '/auth/login', credentials);
    const { body: schedule } = await call(base, '/schedules', { token, body: { name: 'Horario ñandú "1"\\t' } });
    assert.equal((await call(base, `/schedules/${schedule.id}/groups`, { token, body: { groupId } })).status, 201);
    assert.equal((await call(base, '/reports', { token, body: { type: 'SUGERENCIA', description: 'Dos líneas\ny un tabulador\taquí.',
      context: { path: '/', appVersion: '0.1.0', screen: { width: 1, height: 1 } } } })).status, 201);
    return session;
  });

  const saved = run('backup', source, file);
  assert.equal(saved.status, 0, saved.stderr);
  assert.match(saved.stdout, /\d+ tablas y \d+ filas/);
  assert.match(run('backup', source, file).stderr, /ya existe/);
  const target = await newDatabase();
  const restored = run('restore', target, file);
  assert.equal(restored.status, 0, restored.stderr);
  assert.match(restored.stdout, /iguales a las respaldadas/);

  // Se compara aparte, sin confiar en la comprobación del propio comando.
  const emptied = ['sessions', 'email_tokens', 'signup_reservations', 'auth_attempts'];
  const names = (await query(source, "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1")).map(({ tablename }) => tablename);
  assert.ok(names.length > 15);
  for (const name of names) {
    const rows = (url) => query(url, `SELECT x::text AS row FROM ${name} x ORDER BY 1`);
    assert.deepEqual(await rows(target), emptied.includes(name) ? [] : await rows(source), name);
  }
  assert.ok((await query(source, 'SELECT 1 FROM sessions')).length > 0);

  await withApi(target, async (base) => {
    assert.equal((await call(base, '/auth/refresh', { cookie })).status, 401);
    const { body: { accessToken: token } } = await call(base, '/auth/login', credentials);
    const { body: [schedule] } = await call(base, '/schedules', { token, method: 'GET' });
    assert.equal(schedule.name, 'Horario ñandú "1"\\t');
    assert.equal((await call(base, '/schedules', { token, body: { name: 'Después' } })).status, 201);
  });
  assert.match(run('migrate', target).stdout, /0 aplicada/);
});

test('una base con datos no se toca, y un archivo malo la deja vacía', async () => {
  const used = await newDatabase();
  await query(used, 'CREATE TABLE ajena (id INT); INSERT INTO ajena VALUES (7)');
  const refused = run('restore', used, file);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /no está vacía/);
  assert.deepEqual(await query(used, 'SELECT id FROM ajena'), [{ id: 7 }]);
  assert.equal(await tables(used), 1);

  const empty = await newDatabase();
  const text = gunzipSync(readFileSync(file)).toString('utf8');
  const bad = {
    cortado: readFileSync(file).subarray(0, 5000),
    'cortado y recomprimido': gzipSync(text.slice(0, text.length / 2)),
    'con un dato cambiado': gzipSync(text.replace('Horario ñandú', 'Horario nandu')),
    'con SQL dañado': gzipSync(text.replace('CREATE TABLE public.users', 'CREATE TABLA public.users')),
  };
  for (const [name, content] of Object.entries(bad)) {
    const path = join(dir, 'malo.sql.gz');
    writeFileSync(path, content);
    const result = run('restore', empty, path);
    assert.equal(result.status, 1, name);
    assert.ok(result.stderr.trim(), name);
    assert.equal(await tables(empty), 0, name);
  }
});

test('ningún error muestra la conexión', async () => {
  const url = new URL(original);
  url.password = 'clave-identificable';
  url.pathname = '/base_que_no_existe';
  for (const [script, path] of [['backup', join(dir, 'otro.sql.gz')], ['restore', file]]) {
    const { status, stdout, stderr } = run(script, url.href, path);
    assert.equal(status, 1);
    assert.match(stderr, /No se pudo conectar/);
    assert.doesNotMatch(stdout + stderr, /clave-identificable|base_que_no_existe|127\.0\.0\.1/);
  }
  assert.ok(!existsSync(join(dir, 'otro.sql.gz')));
});
