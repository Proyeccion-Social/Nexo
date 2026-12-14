import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createTestDatabase, insertStudent } from './support/database.mjs';
import { startApp, tokenFor } from './support/app.mjs';

let ctx;
let sql;
let plan160;
let otherPlan;
let subjects;

before(async () => {
  const database = await createTestDatabase();
  sql = database.executor;
  ctx = await startApp(sql);
  ctx.db = database.db;
  // Plan de prueba de 16 asignaturas x 10 créditos = 160.
  [{ id: plan160 }] = await sql.query(`INSERT INTO study_plans (code, name, faculty, version)
    VALUES ('999', 'Plan de prueba', 'Pruebas', 'NUEVO') RETURNING id`);
  subjects = [];
  for (let i = 1; i <= 16; i++) {
    const [{ id }] = await sql.query(`INSERT INTO subjects (internal_code, name, credits)
      VALUES ($1, $2, 10) RETURNING id`, [`P${i}`, `Asignatura ${i}`]);
    await sql.query('INSERT INTO plan_subjects (study_plan_id, subject_id, level) VALUES ($1, $2, 1)', [plan160, id]);
    subjects.push(Number(id));
  }
  [{ id: otherPlan }] = await sql.query(`SELECT id FROM study_plans WHERE code = '015' AND version = 'NUEVO'`);
  plan160 = Number(plan160);
  otherPlan = Number(otherPlan);
});

after(async () => { await ctx?.app.close(); await ctx?.db.close(); });

test('las rutas de progreso exigen token', async () => {
  assert.equal((await ctx.client().get('/me/progress')).status, 401);
});

test('R026: el progreso suma créditos aprobados frente al total calculado del plan', async () => {
  const api = ctx.client(await tokenFor(await insertStudent(sql)));
  assert.deepEqual((await api.get('/me/progress')).body,
    { studyPlan: null, approvedCredits: 0, totalCredits: 0, percent: 0, approvedSubjects: 0, totalSubjects: 0 });
  assert.equal((await api.put('/me/approved-subjects', { subjectIds: [subjects[0]] })).status, 400, 'sin plan');
  assert.equal((await api.put('/me/study-plan', { studyPlanId: 999999 })).status, 404);
  const selected = await api.put('/me/study-plan', { studyPlanId: plan160 });
  assert.equal(selected.status, 200);
  assert.equal(selected.body.studyPlan.id, plan160);
  const approved = await api.put('/me/approved-subjects', { subjectIds: subjects.slice(0, 4) });
  assert.deepEqual(approved.body.approvedSubjectIds, subjects.slice(0, 4));
  const progress = (await api.get('/me/progress')).body;
  assert.deepEqual([progress.approvedCredits, progress.totalCredits, progress.percent, progress.approvedSubjects,
    progress.totalSubjects], [40, 160, 25, 4, 16]);
});

test('R026: una asignatura fuera del plan responde 400 y no cambia las aprobadas', async () => {
  const api = ctx.client(await tokenFor(await insertStudent(sql)));
  await api.put('/me/study-plan', { studyPlanId: plan160 });
  await api.put('/me/approved-subjects', { subjectIds: [subjects[0]] });
  const [{ id: outside }] = await sql.query(`SELECT id FROM subjects WHERE internal_code = '2001'`);
  const rejected = await api.put('/me/approved-subjects', { subjectIds: [subjects[1], Number(outside)] });
  assert.equal(rejected.status, 400);
  assert.deepEqual((await api.get('/me/study-plan')).body.approvedSubjectIds, [subjects[0]]);
  for (const body of [{ subjectIds: [0] }, { subjectIds: 'x' }, { subjectIds: [1, 1] }]) {
    assert.equal((await api.put('/me/approved-subjects', body)).status, 400, JSON.stringify(body));
  }
});

test('cambiar de plan descarta las aprobadas ajenas al nuevo plan', async () => {
  const api = ctx.client(await tokenFor(await insertStudent(sql)));
  await api.put('/me/study-plan', { studyPlanId: plan160 });
  await api.put('/me/approved-subjects', { subjectIds: subjects.slice(0, 2) });
  const changed = await api.put('/me/study-plan', { studyPlanId: otherPlan });
  assert.deepEqual(changed.body.approvedSubjectIds, []);
  const progress = (await api.get('/me/progress')).body;
  assert.equal(progress.studyPlan.code, '015');
  assert.ok(progress.totalCredits > 0);
});

test('el horario muestra el tipo de electiva según el plan del estudiante', async () => {
  const api = ctx.client(await tokenFor(await insertStudent(sql)));
  const [{ id: sistemas }] = await sql.query(`SELECT id FROM study_plans WHERE code = '020' AND version = 'NUEVO'`);
  await api.put('/me/study-plan', { studyPlanId: Number(sistemas) });
  const schedule = (await api.post('/schedules', { name: 'Electivas' })).body.id;
  const [group] = await sql.query(`SELECT g.id FROM course_groups g JOIN subjects s ON s.id = g.subject_id
    JOIN semesters se ON se.id = g.semester_id WHERE s.internal_code = '1061' AND se.active ORDER BY g.id LIMIT 1`);
  const added = await api.post(`/schedules/${schedule}/groups`, { groupId: Number(group.id) });
  assert.equal(added.body.entries[0].subject.electiveType, 'INTRINSECA');
});
