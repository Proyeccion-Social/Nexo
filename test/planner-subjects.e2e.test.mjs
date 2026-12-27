// Materias sin grupo, duplicar, reemplazar un horario completo, créditos y reportes (R170 a R173, y el servidor de R038).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createTestDatabase, insertStudent } from './support/database.mjs';
import { startApp, tokenFor } from './support/app.mjs';

let ctx;
let sql;
let anon;
let n = 0;

/** Materia con un grupo por cada lista de sesiones [día, inicio, fin]. */
async function subject(groups, { credits = 3, semester = '2027-1', project = 'G' } = {}) {
  const code = `S${String(++n).padStart(3, '0')}`;
  const [{ id }] = await sql.query('INSERT INTO subjects (internal_code, name, credits) VALUES ($1, $2, $3) RETURNING id', [code, `Materia ${code}`, credits]);
  const ids = [];
  for (const [index, sessions] of groups.entries()) {
    const [group] = await sql.query(`INSERT INTO course_groups (semester_id, subject_id, code)
      SELECT id, $2, $3 FROM semesters WHERE code = $1 RETURNING id`, [semester, id, `${project}-${index + 1}`]);
    for (const [day, start, end] of sessions) {
      await sql.query('INSERT INTO course_sessions (group_id, day, start_hour, end_hour) VALUES ($1, $2, $3, $4)', [group.id, day, start, end]);
    }
    ids.push(Number(group.id));
  }
  return { id: Number(id), name: `Materia ${code}`, groups: ids };
}

async function student() {
  const id = await insertStudent(sql);
  return { id, api: ctx.client(await tokenFor(id)) };
}

/** Horario vacío, o con cada materia en su primer grupo. */
async function schedule(api, subjects = [], name = 'Plan A') {
  const { body: { id } } = await api.post('/schedules', { name, notes: 'Mis notas' });
  for (const { groups } of subjects) assert.equal((await api.post(`/schedules/${id}/groups`, { groupId: groups[0] })).status, 201);
  return id;
}

/** Horario guardado en un semestre anterior, con una materia con grupo y otra sin él. */
async function pastSchedule(userId) {
  const [first, second] = [await subject([[[1, 7, 9]]], { semester: '2026-3' }), await subject([[[2, 7, 9]]], { semester: '2026-3' })];
  const [{ id }] = await sql.query(`INSERT INTO schedules (user_id, semester_id, name)
    SELECT $1, id, 'Anterior' FROM semesters WHERE code = '2026-3' RETURNING id`, [userId]);
  await sql.query(`INSERT INTO schedule_groups (schedule_id, subject_id, group_id, position) VALUES ($1, $2, $3, 1), ($1, $4, NULL, 2)`,
    [id, first.id, first.groups[0], second.id]);
  return { id: Number(id), first, second };
}

const stored = async () => JSON.stringify([await sql.query('SELECT * FROM schedules ORDER BY id'),
  await sql.query('SELECT * FROM schedule_groups ORDER BY schedule_id, subject_id'), await sql.query('SELECT * FROM schedule_blocks ORDER BY id')]);

/** Comprueba el rechazo, y que no haya cambiado nada en la base. */
async function rejected(action, status, code) {
  const before = await stored();
  const response = await action();
  assert.equal(response.status, status, JSON.stringify(response.body));
  assert.equal(response.body.code, code);
  assert.equal(await stored(), before, 'la base queda igual');
  return response.body;
}

const ids = (list) => list.map(({ subject: { id } }) => id);
/** Lo que se envía para dejar un horario como está en `view`. */
const contents = ({ version, entries, ungrouped, blocks }) => ({ version, blocks,
  subjects: [...entries, ...ungrouped].sort((a, b) => a.position - b.position)
    .map(({ subject: { id }, groupId = null, color }) => ({ subjectId: id, groupId, color })) });

