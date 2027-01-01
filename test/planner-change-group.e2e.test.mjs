import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createTestDatabase, insertStudent } from './support/database.mjs';
import { startApp, tokenFor } from './support/app.mjs';

let ctx;
let sql;
let anon;
let n = 0;

/** Asignatura con un grupo por cada lista de sesiones [día, inicio, fin]. */
async function subject(groups, { credits = 3, semester = '2027-1' } = {}) {
  const code = `C${String(++n).padStart(3, '0')}`;
  const [{ id }] = await sql.query('INSERT INTO subjects (internal_code, name, credits) VALUES ($1, $2, $3) RETURNING id',
    [code, `Cambio ${code}`, credits]);
  const ids = [];
  for (const [index, sessions] of groups.entries()) {
    const [group] = await sql.query(`INSERT INTO course_groups (semester_id, subject_id, code, teacher)
      SELECT id, $2, $3, 'Docente prueba' FROM semesters WHERE code = $1 RETURNING id`, [semester, id, `G${index + 1}`]);
    for (const [day, start, end] of sessions) {
      await sql.query(`INSERT INTO course_sessions (group_id, day, start_hour, end_hour, campus_id, room)
        VALUES ($1, $2, $3, $4, (SELECT min(id) FROM campuses), 'Salón 1')`, [group.id, day, start, end]);
    }
    ids.push(Number(group.id));
  }
  return { id: Number(id), name: `Cambio ${code}`, groups: ids };
}

async function student() {
  const id = await insertStudent(sql);
  return { id, api: ctx.client(await tokenFor(id)) };
}

/** Horario con cada asignatura en su primer grupo. */
async function scheduleWith(api, subjects) {
  const { body: { id } } = await api.post('/schedules', { name: 'Plan A' });
  for (const [index, { groups }] of subjects.entries()) {
    const added = await api.post(`/schedules/${id}/groups`, { groupId: groups[0], color: `#00000${index}` });
    assert.equal(added.status, 201, JSON.stringify(added.body));
  }
  return id;
}

const stored = async () => JSON.stringify([
  await sql.query('SELECT * FROM schedules ORDER BY id'),
  await sql.query('SELECT * FROM schedule_groups ORDER BY schedule_id, group_id'),
  await sql.query('SELECT * FROM schedule_blocks ORDER BY id'),
]);

async function unchanged(action, status) {
  const before = await stored();
  const response = await action();
  assert.equal(response.status, status, JSON.stringify(response.body));
  assert.equal(await stored(), before, 'la base queda igual');
  return response.body;
}

before(async () => {
  const database = await createTestDatabase();
  sql = database.executor;
  ctx = await startApp(sql);
  ctx.db = database.db;
  anon = ctx.client();
});

after(async () => { await ctx?.app.close(); await ctx?.db.close(); });

test('R035: cambia el grupo y conserva el color, el orden y los créditos', async () => {
  const { api } = await student();
  const first = await subject([[[1, 7, 9]]]);
  const second = await subject([[[2, 7, 9]], [[2, 8, 10]]]);
  const third = await subject([[[3, 7, 9]]]);
  const id = await scheduleWith(api, [first, second, third]);
  const changed = await api.put(`/schedules/${id}/subjects/${second.id}/group`, { groupId: second.groups[1] });
  assert.equal(changed.status, 200, JSON.stringify(changed.body));
  assert.deepEqual(changed.body.entries.map((e) => [e.groupId, e.color]),
    [[first.groups[0], '#000000'], [second.groups[1], '#000001'], [third.groups[0], '#000002']]);
  assert.equal(changed.body.totalCredits, 9);
  assert.deepEqual((await api.get(`/schedules/${id}`)).body, changed.body);
});

