// R046: verificación del correo, plazo de 24 horas y bloqueo de guardado.
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { createTestDatabase } from './support/database.mjs';
import { startApp, tokenFor } from './support/app.mjs';
import { call } from './support/cookies.mjs';
import { insertAccount, PASSWORD } from './support/accounts.mjs';

let app;
let baseUrl;
let sql;
let mailer;

before(async () => {
  ({ executor: sql } = await createTestDatabase());
  ({ app, baseUrl, mailer } = await startApp(sql));
});
beforeEach(() => sql.query('DELETE FROM auth_attempts'));
after(async () => { await app?.close(); });

const resend = (email) => call(baseUrl, '/auth/verification', { body: { email } });
const verify = (token, password) => call(baseUrl, '/auth/verify', { body: { token, password } });
const login = (email) => call(baseUrl, '/auth/login', { body: { email, password: PASSWORD } });
const account = async (id) => (await sql.query(`SELECT email_verified_at IS NOT NULL AS verified, verify_by AS "verifyBy"
  FROM users WHERE id = $1`, [id]))[0];
const linkFor = async (user) => { await resend(user.email); return mailer.token(user.email); };

test('una cuenta nueva no entra hasta confirmar su correo con su contraseña, y entonces queda dentro', async () => {
  const user = await insertAccount(sql, 'pending');
  assert.equal((await login(user.email)).status, 401);
  const token = await linkFor(user);

  const asked = await verify(token);
  assert.equal(asked.status, 400);
  assert.equal(asked.body.code, 'PASSWORD_REQUIRED');
  const wrong = await verify(token, 'otraClave123');
  assert.equal(wrong.status, 401);
  assert.equal((await account(user.id)).verified, false);

  const done = await verify(token, PASSWORD);
  assert.equal(done.status, 200);
  assert.match(done.setCookie, /^nexo_refresh=/);
  assert.deepEqual(await account(user.id), { verified: true, verifyBy: null });
  assert.equal((await call(baseUrl, '/auth/me', { method: 'GET', token: done.body.accessToken })).status, 200);
  assert.equal((await login(user.email)).status, 200);
});

test('una cuenta anterior entra sin verificar y se verifica sin contraseña ni sesión nueva', async () => {
  const user = await insertAccount(sql, 'legacy');
  assert.equal((await login(user.email)).status, 200);
  const done = await verify(await linkFor(user));
  assert.equal(done.status, 204);
  assert.equal(done.setCookie, null);
  assert.equal((await account(user.id)).verified, true);
});

test('un enlace sirve una vez, vence y lo reemplaza el siguiente', async () => {
  const user = await insertAccount(sql, 'legacy');
  const first = await linkFor(user);
  const second = await linkFor(user);
  assert.equal((await verify(first)).body.code, 'INVALID_LINK');
  await sql.query("UPDATE email_tokens SET expires_at = now() - interval '1 second' WHERE user_id = $1", [user.id]);
  assert.equal((await verify(second)).body.code, 'INVALID_LINK');
  const third = await linkFor(user);
  assert.equal((await verify(third)).status, 204);
  assert.equal((await verify(third)).body.code, 'INVALID_LINK');
});

test('el reenvío responde igual siempre, no alarga el plazo y el enlace no dura más que la cuenta', async () => {
  const pending = await insertAccount(sql, 'pending');
  const verified = await insertAccount(sql, 'verified');
  await sql.query("UPDATE users SET verify_by = now() + interval '2 hours' WHERE id = $1", [pending.id]);
  const before = (await account(pending.id)).verifyBy;
  const answers = [];
  for (const email of [pending.email, verified.email, 'nadie@udistrital.edu.co']) answers.push(await resend(email));
  assert.deepEqual(answers.map((r) => [r.status, r.body]), [[202, null], [202, null], [202, null]]);
  assert.equal(mailer.to(verified.email).length, 0);
  assert.equal(mailer.to('nadie@udistrital.edu.co').length, 0);
  assert.deepEqual((await account(pending.id)).verifyBy, before);
  const [token] = await sql.query('SELECT expires_at <= $2 AS capped FROM email_tokens WHERE user_id = $1', [pending.id, before]);
  assert.equal(token.capped, true);
});

test('3 reenvíos por correo y hora', async () => {
  const user = await insertAccount(sql, 'legacy');
  const statuses = [];
  for (let i = 0; i < 4; i++) statuses.push((await resend(user.email)).status);
  assert.deepEqual(statuses, [202, 202, 202, 429]);
});

