import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { fakeApi } from './browser-globals.mjs';
import { changeGuest, clearGuest, guestOptions, guestSchedule, hasGuestSchedule, readGuest } from '../../src/guest/guest.ts';

const semester = { id: 2, code: '2027-1', active: true };
const session = (day, startHour, endHour) => ({ day, startHour, endHour, campus: { id: 1, name: 'Sede' }, room: 'Aula 1' });
const group = (id, code, ...sessions) => ({ id, code, teacher: 'Docente', semesterId: 2, sessions });
const subject = (id, name, credits) => ({ id, internalCode: `10${id}`, sniesCode: null, name, credits, electiveType: null, level: 1 });
const calculus = subject(1, 'Cálculo', 4);
const physics = subject(2, 'Física', 3);
const g81 = group(81, '81', session(1, 7, 9));
const g82 = group(82, '82', session(2, 7, 9));
const f10 = group(10, '10', session(1, 9, 11));
const work = { label: 'Trabajo', day: 5, startHour: 14, endHour: 18, color: '#E8E8E8' };

const credits = (status) => ({ status, ungroupedSubjects: 0, ungroupedCredits: 0 });
const VALID = { body: { valid: true, violations: [], credits: credits('NORMAL') } };
const CONFLICT = { body: { valid: false, credits: credits('NORMAL'), violations: [{ code: 'SCHEDULE_CONFLICT', message: 'Cálculo se cruza con Física' }, { code: 'X', message: 'Otra' }] } };
const saved = () => JSON.parse(localStorage.getItem('nexo.guest'));
const change = (operation) => changeGuest(semester, operation);
/** Cambia una actividad personal; lo que no se diga queda igual. */
const activity = (parts) => change({ type: 'changeActivity', change: { remove: [], update: [], create: [], ...parts } });

beforeEach(() => localStorage.clear());

test('empieza vacío y no escribe nada hasta el primer cambio', () => {
  const schedule = guestSchedule(semester);
  assert.deepEqual([schedule.id, schedule.entries, schedule.blocks, schedule.totalCredits, schedule.maxCredits, schedule.readOnly], ['guest', [], [], 0, 21, false]);
  assert.equal(localStorage.getItem('nexo.guest'), null);
});

test('agregar valida el horario completo, suma créditos y lo guarda', async () => {
  const calls = fakeApi(() => VALID);
  await change({ type: 'addGroup', subject: calculus, group: g81, color: '#CFB9FF' });
  await activity({ create: [work] });
  const schedule = await change({ type: 'addGroup', subject: physics, group: f10, color: '#ABEBC6' });
  assert.equal(schedule.totalCredits, 7);
  assert.equal(calls[2].url, '/api/v1/planner/validate');
  assert.deepEqual(calls[2].body, { groupIds: [81, 10], subjectIds: [], blocks: [{ label: 'Trabajo', day: 5, startHour: 14, endHour: 18 }] });
  assert.deepEqual(saved(), {
    semesterId: 2, notes: '', nextId: 2, version: 3, ungrouped: [], blocks: [{ ...work, id: 1 }],
    entries: [{ groupId: 81, color: '#CFB9FF', position: 0, subject: calculus, group: g81 }, { groupId: 10, color: '#ABEBC6', position: 1, subject: physics, group: f10 }],
  });
});

test('un rechazo lanza el primer motivo con su code y no cambia lo guardado', async () => {
  fakeApi(() => VALID);
  await change({ type: 'addGroup', subject: calculus, group: g81, color: '#CFB9FF' });
  const before = saved();
  fakeApi(() => CONFLICT);
  for (const operation of [{ type: 'addGroup', subject: physics, group: f10, color: '#ABEBC6' }, { type: 'changeActivity', change: { remove: [], update: [], create: [work] } },
    { type: 'changeGroup', subjectId: 1, group: g82 }]) {
    await assert.rejects(change(operation), { message: 'Cálculo se cruza con Física', code: 'SCHEDULE_CONFLICT', status: 409 });
  }
  assert.deepEqual(saved(), before);
});

test('R035: cambiar de grupo conserva el lugar y el color', async () => {
  const calls = fakeApi(() => VALID);
  await change({ type: 'addGroup', subject: calculus, group: g81, color: '#FCD5D8' });
  await change({ type: 'addGroup', subject: physics, group: f10, color: '#ABEBC6' });
  const schedule = await change({ type: 'changeGroup', subjectId: 1, group: { ...g82, status: 'AVAILABLE', reason: null } });
  assert.deepEqual(calls.at(-1).body.groupIds, [82, 10]);
  assert.deepEqual(schedule.entries.map(({ groupId, color }) => [groupId, color]), [[82, '#FCD5D8'], [10, '#ABEBC6']]);
  // El estado del grupo es de ese momento: no se guarda.
  assert.deepEqual(saved().entries[0].group, g82);
});

