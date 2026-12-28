import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { fakeApi } from './browser-globals.mjs';
import { history, stepsOf } from '../../src/state/history.ts';
import { offer } from '../../src/state/offer.ts';
import { addSubject, groupOptions, loadPlanner, planner, redo, send, sendNotes, undo } from '../../src/state/planner.ts';
import { campusChoices, clearFilters, filterBy, filterByPlan, runSearch, search } from '../../src/state/search.ts';
import { session } from '../../src/state/session.ts';

const semester = { id: 2, code: '2027-1', active: true };
const user = { id: '1', email: 'a@udistrital.edu.co', nickname: 'Ana', role: 'ESTUDIANTE' };
const NORMAL = { status: 'NORMAL', ungroupedSubjects: 0, ungroupedCredits: 0 };
const schedule = (id, changes = {}) => ({ id, name: `Horario ${id}`, notes: '', semester, readOnly: false, version: 0, totalCredits: 0, maxCredits: 21, credits: NORMAL,
  entries: [], ungrouped: [], blocks: [], ...changes });
const summary = (id, readOnly = false) => ({ id, name: `Horario ${id}`, semester, readOnly, totalCredits: 0, groupCount: 0, blockCount: 0, updatedAt: '2027-01-01' });
const block = { label: 'Trabajo', day: 1, startHour: 8, endHour: 10, color: '#E8E8E8' };
/** Cambio de una actividad personal; lo que no se diga queda igual. */
const activity = (change) => ({ type: 'changeActivity', change: { remove: [], update: [], create: [], ...change } });

beforeEach(() => {
  localStorage.clear();
  history.set({ of: {} });
  offer.set({ status: 'ready', semester });
  session.set({ ready: true, user: null });
  planner.set({ status: 'loading', schedule: null, saved: [], error: null });
});

test('con sesión se abre el último horario usado del semestre vigente', async () => {
  session.set({ user });
  fakeApi(({ url }) => ({ body: url.endsWith('/schedules') ? [summary(9, true), summary(3), summary(4)] : schedule(Number(url.split('/').at(-1))) }));
  await loadPlanner();
  assert.equal(planner.get().schedule.id, 3);
  localStorage.setItem('nexo.currentSchedule', '4');
  await loadPlanner();
  assert.equal(planner.get().schedule.id, 4);
  // Uno de solo lectura no se abre para editar.
  localStorage.setItem('nexo.currentSchedule', '9');
  await loadPlanner();
  assert.equal(planner.get().schedule.id, 3);
  // R039: el que pide la dirección va primero, si se puede abrir aquí.
  await loadPlanner(4);
  assert.deepEqual([planner.get().schedule.id, localStorage.getItem('nexo.currentSchedule')], [4, '4']);
  for (const other of [9, 777]) {
    await loadPlanner(other);
    assert.equal(planner.get().schedule.id, 4);
  }
});

test('send lleva cada operación a su ruta cuando hay sesión', async () => {
  session.set({ user });
  planner.set({ status: 'ready', schedule: schedule(3), saved: [summary(3)] });
  const calls = fakeApi(() => ({ body: schedule(3, { totalCredits: 4, blocks: [{ ...block, id: 1 }] }) }));
  const group = { id: 81, code: '81', teacher: '', semesterId: 2, sessions: [] };
  for (const operation of [{ type: 'addGroup', subject: { id: 1 }, group, color: '#CFB9FF' }, { type: 'changeGroup', subjectId: 1, group },
    { type: 'addSubject', subject: { id: 2 }, color: '#ABEBC6' }, { type: 'releaseGroup', subjectId: 1 }, { type: 'recolorSubject', subjectId: 1, color: '#ABEBC6' },
    { type: 'removeSubject', subjectId: 1 }, { type: 'updateBlock', blockId: 1, changes: { day: 2 } }]) await send(operation);
  await sendNotes(3, 'x');
  assert.deepEqual(calls.map(({ method, url, body }) => [method, url.replace('/api/v1/schedules/3', ''), body]), [
    ['POST', '/groups', { groupId: 81, color: '#CFB9FF' }], ['PUT', '/subjects/1/group', { groupId: 81 }],
    ['POST', '/subjects', { subjectId: 2, color: '#ABEBC6' }], ['DELETE', '/subjects/1/group', undefined], ['PATCH', '/subjects/1', { color: '#ABEBC6' }],
    ['DELETE', '/subjects/1', undefined], ['PATCH', '/blocks/1', { day: 2 }], ['PATCH', '', { notes: 'x' }]]);
  assert.deepEqual([planner.get().saved[0].totalCredits, planner.get().saved[0].blockCount], [4, 1]);
});

