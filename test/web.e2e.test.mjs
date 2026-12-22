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

test('R027: /app/ sirve la interfaz HTML sin token y GET / conserva su 404', async () => {
  const page = await fetch(`${baseUrl}/app/`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /^text\/html/);
  assert.match(await page.text(), /<html/i);
  const redirect = await fetch(`${baseUrl}/app`, { redirect: 'manual' });
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.get('location'), '/app/');
  assert.equal((await fetch(`${baseUrl}/`)).status, 404);
  assert.equal((await fetch(`${baseUrl}/app/no-existe.js`)).status, 404);
});

test('R027: los módulos de la interfaz se sirven con su tipo', async () => {
  for (const [file, type] of [['app.js', /javascript/], ['styles.css', /text\/css/]]) {
    const response = await fetch(`${baseUrl}/app/${file}`);
    assert.equal(response.status, 200, file);
    assert.match(response.headers.get('content-type'), type);
  }
});

test('R028: la hoja de estilos de impresión usa carta horizontal', async () => {
  const css = await (await fetch(`${baseUrl}/app/styles.css`)).text();
  assert.match(css, /@page\s*\{[^}]*size:\s*letter landscape/);
  assert.match(css, /@media print/);
});

test('sin DATABASE_URL el catálogo responde 503 y la interfaz sigue disponible', async () => {
  assert.equal((await fetch(`${baseUrl}/api/v1/catalog/semesters`)).status, 503);
  assert.equal((await fetch(`${baseUrl}/ping`)).status, 200);
});
