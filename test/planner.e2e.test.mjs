import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createTestDatabase, insertStudent } from './support/database.mjs';
import { startApp, tokenFor } from './support/app.mjs';

let ctx;
let sql;
let anon;
let n = 0;

/** Inserta una asignatura de prueba con un grupo y sus sesiones [día, inicio, fin]. */
async function offer(credits, sessions, { semester = '2027-1', subjectCode, planCode } = {}) {
  const code = subjectCode ?? `T${String(++n).padStart(3, '0')}`;
  const [subject] = await sql.query(`INSERT INTO subjects (internal_code, snies_code, name, credits)
    VALUES ($1, $2, $3, $4) ON CONFLICT (internal_code) DO UPDATE SET credits = EXCLUDED.credits RETURNING id`,
  [code, `99${code}`, `Prueba ${code}`, credits]);
  const [group] = await sql.query(`INSERT INTO course_groups (semester_id, subject_id, code, teacher)
    SELECT id, $2, $3, 'Docente prueba' FROM semesters WHERE code = $1 RETURNING id`,
  [semester, subject.id, `G-${++n}`]);
  for (const [day, start, end] of sessions) {
    await sql.query(`INSERT INTO course_sessions (group_id, day, start_hour, end_hour, campus_id, room)
      VALUES ($1, $2, $3, $4, (SELECT min(id) FROM campuses), 'Salón 1')`, [group.id, day, start, end]);
  }
  if (planCode) {
    await sql.query(`INSERT INTO plan_subjects (study_plan_id, subject_id)
      SELECT id, $2 FROM study_plans WHERE code = $1 AND version = 'NUEVO'`, [planCode, subject.id]);
  }
  return { groupId: Number(group.id), subjectId: Number(subject.id), code };
}

async function student() {
  const id = await insertStudent(sql);
  return { id, api: ctx.client(await tokenFor(id)) };
}

async function newSchedule(api, name = 'Plan A') {
  const response = await api.post('/schedules', { name, notes: 'Notas' });
  assert.equal(response.status, 201, JSON.stringify(response.body));
  return response.body.id;
}

before(async () => {
  const database = await createTestDatabase();
  sql = database.executor;
  ctx = await startApp(sql);
  ctx.db = database.db;
  anon = ctx.client();
});

after(async () => { await ctx?.app.close(); await ctx?.db.close(); });

test('R023: las rutas de horarios exigen token', async () => {
  assert.equal((await anon.get('/schedules')).status, 401);
  assert.equal((await anon.post('/schedules', { name: 'x' })).status, 401);
});

test('R016: crea un horario del semestre activo con notas, sin créditos ni entradas', async () => {
  const { api } = await student();
  const response = await api.post('/schedules', { name: '  Opción mañana ', notes: 'Trabajo los viernes' });
  assert.equal(response.status, 201);
  assert.equal(response.body.name, 'Opción mañana');
  assert.equal(response.body.notes, 'Trabajo los viernes');
  assert.equal(response.body.semester.code, '2027-1');
  assert.equal(response.body.readOnly, false);
  assert.equal(response.body.totalCredits, 0);
  assert.equal(response.body.maxCredits, 21);
  assert.deepEqual(response.body.entries, []);
  assert.deepEqual(response.body.blocks, []);
  const notes = await api.patch(`/schedules/${response.body.id}`, { notes: 'Nueva nota' });
  assert.equal(notes.body.notes, 'Nueva nota');
  for (const body of [{}, { name: '' }, { name: 'x'.repeat(61) }, { name: 'ok', notes: 'x'.repeat(2001) }, { name: 'ok', userId: 1 }]) {
    assert.equal((await api.post('/schedules', body)).status, 400, JSON.stringify(body));
  }
});

test('R016: el sexto horario del semestre activo se rechaza, también con peticiones paralelas', async () => {
  const { id, api } = await student();
  const results = await Promise.all(Array.from({ length: 7 }, (_, i) => api.post('/schedules', { name: `H${i}` })));
  assert.equal(results.filter((r) => r.status === 201).length, 5);
  const rejected = results.filter((r) => r.status === 409);
  assert.equal(rejected.length, 2);
  assert.equal(rejected[0].body.code, 'SCHEDULE_LIMIT_REACHED');
  const [{ total }] = await sql.query('SELECT count(*)::int AS total FROM schedules WHERE user_id = $1', [id]);
  assert.equal(total, 5);
});

