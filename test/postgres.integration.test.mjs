import assert from 'node:assert/strict';
import { test } from 'node:test';
import pg from 'pg';
import { createHash, randomBytes } from 'node:crypto';
import { fork, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { DataSource } from 'typeorm';
import { createApplication } from '../dist/app.js';
import { SQL_EXECUTOR } from '../dist/database/sql-executor.js';
import { ImportJobs } from '../dist/offer/import-jobs.js';
import { importOffer } from '../dist/offer/offer-import.js';
import { parsePlanCsv } from '../dist/offer/plan-csv.js';
import { parsePlanList } from '../dist/offer/plan-lists.js';
import { StudyPlanImport } from '../dist/offer/study-plan-import.js';
import { withDatabase } from '../scripts/lib/pg-executor.mjs';
import { place } from './support/offer.mjs';
import { fictitiousCsv, fictitiousOffer, planForm } from './support/plans.mjs';

test('registro, login y token contra PostgreSQL real', async () => {
  const url = process.env.DATABASE_URL;
  assert.ok(url, 'DATABASE_URL es obligatoria');
  assert.equal(new URL(url).pathname, '/nexo_integration_test',
    'Esta prueba solo se ejecuta en la base aislada nexo_integration_test');
  process.env.JWT_SECRET = 'integration-test-secret-with-at-least-32-bytes';
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const app = await createApplication();
  app.useLogger(false);
  await app.listen(0, '127.0.0.1');
  const baseUrl = `http://127.0.0.1:${app.getHttpServer().address().port}`;
  const suffix = Date.now().toString().slice(-7);
  const email = `integracion${suffix}@udistrital.edu.co`;
  const nickname = `Integracion_${suffix}`;
  const studentCode = '20231515042';
  const password = 'ClaveSegura123';
  const post = (path, body) => fetch(`${baseUrl}/api/v1${path}`, { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  try {
    const registration = await post('/auth/register', { email, nickname, studentCode, password });
    assert.equal(registration.status, 201, await registration.text());
    const row = await client.query('SELECT email, nickname, password_hash, role, active FROM users WHERE email = $1', [email]);
    assert.equal(row.rowCount, 1);
    assert.equal(row.rows[0].role, 'ESTUDIANTE');
    assert.equal(row.rows[0].active, true);
    assert.notEqual(row.rows[0].password_hash, password);
    assert.equal((await post('/auth/register', { email: `otro${suffix}@udistrital.edu.co`, nickname, studentCode, password })).status, 409);
    // Sin correo real: la confirmación se hace en la base.
    await client.query('UPDATE users SET email_verified_at = now(), verify_by = NULL WHERE email = $1', [email]);
    const login = await post('/auth/login', { email, password });
    assert.equal(login.status, 200);
    const token = (await login.json()).accessToken;
    const me = await fetch(`${baseUrl}/api/v1/auth/me`, { headers: { authorization: `Bearer ${token}` } });
    assert.equal(me.status, 200);
    assert.equal((await me.json()).email, email);
    const promotion = spawnSync(process.execPath, ['scripts/promote-admin.mjs'], {
      cwd: process.cwd(), encoding: 'utf8', windowsHide: true,
      env: { ...process.env, ADMIN_EMAIL: email }, timeout: 10000,
    });
    assert.equal(promotion.status, 0, promotion.stderr);
    const promoted = await client.query('SELECT role FROM users WHERE email = $1', [email]);
    assert.equal(promoted.rows[0].role, 'ADMINISTRADOR');
    const asAdmin = await fetch(`${baseUrl}/api/v1/auth/me`, { headers: { authorization: `Bearer ${token}` } });
    assert.equal((await asAdmin.json()).role, 'ADMINISTRADOR');
  } finally {
    await client.query('DELETE FROM users WHERE email = $1', [email]);
    await app.close();
    await client.end();
  }
});

test('R062: intentos concurrentes no superan el límite en PostgreSQL real', async () => {
  const url = process.env.DATABASE_URL;
  assert.equal(new URL(url).pathname, '/nexo_integration_test');
  process.env.JWT_SECRET = 'integration-test-secret-with-at-least-32-bytes';
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  await client.query('DELETE FROM auth_attempts');
  const app = await createApplication();
  app.useLogger(false);
  await app.listen(0, '127.0.0.1');
  const baseUrl = `http://127.0.0.1:${app.getHttpServer().address().port}`;
  try {
    const statuses = await Promise.all(Array.from({ length: 20 }, async () => (await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'limite@udistrital.edu.co', password: 'ClaveSegura123' }) })).status));
    assert.equal(statuses.filter((status) => status === 401).length, 5);
    assert.equal(statuses.filter((status) => status === 429).length, 15);
  } finally {
    await client.query('DELETE FROM auth_attempts');
    await app.close();
    await client.end();
  }
});

