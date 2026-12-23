import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApplication } from '../dist/app.js';

let app;
let baseUrl;

before(async () => {
  app = await createApplication();
  app.useLogger(false);
  await app.listen(0, '127.0.0.1');
  baseUrl = `http://127.0.0.1:${app.getHttpServer().address().port}`;
});

after(async () => { await app?.close(); });

test('R027: la API ya no sirve la interfaz: / y /app/ dan 404', async () => {
  for (const path of ['/', '/app', '/app/', '/app/index.html', '/app/app.js']) {
    assert.equal((await fetch(`${baseUrl}${path}`, { redirect: 'manual' })).status, 404, path);
  }
});

test('sin DATABASE_URL el catálogo responde 503 y /ping sigue disponible', async () => {
  assert.equal((await fetch(`${baseUrl}/api/v1/catalog/semesters`)).status, 503);
  assert.equal((await fetch(`${baseUrl}/ping`)).status, 200);
});