test('R017: rechaza grupos que se cruzan y acepta sesiones contiguas', async () => {
  const { api } = await student();
  const schedule = await newSchedule(api);
  const monday8to10 = await offer(3, [[1, 8, 10]]);
  const monday7to9 = await offer(3, [[1, 7, 9]]);
  const monday10to12 = await offer(3, [[1, 10, 12]]);
  assert.equal((await api.post(`/schedules/${schedule}/groups`, { groupId: monday8to10.groupId })).status, 201);
  const conflict = await api.post(`/schedules/${schedule}/groups`, { groupId: monday7to9.groupId });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.code, 'SCHEDULE_CONFLICT');
  assert.equal(conflict.body.conflicts.length, 1);
  assert.deepEqual([conflict.body.conflicts[0].first.startHour, conflict.body.conflicts[0].second.startHour].sort(), [7, 8]);
  const adjacent = await api.post(`/schedules/${schedule}/groups`, { groupId: monday10to12.groupId });
  assert.equal(adjacent.status, 201);
  assert.equal(adjacent.body.entries.length, 2);
  assert.equal(adjacent.body.totalCredits, 6);
});

test('R072: agregar una materia sin créditos a 21 créditos', async () => {
  const { api } = await student();
  const schedule = await newSchedule(api, 'Con créditos sin registrar');
  for (const [day, credits] of [[1, 7], [2, 7], [3, 7]]) {
    assert.equal((await api.post(`/schedules/${schedule}/groups`, { groupId: (await offer(credits, [[day, 14, 16]])).groupId })).status, 201);
  }
  const unregistered = await offer(0, [[4, 14, 16]]);
  const added = await api.post(`/schedules/${schedule}/groups`, { groupId: unregistered.groupId });
  assert.equal(added.status, 201, JSON.stringify(added.body));
  assert.equal(added.body.totalCredits, 21);

  // El administrador registra los créditos después: el total se recalcula y puede pasar de 21 (aviso en R040).
  const adminId = await insertStudent(sql);
  await sql.query("UPDATE users SET role = 'ADMINISTRADOR' WHERE id = $1", [adminId]);
  const registered = await ctx.client(await tokenFor(adminId)).put('/admin/subjects/credits',
    { items: [{ internalCode: unregistered.code, credits: 3 }] });
  assert.deepEqual(registered.body, { updated: 1, notFound: [] });
  const after = await api.get(`/schedules/${schedule}`);
  assert.equal(after.status, 200);
  assert.equal(after.body.totalCredits, 24);
});

test('R018: 18 + 3 créditos es válido; superar 21 se rechaza sin cambiar el horario', async () => {
  const { api } = await student();
  const schedule = await newSchedule(api);
  for (const [day, credits] of [[1, 6], [2, 6], [3, 6]]) {
    const { groupId } = await offer(credits, [[day, 7, 9]]);
    assert.equal((await api.post(`/schedules/${schedule}/groups`, { groupId })).status, 201);
  }
  const three = await offer(3, [[4, 7, 9]]);
  const exactly21 = await api.post(`/schedules/${schedule}/groups`, { groupId: three.groupId });
  assert.equal(exactly21.status, 201);
  assert.equal(exactly21.body.totalCredits, 21);
  const one = await offer(1, [[5, 7, 8]]);
  const exceeded = await api.post(`/schedules/${schedule}/groups`, { groupId: one.groupId });
  assert.equal(exceeded.status, 409);
  assert.equal(exceeded.body.code, 'CREDIT_LIMIT_EXCEEDED');
  assert.equal((await api.get(`/schedules/${schedule}`)).body.totalCredits, 21);

  const other = await newSchedule(api, 'Plan B');
  for (const [day, credits] of [[1, 6], [2, 6], [3, 7]]) {
    const { groupId } = await offer(credits, [[day, 10, 12]]);
    await api.post(`/schedules/${other}/groups`, { groupId });
  }
  const nineteenPlusThree = await api.post(`/schedules/${other}/groups`, { groupId: (await offer(3, [[6, 7, 9]])).groupId });
  assert.equal(nineteenPlusThree.body.code, 'CREDIT_LIMIT_EXCEEDED');
  assert.equal((await api.get(`/schedules/${other}`)).body.totalCredits, 19);
});

