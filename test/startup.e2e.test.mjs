// R075: el arranque real (dist/main.js) valida la configuración por perfil.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const main = fileURLToPath(new URL('../dist/main.js', import.meta.url));
// Directorio vacío: un .env del equipo no puede influir en estas pruebas.
const cwd = mkdtempSync(join(tmpdir(), 'nexo-startup-'));
// En Windows el directorio sigue bloqueado mientras un proceso hijo lo usa: se espera a que termine (abajo) y se reintenta.
after(() => rmSync(cwd, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

const secret = 'clave-de-prueba-con-mas-de-treinta-y-dos-bytes';
const databaseUrl = 'postgresql://nexo:clave-secreta-xyz@127.0.0.1:1/nexo';

/** Entorno limpio: ni DATABASE_URL, ni JWT_SECRET, ni perfil heredados del equipo. */
function cleanEnv(extra) {
  const env = { ...process.env, ...extra };
  for (const name of ['DATABASE_URL', 'JWT_SECRET', 'NODE_ENV', 'PORT']) if (!(name in extra)) delete env[name];
  return env;
}

function runOnce(extra) {
  return spawnSync(process.execPath, [main], { cwd, env: cleanEnv(extra), encoding: 'utf8', timeout: 60000, windowsHide: true });
}

async function freePort() {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

test('production sin DATABASE_URL ni JWT_SECRET no arranca y nombra las dos', () => {
  const result = runOnce({ NODE_ENV: 'production' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /DATABASE_URL/);
  assert.match(result.stderr, /JWT_SECRET/);
});

test('production sin DATABASE_URL no arranca aunque tenga JWT_SECRET', () => {
  const result = runOnce({ NODE_ENV: 'production', JWT_SECRET: secret });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /DATABASE_URL/);
  assert.doesNotMatch(result.stderr, /JWT_SECRET/);
});

test('un JWT_SECRET corto no arranca y su valor no aparece en la salida', () => {
  const weak = 'secreto-corto-identificable';
  const result = runOnce({ NODE_ENV: 'production', DATABASE_URL: databaseUrl, JWT_SECRET: weak });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /JWT_SECRET/);
  for (const output of [result.stdout, result.stderr]) {
    assert.ok(!output.includes(weak), 'el secreto no debe aparecer');
    assert.ok(!output.includes('clave-secreta-xyz'), 'la clave de la base no debe aparecer');
  }
});

test('local sin DATABASE_URL arranca: /ping responde y las rutas con base (bajo /api/v1) responden 503', async () => {
  const port = await freePort();
  const child = spawn(process.execPath, [main], { cwd, env: cleanEnv({ NODE_ENV: 'development', JWT_SECRET: secret, PORT: String(port) }), windowsHide: true });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  let exited = false;
  const exit = once(child, 'exit').then(() => { exited = true; });
  try {
    const base = `http://127.0.0.1:${port}`;
    let ping;
    for (let attempt = 0; attempt < 600 && !ping; attempt++) {
      assert.ok(!exited, `el proceso terminó antes de escuchar:\n${output}`);
      ping = await fetch(`${base}/ping`, { signal: AbortSignal.timeout(2000) }).catch(() => undefined);
      if (!ping) await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(ping, 'el servidor no respondió en 60 s');
    assert.equal(ping.status, 200);
    assert.equal(await ping.text(), 'pong');
    assert.equal((await fetch(`${base}/api/v1/catalog/semesters`)).status, 503);
  } finally {
    child.kill();
    await exit;
  }
});
