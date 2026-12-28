import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { fakeApi } from './browser-globals.mjs';
import { expired, expireSession } from '../../src/state/expired.ts';
import { guestImport, openPlanner, retryGuestImport, startGuestImport } from '../../src/state/guest-import.ts';
import { offer } from '../../src/state/offer.ts';
import { planner } from '../../src/state/planner.ts';
import { session } from '../../src/state/session.ts';

const semester = { id: 2, code: '2027-1', active: true };
const user = { id: '7', email: 'a@udistrital.edu.co', nickname: 'Ana', role: 'ESTUDIANTE', emailVerified: true };
const slot = { day: 5, startHour: 14, endHour: 18 };
const armed = {
  semesterId: 2, notes: 'Preguntar', nextId: 3,
  entries: [{ groupId: 81, color: '#CFB9FF', subject: { id: 1, credits: 4 }, group: { id: 81, sessions: [] } }, { groupId: 10, color: '#ABEBC6', subject: { id: 2, credits: 3 }, group: { id: 10, sessions: [] } }],
  blocks: [{ id: 1, label: 'Trabajo', color: '#E8E8E8', ...slot }],
};
const guestCopy = () => JSON.parse(localStorage.getItem('nexo.guest'));

/** Servidor con los horarios de una cuenta. `fails` recibe cada llamada y puede devolver otra respuesta. */
function account(existing = [], fails = () => null) {
  const schedules = new Map(existing.map((id) => [id, { id, name: `Horario ${id}`, notes: '', subjects: [], blocks: [] }]));
  let nextId = 50;
  const calls = fakeApi((call) => {
    const { method, url, body } = call;
    const failure = fails(call);
    if (failure) return failure;
    const [, id, part] = url.match(/schedules(?:\/(\d+))?(?:\/(\w+))?/);
    const full = (one) => ({ ...one, semester, readOnly: false, version: 0, entries: [], ungrouped: [], totalCredits: 0, credits: { status: 'NORMAL', ungroupedSubjects: 0, ungroupedCredits: 0 } });
    if (method === 'GET') return { body: id ? full(schedules.get(Number(id))) : [...schedules.values()].map(full) };
    if (method === 'DELETE') return schedules.delete(Number(id)) ? { status: 204 } : { status: 404, body: { message: 'No existe' } };
    if (!id) {
      schedules.set(nextId, { id: nextId, name: body.name, notes: body.notes, subjects: [], blocks: [] });
      return { status: 201, body: full(schedules.get(nextId++)) };
    }
    assert.deepEqual([method, part, body.version], ['PUT', 'contents', 0]);
    Object.assign(schedules.get(Number(id)), { subjects: body.subjects, blocks: body.blocks });
    return { body: full(schedules.get(Number(id))) };
  });
  return { calls, schedules };
}
const enter = async (who = user) => {
  session.set({ ready: true, user: who });
  await openPlanner();
};

startGuestImport();
beforeEach(() => {
  session.set({ ready: true, user: null });
  localStorage.clear();
  offer.set({ status: 'ready', semester, campuses: [], plans: [] });
  planner.set({ status: 'loading', schedule: null, saved: [], error: null });
  localStorage.setItem('nexo.guest', JSON.stringify(armed));
});

test('R044: al entrar, lo armado queda en la cuenta como un horario nuevo y abierto', async () => {
  const { schedules } = account([4]);
  await enter();
  assert.deepEqual([...schedules.keys()], [4, 50]);
  assert.deepEqual(schedules.get(50), { id: 50, name: 'Mi horario', notes: 'Preguntar',
    subjects: [{ subjectId: 1, groupId: 81, color: '#CFB9FF' }, { subjectId: 2, groupId: 10, color: '#ABEBC6' }], blocks: [{ label: 'Trabajo', color: '#E8E8E8', ...slot }] });
  assert.deepEqual([planner.get().schedule.id, guestImport.get().status, guestCopy(), localStorage.getItem('nexo.guestImport')], [50, 'saved', null, null]);
});

