// R186 (D250): lo que hizo una persona no pasa a la siguiente, y una pestaña vieja no toca una sesión nueva.
import './browser-globals.mjs';
import { fakeApi } from './browser-globals.mjs';
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { handleUnauthorized, renew, token } from '../../src/api/client.ts';
import { readCareer, rememberCareer } from '../../src/state/career.ts';
import { expired, expireSession } from '../../src/state/expired.ts';
import { NO_FILTERS, runSearch, search } from '../../src/state/search.ts';
import { comparedPlan, loadPlanner, planner } from '../../src/state/planner.ts';
import { deleteAccount, logout, session } from '../../src/state/session.ts';
import { catchUp, endVisit, movedOn, stamp, visit } from '../../src/state/visit.ts';

const jwt = (sub) => `x.${Buffer.from(JSON.stringify({ sub })).toString('base64url')}.y`;
const KEYS = ['nexo.session', 'nexo.career', 'nexo.currentSchedule', 'nexo.guest', 'nexo.visit'];
const stored = () => Object.fromEntries(KEYS.map((key) => [key, localStorage.getItem(key)]));

beforeEach(() => {
  endVisit('closed');
  catchUp();
  fakeApi(({ url }) => (url.endsWith('/auth/refresh') ? { body: { accessToken: jwt('1') } } : { status: 204 }));
  handleUnauthorized(expireSession, catchUp);
  token.set(jwt('1'));
  session.set({ ready: true, user: { id: '1' } });
  rememberCareer({ asked: true, plans: [{ code: '020', number: null }] });
  localStorage.setItem('nexo.currentSchedule', '6');
  localStorage.setItem('nexo.guest', '{"notes":"de invitado"}');
  search.set({ q: 'cálculo', studyPlanIds: [3], fits: true, teacher: 'Docente', results: [{ id: 1 }] });
  expired.set({ reason: null });
});

function expectClean() {
  assert.equal(session.get().user, null);
  assert.equal(token.get(), null);
  const { results, asking, ...now } = search.get();
  for (const [key, value] of Object.entries(NO_FILTERS)) assert.deepEqual(now[key], value, key);
  assert.deepEqual([results, asking], [[], false]);
}

for (const [name, end, schedule] of [['cerrar la sesión', logout, null], ['eliminar la cuenta', () => deleteAccount('x'), null], ['que se venza', () => { token.clear(); expireSession(); }, '6']]) {
  test(`${name} borra la búsqueda, los filtros y la carrera, y no el horario de invitado`, async () => {
    const [before, turn] = [stamp(), visit.get().turn];
    await end();
    expectClean();
    assert.deepEqual(readCareer(), { plans: [], asked: false });
    assert.equal(localStorage.getItem('nexo.currentSchedule'), schedule);
    assert.equal(localStorage.getItem('nexo.guest'), '{"notes":"de invitado"}');
    assert.equal(localStorage.getItem('nexo.session'), null);
    assert.notEqual(stamp(), before, 'los pasos de antes ya no valen');
    assert.equal(visit.get().turn, turn + 1);
  });
}

test('si el horario llega después de salir, no se abre ni queda guardado cuál era', async () => {
  let answer;
  const waiting = new Promise((resolve) => { answer = resolve; });
  let asked;
  const asking = new Promise((resolve) => { asked = resolve; });
  fakeApi(async ({ url }) => {
    if (url.includes('/auth/')) return { status: 204 };
    if (url.endsWith('/schedules')) return { body: [{ id: 6, readOnly: false }] };
    asked();
    await waiting;
    return { body: { id: 6, entries: [], ungrouped: [], blocks: [] } };
  });
  planner.set({ schedule: null });
  const loading = loadPlanner();
  await asking;
  logout();
  answer();
  await loading;
  assert.equal(planner.get().schedule, null);
  assert.equal(localStorage.getItem('nexo.currentSchedule'), null);
});

test('después de salir, la oferta no se compara con el horario de la cuenta', () => {
  planner.set({ schedule: { id: 6, entries: [], ungrouped: [], blocks: [] } });
  assert.equal(comparedPlan(), 6);
  logout();
  assert.deepEqual(comparedPlan(), { groupIds: [], subjectIds: [], blocks: [] });
  planner.set({ schedule: null });
});

test('lo que responde la búsqueda después de salir se descarta', async () => {
  let answer;
  const waiting = new Promise((resolve) => { answer = resolve; });
  fakeApi(async ({ url }) => {
    if (url.includes('/auth/')) return { status: 204 };
    await waiting;
    return { body: { items: [{ id: 9, groups: [] }], totals: { subjects: 1, groups: 1 }, nextCursor: null } };
  });
  const sent = runSearch();
  logout();
  answer();
  await sent;
  expectClean();
});

/** Lo que otra persona dejó guardado después de ingresar en otra pestaña. */
function newSessionElsewhere() {
  localStorage.setItem('nexo.visit', 'otra:expired');
  localStorage.setItem('nexo.session', '1');
  localStorage.setItem('nexo.career', '{"plans":[],"asked":true}');
  localStorage.setItem('nexo.currentSchedule', '40');
  return stored();
}

for (const [name, discover] of [['descubre que venció', () => expireSession()], ['cierra la suya', () => logout()]]) {
  test(`una pestaña vieja ${name} cuando en otra ya se ingresó de nuevo: solo se limpia ella`, () => {
    const theirs = newSessionElsewhere();
    const calls = fakeApi(() => ({ status: 204 }));
    assert.equal(movedOn(), true);
    const before = stamp();
    discover();
    expectClean();
    assert.deepEqual(stored(), theirs, 'lo guardado por la sesión nueva sigue igual');
    assert.deepEqual(calls, [], 'no se cierra nada en el servidor');
    assert.notEqual(stamp(), before);
    assert.equal(movedOn(), false);
  });
}

test('si la cookie ya es de otra persona, la pestaña vieja se limpia y la marca de sesión se queda', async () => {
  // Ingresó encima, sin que terminara la anterior: la marca de la visita es la misma.
  const theirs = stored();
  fakeApi(({ url }) => (url.endsWith('/auth/refresh') ? { body: { accessToken: jwt('2') } } : { status: 401 }));
  const before = stamp();
  assert.equal(await renew(), false);
  expectClean();
  assert.deepEqual(stored(), theirs);
  assert.notEqual(stamp(), before);
  assert.match(expired.get().reason, /venció/);
});

test('si la sesión nueva es de la misma persona, la pestaña vieja sigue con ella', async () => {
  fakeApi(({ url }) => (url.endsWith('/auth/refresh') ? { body: { accessToken: jwt('1') } } : { status: 401 }));
  localStorage.setItem('nexo.visit', 'otra:expired');
  const before = [search.get().q, stored()];
  assert.equal(movedOn(), true);
  assert.equal(await renew(), true);
  assert.deepEqual([search.get().q, stored()], before);
  assert.equal(movedOn(), false, 'cerrarla desde esta pestaña la cierra de verdad');
});

test('eliminar la cuenta desde una pestaña vieja no borra la cookie de quien ingresó después', async () => {
  const theirs = newSessionElsewhere();
  const calls = fakeApi(({ url }) => (url.endsWith('/auth/refresh') ? { body: { accessToken: jwt('2') } } : { status: 204 }));
  await assert.rejects(deleteAccount('x'), /venció/);
  expectClean();
  assert.deepEqual(stored(), theirs);
  assert.deepEqual(calls.map(({ url }) => url.split('/').at(-1)), ['refresh']);
});
