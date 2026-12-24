// R045: sesión persistente con cookie de renovación que rota.
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { hash } from 'bcrypt';
import { refreshCookieOptions } from '../dist/auth/refresh-cookie.js';
import { createTestDatabase } from './support/database.mjs';
import { startApp } from './support/app.mjs';
import { call } from './support/cookies.mjs';

const email = 'sesion@udistrital.edu.co';
const password = 'ClaveSegura123';
let app;
let baseUrl;
let sql;

before(async () => {
  ({ executor: sql } = await createTestDatabase({ seed: false }));
  ({ app, baseUrl } = await startApp(sql));
  await sql.query(`INSERT INTO users (email, nickname, password_hash, student_code, entry_semester, active, email_verified_at)
    VALUES ($1, 'Sesion_1', $2, '20231515001', '2023-1', TRUE, now())`, [email, await hash(password, 4)]);
});
beforeEach(() => sql.query('DELETE FROM sessions'));
after(async () => { await app?.close(); });

const login = () => call(baseUrl, '/auth/login', { body: { email, password } });
const refresh = (cookie) => call(baseUrl, '/auth/refresh', { cookie });
const me = (token) => call(baseUrl, '/auth/me', { method: 'GET', token });
const age = (seconds) => sql.query('UPDATE sessions SET rotated_at = rotated_at - make_interval(secs => $1)', [seconds]);

test('el ingreso entrega un token de 15 minutos y una cookie HttpOnly que no viaja en el cuerpo', async () => {
  const response = await login();
  assert.equal(response.status, 200);
  assert.equal(response.body.expiresIn, 900);
  assert.deepEqual(Object.keys(response.body).sort(), ['accessToken', 'expiresIn', 'tokenType']);
  assert.match(response.setCookie, /^nexo_refresh=[0-9a-f-]{36}\.[\w-]{43};/);
  for (const attribute of [/HttpOnly/i, /SameSite=Lax/i, /Path=\/api\/v1\/auth/i, /Max-Age=604800/i]) assert.match(response.setCookie, attribute);
  assert.doesNotMatch(response.setCookie, /Secure/i);
  const [row] = await sql.query('SELECT token_hash FROM sessions');
  assert.ok(!response.cookie.includes(row.token_hash), 'en la base solo está el resumen');
});

test('la cookie es Secure solo en production', () => {
  assert.equal(refreshCookieOptions({ NODE_ENV: 'production' }).secure, true);
  assert.equal(refreshCookieOptions({ NODE_ENV: 'development' }).secure, false);
});

test('renovar rota el token; el anterior vale 10 segundos sin cambiar la cookie', async () => {
  const first = await login();
  const second = await refresh(first.cookie);
  assert.equal(second.status, 200);
  assert.notEqual(second.cookie, first.cookie);
  const concurrent = await refresh(first.cookie);
  assert.equal(concurrent.status, 200, 'la otra pestaña no queda fuera');
  assert.equal(concurrent.setCookie, null);
  assert.equal((await me(concurrent.body.accessToken)).status, 200);
  assert.equal((await refresh(second.cookie)).status, 200);
});

test('reutilizar un token reemplazado pasado el margen cierra la sesión', async () => {
  const first = await login();
  const second = await refresh(first.cookie);
  await age(11);
  const reused = await refresh(first.cookie);
  assert.equal(reused.status, 401);
  assert.match(reused.setCookie, /Expires=Thu, 01 Jan 1970/);
  assert.equal((await refresh(second.cookie)).status, 401);
  assert.equal((await me(second.body.accessToken)).status, 401);
});

test('cerrar sesión invalida al instante solo esa sesión', async () => {
  const here = await login();
  const elsewhere = await login();
  const out = await call(baseUrl, '/auth/logout', { cookie: here.cookie });
  assert.equal(out.status, 204);
  assert.equal((await me(here.body.accessToken)).status, 401);
  assert.equal((await refresh(here.cookie)).status, 401);
  assert.equal((await me(elsewhere.body.accessToken)).status, 200);
});

test('una sesión sin usar más de 7 días venció', async () => {
  const session = await login();
  await sql.query("UPDATE sessions SET expires_at = now() - interval '1 second'");
  assert.equal((await refresh(session.cookie)).status, 401);
  assert.equal((await me(session.body.accessToken)).status, 401);
});

test('renovar y cerrar exigen JSON; sin cookie o con una mal formada responden 401', async () => {
  const session = await login();
  for (const path of ['/auth/refresh', '/auth/logout']) {
    const form = await call(baseUrl, path, { cookie: session.cookie, contentType: 'application/x-www-form-urlencoded' });
    assert.equal(form.status, 415, path);
  }
  assert.equal((await me(session.body.accessToken)).status, 200);
  for (const cookie of [undefined, 'nexo_refresh=basura', 'nexo_refresh=a.b.c']) assert.equal((await refresh(cookie)).status, 401);
});

test('el ingreso no distingue un correo inexistente de una contraseña mala', async () => {
  const wrong = await call(baseUrl, '/auth/login', { body: { email, password: 'otraClave123' } });
  const unknown = await call(baseUrl, '/auth/login', { body: { email: 'nadie@udistrital.edu.co', password } });
  assert.equal(wrong.status, 401);
  assert.deepEqual([wrong.status, wrong.body], [unknown.status, unknown.body]);
  assert.equal(wrong.body.message, 'Correo o contraseña incorrectos, o cuenta sin verificar');
});