test('R035: un cambio que se cruza con una clase o con un bloque da 409 y no toca nada', async () => {
  const { api } = await student();
  const math = await subject([[[1, 7, 9]]]);
  const physics = await subject([[[2, 7, 9]], [[1, 8, 10]], [[4, 15, 17]]]);
  const id = await scheduleWith(api, [math, physics]);
  await api.post(`/schedules/${id}/blocks`, { label: 'Trabajo', day: 4, startHour: 14, endHour: 18 });
  const path = `/schedules/${id}/subjects/${physics.id}/group`;
  const onClass = await unchanged(() => api.put(path, { groupId: physics.groups[1] }), 409);
  assert.equal(onClass.code, 'SCHEDULE_CONFLICT');
  assert.equal(onClass.message, `${math.name} (G1) (7:00 a 9:00) se cruza con ${physics.name} (G2) (8:00 a 10:00) el lunes`);
  assert.equal(onClass.conflicts.length, 1);
  const onBlock = await unchanged(() => api.put(path, { groupId: physics.groups[2] }), 409);
  assert.match(onBlock.message, /se cruza con Trabajo \(14:00 a 18:00\) el jueves/);
});

test('R035: asignatura ausente, grupo de otra asignatura, grupo inexistente y datos inválidos', async () => {
  const { api } = await student();
  const inside = await subject([[[1, 7, 9]]]);
  const outside = await subject([[[2, 7, 9]]]);
  const id = await scheduleWith(api, [inside]);
  await unchanged(() => api.put(`/schedules/${id}/subjects/${outside.id}/group`, { groupId: outside.groups[0] }), 404);
  await unchanged(() => api.put(`/schedules/${id}/subjects/${inside.id}/group`, { groupId: outside.groups[0] }), 400);
  await unchanged(() => api.put(`/schedules/${id}/subjects/${inside.id}/group`, { groupId: 999999 }), 404);
  for (const body of [{}, { groupId: 'x' }, { groupId: inside.groups[0], color: '#000000' }]) {
    await unchanged(() => api.put(`/schedules/${id}/subjects/${inside.id}/group`, body), 400);
  }
});

test('R035: semestre cerrado, horario ajeno y sin sesión', async () => {
  const owner = await student();
  const intruder = await student();
  const current = await subject([[[1, 7, 9]], [[2, 7, 9]]]);
  const id = await scheduleWith(owner.api, [current]);
  const path = `/schedules/${id}/subjects/${current.id}`;
  await unchanged(() => intruder.api.put(`${path}/group`, { groupId: current.groups[1] }), 404);
  await unchanged(() => intruder.api.get(`${path}/groups`), 404);
  await unchanged(() => anon.put(`${path}/group`, { groupId: current.groups[1] }), 401);
  await unchanged(() => anon.get(`${path}/groups`), 401);

  const old = await subject([[[1, 7, 9]], [[2, 7, 9]]], { semester: '2026-3' });
  const [{ id: pastId }] = await sql.query(`INSERT INTO schedules (user_id, semester_id, name)
    SELECT $1, id, 'Anterior' FROM semesters WHERE code = '2026-3' RETURNING id`, [owner.id]);
  await sql.query('INSERT INTO schedule_groups (schedule_id, group_id, subject_id) VALUES ($1, $2, $3)',
    [pastId, old.groups[0], old.id]);
  const closed = await unchanged(() => owner.api.put(`/schedules/${pastId}/subjects/${old.id}/group`, { groupId: old.groups[1] }), 409);
  assert.equal(closed.code, 'SEMESTER_CLOSED');
  const options = await unchanged(() => owner.api.get(`/schedules/${pastId}/subjects/${old.id}/groups`), 200);
  assert.deepEqual(options.map(({ status, reason }) => [status, reason]), [['CHOSEN', null], ['BLOCKED', closed.message]]);
});

