// R063: lo que el respaldo decide sin tocar una base.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { BackupError, connectionEnv, pack, unpack } from '../scripts/lib/backup.mjs';

test('la conexión va completa y explícita, con el certificado verificado si la URL pide TLS', () => {
  assert.deepEqual(connectionEnv('postgresql://nexo:cl%40ve@ejemplo.invalid/base?sslmode=require'), { PGHOST: 'ejemplo.invalid', PGPORT: '5432',
    PGUSER: 'nexo', PGPASSWORD: 'cl@ve', PGDATABASE: 'base', PGSSLMODE: 'verify-full', PGCONNECT_TIMEOUT: '10', PGCLIENTENCODING: 'UTF8' });
  assert.equal(connectionEnv('postgres://nexo@[::1]:55432/base').PGHOST, '::1');
  assert.equal(connectionEnv('postgres://nexo@localhost/base').PGSSLMODE, 'disable');
});

test('una URL incompleta o con pooler se rechaza sin repetirla', () => {
  for (const url of ['no es una url', 'postgres://ejemplo.invalid/base', 'postgres://nexo:secreta@ejemplo.invalid', 'https://nexo:secreta@ejemplo.invalid/base',
    'postgres://nexo:secreta@ep-demo-pooler.ejemplo.invalid/base']) {
    assert.throws(() => connectionEnv(url), (error) => error instanceof BackupError && !/secreta|invalid/.test(error.message), url);
  }
});

test('un archivo dañado, cortado o ajeno se rechaza antes de tocar la base', () => {
  const file = pack('SELECT 1;\n'.repeat(500));
  assert.match(unpack(file), /SELECT 1;/);
  assert.throws(() => unpack(file.subarray(0, file.length - 20)), /dañado o incompleto/);
  const changed = Buffer.from(file);
  changed[changed.length - 6] ^= 0xff;
  assert.throws(() => unpack(changed), /dañado o incompleto/);
  // Cortado y vuelto a comprimir: el gzip es válido, pero falta la comprobación del final.
  assert.throws(() => unpack(gzipSync(unpack(file).slice(0, 200))), /está incompleto/);
  assert.throws(() => unpack(gzipSync('SELECT 1;')), /no es un respaldo de Nexo/);
});
