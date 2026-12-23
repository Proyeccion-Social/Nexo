import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { load } from 'js-yaml';

const path = new URL('../.github/workflows/db-migrate.yml', import.meta.url);
const text = readFileSync(path, 'utf8');
const workflow = load(text);

test('el workflow es YAML válido con los disparadores esperados', () => {
  assert.deepEqual(Object.keys(workflow.on).sort(), ['push', 'workflow_dispatch']);
  assert.deepEqual(workflow.on.push.branches, ['develop']);
  assert.ok(workflow.on.push.paths.includes('migrations/*.sql'));
});

test('no usa pull_request ni pull_request_target', () => {
  assert.doesNotMatch(text, /pull_request/);
});

test('permisos mínimos y concurrencia sin cancelar', () => {
  assert.deepEqual(workflow.permissions, { contents: 'read' });
  assert.equal(workflow.concurrency['cancel-in-progress'], false);
});

test('DATABASE_URL solo se lee de secrets.DATABASE_URL, en el paso que migra', () => {
  const uses = text.match(/\$\{\{[^}]*\}\}/g) ?? [];
  assert.deepEqual(uses, ['${{ secrets.DATABASE_URL }}']);
  assert.doesNotMatch(text, /\b(vars|inputs)\./);
  const steps = workflow.jobs.migrate.steps;
  const withSecret = steps.filter((step) => step.env?.DATABASE_URL !== undefined);
  assert.equal(withSecret.length, 1);
  assert.equal(withSecret[0].env.DATABASE_URL, '${{ secrets.DATABASE_URL }}');
  assert.match(withSecret[0].run, /pnpm run db:migrate/);
  assert.equal(workflow.env, undefined);
  assert.equal(workflow.jobs.migrate.env, undefined);
});

test('nunca imprime la cadena de conexión', () => {
  assert.doesNotMatch(text, /(echo|printf|cat)[^\n]*\$\{?DATABASE_URL\}?(?!\s*\]|")/);
  const run = workflow.jobs.migrate.steps.at(-1).run;
  for (const line of run.split('\n')) {
    if (/echo|printf/.test(line)) assert.doesNotMatch(line, /\$\{?DATABASE_URL/);
  }
});

test('sin secreto informa y termina con éxito', () => {
  const run = workflow.jobs.migrate.steps.at(-1).run;
  assert.match(run, /if \[ -z "\$DATABASE_URL" \]/);
  assert.match(run, /exit 0/);
});

test('usa Node 24 y pnpm 11.25.0', () => {
  assert.match(text, /node-version: '24'/);
  assert.match(text, /pnpm@11\.25\.0/);
});

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

test('docker-compose.yml: postgres:16, volumen, healthcheck, puerto parametrizado y sin pgAdmin', () => {
  const compose = load(read('docker-compose.yml'));
  const db = compose.services.db;
  assert.equal(db.image, 'postgres:16');
  assert.deepEqual(db.ports, ['${NEXO_DB_PORT:-5432}:5432']);
  assert.match(db.healthcheck.test.join(' '), /pg_isready/);
  assert.ok(db.volumes.some((volume) => volume.startsWith('nexo-db-data:')));
  assert.ok('nexo-db-data' in compose.volumes);
  assert.deepEqual(Object.keys(compose.services), ['db', 'api', 'web']);
  assert.doesNotMatch(read('docker-compose.yml'), /pgadmin/i);
});

test('Docker en local: sin claves escritas, sin .env en la imagen y con las versiones del proyecto', () => {
  const { api, web } = load(read('docker-compose.yml')).services;
  assert.deepEqual(Object.keys(api.environment), ['DATABASE_URL']);
  assert.match(api.command.join(' '), /JWT_SECRET="\$\$\(node -p 'crypto\.randomBytes\(32\)/);
  for (const { ports } of [api, web]) assert.ok(ports.every((port) => port.startsWith('127.0.0.1:')), ports.join());
  const ignored = read('.dockerignore').split('\n').map((line) => line.trim());
  assert.equal(ignored.find((line) => line && !line.startsWith('#')), '*');
  assert.ok(ignored.includes('**/.env*'));
  const { packageManager } = JSON.parse(read('package.json'));
  assert.ok(read('Dockerfile').includes(`npm install --global ${packageManager} `));
});

test('.vercelignore excluye secretos y carpetas que no son de la función', () => {
  const lines = read('.vercelignore').split('\n').map((line) => line.trim());
  for (const entry of ['.env', '.env.*', 'documentacion', 'test', 'sdd', 'openspec', '.agents',
    'scripts/pdf-extractor/.venv', 'node_modules']) assert.ok(lines.includes(entry), entry);
});

test('no existe vercel.json (la configuración sale de la detección de Vercel)', () => {
  assert.equal(existsSync(new URL('../vercel.json', import.meta.url)), false);
});