test('planeador contra PostgreSQL real: límites con peticiones concurrentes y borrado en cascada', async () => {
  const url = process.env.DATABASE_URL;
  assert.equal(new URL(url).pathname, '/nexo_integration_test');
  process.env.JWT_SECRET = 'integration-test-secret-with-at-least-32-bytes';
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const app = await createApplication();
  app.useLogger(false);
  await app.listen(0, '127.0.0.1');
  const baseUrl = `http://127.0.0.1:${app.getHttpServer().address().port}`;
  const suffix = Date.now().toString().slice(-7);
  const email = `planner${suffix}@udistrital.edu.co`;
  const prefix = `IT${suffix}`;
  let token;
  const call = async (method, path, body) => {
    const response = await fetch(`${baseUrl}/api/v1${path}`, { method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  };
  try {
    assert.equal((await call('POST', '/auth/register', { email, nickname: `Planner_${suffix}`,
      studentCode: '20231515099', password: 'ClaveSegura123' })).status, 201);
    await client.query('UPDATE users SET email_verified_at = now(), verify_by = NULL WHERE email = $1', [email]);
    token = (await call('POST', '/auth/login', { email, password: 'ClaveSegura123' })).body.accessToken;

    // Ocho asignaturas de 3 créditos sin cruces (24 créditos) y dos grupos que se cruzan entre sí.
    const groups = [];
    for (let i = 0; i < 10; i++) {
      const subject = await client.query(`INSERT INTO subjects (internal_code, name, credits)
        VALUES ($1, $2, 3) RETURNING id`, [`${prefix}-${i}`, `Integración ${i}`]);
      const group = await client.query(`INSERT INTO course_groups (semester_id, subject_id, code)
        SELECT id, $1, 'IT-1' FROM semesters WHERE active RETURNING id`, [subject.rows[0].id]);
      const [day, start] = i < 8 ? [(i % 7) + 1, i < 7 ? 6 : 20] : [7, 14 + (i - 8)];
      await client.query(`INSERT INTO course_sessions (group_id, day, start_hour, end_hour)
        VALUES ($1, $2, $3, $4)`, [group.rows[0].id, day, start, start + 2]);
      groups.push(Number(group.rows[0].id));
    }

    const options = app.get(DataSource).options;
    assert.equal(options.poolSize, 5);
    assert.equal(options.extra.max, 5);

    const created = await Promise.all(Array.from({ length: 7 }, (_, i) => call('POST', '/schedules', { name: `Paralelo ${i}` })));
    assert.equal(created.filter((r) => r.status === 201).length, 5);
    assert.ok(created.filter((r) => r.status === 409).every((r) => r.body.code === 'SCHEDULE_LIMIT_REACHED'));
    const [first, second] = created.filter((r) => r.status === 201).map((r) => r.body.id);

    const credits = await Promise.all(groups.slice(0, 8).map((groupId) => call('POST', `/schedules/${first}/groups`, { groupId })));
    assert.equal(credits.filter((r) => r.status === 201).length, 7);
    assert.deepEqual(credits.filter((r) => r.status === 409).map((r) => r.body.code), ['CREDIT_LIMIT_EXCEEDED']);
    assert.equal((await call('GET', `/schedules/${first}`)).body.totalCredits, 21);

    const overlapping = await Promise.all(groups.slice(8).map((groupId) => call('POST', `/schedules/${second}/groups`, { groupId })));
    assert.deepEqual(overlapping.map((r) => r.status).sort(), [201, 409]);
    assert.equal(overlapping.find((r) => r.status === 409).body.code, 'SCHEDULE_CONFLICT');

    // R035: dos asignaturas cuyos segundos grupos se cruzan entre sí, pero no con los elegidos.
    const third = created.filter((r) => r.status === 201)[2].body.id;
    const pair = [];
    for (const index of [0, 1]) {
      const { rows: [subject] } = await client.query('SELECT id FROM subjects WHERE internal_code = $1', [`${prefix}-${index}`]);
      const { rows: [other] } = await client.query(`INSERT INTO course_groups (semester_id, subject_id, code)
        SELECT id, $1, 'IT-2' FROM semesters WHERE active RETURNING id`, [subject.id]);
      await client.query('INSERT INTO course_sessions (group_id, day, start_hour, end_hour) VALUES ($1, 5, 10, 12)', [other.id]);
      pair.push({ subjectId: Number(subject.id), current: groups[index], other: Number(other.id) });
      assert.equal((await call('POST', `/schedules/${third}/groups`, { groupId: groups[index] })).status, 201);
    }
    const change = ({ subjectId }, groupId) => call('PUT', `/schedules/${third}/subjects/${subjectId}/group`, { groupId });
    const crossing = await Promise.all(pair.map((subject) => change(subject, subject.other)));
    assert.deepEqual(crossing.map((r) => r.status).sort(), [200, 409]);
    assert.equal(crossing.find((r) => r.status === 409).body.code, 'SCHEDULE_CONFLICT');
    const [moved] = pair.filter((_, index) => crossing[index].status === 200);
    const sameSubject = await Promise.all([change(moved, moved.current), change(moved, moved.other), change(moved, moved.current)]);
    assert.ok(sameSubject.every((r) => r.status === 200));
    const stored = await client.query('SELECT subject_id FROM schedule_groups WHERE schedule_id = $1', [third]);
    assert.deepEqual(stored.rows.map((r) => Number(r.subject_id)).sort(), pair.map((p) => p.subjectId).sort());

    // R038: dos reemplazos con la misma versión, como dos ventanas que deshacen a la vez. Entra uno solo.
    const { version, entries } = (await call('GET', `/schedules/${third}`)).body;
    const colors = ['#111111', '#222222'];
    const replaced = await Promise.all(colors.map((color) => call('PUT', `/schedules/${third}/contents`, { version, blocks: [],
      subjects: entries.toReversed().map(({ subject, groupId }) => ({ subjectId: subject.id, groupId, color })) })));
    assert.deepEqual(replaced.map((r) => r.status).sort(), [200, 409]);
    assert.equal(replaced.find((r) => r.status === 409).body.code, 'SCHEDULE_CHANGED');
    const kept = (await call('GET', `/schedules/${third}`)).body;
    assert.deepEqual(kept.entries.map((e) => [e.subject.id, e.color]),
      entries.toReversed().map((e) => [e.subject.id, colors[replaced.findIndex((r) => r.status === 200)]]));

    // R171: con cuatro horarios, dos copias a la vez dejan cinco.
    assert.equal((await call('DELETE', `/schedules/${second}`)).status, 204);
    const copies = await Promise.all([1, 2].map(() => call('POST', `/schedules/${third}/duplicate`)));
    assert.deepEqual(copies.map((r) => r.status).sort(), [201, 409]);
    assert.equal(copies.find((r) => r.status === 409).body.code, 'SCHEDULE_LIMIT_REACHED');
    assert.deepEqual(copies.find((r) => r.status === 201).body.entries.map((e) => [e.groupId, e.position]), kept.entries.map((e) => [e.groupId, e.position]));

    // R170: dos ventanas agregan a la vez la misma materia sin grupo.
    const subjectId = Number((await client.query('SELECT id FROM subjects WHERE internal_code = $1', [`${prefix}-5`])).rows[0].id);
    const repeated = await Promise.all([1, 2].map(() => call('POST', `/schedules/${third}/subjects`, { subjectId })));
    assert.deepEqual(repeated.map((r) => r.body.code ?? r.status).sort(), [201, 'SUBJECT_ALREADY_IN_SCHEDULE']);

    const search = await call('GET', `/catalog/subjects?q=${encodeURIComponent('cálculo')}`);
    assert.ok(search.body.items.some((s) => s.name === 'Cálculo Diferencial'), 'búsqueda sin tildes en PostgreSQL real');

    await client.query('DELETE FROM users WHERE email = $1', [email]);
    const left = await client.query(`SELECT count(*)::int AS n FROM schedules s
      WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = s.user_id)`);
    assert.equal(left.rows[0].n, 0);
  } finally {
    await client.query('DELETE FROM users WHERE email = $1', [email]);
    await client.query(`DELETE FROM subjects WHERE internal_code LIKE $1`, [`${prefix}-%`]);
    await app.close();
    await client.end();
  }
});

test('R046, R048: los enlaces de verificación y de recuperación se gastan una vez en PostgreSQL real', async () => {
  const url = process.env.DATABASE_URL;
  assert.equal(new URL(url).pathname, '/nexo_integration_test');
  process.env.JWT_SECRET = 'integration-test-secret-with-at-least-32-bytes';
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const app = await createApplication();
  app.useLogger(false);
  await app.listen(0, '127.0.0.1');
  const baseUrl = `http://127.0.0.1:${app.getHttpServer().address().port}`;
  const email = `enlaces${Date.now().toString().slice(-7)}@udistrital.edu.co`;
  const post = async (path, body) => (await fetch(`${baseUrl}/api/v1${path}`, { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).status;
  // El enlace viaja por correo: aquí se inserta su resumen para conocer el secreto.
  const link = async (purpose) => {
    const token = randomBytes(32).toString('base64url');
    await client.query(`INSERT INTO email_tokens (user_id, purpose, token_hash, expires_at)
      SELECT id, $2, $3, now() + interval '1 hour' FROM users WHERE email = $1`,
    [email, purpose, createHash('sha256').update(token).digest('hex')]);
    return token;
  };
  try {
    assert.equal(await post('/auth/register', { email, nickname: `Enlaces_${Date.now().toString().slice(-7)}`,
      studentCode: '20231515077', password: 'ClaveSegura123' }), 201);
    await client.query('DELETE FROM email_tokens WHERE user_id = (SELECT id FROM users WHERE email = $1)', [email]);
    const verify = await link('VERIFY');
    assert.equal(await post('/auth/verify', { token: verify, password: 'ClaveSegura123' }), 200);
    assert.equal(await post('/auth/verify', { token: verify, password: 'ClaveSegura123' }), 400);
    const reset = await link('RESET');
    assert.equal(await post('/auth/password/reset', { token: reset, password: 'OtraClave456' }), 204);
    assert.equal(await post('/auth/password/reset', { token: reset, password: 'OtraClave789' }), 400);
    assert.equal(await post('/auth/login', { email, password: 'OtraClave456' }), 200);
  } finally {
    await client.query('DELETE FROM users WHERE email = $1', [email]);
    await client.query('DELETE FROM auth_attempts');
    await app.close();
    await client.end();
  }
});

test('el ejecutor devuelve solo las filas en UPDATE y DELETE con RETURNING, dentro y fuera de una transacción', async () => {
  assert.equal(new URL(process.env.DATABASE_URL).pathname, '/nexo_integration_test');
  process.env.JWT_SECRET = 'integration-test-secret-with-at-least-32-bytes';
  const app = await createApplication();
  app.useLogger(false);
  await app.init();
  const sql = app.get(SQL_EXECUTOR);
  const code = `EJ${Date.now().toString().slice(-7)}`;
  try {
    const run = async (tx) => {
      assert.deepEqual(await tx.query('INSERT INTO subjects (internal_code, name, credits) VALUES ($1, $1, 0) RETURNING internal_code AS code', [code]), [{ code }]);
      assert.deepEqual(await tx.query('SELECT credits FROM subjects WHERE internal_code = $1', [code]), [{ credits: 0 }]);
      assert.deepEqual(await tx.query('UPDATE subjects SET credits = 3 WHERE internal_code = $1 RETURNING credits', [code]), [{ credits: 3 }]);
      assert.deepEqual(await tx.query('UPDATE subjects SET credits = 4 WHERE internal_code = $1', [code]), []);
      assert.deepEqual(await tx.query('DELETE FROM subjects WHERE internal_code = $1 RETURNING internal_code AS code', [code]), [{ code }]);
      assert.deepEqual(await tx.query('DELETE FROM subjects WHERE internal_code = $1 RETURNING internal_code AS code', [code]), []);
    };
    await run(sql);
    await sql.transaction(run);
  } finally {
    await sql.query('DELETE FROM subjects WHERE internal_code = $1', [code]);
    await app.close();
  }
});

test('R068: una nueva importación con retiro cuenta los grupos que retiró, en PostgreSQL real', async () => {
  assert.equal(new URL(process.env.DATABASE_URL).pathname, '/nexo_integration_test');
  process.env.JWT_SECRET = 'integration-test-secret-with-at-least-32-bytes';
  const app = await createApplication();
  app.useLogger(false);
  await app.init();
  const sql = app.get(SQL_EXECUTOR);
  const code = `RT${Date.now().toString().slice(-7)}`;
  const offer = (groups) => [{ codigo: code, nombre: `Prueba ${code}`, facultad: 'Prueba', carrera: 'Carrera de prueba', carrera_codigo: '998',
    grupos: groups.map((grupo, index) => ({ grupo, docente: 'X',
      horarios: [{ dia: 'LUNES', horaInicio: 6 + index * 2, horaFin: 8 + index * 2, ...place() }] })) }];
  try {
    await importOffer(sql, '2098-1', offer(['998-1', '998-2', '998-3', '998-4']), false);
    assert.equal((await importOffer(sql, '2098-1', offer(['998-1']), false, true)).removedGroups, 3);
    assert.equal((await importOffer(sql, '2098-1', offer(['998-1']), false, true)).removedGroups, 0);
  } finally {
    await sql.query("DELETE FROM course_groups WHERE semester_id = (SELECT id FROM semesters WHERE code = '2098-1')");
    await sql.query("DELETE FROM semesters WHERE code = '2098-1'");
    await sql.query('DELETE FROM subjects WHERE internal_code = $1', [code]);
    await sql.query("DELETE FROM study_plans WHERE code = '998'");
    await app.close();
  }
});

test('R070: los créditos en bloque informan qué se actualizó, en PostgreSQL real', async () => {
  const url = process.env.DATABASE_URL;
  assert.equal(new URL(url).pathname, '/nexo_integration_test');
  process.env.JWT_SECRET = 'integration-test-secret-with-at-least-32-bytes';
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const app = await createApplication();
  app.useLogger(false);
  await app.listen(0, '127.0.0.1');
  const baseUrl = `http://127.0.0.1:${app.getHttpServer().address().port}/api/v1`;
  const suffix = Date.now().toString().slice(-7);
  const email = `creditos${suffix}@udistrital.edu.co`;
  const code = `CR${suffix}`;
  const send = async (method, path, body, token) => {
    const response = await fetch(baseUrl + path, { method, body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  };
  try {
    await client.query('INSERT INTO subjects (internal_code, name, credits) VALUES ($1, $1, 0)', [code]);
    assert.equal((await send('POST', '/auth/register', { email, nickname: `Cred_${suffix}`, studentCode: '20231515055', password: 'ClaveSegura123' })).status, 201);
    await client.query("UPDATE users SET email_verified_at = now(), verify_by = NULL, role = 'ADMINISTRADOR' WHERE email = $1", [email]);
    const token = (await send('POST', '/auth/login', { email, password: 'ClaveSegura123' })).body.accessToken;
    const saved = await send('PUT', '/admin/subjects/credits', { items: [{ internalCode: code, credits: 4 }, { internalCode: 'NO-EXISTE', credits: 2 }] }, token);
    assert.deepEqual(saved, { status: 200, body: { updated: 1, notFound: ['NO-EXISTE'] } });
    assert.equal((await client.query('SELECT credits FROM subjects WHERE internal_code = $1', [code])).rows[0].credits, 4);
  } finally {
    await client.query('DELETE FROM users WHERE email = $1', [email]);
    await client.query('DELETE FROM subjects WHERE internal_code = $1', [code]);
    await app.close();
    await client.end();
  }
});

test('R049–R054, R110, R111: reportes contra PostgreSQL real, con envíos y administradores simultáneos', async () => {
  const url = process.env.DATABASE_URL;
  assert.equal(new URL(url).pathname, '/nexo_integration_test');
  process.env.JWT_SECRET = 'integration-test-secret-with-at-least-32-bytes';
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const app = await createApplication();
  app.useLogger(false);
  await app.listen(0, '127.0.0.1');
  const baseUrl = `http://127.0.0.1:${app.getHttpServer().address().port}/api/v1`;
  const suffix = Date.now().toString().slice(-7);
  const emails = [];
  const code = `RP${suffix}`;
  const send = async (token, method, path, body) => {
    const response = await fetch(baseUrl + path, { method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  };
  const password = 'ClaveSegura123';
  const account = async (role) => {
    const n = emails.length;
    const email = `reporte${n}x${suffix}@udistrital.edu.co`;
    emails.push(email);
    assert.equal((await send(null, 'POST', '/auth/register', { email, nickname: `Rep${n}_${suffix}`, studentCode: `2023151506${n}`, password })).status, 201);
    await client.query('UPDATE users SET email_verified_at = now(), verify_by = NULL, role = $2 WHERE email = $1', [email, role]);
    return (await send(null, 'POST', '/auth/login', { email, password })).body.accessToken;
  };
  const report = { type: 'CAMBIO_SALON', description: 'La clase cambió de salón.',
    context: { path: '/planificador?x=1#token=secreto', appVersion: '1.0.0', screen: { width: 360, height: 800 } } };
  const offer = (room, groups) => [{ codigo: code, nombre: `Prueba ${code}`, facultad: 'Prueba', carrera: 'Carrera de prueba', carrera_codigo: '997',
    grupos: groups.map((grupo) => ({ grupo, docente: 'X', horarios: [{ dia: 'LUNES', horaInicio: 6, horaFin: 8, ...place(undefined, undefined, room) }] })) }];
  try {
    const [author, one, two] = [await account('ESTUDIANTE'), await account('ADMINISTRADOR'), await account('ADMINISTRADOR')];
    const { rows: [{ code: semester }] } = await client.query('SELECT code FROM semesters WHERE active');
    const sql = app.get(SQL_EXECUTOR);
    await importOffer(sql, semester, offer('AULA 1', ['997-1', '997-2']), false);
    const { rows: [{ id: groupId }] } = await client.query("SELECT g.id::int AS id FROM course_groups g JOIN subjects s ON s.id = g.subject_id WHERE s.internal_code = $1 AND g.code = '997-2'", [code]);

    const sent = await Promise.all(Array.from({ length: 20 }, () => send(author, 'POST', '/reports', { ...report, groupId, session: { day: 1, startHour: 6 } })));
    assert.equal(sent.filter((r) => r.status === 201).length, 10);
    assert.ok(sent.filter((r) => r.status !== 201).every((r) => r.status === 429 && r.body.code === 'REPORT_LIMIT_REACHED'));
    const [first] = sent.filter((r) => r.status === 201).map((r) => r.body);
    assert.match(first.target.sessions[0].room, /AULA 1/);
    const { rows: [stored] } = await client.query('SELECT context FROM reports WHERE id = $1', [first.id]);
    assert.equal(stored.context.path, '/planificador');
    const marked = async () => (await send(null, 'GET', `/catalog/subjects?q=${code}`)).body.items[0].groups.map((g) => [g.code, g.openReport]);
    assert.deepEqual(await marked(), [['997-1', false], ['997-2', true]]);

    // Todos a la vez sobre la misma versión: solo uno se aplica.
    const race = await Promise.all(Array.from({ length: 10 }, (_, i) => send(i % 2 ? one : two, 'PATCH', `/admin/reports/${first.id}`,
      { status: i % 2 ? 'RESUELTO' : 'DESCARTADO', note: `Intento ${i}`, version: 1 })));
    assert.deepEqual(race.map((r) => r.status).sort(), [200, ...Array(9).fill(409)]);
    assert.ok(race.filter((r) => r.status === 409).every((r) => r.body.code === 'REPORT_CHANGED'));
    const winner = race.find((r) => r.status === 200).body;
    assert.deepEqual([winner.version, winner.events.length], [2, 1]);
    assert.equal((await send(one, 'GET', `/admin/reports?subject=${code}`)).body.total, 10);

    // La oferta se recarga y el grupo desaparece: la copia no cambia.
    assert.equal((await importOffer(sql, semester, offer('AULA 2', ['997-1']), false, true)).removedGroups, 1);
    assert.deepEqual((await send(author, 'GET', `/me/reports/${first.id}`)).body.target, first.target);

    await assert.rejects(client.query("UPDATE report_events SET note = 'otra' WHERE report_id = $1", [first.id]), /no se edita/);
    for (const token of [one, two]) assert.equal((await send(token, 'DELETE', '/auth/me', { password })).status, 204);
    const { rows: events } = await client.query('SELECT actor_id, note FROM report_events WHERE report_id = $1', [first.id]);
    assert.deepEqual(events, [{ actor_id: null, note: winner.note }]);
    assert.equal((await send(author, 'DELETE', '/auth/me', { password })).status, 204);
    const { rows: [left] } = await client.query(`SELECT (SELECT count(*)::int FROM reports r WHERE r.target->'subject'->>'code' = $1) AS reports,
      (SELECT count(*)::int FROM report_events WHERE report_id = $2) AS events`, [code, first.id]);
    assert.deepEqual(left, { reports: 0, events: 0 });
  } finally {
    await client.query('DELETE FROM users WHERE email = ANY($1)', [emails]);
    await client.query('DELETE FROM subjects WHERE internal_code = $1', [code]);
    await client.query("DELETE FROM study_plans WHERE code = '997'");
    await client.query('DELETE FROM auth_attempts');
    await app.close();
    await client.end();
  }
});

test('R130, R131, R132: el plan ficticio en PostgreSQL real, con confirmaciones y cargas de oferta simultáneas', async () => {
  const url = process.env.DATABASE_URL;
  assert.equal(new URL(url).pathname, '/nexo_integration_test');
  process.env.JWT_SECRET = 'integration-test-secret-with-at-least-32-bytes';
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const app = await createApplication();
  app.useLogger(false);
  await app.listen(0, '127.0.0.1');
  const baseUrl = `http://127.0.0.1:${app.getHttpServer().address().port}/api/v1`;
  const suffix = Date.now().toString().slice(-7);
  const email = `planes${suffix}@udistrital.edu.co`;
  const post = async (path, body) => {
    const response = await fetch(baseUrl + path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  };
  const planCode = 'F97';
  const csv = await fictitiousCsv();
  let token;
  const send = async (step, form) => {
    const response = await fetch(`${baseUrl}/admin/study-plans/${step}`, { method: 'POST', body: form, headers: { authorization: `Bearer ${token}` } });
    return { status: response.status, body: await response.json() };
  };
  const stored = async () => (await client.query(`SELECT s.internal_code AS code, s.credits, s.snies_code AS snies, ps.level, ps.elective_type AS type,
      (SELECT count(*)::int FROM plan_prerequisites r WHERE r.study_plan_id = p.id AND r.subject_id = s.id) AS prerequisites
    FROM plan_subjects ps JOIN subjects s ON s.id = ps.subject_id JOIN study_plans p ON p.id = ps.study_plan_id
    WHERE p.code = $1 AND p.number = 1 ORDER BY s.internal_code`, [planCode])).rows;
  const form = (content, options) => planForm([[`plan-${planCode}-1.csv`, content]], options);
  try {
    assert.equal((await post('/auth/register', { email, nickname: `Plan_${suffix}`, studentCode: '20231515088', password: 'ClaveSegura123' })).status, 201);
    await client.query("UPDATE users SET email_verified_at = now(), verify_by = NULL, role = 'ADMINISTRADOR' WHERE email = $1", [email]);
    token = (await post('/auth/login', { email, password: 'ClaveSegura123' })).body.accessToken;
    const sql = app.get(SQL_EXECUTOR);
    await importOffer(sql, '2097-3', fictitiousOffer(planCode), false);

    const preview = await send('preview', form(csv));
    assert.equal(preview.status, 200, JSON.stringify(preview.body));
    assert.deepEqual([preview.body.plans[0].plan.isNew, preview.body.plans[0].totals.added], [true, 7]);
    // La misma vista previa confirmada varias veces mientras se recarga la oferta con las mismas materias.
    const answers = await Promise.all([
      ...Array.from({ length: 6 }, () => send('import', form(csv, { token: preview.body.token }))),
      ...Array.from({ length: 3 }, () => importOffer(sql, '2097-3', fictitiousOffer(planCode), false).then(() => ({ status: 'oferta' })))]);
    assert.deepEqual(answers.map((answer) => answer.status).sort(), [200, 409, 409, 409, 409, 409, 'oferta', 'oferta', 'oferta']);
    assert.ok(answers.filter((answer) => answer.status === 409).every((answer) => answer.body.code === 'PLAN_PREVIEW_CHANGED'));
    const after = await stored();
    assert.deepEqual(after[0], { code: '0990001', credits: 4, snies: 'FICTICIO-1', level: 1, type: 'NINGUNA', prerequisites: 0 });
    assert.deepEqual(after.map((row) => row.prerequisites), [0, 0, 1, 2, 1, 0, 0]);
    const plans = async () => (await client.query('SELECT number, is_current AS current FROM study_plans WHERE code = $1 ORDER BY number NULLS FIRST', [planCode])).rows;
    assert.deepEqual(await plans(), [{ number: null, current: false }, { number: 1, current: false }]);

    // Un plan que ya existe se reconoce como tal, y repetirlo no cambia nada.
    const again = await send('preview', form(csv));
    assert.deepEqual([again.body.plans[0].plan.isNew, again.body.plans[0].totals.unchanged, again.body.ready], [false, 7, 0]);
    assert.equal((await send('import', form(csv, { token: again.body.token }))).status, 200);
    assert.deepEqual(await stored(), after);
    assert.equal((await plans()).length, 2);

    // Sin sus ceros a la izquierda, ni el código ni el prerrequisito se confunden con materias nuevas (R132).
    const count = async () => (await client.query('SELECT count(*)::int AS n FROM subjects')).rows[0].n;
    const subjects = await count();
    const trimmed = csv.replace('0990001,MATERIA', '990001,MATERIA').replace('"0990001;0990002"', '"990001;990002"');
    const { body: similar } = await send('preview', form(trimmed));
    assert.deepEqual(similar.plans[0].cases.map(({ kind, code, chosen }) => [kind, code, chosen]),
      [['ZEROS', '990001', '0990001'], ['PREREQUISITE_ZEROS', '990002', '0990002']]);
    assert.equal((await send('import', form(trimmed, { token: similar.token }))).status, 200);
    assert.deepEqual([await count(), await stored()], [subjects, after]);
    // Tampoco si la materia con ceros aparece entre la vista previa y la confirmación.
    const fresh = `${csv.trimEnd()}\n990008,MATERIA FICTICIA OCHO,,2,,,\n`;
    const { body: clean } = await send('preview', form(fresh));
    assert.deepEqual(clean.plans[0].cases, []);
    await client.query("INSERT INTO subjects (internal_code, name, credits) VALUES ('0990008', 'MATERIA FICTICIA OCHO', 0)");
    assert.equal((await send('import', form(fresh, { token: clean.token }))).body.code, 'PLAN_PREVIEW_CHANGED');
    assert.deepEqual([await count(), await stored()], [subjects + 1, after]);
    // Si el código exacto existe, se usa aunque haya otro parecido.
    await client.query("INSERT INTO subjects (internal_code, name, credits) VALUES ('990008', 'MATERIA FICTICIA PARECIDA', 0)");
    const { body: exact } = await send('preview', form(fresh));
    assert.deepEqual([exact.plans[0].cases, exact.plans[0].detail.added.map(({ code }) => code)], [[], ['990008']]);
    assert.equal((await send('import', form(fresh, { token: exact.token }))).status, 200);
    assert.deepEqual((await client.query("SELECT internal_code AS code, credits FROM subjects WHERE internal_code IN ('990008', '0990008') ORDER BY 1")).rows,
      [{ code: '0990008', credits: 0 }, { code: '990008', credits: 2 }]);

    // Créditos que se contradicen, en otro plan de la carrera que aún no existe.
    const other = [[`plan-${planCode}-2.csv`, 'codigo;nombre;snies;creditos;semestre;tipo;prerrequisitos\n0990001;;;3;1;;0990002\n']];
    const { body: conflict } = await send('preview', planForm(other));
    assert.deepEqual([conflict.plans[0].plan.isNew, conflict.plans[0].cases.map(({ kind }) => kind)], [true, ['CREDITS']]);
    const choices = { [conflict.plans[0].cases[0].id]: 'ARCHIVO' };
    const { body: chosen } = await send('preview', planForm(other, { choices }));
    assert.equal((await send('import', planForm(other, { token: chosen.token, choices }))).status, 200);
    assert.equal((await stored())[0].credits, 3);
    assert.equal((await plans()).length, 3);
  } finally {
    await client.query('DELETE FROM users WHERE email = $1', [email]);
    await client.query("DELETE FROM semesters WHERE code = '2097-3'");
    await client.query("DELETE FROM subjects WHERE internal_code LIKE '099000%' AND name LIKE '%FICTICIA%'");
    await client.query("DELETE FROM subjects WHERE internal_code = '990008' AND name LIKE '%FICTICIA%'");
    await client.query('DELETE FROM study_plans WHERE code = $1', [planCode]);
    await app.close();
    await client.end();
  }
});

test('R168: guardar juntos los 136 planes de la universidad toma menos de 10 s, en PostgreSQL real', async (t) => {
  assert.equal(new URL(process.env.DATABASE_URL).pathname, '/nexo_integration_test');
  const app = await createApplication();
  app.useLogger(false);
  await app.init();
  const sql = app.get(SQL_EXECUTOR);
  const careers = Array.from({ length: 60 }, (_, index) => `T${index}`);
  // Tantas filas, materias y prerrequisitos como los planes reales: unas 100 por plan, y muchas en varios.
  const code = (index) => `77${String(index % 2900).padStart(5, '0')}`;
  const files = Array.from({ length: 136 }, (_, plan) => ({ name: `plan-${careers[plan % 60]}-${plan + 100}.csv`,
    content: Buffer.from(['codigo,nombre,snies,creditos,semestre,tipo,prerrequisitos', ...Array.from({ length: 100 }, (_, row) => {
      const index = plan * 21 + row;
      return `${code(index)},Materia de medida ${index % 2900},,${1 + index % 5},${1 + Math.floor(row / 10)},NINGUNA,${row % 2 && row > 10 ? code(index - 10) : ''}`;
    })].join('\n')) }));
  try {
    await sql.query("INSERT INTO study_plans (code, name, faculty) SELECT c, 'Medida', 'Pruebas' FROM unnest($1::text[]) AS c", [careers]);
    const plans = new StudyPlanImport(sql);
    const request = { files, targets: new Map(), choices: new Map() };
    const time = async (work) => { const start = performance.now(); return [await work(), performance.now() - start]; };
    const [preview, reviewing] = await time(() => plans.preview(request));
    assert.deepEqual([preview.ready, preview.plans.flatMap(({ errors }) => errors)], [136, []]);
    const [result, saving] = await time(() => plans.apply(request, preview.token));
    assert.equal(result.plans.reduce((sum, { added }) => sum + added, 0), 13_600);
    const [again, repeating] = await time(() => plans.preview(request));
    assert.equal(again.ready, 0);
    t.diagnostic(`revisar ${reviewing.toFixed(0)} ms, guardar ${saving.toFixed(0)} ms, revisar otra vez ${repeating.toFixed(0)} ms`);
    assert.ok(saving < 10_000, `${saving.toFixed(0)} ms`);
  } finally {
    await sql.query('DELETE FROM study_plans WHERE code = ANY($1::text[])', [careers]);
    await sql.query("DELETE FROM subjects WHERE internal_code LIKE '77%' AND name LIKE 'Materia de medida %'");
    await app.close();
  }
});

test('R168: db:import-plans con los planes del repositorio, dos veces a la vez y mientras llegan los horarios, en PostgreSQL real', async () => {
  const url = new URL(process.env.DATABASE_URL);
  assert.equal(url.pathname, '/nexo_integration_test');
  const admin = new pg.Client({ connectionString: url.href });
  await admin.connect();
  // En una base aparte, porque carga todas las carreras y cambia sus nombres.
  const name = `nexo_integration_test_${Date.now()}`;
  await admin.query(`CREATE DATABASE ${name}`);
  url.pathname = `/${name}`;
  const run = async (...args) => {
    const child = spawn(process.execPath, args, { windowsHide: true, timeout: 60_000, env: { ...process.env, DATABASE_URL: url.href } });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => { output += chunk; });
    const [status] = await once(child, 'close');
    assert.equal(status, 0, output);
    return output;
  };
  const data = (file) => readFile(new URL(`../data/study-plans/${file}`, import.meta.url));
  try {
    await run('scripts/migrate.mjs');
    await run('scripts/seed-reference.mjs');
    const { rows: planned } = parsePlanCsv(await data('plan-020-335.csv'));
    // Los horarios traen las mismas materias, con un cero más a la izquierda.
    const offer = planned.map((row, index) => ({ codigo: `0${row.code}`, nombre: row.name.toUpperCase(), facultad: 'Facultad de Ingeniería', carrera: 'INGENIERIA DE SISTEMAS', carrera_codigo: '020',
      grupos: [{ grupo: '020-1', docente: 'X', horarios: [{ dia: 'LUNES', horaInicio: 6 + index % 14, horaFin: 7 + index % 14, ...place() }] }] }));
    await withDatabase(url.href, async (sql) => {
      const command = () => run('scripts/import-plans.mjs');
      const load = async () => { for (let turn = 0; turn < 3; turn++) await importOffer(sql, '2099-1', offer, true); };
      await Promise.all([command(), command(), load()]);

      const { plans } = parsePlanList(await data('planes.csv'));
      const loaded = plans.filter(({ state }) => ['LISTO', 'INCOMPLETO'].includes(state));
      assert.deepEqual(await sql.query('SELECT code AS career, number, is_current AS current, incomplete_to AS "incompleteTo" FROM study_plans WHERE number IS NOT NULL ORDER BY code COLLATE "C", number'),
        loaded.map(({ career, number, current, incompleteTo }) => ({ career, number, current, incompleteTo })));
      assert.deepEqual(await sql.query("SELECT ltrim(internal_code, '0') AS code FROM subjects GROUP BY 1 HAVING count(*) > 1"), []);
      const stored = await sql.query(`SELECT s.internal_code AS code, s.credits, ps.level, ps.elective_type AS type, count(g.id)::int AS groups
        FROM study_plans p JOIN plan_subjects ps ON ps.study_plan_id = p.id JOIN subjects s ON s.id = ps.subject_id LEFT JOIN course_groups g ON g.subject_id = s.id
        WHERE p.code = '020' AND p.number = 335 GROUP BY s.id, ps.level, ps.elective_type ORDER BY s.internal_code COLLATE "C"`);
      assert.deepEqual(stored, planned.map(({ code, credits, level, type }) => ({ code: `0${code}`, credits, level, type, groups: 1 })).sort((a, b) => (a.code < b.code ? -1 : 1)));

      const snapshot = async () => JSON.stringify([await sql.query('SELECT * FROM study_plans ORDER BY id'), await sql.query('SELECT * FROM subjects ORDER BY id'),
        await sql.query('SELECT * FROM plan_subjects ORDER BY 1, 2'), await sql.query('SELECT * FROM plan_prerequisites ORDER BY 1, 2, 3')]);
      const before = await snapshot();
      assert.match(await command(), new RegExp(`Planes cargados: ${loaded.length}\\. Materias que entran: 0, cambian: 0, salen: 0`));
      assert.equal(await snapshot(), before);
    });
  } finally {
    await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
    await admin.end();
  }
});

test('R133: una sola carga entre varios procesos, y una interrumpida a mitad se puede repetir, en PostgreSQL real', async () => {
  assert.equal(new URL(process.env.DATABASE_URL).pathname, '/nexo_integration_test');
  process.env.JWT_SECRET = 'integration-test-secret-with-at-least-32-bytes';
  const app = await createApplication();
  app.useLogger(false);
  await app.init();
  const sql = app.get(SQL_EXECUTOR);
  const options = { semester: '2097-1', activate: false, prune: false };
  const release = [];
  const extractor = { extract: () => new Promise((resolve) => { release.push(() => resolve(fictitiousOffer('F96'))); }) };
  // Cada uno es lo que tendría un proceso distinto de la API.
  const processes = Array.from({ length: 6 }, () => new ImportJobs(sql, extractor));
  const started = [];
  const finished = async (id) => {
    for (let i = 0; i < 200; i++) {
      const job = await processes[0].find(id);
      if (job.status !== 'processing') return job;
      await new Promise((resolve) => { setTimeout(resolve, 25); });
    }
    throw new Error('La carga no terminó');
  };
  const semesters = async () => (await sql.query("SELECT code FROM semesters WHERE code = '2097-1'")).length;
  try {
    const results = await Promise.allSettled(processes.map((jobs) => jobs.start([], options)));
    started.push(...results.filter((result) => result.status === 'fulfilled').map((result) => result.value.id));
    assert.equal(started.length, 1);
    assert.ok(results.filter((result) => result.status === 'rejected').every(({ reason }) => reason.getResponse().code === 'IMPORT_IN_PROGRESS'));
    release.pop()();
    const done = await finished(started[0]);
    assert.deepEqual([done.status, done.report.groups, done.error], ['done', 7, null]);

    // Un proceso real que se detiene sin avisar mientras carga.
    await sql.query("DELETE FROM semesters WHERE code = '2097-1'");
    const child = fork(new URL('./support/stuck-import.mjs', import.meta.url), { env: process.env, windowsHide: true });
    const [id] = await once(child, 'message');
    started.push(id);
    child.kill('SIGKILL');
    await once(child, 'exit');
    assert.equal((await processes[0].find(id)).status, 'processing');
    await assert.rejects(processes[0].start([], options), { status: 409 });
    await sql.query("UPDATE offer_imports SET heartbeat_at = heartbeat_at - interval '30 seconds' WHERE id = $1", [id]);
    const interrupted = await processes[1].latest();
    assert.deepEqual([interrupted.id, interrupted.status], [id, 'failed']);
    assert.match(interrupted.error, /se interrumpió/);
    assert.equal(await semesters(), 0);

    const repeated = await processes[2].start([], options);
    started.push(repeated.id);
    release.pop()();
    assert.equal((await finished(repeated.id)).status, 'done');
    assert.equal(await semesters(), 1);
  } finally {
    await sql.query('DELETE FROM offer_imports WHERE id = ANY($1::uuid[])', [started]);
    await sql.query("DELETE FROM semesters WHERE code = '2097-1'");
    await sql.query("DELETE FROM subjects WHERE internal_code LIKE '099000%' AND name LIKE '%FICTICIA%'");
    await sql.query("DELETE FROM study_plans WHERE code = 'F96'");
    await app.close();
  }
});

test('dos db:migrate simultáneos aplican cada migración una sola vez', async () => {
  const url = new URL(process.env.DATABASE_URL);
  assert.equal(url.pathname, '/nexo_integration_test');
  const scratch = `nexo_migrate_${Date.now().toString(36)}`;
  const admin = new pg.Client({ connectionString: url.href });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${scratch}`);
  const scratchUrl = new URL(url.href);
  scratchUrl.pathname = `/${scratch}`;
  const run = () => new Promise((resolve) => {
    const child = spawn(process.execPath, ['scripts/migrate.mjs'], { cwd: process.cwd(), windowsHide: true,
      env: { ...process.env, DATABASE_URL: scratchUrl.href } });
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    child.on('exit', (code) => resolve({ code, output }));
  });
  const client = new pg.Client({ connectionString: scratchUrl.href });
  try {
    const results = await Promise.all([run(), run()]);
    assert.deepEqual(results.map((r) => r.code), [0, 0], results.map((r) => r.output).join('\n'));
    await client.connect();
    const rows = await client.query('SELECT filename FROM schema_migrations ORDER BY filename');
    assert.deepEqual(rows.rows.map((r) => r.filename), ['0001_create_users.sql', '0002_academic_planner.sql', '0003_offer_search.sql', '0004_accounts.sql', '0005_subjects_without_group.sql', '0006_reports.sql', '0007_study_plan_and_offer_import.sql', '0008_study_plan_numbers.sql', '0009_entry_semester.sql']);
    const again = await run();
    assert.equal(again.code, 0, again.output);
    assert.match(again.output, /0 aplicada\(s\), 9 sin cambios/);
  } finally {
    await client.end().catch(() => {});
    await admin.query(`DROP DATABASE IF EXISTS ${scratch} WITH (FORCE)`);
    await admin.end();
  }
});

test('R169: volver a cargar corrige los salones, aunque dos grupos intercambien su código, sin tocar los horarios guardados', { timeout: 60_000 }, async () => {
  assert.equal(new URL(process.env.DATABASE_URL).pathname, '/nexo_integration_test');
  await withDatabase(process.env.DATABASE_URL, async (sql) => {
    const code = `RS${Date.now().toString().slice(-7)}`;
    const hour = (dia, ...where) => ({ dia, horaInicio: 6, horaFin: 8, ...place(...where) });
    const offer = [{ codigo: code, nombre: `Prueba ${code}`, facultad: 'Prueba', carrera: 'Carrera de prueba', carrera_codigo: '998', grupos: [
      { grupo: 'IMPL-1', docente: 'X', horarios: [hour('LUNES', 'CALLE 34', 'CALLE 34', 'AULA 1')] },
      { grupo: '998-1', docente: 'X', horarios: [hour('MARTES', 'CALLE 42', 'CALLE 42', 'AULA 2')] },
      { grupo: '998-1', docente: 'X', horarios: [hour('JUEVES')] }] }];
    const load = () => importOffer(sql, '2098-3', offer, false);
    const rows = () => sql.query(`SELECT g.id::int AS id, g.code, g.project_code, x.day, x.room FROM course_groups g JOIN subjects s ON s.id = g.subject_id
      JOIN course_sessions x ON x.group_id = g.id WHERE s.internal_code = $1 ORDER BY x.day`, [code]);
    try {
      await load();
      const good = await rows();
      const [unnumbered, one, two] = good;
      for (const [id, other] of [[unnumbered.id, '998-S00aa11'], [one.id, 'x'], [two.id, one.code], [one.id, two.code]]) {
        await sql.query('UPDATE course_groups SET code = $2 WHERE id = $1', [id, other]);
      }
      await sql.query("UPDATE course_sessions SET room = 'EDIFICIO EDIFICIO ' || room WHERE group_id = ANY($1::bigint[])", [good.map(({ id }) => id)]);
      assert.equal((await load()).removedGroups, 0);
      assert.deepEqual(await rows(), good);
      await load();
      assert.deepEqual(await rows(), good);
    } finally {
      await sql.query("DELETE FROM course_groups WHERE semester_id = (SELECT id FROM semesters WHERE code = '2098-3')");
      await sql.query('DELETE FROM subjects WHERE internal_code = $1', [code]);
      await sql.query("DELETE FROM semesters WHERE code = '2098-3'");
      await sql.query("DELETE FROM study_plans WHERE code = '998'");
    }
  });
});
