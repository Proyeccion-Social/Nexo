import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { fakeApi } from './browser-globals.mjs';
import { offer } from '../../src/state/offer.ts';
import { groupOptions, loadPlanner, planner, send, sendNotes } from '../../src/state/planner.ts';
import { campusChoices, clearFilters, filterByCampus, filterByPlan, runSearch, search } from '../../src/state/search.ts';
import { session } from '../../src/state/session.ts';

const semester = { id: 2, code: '2027-1', active: true };
const user = { id: '1', email: 'a@udistrital.edu.co', nickname: 'Ana', role: 'ESTUDIANTE' };
const schedule = (id, changes = {}) => ({ id, name: `Horario ${id}`, notes: '', semester, readOnly: false, totalCredits: 0, maxCredits: 21, entries: [], blocks: [], ...changes });
const summary = (id, readOnly = false) => ({ id, name: `Horario ${id}`, semester, readOnly, totalCredits: 0, groupCount: 0, blockCount: 0, updatedAt: '2027-01-01' });
const block = { label: 'Trabajo', day: 1, startHour: 8, endHour: 10, color: '#E8E8E8' };
/** Cambio de una actividad personal; lo que no se diga queda igual. */
const activity = (change) => ({ type: 'changeActivity', change: { remove: [], update: [], create: [], ...change } });

beforeEach(() => {
  localStorage.clear();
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
});

test('send lleva cada operación a su ruta cuando hay sesión', async () => {
  session.set({ user });
  planner.set({ status: 'ready', schedule: schedule(3), saved: [summary(3)] });
  const calls = fakeApi(() => ({ body: schedule(3, { totalCredits: 4, blocks: [{ ...block, id: 1 }] }) }));
  const group = { id: 81, code: '81', teacher: '', semesterId: 2, sessions: [] };
  for (const operation of [{ type: 'addGroup', subject: { id: 1 }, group, color: '#CFB9FF' }, { type: 'changeGroup', subjectId: 1, group },
    { type: 'recolorGroup', groupId: 81, color: '#ABEBC6' }, { type: 'removeGroup', groupId: 81 }, activity({ create: [block] }),
    { type: 'updateBlock', blockId: 1, changes: { day: 2 } }, activity({ remove: [{ ...block, id: 1 }] })]) await send(operation);
  await sendNotes(3, 'x');
  assert.deepEqual(calls.map(({ method, url, body }) => [method, url.replace('/api/v1/schedules/3', ''), body]), [
    ['POST', '/groups', { groupId: 81, color: '#CFB9FF' }], ['PUT', '/subjects/1/group', { groupId: 81 }],
    ['PATCH', '/groups/81', { color: '#ABEBC6' }], ['DELETE', '/groups/81', undefined], ['POST', '/blocks', block],
    ['PATCH', '/blocks/1', { day: 2 }], ['DELETE', '/blocks/1', undefined], ['PATCH', '', { notes: 'x' }]]);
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
    return method === 'POST' ? { status: 409, body: { message: 'Se cruza', code: 'SCHEDULE_CONFLICT' } } : { body: schedule(3, { notes: body.notes }) };
  });
  const before = planner.get().schedule;
  const rejected = send(activity({ create: [block] }));
  const accepted = sendNotes(3, 'ok');
  await assert.rejects(rejected, { message: 'Se cruza' });
  assert.equal(planner.get().schedule, before);
  await accepted;
  assert.equal(planner.get().schedule.notes, 'ok');
  assert.deepEqual(order, ['empieza POST', 'termina POST', 'empieza PATCH', 'termina PATCH']);
});

test('sin sesión, el horario y el estado de los grupos salen del navegador y no de las rutas privadas', async () => {
  const calls = fakeApi(({ url }) => ({ body: url.endsWith('/validate') ? { valid: true, violations: [] } : [] }));
  await loadPlanner();
  await send(activity({ create: [block] }));
  await groupOptions(1);
  assert.equal(planner.get().schedule.id, 'guest');
  assert.deepEqual(calls.map(({ url }) => url), ['/api/v1/planner/validate', '/api/v1/planner/options']);
});

test('una búsqueda que llega tarde no reemplaza a la más nueva', async () => {
  fakeApi(async ({ url }) => {
    const slow = url.includes('q=lento');
    await new Promise((resolve) => { setTimeout(resolve, slow ? 20 : 1); });
    return { body: { items: [{ id: slow ? 1 : 2 }], totals: { subjects: slow ? 10 : 20, groups: 0 } } };
  });
  search.set({ q: 'lento' });
  const first = runSearch();
  search.set({ q: 'nuevo' });
  await Promise.all([first, runSearch()]);
  assert.deepEqual([search.get().results, search.get().total, search.get().searched], [[{ id: 2 }], 20, 'nuevo']);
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
  filterByCampus([]);
  assert.deepEqual(search.get().dropped, []);
  search.set({ campusIds: [2] });
  clearFilters();
  assert.deepEqual([search.get().campusIds, search.get().studyPlanIds], [[], []]);
});
