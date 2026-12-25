// R062: límites de intentos contados en la base de datos.
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { hash } from 'bcrypt';
import { trustProxyHops } from '../dist/config/env.js';
import { createTestDatabase } from './support/database.mjs';
import { startApp } from './support/app.mjs';
import { call } from './support/cookies.mjs';

const email = 'limite@udistrital.edu.co';
const password = 'ClaveSegura123';
let app;
let baseUrl;
let sql;

before(async () => {
  ({ executor: sql } = await createTestDatabase({ seed: false }));
  // Con un proxy de confianza, cada prueba puede presentarse desde la IP que quiera.
  process.env.TRUST_PROXY_HOPS = '1';
  ({ app, baseUrl } = await startApp(sql));
  await sql.query(`INSERT INTO users (email, nickname, password_hash, student_code, entry_semester, active, email_verified_at)
    VALUES ($1, 'Limite_1', $2, '20231515001', '2023-1', TRUE, now())`, [email, await hash(password, 4)]);
});
beforeEach(() => sql.query('DELETE FROM auth_attempts'));
after(async () => { delete process.env.TRUST_PROXY_HOPS; await app?.close(); });

const login = (user, secret, ip = '10.0.0.1') =>
  call(baseUrl, '/auth/login', { body: { email: user, password: secret }, headers: { 'x-forwarded-for': ip } });
const times = async (n, work) => { const results = []; for (let i = 0; i < n; i++) results.push(await work(i)); return results; };

test('5 ingresos fallidos en 15 minutos bloquean ese correo desde esa IP, exista o no la cuenta', async () => {
  for (const [user, ip] of [[email, '10.0.0.1'], ['nadie@udistrital.edu.co', '10.0.0.2']]) {
    assert.deepEqual((await times(5, () => login(user, 'mala1234', ip))).map((r) => r.status), [401, 401, 401, 401, 401]);
    const blocked = await login(user, password, ip);
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.code, 'TOO_MANY_ATTEMPTS');
    const retry = Number(blocked.headers.get('retry-after'));
    assert.ok(retry > 0 && retry <= 900, `Retry-After ${retry}`);
  }
  assert.equal((await login(email, password, '10.0.0.3')).status, 200, 'desde otra IP el dueño todavía entra');
});

test('pasada la ventana se puede volver a intentar, y acertar no gasta el límite', async () => {
  await times(5, () => login(email, 'mala1234'));
  await sql.query("UPDATE auth_attempts SET at = at - interval '16 minutes'");
  assert.equal((await login(email, password)).status, 200);
  await sql.query('DELETE FROM auth_attempts');
  assert.ok((await times(8, () => login(email, password))).every((r) => r.status === 200));
  assert.equal((await sql.query('SELECT 1 FROM auth_attempts')).length, 0);
});

test('20 fallos en una hora bloquean el correo desde cualquier IP', async () => {
  await times(20, (i) => login(email, 'mala1234', `10.1.0.${i}`));
  assert.equal((await login(email, password, '10.2.0.1')).status, 429);
});

test('50 fallos en 15 minutos bloquean la IP', async () => {
  await times(50, (i) => login(`alguien${i}@udistrital.edu.co`, 'mala1234', '10.3.0.1'));
  assert.equal((await login(email, password, '10.3.0.1')).status, 429);
});

test('20 registros por hora y por IP', async () => {
  const register = (i) => call(baseUrl, '/auth/register', { headers: { 'x-forwarded-for': '10.4.0.1' },
    body: { email: `nuevo${i}@udistrital.edu.co`, nickname: `Nuevo_${i}`, password, studentCode: `20231515${String(i + 100)}` } });
  assert.ok((await times(20, register)).every((r) => r.status !== 429));
  assert.equal((await register(21)).status, 429);
});

test('los contadores no guardan el correo ni la IP en claro', async () => {
  await login(email, 'mala1234', '10.5.0.1');
  const [row] = await sql.query('SELECT email_hash, ip_hash FROM auth_attempts');
  assert.match(row.email_hash, /^[0-9a-f]{64}$/);
  assert.match(row.ip_hash, /^[0-9a-f]{64}$/);
});

test('en local no se confía en ningún proxy y en production en uno', () => {
  assert.equal(trustProxyHops({ NODE_ENV: 'development' }), 0);
  assert.equal(trustProxyHops({ NODE_ENV: 'production' }), 1);
  assert.equal(trustProxyHops({ NODE_ENV: 'production', TRUST_PROXY_HOPS: '2' }), 2);
});
