// R141, R144: cabeceras de la API y documentación solo fuera de producción.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, test } from 'node:test';
import { createTestDatabase } from './support/database.mjs';
import { startApp } from './support/app.mjs';

const started = {};

before(async () => {
  const { executor } = await createTestDatabase({ seed: false });
  started.local = await startApp(executor);
  process.env.NODE_ENV = 'production';
  try { started.production = await startApp(executor); } finally { process.env.NODE_ENV = 'test'; }
});
after(async () => { for (const { app } of Object.values(started)) await app.close(); });

const get = (profile, path, options) => fetch(`${started[profile].baseUrl}${path}`, options);

test('toda respuesta lleva las cabeceras, también los errores, y no anuncia el servidor', async () => {
  for (const profile of ['local', 'production']) {
    for (const [path, status, options] of [['/ping', 200], ['/api/v1/catalog/campuses', 200], ['/api/v1/auth/me', 401], ['/no-existe', 404],
      ['/api/v1/auth/login', 400, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' }]]) {
      const { status: answered, headers } = await get(profile, path, options);
      assert.equal(answered, status, path);
      const policy = headers.get('content-security-policy');
      assert.match(policy, /default-src 'none'/, path);
      // A una ruta que no existe responde Express con su propia política, más corta; X-Frame-Options sigue ahí.
      if (path !== '/no-existe') assert.match(policy, /frame-ancestors 'none'/, path);
      assert.doesNotMatch(policy, /unsafe|https?:|\*/, path);
      assert.equal(headers.get('x-content-type-options'), 'nosniff', path);
      assert.equal(headers.get('x-frame-options'), 'DENY', path);
      assert.equal(headers.get('x-powered-by'), null, path);
    }
  }
});

test('HSTS solo en producción, por un año o más y sin lista de precarga', async () => {
  assert.equal((await get('local', '/ping')).headers.get('strict-transport-security'), null);
  const value = (await get('production', '/ping')).headers.get('strict-transport-security');
  assert.ok(Number(value.match(/^max-age=(\d+)/)[1]) >= 31536000);
  assert.doesNotMatch(value, /preload|includeSubDomains/i);
});

test('R144: la documentación responde en local, y en producción da 404', async () => {
  for (const path of ['/api', '/api/', '/api-json', '/api-yaml', '/api/swagger-ui-init.js']) {
    assert.equal((await get('local', path)).status, 200, path);
    assert.equal((await get('production', path)).status, 404, path);
  }
});

test('la política de la documentación admite sus hojas en línea sin unsafe-inline', async () => {
  const response = await get('local', '/api');
  const policy = response.headers.get('content-security-policy');
  assert.doesNotMatch(policy, /unsafe/);
  const styles = [...(await response.text()).matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)];
  assert.ok(styles.length > 0);
  for (const [, css] of styles) {
    assert.ok(policy.includes(`'sha256-${createHash('sha256').update(css).digest('base64')}'`),
      'Swagger UI cambió su página: actualiza DOCS_STYLES en src/config/security-headers.ts');
  }
});