test('R044: un invitado sin nada armado no crea ningún horario', async () => {
  localStorage.setItem('nexo.guest', JSON.stringify({ ...armed, entries: [], blocks: [], notes: '' }));
  const { calls } = account([4]);
  await enter();
  assert.deepEqual(calls.map(({ method }) => method), ['GET', 'GET']);
  assert.equal(planner.get().schedule.id, 4);
});

test('R044: sin el correo confirmado no se intenta, y al confirmarlo se guarda', async () => {
  const { calls, schedules } = account();
  await enter({ ...user, emailVerified: false });
  assert.ok(calls.every(({ method }) => method === 'GET'));
  assert.deepEqual(guestCopy(), armed);
  await enter();
  assert.deepEqual([...schedules.keys()], [50]);
});

test('R044: con cinco horarios se dice por qué no, no se toca ninguno y la copia sigue', async () => {
  const full = { status: 409, body: { message: 'Ya tienes 5 horarios', code: 'SCHEDULE_LIMIT_REACHED' } };
  const { calls, schedules } = account([1, 2, 3, 4, 5], ({ method, url }) => (method === 'POST' && url.endsWith('/schedules') ? full : null));
  await enter();
  assert.deepEqual(guestImport.get(), { status: 'failed', error: 'Ya tienes 5 horarios' });
  assert.deepEqual([...schedules.keys()], [1, 2, 3, 4, 5]);
  assert.equal(calls.filter(({ method }) => method !== 'GET').length, 1);
  assert.deepEqual(guestCopy(), armed);
});

test('R044, R170: las materias sin grupo también pasan, cada una en su lugar', async () => {
  localStorage.setItem('nexo.guest', JSON.stringify({ ...armed, version: 4, ungrouped: [{ color: '#FAE9B7', position: 1, subject: { id: 3, credits: 2 } }],
    entries: armed.entries.map((entry, index) => ({ ...entry, position: index * 2 })) }));
  const { schedules } = account();
  await enter();
  assert.deepEqual(schedules.get(50).subjects.map(({ subjectId, groupId }) => [subjectId, groupId]), [[1, 81], [3, null], [2, 10]]);
});

test('R044: si falla a la mitad no queda nada incompleto, y al reintentar se guarda', async () => {
  let broken = true;
  const { schedules } = account([4], ({ url }) => (broken && url.endsWith('/contents') ? { status: 500, body: { message: 'Falló' } } : null));
  await enter();
  assert.deepEqual([guestImport.get().status, guestImport.get().error, [...schedules.keys()], planner.get().schedule.id], ['failed', 'Falló', [4], 4]);
  assert.deepEqual([guestCopy(), localStorage.getItem('nexo.guestImport')], [armed, null]);
  broken = false;
  await retryGuestImport();
  assert.deepEqual([guestImport.get().status, planner.get().schedule.id, schedules.get(51).subjects.length], ['saved', 51, 2]);
});

test('R044: un horario que quedó a medias porque se cerró la página se borra antes de empezar otra vez', async () => {
  const { schedules } = account([4, 9]);
  localStorage.setItem('nexo.guestImport', JSON.stringify({ userId: '7', id: 9 }));
  await enter();
  assert.deepEqual([...schedules.keys()], [4, 50]);
  // El de otra cuenta no se toca desde esta.
  session.set({ user: null });
  localStorage.setItem('nexo.guest', JSON.stringify(armed));
  localStorage.setItem('nexo.guestImport', JSON.stringify({ userId: '8', id: 4 }));
  await enter();
  assert.ok(schedules.has(4));
});

test('R044: si la sesión vence se recuerda el horario abierto, y al volver a entrar es el que se abre', async () => {
  localStorage.removeItem('nexo.guest');
  account([4, 6]);
  await enter();
  planner.set({ schedule: { id: 6, entries: [], blocks: [] } });
  expireSession();
  assert.equal(session.get().user, null);
  assert.match(expired.get().reason, /venció/);
  await openPlanner();
  assert.equal(planner.get().schedule.id, 'guest');
  await enter();
  assert.equal(planner.get().schedule.id, 6);
});
