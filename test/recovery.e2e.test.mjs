// R047: recuperación de la contraseña.
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { createTestDatabase } from './support/database.mjs';
import { startApp } from './support/app.mjs';
import { call } from './support/cookies.mjs';
import { insertAccount, PASSWORD } from './support/accounts.mjs';

const NEW = 'NuevaClave456';
let app;
let baseUrl;
let sql;
let mailer;

before(async () => {
  ({ executor: sql } = await createTestDatabase({ seed: false }));
  ({ app, baseUrl, mailer } = await startApp(sql));
});
beforeEach(() => sql.query('DELETE FROM auth_attempts'));
after(async () => { await app?.close(); });

const forgot = (email) => call(baseUrl, '/auth/password/forgot', { body: { email } });
const reset = (token, password = NEW) => call(baseUrl, '/auth/password/reset', { body: { token, password } });
const login = (email, password) => call(baseUrl, '/auth/login', { body: { email, password } });
const me = (token) => call(baseUrl, '/auth/me', { method: 'GET', token });
const linkFor = async (user) => { await forgot(user.email); return mailer.token(user.email); };

test('cambiar la contraseña cierra todas las sesiones al instante y la anterior deja de servir', async () => {
  const user = await insertAccount(sql, 'verified');
  const here = await login(user.email, PASSWORD);
  const there = await login(user.email, PASSWORD);
  const token = await linkFor(user);
  assert.equal((await reset(token)).status, 204);
  for (const session of [here, there]) {
    assert.equal((await me(session.body.accessToken)).status, 401);
    assert.equal((await call(baseUrl, '/auth/refresh', { cookie: session.cookie })).status, 401);
  }
  assert.equal((await login(user.email, PASSWORD)).status, 401);
  assert.equal((await login(user.email, NEW)).status, 200);
  assert.equal((await reset(token)).body.code, 'INVALID_LINK', 'un solo uso');
});

test('el enlace vale 1 hora, lo reemplaza el siguiente y no sirve para verificar', async () => {
  const user = await insertAccount(sql, 'verified');
  const first = await linkFor(user);
  const second = await linkFor(user);
  assert.equal((await reset(first)).body.code, 'INVALID_LINK');
  assert.equal((await call(baseUrl, '/auth/verify', { body: { token: second } })).body.code, 'INVALID_LINK');
  const [row] = await sql.query(`SELECT expires_at <= now() + interval '1 hour' AS short FROM email_tokens WHERE user_id = $1`, [user.id]);
  assert.equal(row.short, true);
  await sql.query("UPDATE email_tokens SET expires_at = now() - interval '1 second' WHERE user_id = $1", [user.id]);
  assert.equal((await reset(second)).body.code, 'INVALID_LINK');
  assert.equal((await login(user.email, PASSWORD)).status, 200, 'la contraseña no cambió');
});

test('quien controla el correo se queda con una cuenta nueva registrada por otra persona', async () => {
  const user = await insertAccount(sql, 'pending');
  assert.equal((await reset(await linkFor(user))).status, 204);
  assert.equal((await login(user.email, NEW)).status, 200);
  const [row] = await sql.query('SELECT email_verified_at IS NOT NULL AS verified, verify_by FROM users WHERE id = $1', [user.id]);
  assert.deepEqual(row, { verified: true, verify_by: null });
});

test('recuperar limpia el bloqueo por ingresos fallidos', async () => {
  const user = await insertAccount(sql, 'verified');
  for (let i = 0; i < 5; i++) await login(user.email, 'mala1234');
  assert.equal((await login(user.email, PASSWORD)).status, 429);
  await reset(await linkFor(user));
  assert.equal((await login(user.email, NEW)).status, 200);
});

test('un correo sin cuenta recibe la misma respuesta y no se envía nada', async () => {
  const user = await insertAccount(sql, 'verified');
  const known = await forgot(user.email);
  const unknown = await forgot('nadie@udistrital.edu.co');
  assert.deepEqual([known.status, known.body], [unknown.status, unknown.body]);
  assert.equal(known.status, 202);
  assert.equal(mailer.to('nadie@udistrital.edu.co').length, 0);
});

test('una contraseña inválida no gasta el enlace', async () => {
  const user = await insertAccount(sql, 'verified');
  const token = await linkFor(user);
  assert.equal((await reset(token, 'corta')).status, 400);
  assert.equal((await reset(token)).status, 204);
});