before(async () => {
  const database = await createTestDatabase();
  sql = database.executor;
  ctx = await startApp(sql);
  ctx.db = database.db;
  anon = ctx.client();
});

after(async () => { await ctx?.app.close(); await ctx?.db.close(); });

test('R170: agregar una materia sin grupo no cambia los créditos', async () => {
  const { api } = await student();
  const [math, physics] = [await subject([[[1, 7, 9]]]), await subject([[[2, 7, 9]]], { credits: 4 })];
  const id = await schedule(api, [math]);
  const added = await api.post(`/schedules/${id}/subjects`, { subjectId: physics.id, color: '#ABCDEF' });
  assert.equal(added.status, 201, JSON.stringify(added.body));
  const [waiting] = added.body.ungrouped;
  assert.deepEqual([waiting.subject.name, waiting.subject.credits, waiting.color], [physics.name, 4, '#ABCDEF']);
  assert.deepEqual(ids(added.body.entries), [math.id]);
  assert.equal(added.body.totalCredits, 3);
  assert.deepEqual(added.body.credits, { status: 'NORMAL', ungroupedSubjects: 1, ungroupedCredits: 4 });
  assert.deepEqual((await api.get(`/schedules/${id}`)).body, added.body);
  const [summary] = (await api.get('/schedules')).body;
  assert.deepEqual([summary.totalCredits, summary.groupCount], [3, 1]);
});

test('R170: elegirle grupo, sacarla del calendario, cambiar su color y quitarla', async () => {
  const { api } = await student();
  const [math, physics, art] = [await subject([[[1, 7, 9]]]), await subject([[[2, 7, 9]], [[1, 8, 10]], [[4, 15, 17]]]), await subject([[[3, 7, 9]]])];
  const id = await schedule(api, [math]);
  await api.post(`/schedules/${id}/subjects`, { subjectId: physics.id, color: '#ABCDEF' });
  await api.post(`/schedules/${id}/groups`, { groupId: art.groups[0] });
  await api.post(`/schedules/${id}/blocks`, { label: 'Trabajo', day: 4, startHour: 14, endHour: 18 });
  const path = `/schedules/${id}/subjects/${physics.id}`;
  await rejected(() => api.put(`${path}/group`, { groupId: physics.groups[1] }), 409, 'SCHEDULE_CONFLICT');
  await rejected(() => api.put(`${path}/group`, { groupId: physics.groups[2] }), 409, 'SCHEDULE_CONFLICT');
  assert.deepEqual((await api.get(`${path}/groups`)).body.map(({ status, blockedBy, conflicts }) => [status, blockedBy, conflicts.length]),
    [['AVAILABLE', null, 0], ['BLOCKED', 'SCHEDULE_CONFLICT', 1], ['BLOCKED', 'SCHEDULE_CONFLICT', 1]]);

  const chosen = await api.put(`${path}/group`, { groupId: physics.groups[0] });
  assert.equal(chosen.status, 200, JSON.stringify(chosen.body));
  assert.deepEqual(ids(chosen.body.entries), [math.id, physics.id, art.id], 'conserva su puesto');
  assert.equal(chosen.body.entries[1].color, '#ABCDEF');
  assert.deepEqual([chosen.body.totalCredits, chosen.body.ungrouped], [9, []]);

  const released = await api.del(`${path}/group`);
  assert.equal(released.status, 200);
  assert.deepEqual([ids(released.body.entries), ids(released.body.ungrouped), released.body.totalCredits], [[math.id, art.id], [physics.id], 6]);
  assert.deepEqual([released.body.ungrouped[0].color, released.body.ungrouped[0].position], ['#ABCDEF', chosen.body.entries[1].position]);
  assert.equal((await api.patch(path, { color: '#000000' })).body.ungrouped[0].color, '#000000');
  assert.equal((await api.patch(path, { color: 'negro' })).status, 400);
  assert.equal((await api.patch(`/schedules/${id}/subjects/${math.id}`, { color: '#112233' })).body.entries[0].color, '#112233');
  assert.deepEqual((await api.del(path)).body.ungrouped, []);
  assert.deepEqual(ids((await api.del(`/schedules/${id}/subjects/${math.id}`)).body.entries), [art.id]);
  for (const action of [() => api.del(path), () => api.del(`${path}/group`), () => api.patch(path, { color: '#000000' })]) await rejected(action, 404);
});

