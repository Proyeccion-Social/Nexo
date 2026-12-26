import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { promisify } from 'node:util';
import { extractionFailure } from '../dist/offer/extractor.js';
import { importOffer } from '../dist/offer/offer-import.js';
import { normalizeOffer } from '../dist/offer/offer-normalize.js';
import { startApp, tokenFor } from './support/app.mjs';
import { createTestDatabase, insertStudent } from './support/database.mjs';
import { place } from './support/offer.mjs';

const hour = (dia, horaInicio, where = place('CALLE 40', 'SABIO CALDAS', 'AULA 301')) => ({ dia, horaInicio, horaFin: horaInicio + 1, ...where });
const raw = [{ codigo: '900001', nombre: 'MATERIA IMPORTADA', facultad: 'Ingenieria', carrera: 'INGENIERIA DE SISTEMAS', carrera_codigo: '020',
  grupos: [
    { grupo: '020-81', docente: 'DOCENTE UNO', horarios: [hour('LUNES', 7), hour('LUNES', 6), hour('MIERCOLES', 6)] },
    { grupo: 'IMPL-1', docente: 'POR ASIGNAR', horarios: [hour('MARTES', 8, place())] },
  ] }];

/** Una asignatura del proyecto 020 con los grupos indicados ([código, día, hora]). */
const subjectWith = (codigo, grupos) => [{ codigo, nombre: `MATERIA ${codigo}`, facultad: 'Ingenieria',
  carrera: 'INGENIERIA DE SISTEMAS', carrera_codigo: '020',
  grupos: grupos.map(([grupo, dia, inicio]) => ({ grupo, docente: 'DOCENTE', horarios: [hour(dia, inicio)] })) }];

// OfferExtractor falso: cada prueba decide qué devuelve; el subproceso real se comprueba en T009.
let extractImpl = async () => raw;
const extractor = { extract: (files) => extractImpl(files) };

let database;
let app;
let admin;
before(async () => {
  database = await createTestDatabase();
  app = await startApp(database.executor, { extractor });
  admin = await insertStudent(database.executor);
  await database.executor.query("UPDATE users SET role = 'ADMINISTRADOR' WHERE id = $1", [admin]);
});
after(async () => { await app?.app.close(); await database?.db.close(); });

const call = async (userId, path, init = {}) => fetch(`${app.baseUrl}/api/v1${path}`, {
  ...init, headers: { ...(userId ? { authorization: `Bearer ${await tokenFor(userId)}` } : {}), ...init.headers } });

function pdfForm(semester, { activate = 'false', prune = 'false' } = {}) {
  const form = new FormData();
  form.set('semester', semester);
  form.set('activate', activate);
  form.set('prune', prune);
  form.append('files', new Blob(['%PDF-1.4 horario de prueba']), 'horario.pdf');
  return form;
}

