// R075 / D024: validación de la configuración por perfil.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConfigError, profileOf, validateEnv } from '../dist/config/env.js';

const secret = 'a'.repeat(32);
const mailSettings = { APP_URL: 'https://nexo.example.org', SQS_QUEUE_URL: 'https://sqs.us-east-1.amazonaws.com/1/cola',
  SUPPORT_EMAIL: 'soporte@example.org' };
const db = 'postgresql://nexo:clave@localhost:5432/nexo';
const problems = (env) => { try { validateEnv(env); } catch (error) { return error; } assert.fail('debía fallar'); };

test('el perfil sale de NODE_ENV: development o ausente es local', () => {
  assert.equal(profileOf({}), 'local');
  assert.equal(profileOf({ NODE_ENV: 'development' }), 'local');
  assert.equal(profileOf({ NODE_ENV: 'test' }), 'test');
  assert.equal(profileOf({ NODE_ENV: 'production' }), 'production');
  assert.throws(() => profileOf({ NODE_ENV: 'staging' }), /NODE_ENV/);
});

test('production exige DATABASE_URL y JWT_SECRET y las nombra', () => {
  const error = problems({ NODE_ENV: 'production' });
  assert.ok(error instanceof ConfigError);
  assert.match(error.message, /DATABASE_URL/);
  assert.match(error.message, /JWT_SECRET/);
  assert.match(problems({ NODE_ENV: 'production', JWT_SECRET: secret }).message, /DATABASE_URL/);
  assert.doesNotMatch(problems({ NODE_ENV: 'production', JWT_SECRET: secret }).message, /JWT_SECRET/);
  assert.equal(validateEnv({ NODE_ENV: 'production', DATABASE_URL: db, JWT_SECRET: secret, ...mailSettings }).DATABASE_URL, db);
});

test('local exige JWT_SECRET pero no DATABASE_URL', () => {
  assert.match(problems({ NODE_ENV: 'development' }).message, /JWT_SECRET/);
  assert.doesNotMatch(problems({}).message, /DATABASE_URL/);
  assert.doesNotThrow(() => validateEnv({ JWT_SECRET: secret }));
});

test('test no exige ninguna de las dos', () => {
  assert.doesNotThrow(() => validateEnv({ NODE_ENV: 'test' }));
});

test('JWT_SECRET se mide en bytes: 31 falla y 32 pasa', () => {
  assert.match(problems({ JWT_SECRET: 'a'.repeat(31) }).message, /JWT_SECRET.*32 bytes/);
  assert.doesNotThrow(() => validateEnv({ JWT_SECRET: 'a'.repeat(32) }));
  // 16 caracteres de 2 bytes cumplen los 32 bytes.
  assert.doesNotThrow(() => validateEnv({ JWT_SECRET: 'ñ'.repeat(16) }));
  assert.match(problems({ JWT_SECRET: 'ñ'.repeat(15) }).message, /JWT_SECRET/);
});

test('un valor vacío cuenta como ausente (DATABASE_URL= de un .env)', () => {
  assert.doesNotThrow(() => validateEnv({ JWT_SECRET: secret, DATABASE_URL: '' }));
  assert.match(problems({ NODE_ENV: 'production', JWT_SECRET: secret, DATABASE_URL: '' }).message, /DATABASE_URL/);
});

test('una URL que no es postgres se rechaza sin repetirla', () => {
  const leaked = 'mysql://usuario:CLAVE-SECRETA-123@host/base';
  const error = problems({ JWT_SECRET: secret, DATABASE_URL: leaked });
  assert.match(error.message, /DATABASE_URL.*postgres/);
  for (const part of ['CLAVE-SECRETA-123', 'usuario', 'mysql', 'host/base']) assert.ok(!error.message.includes(part), part);
});

test('ningún mensaje contiene el valor de un secreto inválido', () => {
  const weak = 'clave-corta-pero-identificable';
  const error = problems({ JWT_SECRET: weak });
  assert.ok(!error.message.includes(weak));
  assert.deepEqual(error.problems.map((p) => p.split(' ')[0]), ['JWT_SECRET']);
});

test('conserva el resto de variables (PORT, PATH) en el entorno devuelto', () => {
  const env = validateEnv({ JWT_SECRET: secret, PORT: '3010', OTRA: 'x' });
  assert.equal(env.PORT, '3010');
  assert.equal(env.OTRA, 'x');
});

test('R084: production exige la dirección pública https, la cola y el correo de soporte', () => {
  const base = { NODE_ENV: 'production', DATABASE_URL: db, JWT_SECRET: secret };
  const { message } = problems(base);
  for (const name of ['APP_URL', 'SQS_QUEUE_URL', 'SUPPORT_EMAIL']) assert.match(message, new RegExp(name));
  assert.match(problems({ ...base, ...mailSettings, APP_URL: 'http://nexo.example.org' }).message, /APP_URL/);
  assert.doesNotThrow(() => validateEnv({ ...base, ...mailSettings }));
});

test('R084: en local ninguna variable de correo es obligatoria, y vacía cuenta como ausente', () => {
  assert.doesNotThrow(() => validateEnv({ JWT_SECRET: secret, APP_URL: '', SQS_QUEUE_URL: '', SUPPORT_EMAIL: '' }));
});