test('R170: con 21 créditos se agrega sin grupo, y elegirlo se rechaza', async () => {
  const { api } = await student();
  const id = await schedule(api, [await subject([[[1, 7, 9]]], { credits: 21 })]);
  const extra = await subject([[[2, 7, 9]]]);
  const added = await api.post(`/schedules/${id}/subjects`, { subjectId: extra.id });
  assert.deepEqual([added.status, added.body.totalCredits, added.body.credits.status], [201, 21, 'FULL']);
  await rejected(() => api.put(`/schedules/${id}/subjects/${extra.id}/group`, { groupId: extra.groups[0] }), 409, 'CREDIT_LIMIT_EXCEEDED');
});

test('R170: materia repetida, sin oferta, horario ajeno, semestre anterior y sin sesión', async () => {
  const owner = await student();
  const intruder = await student();
  const [math, physics] = [await subject([[[1, 7, 9]]]), await subject([[[2, 7, 9]]])];
  const id = await schedule(owner.api, [math]);
  const add = (api, subjectId, target = id) => () => api.post(`/schedules/${target}/subjects`, { subjectId });
  await owner.api.post(`/schedules/${id}/subjects`, { subjectId: physics.id });
  await rejected(add(owner.api, math.id), 409, 'SUBJECT_ALREADY_IN_SCHEDULE');
  await rejected(add(owner.api, physics.id), 409, 'SUBJECT_ALREADY_IN_SCHEDULE');
  await rejected(() => owner.api.post(`/schedules/${id}/groups`, { groupId: physics.groups[0] }), 409, 'SUBJECT_ALREADY_IN_SCHEDULE');
  await rejected(add(owner.api, 999999), 404);
  const old = await subject([[[3, 7, 9]]], { semester: '2026-3' });
  await rejected(add(owner.api, old.id), 404);
  for (const body of [{}, { subjectId: 0 }, { subjectId: math.id, color: 'x' }, { subjectId: math.id, groupId: 1 }]) {
    await rejected(() => owner.api.post(`/schedules/${id}/subjects`, body), 400);
  }
  const free = await subject([[[5, 7, 9]]]);
  await rejected(add(intruder.api, free.id), 404);
  await rejected(add(anon, free.id), 401);
  for (const action of [(api) => api.patch(`/schedules/${id}/subjects/${physics.id}`, { color: '#000000' }), (api) => api.del(`/schedules/${id}/subjects/${physics.id}`),
    (api) => api.del(`/schedules/${id}/subjects/${math.id}/group`)]) {
    await rejected(() => action(intruder.api), 404);
    await rejected(() => action(anon), 401);
  }

  const past = await pastSchedule(owner.id);
  assert.deepEqual(ids((await owner.api.get(`/schedules/${past.id}`)).body.ungrouped), [past.second.id], 'se puede ver');
  const waiting = `/schedules/${past.id}/subjects/${past.second.id}`;
  for (const action of [add(owner.api, free.id, past.id), () => owner.api.patch(waiting, { color: '#000000' }), () => owner.api.del(waiting),
    () => owner.api.put(`${waiting}/group`, { groupId: past.second.groups[0] }), () => owner.api.del(`/schedules/${past.id}/subjects/${past.first.id}/group`)]) {
    await rejected(action, 409, 'SEMESTER_CLOSED');
  }
});

