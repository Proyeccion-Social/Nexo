import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { JwtService } from '@nestjs/jwt';
import { compare } from 'bcrypt';
import { createTestDatabase } from './support/database.mjs';
import { startApp } from './support/app.mjs';

let app;
let baseUrl;
let sql;
let mailer;

before(async () => {
  ({ executor: sql } = await createTestDatabase({ seed: false }));
  ({ app, baseUrl, mailer } = await startApp(sql));
});

after(async () => { await app?.close(); });

const valid = { email: 'ALUMNO@udistrital.edu.co', nickname: 'Alumno_1',
  password: 'ClaveSegura123', studentCode: '20231515042' };

async function post(path, body) {
  return fetch(`${baseUrl}/api/v1${path}`, { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
}

/** Confirma el correo de una cuenta recién creada, como haría quien recibe el mensaje. */
const verify = (email, password) => post('/auth/verify', { token: mailer.token(email.toLowerCase()), password });

test('POST /auth/register valida, crea estudiante y deriva la contraseña', async () => {
  const response = await post('/auth/register', valid);
  assert.equal(response.status, 201);
  assert.equal(await response.text(), '');
  const [{ passwordHash, ...user }] = await sql.query(`SELECT email, nickname, student_code AS "studentCode",
    entry_semester AS "entrySemester", password_hash AS "passwordHash", role, active, email_verified_at AS "verifiedAt",
    verify_by IS NOT NULL AS pending FROM users`);
  assert.deepEqual(user, { email: 'alumno@udistrital.edu.co', nickname: 'Alumno_1',
    studentCode: valid.studentCode, entrySemester: '2023-1', role: 'ESTUDIANTE', active: true, verifiedAt: null, pending: true });
  assert.equal(await compare(valid.password, passwordHash), true);
});

test('R140: el semestre de ingreso se escribe como los de la oferta', async () => {
  const person = { email: 'segundo@udistrital.edu.co', nickname: 'Segundo_1', password: 'ClaveSegura123', studentCode: '20243020001' };
  assert.equal((await post('/auth/register', person)).status, 201);
  const { accessToken } = await (await verify(person.email, person.password)).json();
  const me = await fetch(`${baseUrl}/api/v1/auth/me`, { headers: { authorization: `Bearer ${accessToken}` } });
  assert.equal((await me.json()).entrySemester, '2024-3');
  await sql.query('DELETE FROM users WHERE email = $1', [person.email]);
});

test('rechaza dominio, apodo, código, contraseña y propiedades ajenas en HTTP', async () => {
  for (const patch of [
    { email: 'alumno@gmail.com' }, { email: 'a@udistrital.edu.co.evil' },
    { nickname: 'apodo con espacios' }, { nickname: '_alias' },
    { studentCode: '20232515042' }, { password: 'corta' },
    { role: 'ADMINISTRADOR' },
  ]) {
    const response = await post('/auth/register', { ...valid, ...patch });
    assert.equal(response.status, 400, JSON.stringify(patch));
  }
  assert.equal((await sql.query('SELECT 1 FROM users')).length, 1);
});

test('login emite un token y /auth/me exige firma válida y cuenta activa', async () => {
  assert.equal((await verify(valid.email, valid.password)).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/v1/auth/me`)).status, 401);
  assert.equal((await fetch(`${baseUrl}/api/v1/auth/me`, { headers: { authorization: 'Bearer incorrecto' } })).status, 401);
  const login = await post('/auth/login', { email: valid.email, password: valid.password });
  assert.equal(login.status, 200);
  const { accessToken, tokenType, expiresIn } = await login.json();
  assert.equal(tokenType, 'Bearer');
  assert.equal(expiresIn, 900);
  const identity = await fetch(`${baseUrl}/api/v1/auth/me`, { headers: { authorization: `Bearer ${accessToken}` } });
  assert.equal(identity.status, 200);
  const { createdAt, ...account } = await identity.json();
  assert.ok(!Number.isNaN(Date.parse(createdAt)));
  assert.deepEqual(account, { id: '1', email: 'alumno@udistrital.edu.co', nickname: 'Alumno_1',
    studentCode: valid.studentCode, entrySemester: '2023-1', role: 'ESTUDIANTE', emailVerified: true });
  assert.equal((await fetch(`${baseUrl}/api/v1/auth/me`,
    { headers: { authorization: `Bearer ${accessToken}x` } })).status, 401);
  assert.equal((await post('/auth/login', { email: valid.email, password: 'claveIncorrecta' })).status, 401);
  await sql.query('UPDATE users SET active = FALSE');
  assert.equal((await fetch(`${baseUrl}/api/v1/auth/me`,
    { headers: { authorization: `Bearer ${accessToken}` } })).status, 401);
  await sql.query('UPDATE users SET active = TRUE');
  const expired = await new JwtService().signAsync({ sub: '1', sid: '00000000-0000-0000-0000-000000000000' },
    { secret: process.env.JWT_SECRET, expiresIn: -1 });
  assert.equal((await fetch(`${baseUrl}/api/v1/auth/me`,
    { headers: { authorization: `Bearer ${expired}` } })).status, 401);
});

test('acepta 72 bytes UTF-8 y rechaza 73 bytes en registro y login', async () => {
  const password72Bytes = 'é'.repeat(36);
  assert.equal(Buffer.byteLength(password72Bytes, 'utf8'), 72);
  const identity = { email: 'bytes@udistrital.edu.co', nickname: 'ByteLimit_1',
    studentCode: '20231515043', password: password72Bytes };
  assert.equal((await post('/auth/register', identity)).status, 201);
  assert.equal((await verify(identity.email, password72Bytes)).status, 200);
  assert.equal((await post('/auth/login',
    { email: identity.email, password: password72Bytes })).status, 200);

  const password73Bytes = `${password72Bytes}a`;
  assert.equal(Buffer.byteLength(password73Bytes, 'utf8'), 73);
  assert.equal((await post('/auth/register',
    { ...identity, nickname: 'ByteLimit_2', studentCode: '20231515044', password: password73Bytes })).status, 400);
  assert.equal((await post('/auth/login',
    { email: identity.email, password: password73Bytes })).status, 400);
});