test('R019: una asignatura por horario y asignaturas de distintos proyectos curriculares', async () => {
  const { api } = await student();
  const schedule = await newSchedule(api);
  const first = await offer(3, [[1, 7, 9]], { planCode: '020' });
  const sameSubject = await offer(3, [[2, 7, 9]], { subjectCode: first.code });
  assert.equal((await api.post(`/schedules/${schedule}/groups`, { groupId: first.groupId })).status, 201);
  const repeated = await api.post(`/schedules/${schedule}/groups`, { groupId: sameSubject.groupId });
  assert.equal(repeated.status, 409);
  assert.equal(repeated.body.code, 'SUBJECT_ALREADY_IN_SCHEDULE');
  const sameGroup = await api.post(`/schedules/${schedule}/groups`, { groupId: first.groupId });
  assert.equal(sameGroup.body.code, 'SUBJECT_ALREADY_IN_SCHEDULE');
  const industrial = await offer(3, [[3, 7, 9]], { planCode: '015' });
  const mixed = await api.post(`/schedules/${schedule}/groups`, { groupId: industrial.groupId });
  assert.equal(mixed.status, 201);
  assert.deepEqual(mixed.body.entries.map((e) => e.subject.internalCode), [first.code, industrial.code]);
});

test('R020: los bloques manuales se crean y se mueven; los grupos solo cambian de color', async () => {
  const { api } = await student();
  const schedule = await newSchedule(api);
  const group = await offer(3, [[1, 7, 9]]);
  await api.post(`/schedules/${schedule}/groups`, { groupId: group.groupId });
  const created = await api.post(`/schedules/${schedule}/blocks`, { label: 'Trabajo', day: 2, startHour: 14, endHour: 18 });
  assert.equal(created.status, 201);
  const [block] = created.body.blocks;
  assert.deepEqual({ ...block, id: 0 }, { id: 0, label: 'Trabajo', day: 2, startHour: 14, endHour: 18, color: '#9E9E9E' });
  const moved = await api.patch(`/schedules/${schedule}/blocks/${block.id}`, { day: 4, startHour: 8, endHour: 10 });
  assert.equal(moved.status, 200);
  assert.deepEqual(moved.body.blocks.map(({ id, day, startHour, endHour }) => ({ id, day, startHour, endHour })),
    [{ id: block.id, day: 4, startHour: 8, endHour: 10 }]);
  const onGroup = await api.patch(`/schedules/${schedule}/blocks/${block.id}`, { day: 1, startHour: 8, endHour: 9 });
  assert.equal(onGroup.status, 409);
  assert.equal(onGroup.body.code, 'SCHEDULE_CONFLICT');
  const overlappingBlock = await api.post(`/schedules/${schedule}/blocks`, { label: 'Gym', day: 4, startHour: 9, endHour: 11 });
  assert.equal(overlappingBlock.body.code, 'SCHEDULE_CONFLICT');
  assert.equal((await api.post(`/schedules/${schedule}/blocks`, { label: 'x', day: 4, startHour: 11, endHour: 11 })).status, 400);
  assert.equal((await api.post(`/schedules/${schedule}/blocks`, { label: 'x', day: 8, startHour: 1, endHour: 2 })).status, 400);
  const moveGroup = await api.patch(`/schedules/${schedule}/groups/${group.groupId}`, { color: '#112233', day: 3 });
  assert.equal(moveGroup.status, 400, 'un grupo no acepta día ni horas');
  const removed = await api.del(`/schedules/${schedule}/blocks/${block.id}`);
  assert.deepEqual(removed.body.blocks, []);
  assert.equal((await api.del(`/schedules/${schedule}/blocks/${block.id}`)).status, 404);
});

test('R021: colores por asignatura y por bloque', async () => {
  const { api } = await student();
  const schedule = await newSchedule(api);
  const group = await offer(3, [[5, 7, 9]]);
  const added = await api.post(`/schedules/${schedule}/groups`, { groupId: group.groupId, color: '#AA00FF' });
  assert.equal(added.body.entries[0].color, '#AA00FF');
  const recolored = await api.patch(`/schedules/${schedule}/groups/${group.groupId}`, { color: '#1E88E5' });
  assert.equal(recolored.body.entries[0].color, '#1E88E5');
  assert.equal((await api.patch(`/schedules/${schedule}/groups/${group.groupId}`, { color: 'blue' })).status, 400);
  const block = await api.post(`/schedules/${schedule}/blocks`, { label: 'Almuerzo', day: 5, startHour: 12, endHour: 13, color: '#00C853' });
  assert.equal(block.body.blocks[0].color, '#00C853');
  const removed = await api.del(`/schedules/${schedule}/groups/${group.groupId}`);
  assert.deepEqual(removed.body.entries, []);
});

