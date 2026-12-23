import assert from 'node:assert/strict';
import { test } from 'node:test';
import pg from 'pg';
import { spawn, spawnSync } from 'node:child_process';
import { DataSource } from 'typeorm';
import { createApplication } from '../dist/app.js';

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
    assert.equal((await post('/auth/register', { email, nickname, studentCode, password })).status, 409);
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
    assert.deepEqual(rows.rows.map((r) => r.filename), ['0001_create_users.sql', '0002_academic_planner.sql', '0003_offer_search.sql']);
    const again = await run();
    assert.equal(again.code, 0, again.output);
    assert.match(again.output, /0 aplicada\(s\), 3 sin cambios/);
  } finally {
    await client.end().catch(() => {});
    await admin.query(`DROP DATABASE IF EXISTS ${scratch} WITH (FORCE)`);
    await admin.end();
  }
});