test('R170: un horario admite 30 materias', async () => {
  const { api } = await student();
  const id = await schedule(api);
  const [{ id: semester }] = await sql.query('SELECT id FROM semesters WHERE active');
  const rows = await sql.query(`INSERT INTO subjects (internal_code, name, credits) SELECT 'L' || i, 'Límite ' || i, 1 FROM generate_series(1, 31) AS i RETURNING id`);
  await sql.query(`INSERT INTO course_groups (semester_id, subject_id, code) SELECT $1, id, 'G-1' FROM subjects WHERE internal_code LIKE 'L%'
    AND name LIKE 'Límite%'`, [semester]);
  const subjects = rows.map((row) => Number(row.id));
  for (const subjectId of subjects.slice(0, 30)) assert.equal((await api.post(`/schedules/${id}/subjects`, { subjectId })).status, 201);
  await rejected(() => api.post(`/schedules/${id}/subjects`, { subjectId: subjects[30] }), 409, 'SUBJECT_LIMIT_REACHED');
});

test('R170: al eliminar la cuenta no queda ninguna de sus materias', async () => {
  const { id: userId, api } = await student();
  const id = await schedule(api, [await subject([[[1, 7, 9]]])]);
  await api.post(`/schedules/${id}/subjects`, { subjectId: (await subject([[[2, 7, 9]]])).id });
  await sql.query('DELETE FROM users WHERE id = $1', [userId]);
  assert.deepEqual(await sql.query('SELECT * FROM schedule_groups WHERE schedule_id = $1', [id]), []);
});

test('R170 y R172: la validación sin sesión acepta materias sin grupo y da el mismo estado que un horario guardado', async () => {
  const { api } = await student();
  const [math, physics] = [await subject([[[1, 7, 9]]], { credits: 18 }), await subject([[[1, 8, 10]], [[2, 7, 9]]])];
  const id = await schedule(api, [math]);
  const saved = (await api.post(`/schedules/${id}/subjects`, { subjectId: physics.id })).body;
  const guest = { groupIds: math.groups, subjectIds: [physics.id] };
  const checked = await anon.post('/planner/validate', guest);
  assert.equal(checked.status, 200);
  assert.deepEqual([checked.body.valid, checked.body.totalCredits, checked.body.credits], [true, 18, saved.credits]);
  assert.deepEqual(saved.credits, { status: 'NEAR', ungroupedSubjects: 1, ungroupedCredits: 3 });
  const options = await anon.post('/planner/options', { ...guest, subjectId: physics.id });
  assert.deepEqual(options.body, (await api.get(`/schedules/${id}/subjects/${physics.id}/groups`)).body);
  const repeated = await anon.post('/planner/validate', { groupIds: math.groups, subjectIds: [math.id] });
  assert.deepEqual(repeated.body.violations.map(({ code }) => code), ['SUBJECT_ALREADY_IN_SCHEDULE']);
  const old = await subject([[[3, 7, 9]]], { semester: '2026-3' });
  for (const subjectIds of [[999999], [old.id], [physics.id, physics.id], ['x'], Array.from({ length: 31 }, (_, i) => i + 1)]) {
    assert.equal((await anon.post('/planner/validate', { groupIds: [], subjectIds })).status, 400, JSON.stringify(subjectIds));
  }
});