test('R022: el histórico se lista por semestre y es de solo lectura', async () => {
  const { id, api } = await student();
  const current = await newSchedule(api, 'Actual');
  const [{ id: pastId }] = await sql.query(`INSERT INTO schedules (user_id, semester_id, name)
    SELECT $1, id, 'Semestre pasado' FROM semesters WHERE code = '2026-3' RETURNING id`, [id]);
  const list = await api.get('/schedules');
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.map((s) => [s.id, s.semester.code, s.readOnly]),
    [[current, '2027-1', false], [Number(pastId), '2026-3', true]]);
  const past = await api.get(`/schedules/${pastId}`);
  assert.equal(past.body.readOnly, true);
  const pastGroup = await offer(3, [[1, 7, 9]], { semester: '2026-3' });
  for (const response of [
    await api.patch(`/schedules/${pastId}`, { notes: 'x' }),
    await api.post(`/schedules/${pastId}/groups`, { groupId: pastGroup.groupId }),
    await api.post(`/schedules/${pastId}/blocks`, { label: 'x', day: 1, startHour: 7, endHour: 8 }),
    await api.del(`/schedules/${pastId}`),
  ]) {
    assert.equal(response.status, 409);
    assert.equal(response.body.code, 'SEMESTER_CLOSED');
  }
  const wrongSemester = await api.post(`/schedules/${current}/groups`, { groupId: pastGroup.groupId });
  assert.equal(wrongSemester.status, 409);
  assert.equal(wrongSemester.body.code, 'GROUP_NOT_IN_SEMESTER');
});

test('R023: cada estudiante solo alcanza sus horarios y se eliminan con su cuenta', async () => {
  const owner = await student();
  const intruder = await student();
  const schedule = await newSchedule(owner.api);
  await owner.api.post(`/schedules/${schedule}/blocks`, { label: 'x', day: 1, startHour: 7, endHour: 8 });
  for (const response of [
    await intruder.api.get(`/schedules/${schedule}`),
    await intruder.api.patch(`/schedules/${schedule}`, { name: 'mío' }),
    await intruder.api.del(`/schedules/${schedule}`),
  ]) assert.equal(response.status, 404);
  assert.deepEqual((await intruder.api.get('/schedules')).body, []);
  assert.equal((await owner.api.get('/schedules/999999')).status, 404);
  await sql.query('DELETE FROM users WHERE id = $1', [owner.id]);
  const remaining = await sql.query('SELECT count(*)::int AS n FROM schedules WHERE id = $1', [schedule]);
  assert.equal(remaining[0].n, 0);
  const blocks = await sql.query('SELECT count(*)::int AS n FROM schedule_blocks WHERE schedule_id = $1', [schedule]);
  assert.equal(blocks[0].n, 0);
});

test('R024: un visitante valida sin sesión y no se guarda nada', async () => {
  const [{ n: before }] = await sql.query('SELECT count(*)::int AS n FROM schedules');
  const a = await offer(12, [[1, 7, 9]]);
  const b = await offer(12, [[1, 8, 10]]);
  const result = await anon.post('/planner/validate', { groupIds: [a.groupId, b.groupId],
    blocks: [{ label: 'Trabajo', day: 1, startHour: 9, endHour: 11 }] });
  assert.equal(result.status, 200);
  assert.equal(result.body.valid, false);
  assert.equal(result.body.totalCredits, 24);
  assert.equal(result.body.semester.code, '2027-1');
  assert.deepEqual(result.body.violations.map((v) => v.code).sort(), ['CREDIT_LIMIT_EXCEEDED', 'SCHEDULE_CONFLICT']);
  assert.equal(result.body.conflicts.length, 2);
  const ok = await anon.post('/planner/validate', { groupIds: [a.groupId] });
  assert.deepEqual([ok.body.valid, ok.body.totalCredits, ok.body.violations], [true, 12, []]);
  assert.equal((await anon.post('/planner/validate', { groupIds: [999999] })).status, 400);
  assert.equal((await anon.post('/planner/validate', { groupIds: [a.groupId, a.groupId] })).status, 400);
  assert.equal((await anon.post('/planner/validate', { groupIds: [], blocks: [{ day: 1, startHour: 9, endHour: 9 }] })).status, 400);
  const [{ n: afterCount }] = await sql.query('SELECT count(*)::int AS n FROM schedules');
  assert.equal(afterCount, before);
});

test('R025: no se bloquea por prerrequisitos', async () => {
  const { api } = await student();
  const schedule = await newSchedule(api);
  const [advanced] = await sql.query(`SELECT g.id FROM course_groups g JOIN subjects s ON s.id = g.subject_id
    JOIN semesters se ON se.id = g.semester_id WHERE s.internal_code = '1051' AND se.active ORDER BY g.id LIMIT 1`);
  const response = await api.post(`/schedules/${schedule}/groups`, { groupId: Number(advanced.id) });
  assert.equal(response.status, 201, 'Ingeniería de Software se agrega sin asignaturas aprobadas');
});
