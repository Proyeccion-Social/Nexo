// R142, R063: lo que se publica y lo que se documenta no se separan del código.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { VARIABLES } from '../dist/config/env.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('la guía de despliegue explica exactamente las variables que valida la API', () => {
  const rows = [...read('documentacion/despliegue.md').matchAll(/^\| `([A-Z][A-Z0-9_]+)` \|/gm)].map(([, name]) => name);
  // Las dos primeras las leen Node y el arranque; las otras, Vercel y el cliente de AWS.
  const others = ['NODE_ENV', 'PORT', 'ENABLE_EXPERIMENTAL_COREPACK', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY'];
  assert.deepEqual(rows.toSorted(), [...VARIABLES, ...others].toSorted());
});

test('las guías no traen direcciones de base, claves ni correos reales', () => {
  for (const name of ['despliegue', 'respaldo', 'demo', 'seguimiento']) {
    const text = read(`documentacion/${name}.md`);
    for (const pattern of [/neon\.tech/, /AKIA[0-9A-Z]{16}/, /sqs\.[a-z0-9-]+\.amazonaws/, /\bep-[a-z]+-[a-z]+/, /eyJ[\w-]{10,}/]) assert.doesNotMatch(text, pattern, name);
    const emails = (text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? [])
      .filter((email) => !/^(estudiante\.demo|admin\.demo)@udistrital\.edu\.co$|^no-reply@proysocial\.org$/.test(email));
    assert.deepEqual(emails, [], name);
  }
});

test('Git ignora los respaldos', () => {
  for (const file of ['.gitignore', '.vercelignore']) assert.match(read(file), /^\*\.sql\.gz$/m, file);
});

test('R141: la interfaz publicada lleva HSTS y una política sin excepciones', () => {
  const [{ source, headers }] = JSON.parse(read('web/vercel.json')).headers;
  const values = Object.fromEntries(headers.map(({ key, value }) => [key, value]));
  assert.equal(source, '/(.*)');
  assert.equal(values['Strict-Transport-Security'], 'max-age=31536000');
  assert.equal(values['X-Content-Type-Options'], 'nosniff');
  assert.match(values['Content-Security-Policy'], /frame-ancestors 'none'/);
  assert.doesNotMatch(values['Content-Security-Policy'], /unsafe|https?:|\*|data:|blob:/);
});