test('R172: cada total da su estado, y un horario excedido se puede seguir usando y reducir', async () => {
  const { api } = await student();
  const statuses = [];
  for (const credits of [17, 18, 20, 21, 23]) {
    const heavy = await subject([[[1, 7, 9]]], { credits: 1 });
    const id = await schedule(api, [heavy]);
    await sql.query('UPDATE subjects SET credits = $2 WHERE id = $1', [heavy.id, credits]);
    statuses.push((await api.get(`/schedules/${id}`)).body.credits.status);
    await api.del(`/schedules/${id}`);
  }
  assert.deepEqual(statuses, ['NORMAL', 'NEAR', 'NEAR', 'FULL', 'EXCEEDED']);

  // Los créditos se registran después de armarlo, y queda en 26.
  const [math, physics, extra] = [await subject([[[1, 7, 9]], [[5, 7, 9]]]), await subject([[[2, 7, 9]]]), await subject([[[3, 7, 9]]])];
  const id = await schedule(api, [math, physics]);
  await sql.query('UPDATE subjects SET credits = CASE id WHEN $1 THEN 23 ELSE 3 END WHERE id IN ($1, $2)', [math.id, physics.id]);
  const block = await api.post(`/schedules/${id}/blocks`, { label: 'Trabajo', day: 4, startHour: 14, endHour: 18 });
  assert.deepEqual([block.status, block.body.totalCredits], [201, 26]);
  assert.equal((await api.patch(`/schedules/${id}/blocks/${block.body.blocks[0].id}`, { day: 6 })).status, 200);
  assert.equal((await api.put(`/schedules/${id}/subjects/${math.id}/group`, { groupId: math.groups[1] })).status, 200);
  await rejected(() => api.post(`/schedules/${id}/groups`, { groupId: extra.groups[0] }), 409, 'CREDIT_LIMIT_EXCEEDED');
  const reduced = await api.del(`/schedules/${id}/subjects/${physics.id}`);
  assert.deepEqual([reduced.status, reduced.body.totalCredits, reduced.body.credits.status], [200, 23, 'EXCEEDED']);
});

test('R038: reemplazar devuelve el horario exacto, con puestos, colores e ids de los bloques que siguen', async () => {
  const { api } = await student();
  const [math, physics, art, music] = [await subject([[[1, 7, 9]]]), await subject([[[2, 7, 9]], [[2, 9, 11]]]), await subject([[[3, 7, 9]]]), await subject([[[5, 7, 9]]])];
  const id = await schedule(api, [math, physics, art]);
  await api.post(`/schedules/${id}/subjects`, { subjectId: music.id, color: '#ABCDEF' });
  await api.post(`/schedules/${id}/blocks`, { label: 'Trabajo', day: 4, startHour: 14, endHour: 18, color: '#00C853' });
  const before = (await api.post(`/schedules/${id}/blocks`, { label: 'Gym', day: 6, startHour: 7, endHour: 8 })).body;
  const [work, gym] = before.blocks;

  await api.del(`/schedules/${id}/subjects/${math.id}`);
  await api.put(`/schedules/${id}/subjects/${physics.id}/group`, { groupId: physics.groups[1] });
  await api.del(`/schedules/${id}/subjects/${art.id}/group`);
  await api.patch(`/schedules/${id}/blocks/${work.id}`, { day: 5 });
  const changed = (await api.del(`/schedules/${id}/blocks/${gym.id}`)).body;
  assert.equal(changed.version, before.version + 5, 'cada cambio de contenido sube la versión');

  const undone = await api.put(`/schedules/${id}/contents`, { ...contents(before), version: changed.version });
  assert.equal(undone.status, 200, JSON.stringify(undone.body));
  const { updatedAt, version, blocks, ...rest } = undone.body;
  const { updatedAt: _, version: __, blocks: old, ...expected } = before;
  assert.deepEqual(rest, expected);
  assert.equal(version, changed.version + 1);
  assert.deepEqual(blocks[0], work);
  assert.deepEqual({ ...blocks[1], id: gym.id }, old[1]);
  assert.notEqual(blocks[1].id, gym.id, 'el que se había borrado vuelve con otro id');

  const redone = await api.put(`/schedules/${id}/contents`, { ...contents(changed), version });
  assert.deepEqual([ids(redone.body.entries), ids(redone.body.ungrouped), redone.body.blocks.length], [ids(changed.entries), ids(changed.ungrouped), 1]);
  assert.deepEqual((await api.get(`/schedules/${id}`)).body, redone.body);
});