async function waitForJob(id) {
  for (let i = 0; i < 200; i++) {
    const job = await (await call(admin, `/admin/offer/imports/${id}`)).json();
    if (job.status !== 'processing') return job;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('La carga no terminó');
}

/** Foto de todo lo que una carga puede cambiar. */
async function snapshot() {
  const [counts] = await database.executor.query(`SELECT
    (SELECT count(*)::int FROM semesters) AS semesters, (SELECT count(*)::int FROM study_plans) AS plans,
    (SELECT count(*)::int FROM subjects) AS subjects, (SELECT count(*)::int FROM plan_subjects) AS plan_subjects,
    (SELECT count(*)::int FROM course_groups) AS groups, (SELECT count(*)::int FROM course_sessions) AS sessions,
    (SELECT coalesce(sum(credits), 0)::int FROM subjects) AS credits,
    (SELECT code FROM semesters WHERE active) AS active`);
  return counts;
}

test('la carga une horas seguidas, asigna sede y da código a los grupos sin número', () => {
  const offer = normalizeOffer(raw);
  const unnumbered = offer.groups.find((g) => g.code !== '020-81');
  assert.match(unnumbered.code, /^020-S[0-9a-f]{6}$/);
  const numbered = offer.groups.find((g) => g.code === '020-81');
  assert.deepEqual(numbered.sessions.map((s) => [s.day, s.startHour, s.endHour, s.campus]),
    [[1, 6, 8, 'Sede Ingeniería (Calle 40)'], [3, 6, 7, 'Sede Ingeniería (Calle 40)']]);
});

test('recargar es idempotente, conserva créditos y retira grupos desaparecidos', async () => {
  const sql = database.executor;
  const first = await importOffer(sql, '2028-1', raw, false);
  assert.equal(first.groups, 2);
  await sql.query("UPDATE subjects SET credits = 3 WHERE internal_code = '900001'");
  const second = await importOffer(sql, '2028-1', raw, false);
  assert.equal(second.removedGroups, 0);
  const [{ sessions, credits }] = await sql.query(`SELECT count(*)::int AS sessions, max(s.credits) AS credits FROM course_sessions cs
    JOIN course_groups g ON g.id = cs.group_id JOIN subjects s ON s.id = g.subject_id WHERE s.internal_code = '900001'`);
  assert.equal(sessions, 3);
  assert.equal(Number(credits), 3);
  const partial = [{ ...raw[0], grupos: [raw[0].grupos[0]] }];
  assert.equal((await importOffer(sql, '2028-1', partial, false)).removedGroups, 0);
  assert.equal((await importOffer(sql, '2028-1', partial, false, true)).removedGroups, 1);
});

test('R169: un PDF sin las columnas de la tabla deja la carga como fallida, con su mensaje, y la oferta no cambia', async () => {
  const before = await snapshot();
  extractImpl = async () => { throw extractionFailure({ code: 3 }); };
  try {
    const started = await call(admin, '/admin/offer/imports', { method: 'POST', body: pdfForm('2028-3', { activate: 'true', prune: 'true' }) });
    const job = await waitForJob((await started.json()).id);
    assert.deepEqual([job.status, job.error], ['failed', 'El PDF no trae las columnas de sede, edificio, salón y docente. Descarga otra vez el horario oficial.']);
    assert.deepEqual(await snapshot(), before);
  } finally {
    extractImpl = async () => raw;
  }
});

test('solo un administrador puede usar las rutas de administración', async () => {
  const student = await insertStudent(database.executor);

  assert.equal((await call(null, '/admin/offer/semesters')).status, 401);
  assert.equal((await call(student, '/admin/offer/semesters')).status, 403);
  assert.equal((await call(admin, '/admin/offer/semesters')).status, 200);

  const form = new FormData();
  form.set('semester', '2028-3');
  form.set('activate', 'false');
  form.append('files', new Blob(['no es un pdf']), 'x.pdf');
  assert.equal((await call(admin, '/admin/offer/imports', { method: 'POST', body: form })).status, 400);

  const saved = await call(admin, '/admin/subjects/credits', { method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ items: [{ internalCode: '900001', credits: 2 }, { internalCode: 'no-existe', credits: 2 }] }) });
  assert.deepEqual(await saved.json(), { updated: 1, notFound: ['no-existe'] });
});

let closedSchedule;
let closedStudent;
test('R068: el retiro conserva los grupos que están en un horario', async () => {
  const sql = database.executor;
  await importOffer(sql, '2029-1', subjectWith('900068', [['020-81', 'LUNES', 7], ['020-82', 'MARTES', 7]]), true);
  const groupId = async (code) => Number((await sql.query(`SELECT g.id FROM course_groups g JOIN subjects s ON s.id = g.subject_id
    JOIN semesters m ON m.id = g.semester_id WHERE m.code = '2029-1' AND s.internal_code = '900068' AND g.code = $1`, [code]))[0]?.id ?? 0);
  const groupA = await groupId('020-81');

  closedStudent = await insertStudent(sql);
  const api = app.client(await tokenFor(closedStudent));
  const created = await api.post('/schedules', { name: 'Con el grupo A' });
  assert.equal(created.status, 201);
  closedSchedule = created.body.id;
  assert.equal((await api.post(`/schedules/${closedSchedule}/groups`, { groupId: groupA })).status, 201);

  // Una recarga parcial sin retiro no quita nada.
  const partial = await importOffer(sql, '2029-1', subjectWith('900068', [['020-83', 'JUEVES', 7]]), false);
  assert.equal(partial.removedGroups, 0);
  assert.ok(await groupId('020-82'));

  // Con retiro: B desaparece, A sigue porque está en un horario.
  const pruned = await importOffer(sql, '2029-1', subjectWith('900068', [['020-83', 'JUEVES', 7]]), false, true);
  assert.equal(pruned.removedGroups, 1);
  assert.equal(await groupId('020-82'), 0);
  assert.equal(await groupId('020-81'), groupA);
  const [{ sessions }] = await sql.query('SELECT count(*)::int AS sessions FROM course_sessions WHERE group_id = $1', [groupA]);
  assert.equal(sessions, 1);
  const schedule = await api.get(`/schedules/${closedSchedule}`);
  assert.equal(schedule.status, 200);
  assert.deepEqual(schedule.body.entries.map((e) => e.groupId), [groupA]);
});