test('los cambios van uno tras otro, y un rechazo no detiene los siguientes ni toca el horario', async () => {
  session.set({ user });
  planner.set({ status: 'ready', schedule: schedule(3) });
  const order = [];
  fakeApi(async ({ method, body }) => {
    order.push(`empieza ${method}`);
    await new Promise((resolve) => { setTimeout(resolve, 5); });
    order.push(`termina ${method}`);
    return method === 'PUT' ? { status: 409, body: { message: 'Se cruza', code: 'SCHEDULE_CONFLICT' } } : { body: schedule(3, { notes: body.notes }) };
  });
  const before = planner.get().schedule;
  const rejected = send(activity({ create: [block] }));
  const accepted = sendNotes(3, 'ok');
  await assert.rejects(rejected, { message: 'Se cruza' });
  assert.equal(planner.get().schedule, before);
  await accepted;
  assert.equal(planner.get().schedule.notes, 'ok');
  assert.deepEqual(order, ['empieza PUT', 'termina PUT', 'empieza PATCH', 'termina PATCH']);
});

test('sin sesión, el horario y el estado de los grupos salen del navegador y no de las rutas privadas', async () => {
  const calls = fakeApi(({ url }) => ({ body: url.endsWith('/validate') ? { valid: true, violations: [], credits: NORMAL } : [] }));
  await loadPlanner();
  await send(activity({ create: [block] }));
  await groupOptions(1);
  assert.equal(planner.get().schedule.id, 'guest');
  assert.deepEqual(calls.map(({ url }) => url), ['/api/v1/planner/validate', '/api/v1/planner/options']);
});

const entry = (groupId, subjectId, position) => ({ groupId, color: '#CFB9FF', position, subject: { id: subjectId, credits: 3 }, group: { id: groupId, code: String(groupId), sessions: [] } });
const CHANGED = { status: 409, body: { message: 'El horario cambió en otra ventana', code: 'SCHEDULE_CHANGED' } };

test('R162: una actividad se guarda en una sola petición, con lo demás del horario como estaba', async () => {
  session.set({ user });
  const friday = { ...block, id: 1, day: 5 };
  const monday = { ...block, id: 2 };
  planner.set({ status: 'ready', schedule: schedule(3, { version: 7, entries: [entry(81, 1, 1)], ungrouped: [{ color: '#ABEBC6', position: 0, subject: { id: 2, credits: 3 } }], blocks: [friday, monday] }) });
  const calls = fakeApi(({ body }) => ({ body: schedule(3, { version: 8, blocks: body.blocks }) }));
  await send(activity({ remove: [friday], update: [{ block: monday, changes: { label: 'Turno' } }], create: [{ ...block, day: 3, label: 'Turno' }] }));
  assert.deepEqual(calls.map(({ method, url }) => [method, url]), [['PUT', '/api/v1/schedules/3/contents']]);
  assert.deepEqual(calls[0].body, { version: 7, subjects: [{ subjectId: 2, groupId: null, color: '#ABEBC6' }, { subjectId: 1, groupId: 81, color: '#CFB9FF' }],
    blocks: [{ ...monday, label: 'Turno' }, { ...block, day: 3, label: 'Turno' }] });
});

test('R162: si el horario cambió en otra ventana, la actividad se guarda sobre lo nuevo; si vuelve a cambiar, se dice', async () => {
  session.set({ user });
  const open = schedule(3, { version: 1 });
  planner.set({ status: 'ready', schedule: open });
  let rejections = 1;
  const calls = fakeApi(({ method, body }) => {
    if (method === 'GET') return { body: schedule(3, { version: 5, entries: [entry(81, 1, 0)] }) };
    return rejections-- > 0 ? CHANGED : { body: schedule(3, { version: 6, entries: [entry(81, 1, 0)], blocks: body.blocks }) };
  });
  await send(activity({ create: [block] }));
  // Lo que llegó de la otra ventana sigue ahí.
  assert.deepEqual([calls.at(-1).body.version, calls.at(-1).body.subjects.length, planner.get().schedule.version], [5, 1, 6]);
  assert.equal(stepsOf(history.get(), planner.get().schedule).undo.length, 1);
  rejections = 2;
  await assert.rejects(send(activity({ create: [block] })), { code: 'SCHEDULE_CHANGED' });
});

test('R038: deshacer y rehacer piden el contenido completo, y conservan el orden', async () => {
  session.set({ user });
  planner.set({ status: 'ready', schedule: schedule(3, { entries: [entry(81, 1, 0), entry(10, 2, 1)] }) });
  let version = 0;
  const contents = [];
  fakeApi(({ method, body }) => {
    version += 1;
    if (method === 'PUT') contents.push(body.subjects.map(({ groupId }) => groupId));
    const left = method === 'DELETE' ? planner.get().schedule.entries.slice(1) : body.subjects.map(({ subjectId, groupId }, index) => entry(groupId, subjectId, index));
    return { body: schedule(3, { version, entries: left }) };
  });
  await send({ type: 'removeSubject', subjectId: 1 });
  await send({ type: 'removeSubject', subjectId: 2 });
  await undo();
  await undo();
  assert.equal(await undo(), false);
  await redo();
  assert.deepEqual(contents, [[10], [81, 10], [10]]);
  assert.deepEqual([stepsOf(history.get(), planner.get().schedule).undo.length, stepsOf(history.get(), planner.get().schedule).redo.length], [1, 1]);
});

