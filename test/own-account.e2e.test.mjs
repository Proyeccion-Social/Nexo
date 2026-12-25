// R086 y R048: consultar y eliminar la propia cuenta.
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { createTestDatabase } from './support/database.mjs';
import { startApp } from './support/app.mjs';
import { call } from './support/cookies.mjs';
import { insertAccount, PASSWORD } from './support/accounts.mjs';

let app;
let baseUrl;
let sql;

before(async () => {
  ({ executor: sql } = await createTestDatabase());
  ({ app, baseUrl } = await startApp(sql));
});
beforeEach(() => sql.query('DELETE FROM auth_attempts'));
after(async () => { await app?.close(); });

const login = async (user) => (await call(baseUrl, '/auth/login', { body: { email: user.email, password: PASSWORD } })).body.accessToken;
const remove = (token, password) => call(baseUrl, '/auth/me', { method: 'DELETE', token, body: { password } });

/** Filas que quedan de una persona, tabla por tabla: todas las que tienen `user_id` y las que la nombran de otro modo. */
async function rowsOf(user) {
  const tables = await sql.query(`SELECT table_name AS name FROM information_schema.columns
    WHERE table_schema = 'public' AND column_name = 'user_id' ORDER BY 1`);
  const counts = {};
  for (const { name } of tables) counts[name] = (await sql.query(`SELECT 1 FROM ${name} WHERE user_id = $1`, [user.id])).length;
  counts.users = (await sql.query('SELECT 1 FROM users WHERE id = $1', [user.id])).length;
  counts.signup_reservations = (await sql.query('SELECT 1 FROM signup_reservations WHERE nickname = $1 OR student_code = $2',
    [user.nickname, user.studentCode])).length;
  return counts;
}

test('cada quien recibe sus datos y ningún secreto', async () => {
  const user = await insertAccount(sql, 'legacy');
  const response = await call(baseUrl, '/auth/me', { method: 'GET', token: await login(user) });
  assert.equal(response.status, 200);
  assert.deepEqual(Object.keys(response.body).sort(),
    ['createdAt', 'email', 'emailVerified', 'entrySemester', 'id', 'nickname', 'role', 'studentCode']);
  assert.equal(response.body.email, user.email);
  assert.equal(response.body.emailVerified, false);
});

test('borrar la cuenta no deja ninguna fila suya y libera el correo', async () => {
  // Sin verificar: borrar es lo único que una cuenta así puede cambiar.
  for (const kind of ['legacy', 'verified']) {
    const user = await insertAccount(sql, kind);
    const token = await login(user);
    await sql.query("INSERT INTO schedules (user_id, semester_id, name) SELECT $1, id, 'Mío' FROM semesters WHERE active", [user.id]);
    await sql.query('INSERT INTO user_study_plans (user_id, study_plan_id) SELECT $1, min(id) FROM study_plans', [user.id]);
    await sql.query(`INSERT INTO reports (user_id, type, description, context) VALUES ($1, 'SUGERENCIA', 'Una sugerencia', '{}')`, [user.id]);
    await call(baseUrl, '/auth/password/forgot', { body: { email: user.email } });
    await call(baseUrl, '/auth/register', { body: { email: user.email, nickname: `${user.nickname}_b`, password: PASSWORD, studentCode: user.studentCode } });
    await call(baseUrl, '/auth/login', { body: { email: user.email, password: 'mala1234' } });
    assert.ok(Object.values(await rowsOf(user)).filter(Boolean).length >= 6);
    const attemptsBefore = (await sql.query('SELECT 1 FROM auth_attempts WHERE email_hash IS NOT NULL')).length;
    assert.ok(attemptsBefore > 0);

    const done = await remove(token, PASSWORD);
    assert.equal(done.status, 204);
    assert.match(done.setCookie, /^nexo_refresh=;/);
    assert.ok(Object.values(await rowsOf(user)).every((count) => count === 0), JSON.stringify(await rowsOf(user)));
    assert.equal((await sql.query('SELECT 1 FROM auth_attempts WHERE email_hash IS NOT NULL')).length, 0);
    assert.equal((await call(baseUrl, '/auth/me', { method: 'GET', token })).status, 401);
    await sql.query('DELETE FROM auth_attempts');
  }
});

test('con la contraseña mala la cuenta se conserva y la sesión también', async () => {
  const user = await insertAccount(sql, 'verified');
  const token = await login(user);
  const response = await remove(token, 'mala1234');
  assert.equal(response.status, 403);
  assert.equal(response.body.code, 'WRONG_PASSWORD');
  assert.equal((await call(baseUrl, '/auth/me', { method: 'GET', token })).status, 200);
  assert.equal((await rowsOf(user)).users, 1);
});