test('a las 24 horas la cuenta nueva desaparece; la anterior se conserva con sus datos', async () => {
  const pending = await insertAccount(sql, 'pending');
  const legacy = await insertAccount(sql, 'legacy');
  await sql.query("INSERT INTO schedules (user_id, semester_id, name) SELECT $1, id, 'Antiguo' FROM semesters WHERE active", [legacy.id]);
  await sql.query("UPDATE users SET verify_by = now() - interval '1 second' WHERE id = $1", [pending.id]);
  await sql.query("UPDATE users SET created_at = now() - interval '400 days' WHERE id = $1", [legacy.id]);
  assert.equal((await login(legacy.email)).status, 200);
  assert.equal(await account(pending.id), undefined);
  assert.equal((await sql.query('SELECT 1 FROM schedules WHERE user_id = $1', [legacy.id])).length, 1);
});

/** Rutas registradas en la aplicación, con los parámetros sustituidos. */
function routes() {
  return app.getHttpAdapter().getInstance().router.stack.filter((layer) => layer.route)
    .flatMap((layer) => Object.keys(layer.route.methods).map((method) =>
      [method.toUpperCase(), String(layer.route.path).replace('/api/v1', '').replace(/:\w+/g, '1'), String(layer.route.path)]))
    .filter(([method, , full]) => full.startsWith('/api/v1') && !['GET', 'HEAD'].includes(method));
}

test('sin verificar, toda ruta que guarda responde 403 EMAIL_NOT_VERIFIED y nada cambia', async () => {
  const user = await insertAccount(sql, 'legacy');
  const token = await tokenFor(user.id);
  // Las públicas no piden sesión; borrar la cuenta propia se permite (D081).
  const open = ['/auth/register', '/auth/login', '/auth/refresh', '/auth/logout', '/auth/verify', '/auth/verification',
    '/auth/password/forgot', '/auth/password/reset', '/planner/validate', '/planner/options', '/planner/selectable'];
  // Es POST por el largo de la lista, pero solo lee; la prueba siguiente comprueba que responde.
  const reads = ['/schedules/1/selectable'];
  const guarded = routes().filter(([method, path]) => !open.includes(path) && !reads.includes(path) && !(method === 'DELETE' && path === '/auth/me'));
  assert.ok(guarded.length >= 14, `solo ${guarded.length} rutas`);
  for (const [method, path] of guarded) {
    const response = await call(baseUrl, path, { method, token });
    assert.equal(response.status, 403, `${method} ${path}`);
    assert.equal(response.body.code, 'EMAIL_NOT_VERIFIED', `${method} ${path}`);
  }
  assert.equal((await sql.query('SELECT 1 FROM schedules WHERE user_id = $1', [user.id])).length, 0);
});

test('sin verificar se puede leer; un administrador sin verificar no usa la administración', async () => {
  const user = await insertAccount(sql, 'legacy');
  const token = await tokenFor(user.id);
  assert.equal((await call(baseUrl, '/schedules', { method: 'GET', token })).status, 200);
  const [{ id }] = await sql.query("INSERT INTO schedules (user_id, semester_id, name) SELECT $1, id, 'Antiguo' FROM semesters WHERE active RETURNING id::int AS id", [user.id]);
  const counted = await call(baseUrl, `/schedules/${id}/selectable`, { method: 'POST', token, body: { candidateIds: [1] } });
  assert.deepEqual([counted.status, counted.body.map(({ subjectId }) => subjectId)], [200, [1]]);
  await sql.query("UPDATE users SET role = 'ADMINISTRADOR' WHERE id = $1", [user.id]);
  const admin = await call(baseUrl, '/admin/offer/semesters', { method: 'GET', token });
  assert.equal(admin.status, 403);
  assert.equal(admin.body.code, 'EMAIL_NOT_VERIFIED');
  const guest = await call(baseUrl, '/planner/validate', { body: { semester: '2027-1', groupIds: [] } });
  assert.notEqual(guest.status, 403);
  assert.notEqual(guest.status, 401);
});

test('si el envío falla la respuesta es la misma y el registro no lleva el enlace', async () => {
  const user = await insertAccount(sql, 'legacy');
  const original = mailer.send;
  const logged = [];
  const error = console.error;
  console.error = (...args) => logged.push(args.join(' '));
  mailer.send = async (mail) => { throw new Error(mail.html); };
  try {
    assert.equal((await resend(user.email)).status, 202);
  } finally {
    mailer.send = original;
    console.error = error;
  }
  assert.ok(logged.length > 0);
  assert.doesNotMatch(logged.join(' '), /token|http/);
});