test('R067: un error a mitad de la transacción no cambia la oferta', async () => {
  const before = await snapshot();
  let failed = false;
  // Delega en PGlite y falla al insertar sesiones, cuando ya se escribieron semestre, plan, asignaturas y grupos.
  const failing = {
    query: database.executor.query,
    transaction: (work) => database.executor.transaction((tx) => work({
      query: async (text, params) => {
        if (/INSERT INTO course_sessions/i.test(text)) { failed = true; throw new Error('fallo simulado a mitad de la carga'); }
        return tx.query(text, params);
      },
    })),
  };
  const offer = [...subjectWith('900067', [['020-1', 'LUNES', 7]]), ...subjectWith('900001', [['020-99', 'VIERNES', 7]])];
  await assert.rejects(importOffer(failing, '2030-1', offer, true, true), /fallo simulado/);
  assert.ok(failed);
  assert.deepEqual(await snapshot(), before);
});

test('R067: un extractor que falla deja la carga en failed', async () => {
  const before = await snapshot();
  extractImpl = async () => { throw new Error('No se pudo procesar el PDF. Verifica que sea un horario válido.'); };
  const response = await call(admin, '/admin/offer/imports', { method: 'POST', body: pdfForm('2031-1', { activate: 'true' }) });
  assert.equal(response.status, 202);
  const job = await waitForJob((await response.json()).id);
  assert.equal(job.status, 'failed');
  assert.match(job.error, /PDF/);
  assert.deepEqual(await snapshot(), before);
});

test('R066: una sola carga a la vez responde 409 IMPORT_IN_PROGRESS', async () => {
  let release;
  let received;
  extractImpl = (files) => { received = files; return new Promise((resolve) => { release = () => resolve(raw); }); };
  const first = await call(admin, '/admin/offer/imports', { method: 'POST', body: pdfForm('2028-3') });
  assert.equal(first.status, 202);
  const job = await first.json();
  assert.equal(job.status, 'processing');

  const second = await call(admin, '/admin/offer/imports', { method: 'POST', body: pdfForm('2028-3') });
  assert.equal(second.status, 409);
  const body = await second.json();
  assert.equal(body.code, 'IMPORT_IN_PROGRESS');
  assert.equal(body.statusCode, 409);

  while (!release) await new Promise((resolve) => setTimeout(resolve, 5));
  assert.ok(Buffer.isBuffer(received[0].content));
  assert.equal(received[0].content.subarray(0, 5).toString('latin1'), '%PDF-');
  release();
  const done = await waitForJob(job.id);
  assert.equal(done.status, 'done');
  assert.equal(done.report.semester, '2028-3');
  assert.ok(done.report.groups > 0);
  // Terminada la carga, se puede iniciar otra.
  extractImpl = async () => raw;
  const third = await call(admin, '/admin/offer/imports', { method: 'POST', body: pdfForm('2028-3') });
  assert.equal(third.status, 202);
  assert.equal((await waitForJob((await third.json()).id)).status, 'done');
});

test('R133: la carga se consulta por su id o como la última, y un id inválido responde 404', async () => {
  const { job } = await (await call(admin, '/admin/offer/imports/latest')).json();
  assert.deepEqual([job.status, job.semester, job.error], ['done', '2028-3', null]);
  assert.ok(job.createdAt && job.finishedAt);
  assert.deepEqual(await (await call(admin, `/admin/offer/imports/${job.id}`)).json(), job);
  for (const id of ['no-es-un-id', '00000000-0000-4000-8000-000000000000']) {
    assert.equal((await call(admin, `/admin/offer/imports/${id}`)).status, 404);
  }
  assert.equal((await call(closedStudent, '/admin/offer/imports/latest')).status, 403);
});