test('quitar, recolorear y escribir notas no necesita la API', async () => {
  fakeApi(() => VALID);
  await change({ type: 'addGroup', subject: calculus, group: g81, color: '#CFB9FF' });
  await activity({ create: [work] });
  const calls = fakeApi(() => { throw new TypeError('sin red'); });
  await change({ type: 'recolorSubject', subjectId: 1, color: '#FAE9B7' });
  await change({ type: 'updateBlock', blockId: 1, changes: { color: '#DAFFAA' } });
  const schedule = await change({ type: 'setNotes', notes: 'Revisar cupos' });
  assert.deepEqual([schedule.entries[0].color, schedule.blocks[0].color, schedule.notes], ['#FAE9B7', '#DAFFAA', 'Revisar cupos']);
  await activity({ remove: [{ ...work, id: 1 }] });
  const empty = await change({ type: 'removeSubject', subjectId: 1 });
  assert.deepEqual([empty.entries, empty.blocks, empty.totalCredits, empty.notes], [[], [], 0, 'Revisar cupos']);
  assert.equal(calls.length, 0);
});

test('mover un bloque sí se valida, y cada bloque conserva su id', async () => {
  const calls = fakeApi(() => VALID);
  await activity({ create: [work] });
  await activity({ remove: [{ ...work, id: 1 }] });
  await activity({ create: [work] });
  const schedule = await change({ type: 'updateBlock', blockId: 2, changes: { day: 6, startHour: 8, endHour: 12 } });
  assert.deepEqual(schedule.blocks, [{ ...work, id: 2, day: 6, startHour: 8, endHour: 12 }]);
  assert.equal(calls.length, 3);
});

test('R162: una actividad en varios días se guarda completa o no se guarda', async () => {
  fakeApi(() => VALID);
  const days = (blocks) => blocks.map(({ id, day, label }) => [id, day, label]);
  const first = await activity({ create: [work, { ...work, day: 6 }] });
  assert.deepEqual(days(first.blocks), [[1, 5, 'Trabajo'], [2, 6, 'Trabajo']]);
  const calls = fakeApi(() => VALID);
  const [friday, saturday] = first.blocks;
  const second = await activity({ remove: [friday], update: [{ block: saturday, changes: { label: 'Turno' } }], create: [{ ...work, label: 'Turno', day: 1 }] });
  assert.deepEqual(days(second.blocks), [[2, 6, 'Turno'], [3, 1, 'Turno']]);
  // El servidor revisa el resultado de una sola vez.
  assert.deepEqual(calls.map(({ body }) => body.blocks.map(({ day }) => day)), [[6, 1]]);
  const before = saved();
  fakeApi(() => CONFLICT);
  await assert.rejects(activity({ remove: [second.blocks[0]], create: [work] }), { code: 'SCHEDULE_CONFLICT' });
  assert.deepEqual(saved(), before);
});

test('R044: hay algo que pasar a la cuenta si tiene materias, bloques o notas', async () => {
  fakeApi(() => VALID);
  assert.equal(hasGuestSchedule(semester), false);
  await change({ type: 'setNotes', notes: '  ' });
  assert.equal(hasGuestSchedule(semester), false);
  await change({ type: 'setNotes', notes: 'Preguntar' });
  assert.equal(hasGuestSchedule(semester), true);
  // El que cambió en otra pestaña mientras se guardaba no se borra.
  const read = readGuest(semester);
  await activity({ create: [work] });
  clearGuest(read);
  assert.equal(hasGuestSchedule(semester), true);
  clearGuest(readGuest(semester));
  assert.equal(localStorage.getItem('nexo.guest'), null);
});

test('un horario de otro semestre o dañado se descarta', () => {
  const data = { semesterId: 1, notes: 'vieja', entries: [], blocks: [], nextId: 4 };
  for (const text of [JSON.stringify(data), '{', 'null', '[]', '{"semesterId":2}']) {
    localStorage.setItem('nexo.guest', text);
    assert.deepEqual(readGuest(semester), { semesterId: 2, notes: '', entries: [], ungrouped: [], blocks: [], nextId: 1, version: 0 });
  }
});

