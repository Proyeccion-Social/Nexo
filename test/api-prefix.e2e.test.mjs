// R074 / D026: la API cuelga de /api/v1; /ping queda en la raíz y la interfaz sigue en /app/.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startApp } from './support/app.mjs';
import { createTestDatabase } from './support/database.mjs';

let database;
let app;
before(async () => {
  database = await createTestDatabase();
  app = await startApp(database.executor);
});
after(async () => { await app?.app.close(); await database?.db.close(); });

const get = (path) => fetch(`${app.baseUrl}${path}`, { redirect: 'manual' });

test('las rutas de la API responden bajo /api/v1', async () => {
  const response = await get('/api/v1/catalog/semesters');
  assert.equal(response.status, 200);
  assert.ok((await response.json()).length > 0);
  assert.equal((await get('/api/v1/catalog/campuses')).status, 200);
  assert.equal((await get('/api/v1/auth/me')).status, 401);
});

test('las rutas sin prefijo ya no existen', async () => {
  for (const path of ['/catalog/semesters', '/auth/me', '/schedules', '/planner/validate', '/me/progress', '/admin/offer/semesters']) {
    assert.equal((await get(path)).status, 404, path);
  }
});

test('/ping sigue en la raíz y no existe bajo el prefijo', async () => {
  const ping = await get('/ping');
  assert.equal(ping.status, 200);
  assert.equal(await ping.text(), 'pong');
  assert.equal((await get('/api/v1/ping')).status, 404);
});

test('la raíz sigue en 404 y la interfaz en /app/', async () => {
  assert.equal((await get('/')).status, 404);
  const page = await get('/app/');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
});

test('OpenAPI documenta cada ruta bajo /api/v1 salvo /ping, y Swagger sigue en /api', async () => {
  const document = await (await get('/api-json')).json();
  const paths = Object.keys(document.paths);
  assert.ok(paths.length > 10);
  assert.deepEqual(paths.filter((path) => path !== '/ping' && !path.startsWith('/api/v1/')), []);
  assert.ok(paths.includes('/ping'));
  assert.ok(paths.includes('/api/v1/admin/offer/semesters'));
  const ui = await fetch(`${app.baseUrl}/api`);
  assert.equal(ui.status, 200);
});

test('el cliente web antepone /api/v1 a todas sus llamadas', async () => {
  const source = await (await get('/app/api.js')).text();
  assert.match(source, /const API_PREFIX = '\/api\/v1'/);
  assert.match(source, /fetch\(`\$\{API_PREFIX\}\$\{path\}`/);
  assert.equal((source.match(/fetch\(/g) ?? []).length, 1, 'api.js solo debe llamar a fetch en un lugar');
});