test('R133: una carga sin señal de vida queda como fallida, se puede repetir y la vieja ya no aplica nada', async () => {
  const before = await snapshot();
  const release = [];
  extractImpl = () => new Promise((resolve) => { release.push(() => resolve(subjectWith('900133', [['020-1', 'LUNES', 7]]))); });
  const start = async () => (await call(admin, '/admin/offer/imports', { method: 'POST', body: pdfForm('2033-1') }));
  const abandoned = await (await start()).json();
  assert.equal((await start()).status, 409);
  // Como si el proceso se hubiera detenido hace un minuto.
  await database.executor.query("UPDATE offer_imports SET heartbeat_at = now() - interval '1 minute' WHERE id = $1", [abandoned.id]);

  const { job } = await (await call(admin, '/admin/offer/imports/latest')).json();
  assert.deepEqual([job.id, job.status], [abandoned.id, 'failed']);
  assert.match(job.error, /se interrumpió.*puedes repetirla/);
  const repeated = await start();
  assert.equal(repeated.status, 202);

  release[0]();
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(await snapshot(), before);
  assert.equal((await waitForJob(abandoned.id)).status, 'failed');
  release[1]();
  assert.equal((await waitForJob((await repeated.json()).id)).status, 'done');
  assert.equal((await snapshot()).semesters, before.semesters + 1);
  extractImpl = async () => raw;
});

test('R069: activar otro semestre deja uno solo activo y cierra los horarios del anterior', async () => {
  const semesters = await (await call(admin, '/admin/offer/semesters')).json();
  assert.equal(semesters.filter((s) => s.active).map((s) => s.code).join(), '2029-1');
  const target = semesters.find((s) => s.code === '2028-1');
  assert.ok(target.groups > 0 && target.subjects > 0);
  assert.equal((await call(admin, `/admin/offer/semesters/${target.id}/activate`, { method: 'POST' })).status, 200);
  const [{ active, code }] = await database.executor.query(
    'SELECT count(*)::int AS active, max(code) AS code FROM semesters WHERE active');
  assert.equal(active, 1);
  assert.equal(code, '2028-1');

  const api = app.client(await tokenFor(closedStudent));
  const edit = await api.patch(`/schedules/${closedSchedule}`, { name: 'Cambio' });
  assert.equal(edit.status, 409);
  assert.equal(edit.body.code, 'SEMESTER_CLOSED');
});

test('R070: créditos fuera de 1–30 se rechazan sin cambios', async () => {
  const before = await snapshot();
  for (const credits of [0, 31]) {
    const response = await call(admin, '/admin/subjects/credits', { method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ items: [{ internalCode: '900068', credits: 4 }, { internalCode: '900001', credits }] }) });
    assert.equal(response.status, 400, `credits ${credits}`);
  }
  assert.deepEqual(await snapshot(), before);
  const missing = await (await call(admin, '/admin/subjects/missing-credits?q=900068')).json();
  assert.deepEqual(missing.items.map((s) => s.internalCode), ['900068']);
});

test('R071: la carga por consola sin argumentos muestra el uso y falla', async () => {
  const env = { ...process.env };
  delete env.DATABASE_URL;
  const script = new URL('../scripts/import-offer.mjs', import.meta.url);
  const error = await promisify(execFile)(process.execPath, [script.pathname.replace(/^\/([A-Za-z]:)/, '$1')], { env })
    .then(() => null, (failure) => failure);
  assert.ok(error, 'el script debía terminar con error');
  assert.notEqual(error.code, 0);
  assert.match(error.stderr, /Uso: pnpm run db:import-offer/);
});

test('R073: los datos de referencia no traen semestres, asignaturas ni grupos', async () => {
  const empty = await createTestDatabase({ seed: false });
  try {
    await empty.db.exec(await readFile(new URL('../migrations/seed/reference.sql', import.meta.url), 'utf8'));
    const [counts] = await empty.executor.query(`SELECT (SELECT count(*)::int FROM campuses) AS campuses,
      (SELECT count(*)::int FROM study_plans) AS plans, (SELECT count(*)::int FROM semesters) AS semesters,
      (SELECT count(*)::int FROM subjects) AS subjects, (SELECT count(*)::int FROM course_groups) AS groups`);
    assert.ok(counts.campuses > 0 && counts.plans > 0);
    assert.deepEqual([counts.semesters, counts.subjects, counts.groups], [0, 0, 0]);
  } finally {
    await empty.db.close();
  }
});