test('lee un horario guardado por las versiones anteriores', () => {
  // Aquella guardaba la materia con todos sus grupos.
  localStorage.setItem('nexo.guest', JSON.stringify({ semesterId: 2, notes: 'Hola', nextId: 3,
    entries: [{ groupId: 81, color: '#3F51B5', subject: { ...calculus, groups: [g81, g82] }, group: g81 }], blocks: [{ ...work, id: 2 }] }));
  const schedule = guestSchedule(semester);
  assert.deepEqual([schedule.totalCredits, schedule.notes, schedule.entries[0].group.code, schedule.blocks[0].id], [4, 'Hola', '81', 2]);
  // No conocían las materias sin grupo, ni el lugar de cada una, ni la versión.
  assert.deepEqual([schedule.entries[0].position, schedule.ungrouped, schedule.version], [0, [], 0]);
});

test('R036: el estado de los grupos lo decide el servidor con el horario del invitado', async () => {
  fakeApi(() => VALID);
  await change({ type: 'addGroup', subject: calculus, group: g81, color: '#CFB9FF' });
  await activity({ create: [work] });
  const answer = [{ ...g82, status: 'BLOCKED', reason: 'Se cruza' }];
  const calls = fakeApi(() => ({ body: answer }));
  assert.deepEqual(await guestOptions(semester, 1), answer);
  assert.equal(calls[0].url, '/api/v1/planner/options');
  assert.deepEqual(calls[0].body, { subjectId: 1, groupIds: [81], subjectIds: [], blocks: [{ label: 'Trabajo', day: 5, startHour: 14, endHour: 18 }] });
});

test('R170: una materia sale del calendario y vuelve en su lugar, con su color, y sin grupo no suma', async () => {
  const calls = fakeApi(() => VALID);
  await change({ type: 'addGroup', subject: calculus, group: g81, color: '#FCD5D8' });
  await change({ type: 'addGroup', subject: physics, group: f10, color: '#ABEBC6' });
  const released = await change({ type: 'releaseGroup', subjectId: 1 });
  assert.deepEqual([released.entries.map(({ groupId }) => groupId), released.ungrouped], [[10], [{ color: '#FCD5D8', position: 0, subject: calculus }]]);
  assert.deepEqual([released.totalCredits, released.credits.ungroupedSubjects, released.credits.ungroupedCredits], [3, 1, 4]);
  // Sacarla no puede incumplir nada: no se pregunta, así que funciona sin conexión.
  assert.equal(calls.length, 2);
  const back = await change({ type: 'changeGroup', subjectId: 1, group: g82 });
  assert.deepEqual([back.entries.map(({ groupId, color }) => [groupId, color]), back.ungrouped], [[[82, '#FCD5D8'], [10, '#ABEBC6']], []]);
  assert.deepEqual([calls.at(-1).body.groupIds, calls.at(-1).body.subjectIds], [[82, 10], []]);
});

test('R170: se agrega una materia sin grupo, y se puede cambiar de color o quitar', async () => {
  const calls = fakeApi(() => VALID);
  await change({ type: 'addSubject', subject: physics, color: '#ABEBC6' });
  assert.deepEqual([calls[0].body.groupIds, calls[0].body.subjectIds], [[], [2]]);
  assert.equal(hasGuestSchedule(semester), true);
  const recolored = await change({ type: 'recolorSubject', subjectId: 2, color: '#FAE9B7' });
  assert.equal(recolored.ungrouped[0].color, '#FAE9B7');
  assert.deepEqual((await change({ type: 'removeSubject', subjectId: 2 })).ungrouped, []);
});

test('R038: volver a un contenido anterior se valida, y se rechaza si cambió en otra ventana', async () => {
  fakeApi(() => VALID);
  const first = await change({ type: 'addGroup', subject: calculus, group: g81, color: '#CFB9FF' });
  const { entries, ungrouped, blocks } = first;
  const second = await change({ type: 'removeSubject', subjectId: 1 });
  const restore = (version) => change({ type: 'restore', content: { entries, ungrouped, blocks }, version });
  await assert.rejects(restore(first.version), { code: 'SCHEDULE_CHANGED', status: 409 });
  assert.deepEqual(saved().entries, []);
  fakeApi(() => CONFLICT);
  await assert.rejects(restore(second.version), { code: 'SCHEDULE_CONFLICT' });
  fakeApi(() => VALID);
  const back = await restore(second.version);
  assert.deepEqual([back.entries, back.version], [entries, second.version + 1]);
});

test('R040: el estado de los créditos es el que dice el servidor, y sin preguntarle no se inventa', async () => {
  fakeApi(() => ({ body: { valid: true, violations: [], credits: credits('NEAR') } }));
  assert.equal((await change({ type: 'addGroup', subject: calculus, group: g81, color: '#CFB9FF' })).credits.status, 'NEAR');
  assert.equal((await change({ type: 'releaseGroup', subjectId: 1 })).credits.status, null);
});
