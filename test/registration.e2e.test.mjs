// R085: el registro no revela qué correos existen.
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { createTestDatabase } from './support/database.mjs';
import { startApp } from './support/app.mjs';
import { call } from './support/cookies.mjs';
import { insertAccount, PASSWORD } from './support/accounts.mjs';

let app;
let baseUrl;
let sql;
let mailer;
let n = 500;

before(async () => {
  ({ executor: sql } = await createTestDatabase({ seed: false }));
  ({ app, baseUrl, mailer } = await startApp(sql));
});
beforeEach(async () => {
  await sql.query('DELETE FROM auth_attempts');
  mailer.sent.length = 0;
});
after(async () => { delete process.env.SUPPORT_EMAIL; await app?.close(); });

const fresh = () => { n += 1; return { email: `registro${n}@udistrital.edu.co`, nickname: `Registro_${n}`, studentCode: `20231515${n - 400}`, password: PASSWORD }; };
const register = (input) => call(baseUrl, '/auth/register', { body: input });
const users = async () => Number((await sql.query('SELECT count(*) AS n FROM users'))[0].n);

test('correo nuevo, correo usado y código usado responden exactamente igual', async () => {
  const owner = await insertAccount(sql, 'verified');
  const newcomer = fresh();
  const usedEmail = { ...fresh(), email: owner.email };
  const usedCode = { ...fresh(), studentCode: owner.studentCode };
  const count = await users();
  const answers = [];
  for (const input of [newcomer, usedEmail, usedCode]) answers.push(await register(input));
  assert.deepEqual(answers.map((r) => [r.status, r.body]), [[201, null], [201, null], [201, null]]);
  assert.equal(await users(), count + 1, 'solo el correo nuevo crea cuenta');

  assert.match(mailer.to(newcomer.email)[0].subject, /confirma/);
  assert.match(mailer.to(owner.email)[0].subject, /ya tienes una cuenta/);
  assert.doesNotMatch(mailer.to(owner.email)[0].html, /#token=/);
  const notice = mailer.to(usedCode.email)[0];
  assert.match(notice.subject, /código estudiantil/);
  for (const secret of [owner.email, owner.nickname]) assert.ok(!notice.html.includes(secret), 'sin datos de la otra cuenta');
  assert.ok(!notice.html.includes('escribe a'), 'sin SUPPORT_EMAIL no hay contacto');
});

test('con SUPPORT_EMAIL el aviso de código en uso dice a quién escribir', async () => {
  process.env.SUPPORT_EMAIL = 'soporte@example.org';
  const owner = await insertAccount(sql, 'verified');
  const input = { ...fresh(), studentCode: owner.studentCode };
  await register(input);
  assert.match(mailer.to(input.email)[0].html, /soporte@example\.org/);
  delete process.env.SUPPORT_EMAIL;
});

test('el apodo en uso se informa, con cualquier correo', async () => {
  const owner = await insertAccount(sql, 'verified');
  for (const email of [owner.email, 'libre@udistrital.edu.co']) {
    const response = await register({ ...fresh(), email, nickname: owner.nickname });
    assert.equal(response.status, 409);
    assert.equal(response.body.message, 'Ese apodo ya está en uso');
  }
});

test('un registro que no crea cuenta deja apodo y código ocupados 24 horas, como uno que sí', async () => {
  const owner = await insertAccount(sql, 'verified');
  const probe = { ...fresh(), email: owner.email };
  await register(probe);
  const again = { ...fresh(), nickname: probe.nickname };
  assert.equal((await register(again)).status, 409);
  const sameCode = { ...fresh(), studentCode: probe.studentCode };
  const count = await users();
  assert.equal((await register(sameCode)).status, 201);
  assert.equal(await users(), count);
  await sql.query("UPDATE signup_reservations SET expires_at = now() - interval '1 second'");
  assert.equal((await register(again)).status, 201);
});

test('registrar otra vez una cuenta nueva sin verificar reenvía su enlace, sin cambiarla', async () => {
  const first = fresh();
  await register(first);
  const token = mailer.token(first.email);
  const [before] = await sql.query('SELECT nickname, password_hash, verify_by FROM users WHERE email = $1', [first.email]);
  await register({ ...fresh(), email: first.email, password: 'OtraClave123' });
  const [after] = await sql.query('SELECT nickname, password_hash, verify_by FROM users WHERE email = $1', [first.email]);
  assert.deepEqual(after, before);
  assert.notEqual(mailer.token(first.email), token);
});

test('una cuenta nueva vencida libera correo, apodo y código', async () => {
  const input = fresh();
  await register(input);
  await sql.query("UPDATE users SET verify_by = now() - interval '1 second' WHERE email = $1", [input.email]);
  mailer.sent.length = 0;
  assert.equal((await register(input)).status, 201);
  assert.match(mailer.to(input.email)[0].subject, /confirma/);
});

test('registro, reenvío y recuperación tardan como mínimo lo configurado', async () => {
  const slow = await startApp(sql, { minimumMs: 250 });
  try {
    const owner = await insertAccount(sql, 'verified');
    for (const [path, body] of [['/auth/register', fresh()], ['/auth/register', { ...fresh(), email: owner.email }],
      ['/auth/verification', { email: 'nadie@udistrital.edu.co' }], ['/auth/password/forgot', { email: 'nadie@udistrital.edu.co' }]]) {
      const started = performance.now();
      await call(slow.baseUrl, path, { body });
      assert.ok(performance.now() - started >= 245, path);
    }
  } finally {
    await slow.app.close();
  }
});
