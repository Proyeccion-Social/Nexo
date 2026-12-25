import assert from 'node:assert/strict';
import { test } from 'node:test';
import pg from 'pg';
import { createHash, randomBytes } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { DataSource } from 'typeorm';
import { createApplication } from '../dist/app.js';
import { SQL_EXECUTOR } from '../dist/database/sql-executor.js';
import { importOffer } from '../dist/offer/offer-import.js';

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
      horarios: [{ dia: 'LUNES', horaInicio: 6 + index * 2, horaFin: 8 + index * 2, ubicacion: '' }] })) }];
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
    assert.deepEqual(rows.rows.map((r) => r.filename), ['0001_create_users.sql', '0002_academic_planner.sql', '0003_offer_search.sql', '0004_accounts.sql']);
    const again = await run();
    assert.equal(again.code, 0, again.output);
    assert.match(again.output, /0 aplicada\(s\), 4 sin cambios/);
  } finally {
    await client.end().catch(() => {});
    await admin.query(`DROP DATABASE IF EXISTS ${scratch} WITH (FORCE)`);
    await admin.end();
  }
});