test('R038: el nombre y las notas no suben la versión, y un contenido vacío se acepta', async () => {
  const { api } = await student();
  const id = await schedule(api, [await subject([[[1, 7, 9]]])]);
  const { version } = (await api.patch(`/schedules/${id}`, { name: 'Otro', notes: 'Otras' })).body;
  assert.equal(version, 1);
  const empty = await api.put(`/schedules/${id}/contents`, { version, subjects: [], blocks: [] });
  assert.deepEqual([empty.status, empty.body.entries, empty.body.notes], [200, [], 'Otras']);
});

test('R038: reemplazar guarda todo o nada', async () => {
  const owner = await student();
  const intruder = await student();
  const [math, physics, heavy] = [await subject([[[1, 7, 9]]]), await subject([[[1, 8, 10]], [[2, 7, 9]]]), await subject([[[3, 7, 9]]], { credits: 20 })];
  const id = await schedule(owner.api, [math]);
  const { version } = (await owner.api.get(`/schedules/${id}`)).body;
  const item = ({ id: subjectId, groups }, index = 0) => ({ subjectId, groupId: index === null ? null : groups[index], color: '#112233' });
  const block = { label: 'Trabajo', day: 4, startHour: 14, endHour: 18 };
  const put = (body, api = owner.api) => () => api.put(`/schedules/${id}/contents`, { version, subjects: [item(math)], blocks: [], ...body });

  await rejected(put({ version: version + 1 }), 409, 'SCHEDULE_CHANGED');
  await rejected(put({ version: version - 1, subjects: [{ ...item(math), groupId: 999999 }] }), 409, 'SCHEDULE_CHANGED');
  await rejected(put({ subjects: [item(physics), item(math)] }), 409, 'SCHEDULE_CONFLICT');
  await rejected(put({ blocks: [block, { ...block, startHour: 17, endHour: 19 }] }), 409, 'SCHEDULE_CONFLICT');
  await rejected(put({ subjects: [item(math), item(heavy)] }), 409, 'CREDIT_LIMIT_EXCEEDED');
  await rejected(put({ subjects: [{ ...item(math), groupId: 999999 }] }), 404);
  await rejected(put({ subjects: [{ ...item(math), subjectId: 999999, groupId: null }] }), 404);
  await rejected(put({ subjects: [{ ...item(math), groupId: physics.groups[1] }] }), 400);
  const old = await subject([[[3, 7, 9]]], { semester: '2026-3' });
  await rejected(put({ subjects: [item(old)] }), 409, 'GROUP_NOT_IN_SEMESTER');
  await rejected(put({ subjects: [item(old, null)] }), 404);
  for (const body of [{ version: 'x' }, { subjects: undefined }, { blocks: undefined }, { subjects: [item(math), item(math, null)] }, { subjects: [null] }, { blocks: [null] },
    { subjects: [{ subjectId: math.id, color: '#112233' }] }, { subjects: [{ ...item(math), color: 'x' }] }, { blocks: [{ ...block, endHour: 14 }] },
    { blocks: [{ ...block, id: 5 }, { ...block, day: 5, id: 5 }] }, { subjects: Array.from({ length: 31 }, (_, i) => ({ ...item(math), subjectId: i + 1 })) }]) {
    await rejected(put(body), 400);
  }
  await rejected(put({}, intruder.api), 404);
  await rejected(put({}, anon), 401);
  const past = await pastSchedule(owner.id);
  await rejected(() => owner.api.put(`/schedules/${past.id}/contents`, { version: 0, subjects: [], blocks: [] }), 409, 'SEMESTER_CLOSED');
});

