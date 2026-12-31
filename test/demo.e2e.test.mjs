// R143: la demo se prepara sola, en su propia base, aunque haya otra configurada.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { INVENTED, NEW_SUBJECTS } from '../scripts/lib/demo-catalog.mjs';
import { PALETTE } from '../web/src/format/swatch.ts';
import { call } from './support/cookies.mjs';

const script = fileURLToPath(new URL('../scripts/demo.mjs', import.meta.url));
const cwd = mkdtempSync(join(tmpdir(), 'nexo-demo-'));
const listen = async (server, host = '127.0.0.1') => { server.listen(0, host); await once(server, 'listening'); return server.address().port; };

// Una base señuelo, en el .env y en la variable: cuenta quién intenta conectarse.
let attempts = 0;
const decoy = createServer((socket) => { attempts += 1; socket.destroy(); });
let env;
before(async () => {
  const url = `postgresql://nexo:senuelo@127.0.0.1:${await listen(decoy)}/nexo`;
  writeFileSync(join(cwd, '.env'), `DATABASE_URL=${url}\nNODE_ENV=production\nSQS_QUEUE_URL=https://ejemplo.invalid/cola\n`);
  env = { ...process.env, DATABASE_URL: url, NODE_ENV: 'production' };
});
after(() => { decoy.close(); rmSync(cwd, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });

async function freePort() {
  const server = createServer();
  const port = await listen(server);
  await new Promise((resolve) => { server.close(resolve); });
  return port;
}

/** Arranca la demo, espera a que diga que está lista y la detiene al terminar. */
async function withDemo(work) {
  const port = await freePort();
  const child = spawn(process.execPath, [script, '--port', String(port)], { cwd, env, windowsHide: true });
  const exit = once(child, 'exit');
  let output = '';
  const wait = async (pattern) => {
    for (let attempt = 0; attempt < 600 && !pattern.test(output); attempt++) {
      assert.equal(child.exitCode, null, output);
      await new Promise((resolve) => { setTimeout(resolve, 100); });
    }
    return output.match(pattern) ?? assert.fail(output);
  };
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => { output += chunk; });
  try {
    await wait(/Ctrl\+C/);
    await work({ port, base: `http://127.0.0.1:${port}`, wait, password: output.match(/Contraseña:\s+(\S+)/)[1] });
  } finally { child.kill(); await exit; }
}

const signIn = async (base, email, password) => {
  const { status, body } = await call(base, '/auth/login', { body: { email, password } });
  assert.equal(status, 200, email);
  return (path, options) => call(base, path, { method: 'GET', token: body.accessToken, ...options });
};

test('trae oferta, un horario armado y reportes en cada estado; al volver a empezar no queda lo hecho', async () => {
  await withDemo(async ({ base, password, wait, port }) => {
    const student = await signIn(base, 'estudiante.demo@udistrital.edu.co', password);
    assert.equal((await student('/auth/me')).body.entrySemester, '2024-3');
    const [{ id }] = (await student('/schedules')).body;
    const { body: schedule } = await student(`/schedules/${id}`);
    assert.ok(schedule.entries.length >= 3 && schedule.blocks.length === 1);
    const colors = [...schedule.entries, ...schedule.blocks].map(({ color }) => color);
    assert.equal(new Set(colors).size, colors.length, 'cada materia y el bloque llevan un color distinto');
    assert.ok(colors.every((color) => PALETTE.some((offered) => offered.color === color)), 'solo colores que ofrece Nexo');
    assert.match(schedule.entries[0].group.teacher, /^Docente demo/i);
    const admin = await signIn(base, 'admin.demo@udistrital.edu.co', password);
    const { body: inbox } = await admin('/admin/reports');
    assert.deepEqual(inbox.items.map(({ status }) => status).toSorted(), ['DESCARTADO', 'EN_REVISION', 'PENDIENTE', 'RESUELTO']);

    assert.equal((await student('/schedules', { method: 'POST', body: { name: 'Otro' } })).status, 201);
    const person = { email: 'nueva.demo@udistrital.edu.co', nickname: 'Nueva_demo', password: 'ClaveSegura123', studentCode: '20251020003' };
    assert.equal((await call(base, '/auth/register', { body: person })).status, 201);
    const [, token] = await wait(new RegExp(`${base.replaceAll('.', '\\.')}/verificar#token=([\\w-]+)`));
    assert.equal((await call(base, '/auth/verify', { body: { token, password: person.password } })).status, 200);

    // Solo atiende a este equipo: por su dirección en la red no responde.
    const address = Object.values(networkInterfaces()).flat().find(({ family, internal }) => family === 'IPv4' && !internal)?.address;
    if (address) await assert.rejects(fetch(`http://${address}:${port}/`, { signal: AbortSignal.timeout(3000) }));
  });
  await withDemo(async ({ base, password }) => {
    const student = await signIn(base, 'estudiante.demo@udistrital.edu.co', password);
    assert.equal((await student('/schedules')).body.length, 1);
    assert.equal((await call(base, '/auth/login', { body: { email: 'nueva.demo@udistrital.edu.co', password: 'ClaveSegura123' } })).status, 401);
  });
  assert.equal(attempts, 0, 'la demo intentó conectarse a la base configurada');
});

