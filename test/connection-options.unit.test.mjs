import assert from 'node:assert/strict';
import test from 'node:test';
import { clientOptions, connectionOptions, usesTls } from '../dist/database/connection-options.js';

const NEON = 'postgresql://u:p@ep-x-pooler.us-east-2.aws.neon.tech/nexo?sslmode=require';
const LOCAL = 'postgres://nexo:nexo@localhost:5432/nexo';

test('una URL de Neon con sslmode=require conecta con TLS verificado', () => {
  assert.deepEqual(connectionOptions(NEON).ssl, { rejectUnauthorized: true });
  assert.deepEqual(clientOptions(NEON).ssl, { rejectUnauthorized: true });
});

test('prefer, verify-ca y verify-full también usan TLS', () => {
  for (const mode of ['prefer', 'verify-ca', 'verify-full']) {
    assert.equal(usesTls(`${LOCAL}?sslmode=${mode}`), true, mode);
  }
});

test('una URL local sin sslmode, o con disable, no usa TLS', () => {
  assert.equal(connectionOptions(LOCAL).ssl, false);
  assert.equal(connectionOptions(`${LOCAL}?sslmode=disable`).ssl, false);
  assert.equal(clientOptions(LOCAL).ssl, false);
  assert.equal(usesTls('no es una url'), false);
});

test('el pool es de 5 conexiones con timeouts de 10 s', () => {
  const options = connectionOptions(NEON);
  assert.equal(options.poolSize, 5);
  assert.equal(options.extra.max, 5);
  assert.equal(options.extra.idleTimeoutMillis, 10_000);
  assert.equal(options.extra.connectionTimeoutMillis, 10_000);
  assert.equal(options.url, NEON);
  assert.equal(clientOptions(NEON).connectionTimeoutMillis, 10_000);
});