test('R038: deshacer funciona en un horario excedido, si no suma más créditos', async () => {
  const { api } = await student();
  const [math, physics] = [await subject([[[1, 7, 9]]]), await subject([[[2, 7, 9]]])];
  const id = await schedule(api, [math, physics]);
  await sql.query('UPDATE subjects SET credits = 23 WHERE id = $1', [math.id]);
  const before = (await api.get(`/schedules/${id}`)).body;
  const recolored = (await api.patch(`/schedules/${id}/subjects/${math.id}`, { color: '#000000' })).body;
  const undone = await api.put(`/schedules/${id}/contents`, { ...contents(before), version: recolored.version });
  assert.deepEqual([undone.status, undone.body.entries[0].color], [200, before.entries[0].color]);
  const removed = (await api.del(`/schedules/${id}/subjects/${physics.id}`)).body;
  await rejected(() => api.put(`/schedules/${id}/contents`, { ...contents(before), version: removed.version }), 409, 'CREDIT_LIMIT_EXCEEDED');
});

test('R038: una materia que perdió sus grupos en la oferta sigue en el horario al deshacer', async () => {
  const { api } = await student();
  const [math, physics] = [await subject([[[1, 7, 9]]]), await subject([[[2, 7, 9]]])];
  const id = await schedule(api, [math]);
  const before = (await api.post(`/schedules/${id}/subjects`, { subjectId: physics.id })).body;
  await sql.query('DELETE FROM course_groups WHERE subject_id = $1', [physics.id]);
  const changed = (await api.del(`/schedules/${id}/subjects/${math.id}`)).body;
  const undone = await api.put(`/schedules/${id}/contents`, { ...contents(before), version: changed.version });
  assert.deepEqual([undone.status, ids(undone.body.entries), ids(undone.body.ungrouped)], [200, [math.id], [physics.id]]);
});

test('R038: un horario con más de 30 bloques se puede reemplazar', async () => {
  const { api } = await student();
  const id = await schedule(api);
  const blocks = Array.from({ length: 35 }, (_, i) => ({ label: `Actividad ${i}`, day: (i % 7) + 1, startHour: Math.floor(i / 7) * 2, endHour: Math.floor(i / 7) * 2 + 1 }));
  const saved = await api.put(`/schedules/${id}/contents`, { version: 0, subjects: [], blocks });
  assert.deepEqual([saved.status, saved.body.blocks.length], [200, 35]);
});

test('R171: la copia lleva todo y es independiente', async () => {
  const { api } = await student();
  const [math, physics] = [await subject([[[1, 7, 9]]]), await subject([[[2, 7, 9]]])];
  const id = await schedule(api);
  await api.post(`/schedules/${id}/subjects`, { subjectId: physics.id, color: '#ABCDEF' });
  await api.post(`/schedules/${id}/groups`, { groupId: math.groups[0], color: '#112233' });
  const original = (await api.post(`/schedules/${id}/blocks`, { label: 'Trabajo', day: 4, startHour: 14, endHour: 18, color: '#00C853' })).body;
  const copied = await api.post(`/schedules/${id}/duplicate`);
  assert.equal(copied.status, 201, JSON.stringify(copied.body));
  const { id: copyId, name, blocks, version, createdAt, updatedAt, ...rest } = copied.body;
  const { id: _, name: __, blocks: originalBlocks, version: ___, createdAt: ____, updatedAt: _____, ...expected } = original;
  assert.deepEqual(rest, expected);
  assert.equal(name, 'Copia de Plan A');
  assert.deepEqual(blocks.map((block) => ({ ...block, id: 0 })), originalBlocks.map((block) => ({ ...block, id: 0 })));
  assert.deepEqual((await api.get(`/schedules/${id}`)).body, original, 'el original no cambia');
  await api.del(`/schedules/${copyId}/subjects/${math.id}`);
  assert.deepEqual((await api.get(`/schedules/${id}`)).body, original);
});