/** Filas de un plan de data/study-plans/, tal como están en el archivo. */
const plansFolder = new URL('../data/study-plans/', import.meta.url);
const rows = (file) => readFileSync(new URL(file, plansFolder), 'utf8').trim().split(/\r?\n/).slice(1)
  .map((line) => line.match(/("[^"]*"|[^,]*)(,|$)/g).map((cell) => cell.replace(/,$/, '').replace(/^"(.*)"$/, '$1')));

test('cada semestre de Sistemas es el del plan 335 del repositorio, y lo de planes anteriores se busca aparte', async () => {
  await withDemo(async ({ base }) => {
    const get = async (path) => { const { status, body } = await call(base, path, { method: 'GET' }); assert.equal(status, 200, path); return body; };
    const plans = (await get('/catalog/study-plans')).filter(({ code }) => code === '020');
    assert.deepEqual(plans.filter(({ current }) => current).map(({ number }) => number), [335]);
    assert.deepEqual(plans.map(({ number }) => number).filter(Boolean).toSorted(), [205, 325, 335]);
    const career = plans.find(({ number }) => number === null).id;
    const all = [];
    for (let cursor = ''; cursor !== null;) {
      const page = await get(`/catalog/subjects?limit=50&studyPlanId=${career}${cursor && `&cursor=${encodeURIComponent(cursor)}`}`);
      all.push(...page.items);
      cursor = page.nextCursor;
    }
    const seen = all.filter(({ section }) => section !== 'UNPLACED');
    const place = (type, level) => (['INTRINSECA', 'EXTRINSECA'].includes(type) ? 'ELECTIVES' : Number(level));
    assert.deepEqual(new Set(seen.map(({ internalCode, name, credits, electiveType, level, section }) => JSON.stringify([internalCode, name, credits, electiveType, level, section]))),
      new Set(rows('plan-020-335.csv').map(([code, name, , credits, level, type]) => JSON.stringify([code, name, Number(credits), type, Number(level), place(type, level)]))));

    const current = new Set(rows('plan-020-335.csv').map(([code]) => code));
    const previous = new Set(['plan-020-205.csv', 'plan-020-325.csv'].flatMap((file) => rows(file).map(([code]) => code)));
    const outside = all.filter(({ outsidePlan }) => outsidePlan);
    assert.ok(outside.length >= 10 && outside.every(({ internalCode }) => previous.has(internalCode) && !current.has(internalCode)));
    const [logic] = (await get(`/catalog/subjects?q=logica&studyPlanId=${career}`)).items.filter(({ name }) => name === 'Lógica');
    assert.deepEqual([logic.section, logic.outsidePlan], ['UNPLACED', true]);
    // Las que llegaron en los horarios y no están en ningún plan no son de planes anteriores.
    assert.deepEqual(all.filter(({ section, outsidePlan }) => section === 'UNPLACED' && !outsidePlan).map(({ internalCode }) => internalCode).toSorted(), NEW_SUBJECTS.map(([code]) => code));
    for (const { groups } of all) for (const { teacher, sessions } of groups) assert.ok(/^Docente demo/.test(teacher) && sessions.every(({ room }) => /^Salón demo/.test(room)));
  });
  const real = new Set(readdirSync(plansFolder).filter((name) => name.startsWith('plan-')).flatMap((file) => rows(file).map(([code]) => code)));
  assert.deepEqual([...INVENTED, ...NEW_SUBJECTS].filter(([code]) => real.has(code)), []);
});

test('con el puerto ocupado lo explica y termina, sin cerrar el otro programa', async () => {
  const other = createServer((socket) => socket.end());
  const port = await listen(other);
  const child = spawn(process.execPath, [script, '--port', String(port)], { cwd, env, windowsHide: true });
  let errors = '';
  child.stderr.on('data', (chunk) => { errors += chunk; });
  const [code] = await once(child, 'close');
  assert.equal(code, 1);
  assert.match(errors, new RegExp(`El puerto ${port} está ocupado`));
  assert.ok(other.listening);
  other.close();
});