test('R035 y R036: el estado de cada grupo es el mismo con y sin sesión, y no se guarda nada', async () => {
  const { api } = await student();
  const math = await subject([[[1, 7, 9]]]);
  const physics = await subject([[[2, 7, 9]], [[2, 8, 10]], [[1, 8, 10]], [[4, 15, 17]]]);
  const absent = await subject([[[5, 7, 9]], [[2, 8, 9]]]);
  const id = await scheduleWith(api, [math, physics]);
  const work = { label: 'Trabajo', day: 4, startHour: 14, endHour: 18 };
  await api.post(`/schedules/${id}/blocks`, work);
  const guest = { groupIds: [math.groups[0], physics.groups[0]], blocks: [work] };

  const own = await unchanged(() => api.get(`/schedules/${id}/subjects/${physics.id}/groups`), 200);
  assert.deepEqual(own.map(({ code, status }) => [code, status]),
    [['G1', 'CHOSEN'], ['G2', 'AVAILABLE'], ['G3', 'BLOCKED'], ['G4', 'BLOCKED']]);
  assert.deepEqual(own.slice(0, 2).map(({ reason }) => reason), [null, null]);
  assert.match(own[2].reason, new RegExp(`${math.name} .* se cruza con .* el lunes`));
  assert.match(own[3].reason, /Trabajo \(14:00 a 18:00\) el jueves/);
  assert.deepEqual(Object.keys(own[0]).sort(), ['blockedBy', 'code', 'conflicts', 'id', 'openReport', 'project', 'reason', 'semesterId', 'sessions', 'status', 'teacher']);
  assert.equal(own[0].sessions[0].room, 'Salón 1');
  const rejected = await api.put(`/schedules/${id}/subjects/${physics.id}/group`, { groupId: physics.groups[2] });
  assert.equal(rejected.body.message, own[2].reason, 'el motivo es el mismo que daría el cambio');
  // La única diferencia: el bloque de un visitante no está guardado, así que no tiene id.
  assert.equal(own[3].conflicts[0].second.kind === 'block' ? own[3].conflicts[0].second.label : own[3].conflicts[0].first.label, 'Trabajo');
  const unsaved = (side) => side.kind === 'block' ? { ...side, id: null } : side;
  const expected = own.map((option) => ({ ...option,
    conflicts: option.conflicts.map(({ day, first, second }) => ({ day, first: unsaved(first), second: unsaved(second) })) }));
  assert.deepEqual(await unchanged(() => anon.post('/planner/options', { subjectId: physics.id, ...guest }), 200), expected);

  const other = await unchanged(() => api.get(`/schedules/${id}/subjects/${absent.id}/groups`), 200);
  assert.deepEqual(other.map(({ status }) => status), ['AVAILABLE', 'BLOCKED']);
  assert.deepEqual(await unchanged(() => anon.post('/planner/options', { subjectId: absent.id, ...guest }), 200), other);
});

test('R035: planner/options tiene los mismos límites que validate', async () => {
  const math = await subject([[[1, 7, 9]]]);
  for (const body of [
    { groupIds: [] }, { subjectId: 0, groupIds: [] }, { subjectId: math.id }, { subjectId: math.id, groupIds: [999999] },
    { subjectId: math.id, groupIds: Array.from({ length: 31 }, (_, i) => i + 1) },
    { subjectId: math.id, groupIds: [], blocks: [{ day: 1, startHour: 9, endHour: 9 }] },
    { subjectId: math.id, groupIds: [], otro: 1 },
  ]) await unchanged(() => anon.post('/planner/options', body), 400);
  assert.deepEqual((await anon.post('/planner/options', { subjectId: 999999, groupIds: [] })).body, []);
});

test('R019: agregar una asignatura repetida sigue dando 409', async () => {
  const { api } = await student();
  const math = await subject([[[1, 7, 9]], [[2, 7, 9]]]);
  const id = await scheduleWith(api, [math]);
  const repeated = await unchanged(() => api.post(`/schedules/${id}/groups`, { groupId: math.groups[1] }), 409);
  assert.equal(repeated.code, 'SUBJECT_ALREADY_IN_SCHEDULE');
});

test('R035: Swagger documenta las tres rutas', async () => {
  const { paths } = await (await fetch(`${ctx.baseUrl}/api-json`)).json();
  assert.ok(paths['/api/v1/schedules/{id}/subjects/{subjectId}/group'].put);
  assert.ok(paths['/api/v1/schedules/{id}/subjects/{subjectId}/groups'].get);
  const options = paths['/api/v1/planner/options'].post;
  assert.equal(options.security, undefined, 'es pública');
  assert.ok(options.requestBody);
});