test('R171: nombre largo, horario excedido, máximo de cinco, semestre anterior y horario ajeno', async () => {
  const owner = await student();
  const intruder = await student();
  const long = `${'x'.repeat(49)}😀 fin`;
  const math = await subject([[[1, 7, 9]]]);
  const id = await schedule(owner.api, [math], long);
  await sql.query('UPDATE subjects SET credits = 23 WHERE id = $1', [math.id]);
  const copied = await owner.api.post(`/schedules/${id}/duplicate`);
  assert.deepEqual([copied.status, copied.body.name, copied.body.credits.status], [201, `Copia de ${'x'.repeat(49)}😀`, 'EXCEEDED']);
  await rejected(() => intruder.api.post(`/schedules/${id}/duplicate`), 404);
  await rejected(() => owner.api.post('/schedules/999999/duplicate'), 404);
  await rejected(() => anon.post(`/schedules/${id}/duplicate`), 401);
  const past = await pastSchedule(owner.id);
  await rejected(() => owner.api.post(`/schedules/${past.id}/duplicate`), 409, 'SEMESTER_CLOSED');
  for (let i = 0; i < 3; i++) assert.equal((await owner.api.post(`/schedules/${id}/duplicate`)).status, 201);
  await rejected(() => owner.api.post(`/schedules/${id}/duplicate`), 409, 'SCHEDULE_LIMIT_REACHED');
});

test('R173: un grupo con un reporte de horario abierto sale marcado en el horario y en las opciones, sin más datos', async () => {
  const { id: userId, api } = await student();
  const math = await subject([[[1, 7, 9]], [[2, 7, 9]]], { project: '020' });
  const id = await schedule(api, [math]);
  const [group] = math.groups;
  const report = (type, status = 'PENDIENTE') => sql.query(`INSERT INTO reports (user_id, type, description, context, subject_id, group_id, status)
    VALUES ($1, $2, 'Texto privado del reporte', '{}', $3, $4, $5)`, [userId, type, math.id, group, status]);
  const marks = async () => {
    const view = (await api.get(`/schedules/${id}`)).body;
    const options = (await api.get(`/schedules/${id}/subjects/${math.id}/groups`)).body;
    const guest = (await anon.post('/planner/options', { subjectId: math.id, groupIds: [] })).body;
    assert.ok(!JSON.stringify([view, options, guest]).includes('Texto privado'));
    return [view.entries[0].group.openReport, options.map(({ openReport }) => openReport), guest.map(({ openReport }) => openReport)];
  };
  const free = [false, [false, false], [false, false]];
  assert.deepEqual(await marks(), free);
  await report('INFORMACION_INCORRECTA');
  await report('ERROR_HORARIO', 'RESUELTO');
  assert.deepEqual(await marks(), free, 'ni otro tipo ni uno cerrado');
  await report('CAMBIO_SALON', 'EN_REVISION');
  assert.deepEqual(await marks(), [true, [true, false], [true, false]]);
  const { group: chosen } = (await api.get(`/schedules/${id}`)).body.entries[0];
  assert.equal(chosen.project.code, '020');
  await sql.query("UPDATE semesters SET active = FALSE WHERE active");
  try {
    assert.equal((await api.get(`/schedules/${id}`)).body.entries[0].group.openReport, false, 'en un semestre anterior no se avisa');
  } finally {
    await sql.query("UPDATE semesters SET active = TRUE WHERE code = '2027-1'");
  }
  await sql.query("UPDATE reports SET status = 'RESUELTO' WHERE group_id = $1", [group]);
  assert.deepEqual(await marks(), free);
});

test('R170, R171 y R038: Swagger documenta las rutas nuevas con su respuesta y sus rechazos', async () => {
  const { paths } = await (await fetch(`${ctx.baseUrl}/api-json`)).json();
  for (const [path, methods] of Object.entries({ subjects: ['post'], 'subjects/{subjectId}': ['patch', 'delete'], 'subjects/{subjectId}/group': ['put', 'delete'],
    duplicate: ['post'], contents: ['put'] })) {
    for (const method of methods) {
      const { responses } = paths[`/api/v1/schedules/{id}/${path}`][method];
      const codes = Object.keys(responses);
      assert.ok(['400', '401', '404', '409'].every((code) => codes.includes(code)) && codes.some((code) => code.startsWith('2')), `${method} ${path}: ${codes}`);
    }
  }
});