test('R038: si cambió en otra ventana, deshacer no borra lo de allá: muestra lo que hay y olvida los pasos', async () => {
  session.set({ user });
  planner.set({ status: 'ready', schedule: schedule(3, { entries: [entry(81, 1, 0)] }) });
  fakeApi(({ method }) => ({ body: schedule(3, method === 'DELETE' ? { version: 1 } : { version: 9, entries: [entry(10, 2, 0)] }) }));
  await send({ type: 'removeSubject', subjectId: 1 });
  const calls = fakeApi(({ method }) => (method === 'PUT' ? CHANGED : { body: schedule(3, { version: 9, entries: [entry(10, 2, 0)] }) }));
  await assert.rejects(undo(), { code: 'SCHEDULE_CHANGED' });
  assert.deepEqual([planner.get().schedule.version, calls.length], [9, 2]);
  assert.equal(await undo(), false);
});

test('R175: una materia entra con su grupo si solo uno se puede elegir; si no, entra sin grupo', async () => {
  session.set({ user });
  const option = (id, status) => ({ id, code: String(id), teacher: '', semesterId: 2, sessions: [], status, reason: null });
  for (const [options, path, answer] of [
    [[option(81, 'AVAILABLE'), option(82, 'BLOCKED')], '/groups', [81, 1]],
    [[option(81, 'AVAILABLE'), option(82, 'AVAILABLE')], '/subjects', [undefined, 2]],
    [[option(81, 'BLOCKED')], '/subjects', [undefined, 0]],
  ]) {
    planner.set({ status: 'ready', schedule: schedule(3) });
    const calls = fakeApi(({ method }) => ({ body: method === 'GET' ? options : schedule(3, { version: 1 }) }));
    const { group, available } = await addSubject({ id: 1 }, '#CFB9FF');
    assert.deepEqual([group?.id, available], answer);
    assert.deepEqual(calls.filter(({ method }) => method === 'POST').map(({ url }) => url), [`/api/v1/schedules/3${path}`]);
  }
  // Dos clics seguidos: la segunda vez ya está.
  planner.set({ schedule: schedule(3, { ungrouped: [{ color: '#CFB9FF', position: 0, subject: { id: 1 } }] }) });
  assert.equal(await addSubject({ id: 1 }, '#CFB9FF'), null);
});

const COUNTS = { total: 0, selectable: 0, blockedBy: null };
test('una búsqueda que llega tarde no reemplaza a la más nueva', async () => {
  fakeApi(async ({ url }) => {
    const slow = url.includes('q=lento');
    await new Promise((resolve) => { setTimeout(resolve, slow ? 20 : 1); });
    return { body: { items: [{ id: slow ? 1 : 2, groups: [], counts: COUNTS }], totals: { subjects: slow ? 10 : 20, groups: 0 } } };
  });
  search.set({ q: 'lento' });
  const first = runSearch();
  search.set({ q: 'nuevo' });
  await Promise.all([first, runSearch()]);
  assert.deepEqual([search.get().results, search.get().total, search.get().searched], [[{ id: 2, groups: [], counts: COUNTS }], 20, 'nuevo']);
});

const campuses = [1, 2, 3].map((id) => ({ id, name: `Sede ${id}` }));
const plan = (id, ...campusIds) => ({ id, code: '020', number: id, name: `Plan ${id}`, campusIds });

test('R163: las sedes salen de los planes marcados, y sin planes o sin saberlas son todas', () => {
  const plans = [plan(1, 1, 2), plan(2, 2), plan(3)];
  const choices = (...ids) => {
    const found = campusChoices(campuses, plans, ids);
    return [found.campuses.map(({ id }) => id), found.unknown.map(({ id }) => id)];
  };
  assert.deepEqual(choices(), [[1, 2, 3], []]);
  assert.deepEqual(choices(2), [[2], []]);
  assert.deepEqual(choices(1, 2), [[1, 2], []]);
  assert.deepEqual(choices(1, 3), [[1, 2], [3]]);
  assert.deepEqual(choices(3), [[1, 2, 3], [3]]);
});

test('R163: al cambiar de plan se desmarca la sede que ya no se ofrece, y queda dicho cuál', () => {
  offer.set({ campuses, plans: [plan(1, 1, 2), plan(2, 2)] });
  search.set({ campusIds: [1, 2], studyPlanIds: [1], dropped: [] });
  filterByPlan([2]);
  const { campusIds, studyPlanIds, dropped } = search.get();
  assert.deepEqual([campusIds, studyPlanIds, dropped.map(({ id }) => id)], [[2], [2], [1]]);
  filterBy({ campusIds: [] });
  assert.deepEqual(search.get().dropped, []);
  search.set({ campusIds: [2] });
  clearFilters();
  assert.deepEqual([search.get().campusIds, search.get().studyPlanIds], [[], []]);
});
