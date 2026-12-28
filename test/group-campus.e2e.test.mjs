// R034 y R036: en los grupos de una materia, cada clase dice si es en una de las sedes buscadas (D238).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startApp, tokenFor } from './support/app.mjs';
import { createTestDatabase, insertStudent } from './support/database.mjs';

let ctx;
let database;
let sql;
let campuses;
let subjectId;

before(async () => {
  database = await createTestDatabase();
  sql = database.executor;
  ctx = await startApp(sql);
  campuses = (await sql.query('SELECT id FROM campuses ORDER BY id LIMIT 3')).map(({ id }) => Number(id));
  subjectId = Number((await sql.query("INSERT INTO subjects (internal_code, name, credits) VALUES ('C900', 'Dos sedes', 3) RETURNING id"))[0].id);
  // El primero va a dos sedes y tiene una clase sin sede; el segundo, solo a la primera.
  for (const [code, sessions] of [['G1', [[1, campuses[0]], [2, campuses[1]], [3, null]]], ['G2', [[4, campuses[0]]]]]) {
    const [group] = await sql.query(`INSERT INTO course_groups (semester_id, subject_id, code, teacher)
      SELECT id, $1, $2, 'Docente prueba' FROM semesters WHERE active RETURNING id`, [subjectId, code]);
    for (const [day, campus] of sessions) {
      await sql.query("INSERT INTO course_sessions (group_id, day, start_hour, end_hour, campus_id, room) VALUES ($1, $2, 8, 10, $3, 'Salón 1')", [group.id, day, campus]);
    }
  }
});
after(async () => {
  await ctx?.app.close();
  await database?.db.close();
});

const statuses = ({ body }) => body.map(({ sessions }) => sessions.map(({ campusStatus }) => campusStatus));

test('R034: cada clase dice si es en las sedes pedidas, con cuenta y sin ella, y no se pierde ningún grupo', async () => {
  const api = ctx.client(await tokenFor(await insertStudent(sql)));
  const { body: { id } } = await api.post('/schedules', { name: 'Plan A' });
  const saved = (query = '') => api.get(`/schedules/${id}/subjects/${subjectId}/groups${query}`);
  const guest = (campusIds) => ctx.client().post('/planner/options', { subjectId, groupIds: [], campusIds });
  const [first, second, third] = campuses;
  for (const [asked, expected] of [
    [[first], [['REQUESTED', 'OTHER', 'UNKNOWN'], ['REQUESTED']]],
    [[second], [['OTHER', 'REQUESTED', 'UNKNOWN'], ['OTHER']]],
    [[first, second], [['REQUESTED', 'REQUESTED', 'UNKNOWN'], ['REQUESTED']]],
    [[third], [['OTHER', 'OTHER', 'UNKNOWN'], ['OTHER']]],
  ]) {
    assert.deepEqual(statuses(await saved(`?campusId=${asked}`)), expected);
    assert.deepEqual(statuses(await guest(asked)), expected);
  }
  const none = [[null, null, null], [null]];
  assert.deepEqual(statuses(await saved()), none);
  assert.deepEqual(statuses(await guest(undefined)), none);
});

test('las sedes se revisan igual en las dos rutas', async () => {
  const api = ctx.client(await tokenFor(await insertStudent(sql)));
  const { body: { id } } = await api.post('/schedules', { name: 'Plan B' });
  for (const query of ['campusId=', 'campusId=x', 'campusId=0', 'campusId=1,1', 'campusId=1&campusId=2', `campusId=${Array.from({ length: 101 }, (_, index) => index + 1)}`]) {
    assert.equal((await api.get(`/schedules/${id}/subjects/${subjectId}/groups?${query}`)).status, 400, query);
  }
  for (const campusIds of ['1', ['1'], [0], [1, 1], Array.from({ length: 101 }, (_, index) => index + 1)]) {
    assert.equal((await ctx.client().post('/planner/options', { subjectId, groupIds: [], campusIds })).status, 400, JSON.stringify(campusIds));
  }
});

test('Swagger dice que las dos rutas aceptan sedes', async () => {
  const { paths, components } = await (await fetch(`${ctx.baseUrl}/api-json`)).json();
  const { parameters } = paths['/api/v1/schedules/{id}/subjects/{subjectId}/groups'].get;
  assert.ok(parameters.some(({ name, required }) => name === 'campusId' && !required));
  assert.ok(components.schemas.GroupOptionsDto.properties.campusIds);
});
