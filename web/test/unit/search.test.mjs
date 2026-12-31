import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakeApi } from './browser-globals.mjs';
import { api } from '../../src/api/client.ts';
import { orderGroups } from '../../src/format/groupOrder.ts';
import { cleanGroup, fitText, filterCount, plansToChoose, readSearch, sectionTitle, writeSearch } from '../../src/format/search.ts';
import { readCareer, rememberCareer } from '../../src/state/career.ts';
import { offer } from '../../src/state/offer.ts';
import { planner } from '../../src/state/planner.ts';
import { answerCareer, applySearch, countingKey, filterBy, filterByPlan, filtersGroups, followSchedule, loadMore, ownCounts, NO_FILTERS, placeCareer, runSearch, search, skipCareer } from '../../src/state/search.ts';
import { session } from '../../src/state/session.ts';

const plan = (id, code, number, faculty = 'Facultad de Ingeniería', campusIds = []) => ({ id, code, number, name: `Carrera ${code}`, faculty, campusIds, current: false, incompleteTo: null });
const lists = {
  campuses: [{ id: 1, name: 'Sede A' }, { id: 2, name: 'Sede B' }],
  plans: [plan(10, '020', null, undefined, [1]), plan(11, '020', 335, undefined, [1]), plan(12, '015', null), plan(13, '007', null, 'Facultad Tecnológica')],
};
const FULL = { q: 'cálculo & más', campusIds: [1, 2], studyPlanIds: [10, 11], fits: true, days: [2, 4], bands: ['MANANA', 'NOCHE'], types: ['INTRINSECA', 'EXTRINSECA'],
  teacher: 'Ana María', group: '020-81', faculties: ['Facultad de Ingeniería', 'Facultad Tecnológica'] };
const read = (address) => readSearch(address, lists);
const write = (values) => writeSearch({ ...NO_FILTERS, ...values }, lists);

test('R176: cada filtro va a la dirección y vuelve igual, solo y con los demás', () => {
  for (const [name, value] of Object.entries(FULL)) {
    const search = { ...NO_FILTERS, ...(name === 'types' && { studyPlanIds: [10] }), [name]: value };
    assert.deepEqual(read(writeSearch(search, lists)), { search, given: true, unknown: [] }, name);
  }
  assert.deepEqual(read(`?${write(FULL)}`).search, FULL);
  assert.equal(write({ studyPlanIds: [11, 10], days: [2, 4], bands: ['MANANA'], fits: true, faculties: ['Facultad de Ingeniería'] }),
    'plan=020,020-335&caben=si&dias=2,4&franja=manana&facultad=facultad-de-ingenieria');
});

test('R176: sin nada puesto la dirección queda limpia, y una sin búsqueda se distingue', () => {
  assert.equal(write({ q: '  ', teacher: ' ' }), '');
  assert.deepEqual(read(''), { search: NO_FILTERS, given: false, unknown: [] });
  assert.equal(read('?utm=1').given, false);
});

test('R176: lo que no existe o no sirve se ignora y se dice, y lo demás se conserva', () => {
  const { search, unknown } = read('?q=redes&plan=020,999&sede=1,77,abc&dias=2,9&franja=manana,madrugada&tipo=rara&caben=no&grupo=81%3B&facultad=artes');
  assert.deepEqual(search, { ...NO_FILTERS, q: 'redes', studyPlanIds: [10], campusIds: [1], days: [2], bands: ['MANANA'] });
  assert.deepEqual(unknown, ['plan 999', 'tipo rara', 'caben no', 'grupo 81;', 'sede 77', 'sede abc', 'día 9', 'franja madrugada', 'facultad artes']);
  assert.deepEqual(read('?dias=4,2,4,,2').search.days, [2, 4]);
  // Sin plan no hay tipo que filtrar.
  assert.deepEqual([read('?tipo=intrinseca').search.types, read('?tipo=intrinseca').unknown], [[], ['tipo sin plan']]);
  assert.equal(read(`?q=${'a'.repeat(300)}`).search.q.length, 100);
});

test('R163: cuántos filtros hay puestos y cuáles descartan grupos', () => {
  assert.equal(filterCount(FULL), 2 + 2 + 1 + 2 + 2 + 2 + 1 + 1 + 2);
  assert.equal(filterCount({ ...NO_FILTERS, q: 'redes' }), 0);
  assert.deepEqual([{ studyPlanIds: [1], types: ['INTRINSECA'] }, { days: [1] }, { fits: true }, { teacher: ' ' }].map((set) => filtersGroups({ ...NO_FILTERS, ...set })), [false, true, true, false]);
  assert.equal(cleanGroup(' 020 - 81;ñ'), '020-81');
});

test('R177 y R178: títulos y cuántos grupos sirven', () => {
  assert.deepEqual([3, 'ELECTIVES', 'UNPLACED', null].map((section) => sectionTitle({ section })), ['Semestre 3', 'Electivas', 'Sin semestre registrado', null]);
  assert.equal(sectionTitle({ section: 'UNPLACED', outsidePlan: true }), 'De planes anteriores');
  const text = (total, selectable, blockedBy = null, empty = false) => fitText({ total, selectable, blockedBy }, empty);
  assert.equal(text(12, 3), '3 te sirven');
  assert.equal(text(2, 1), '1 te sirve');
  assert.equal(text(12, 12), 'Todos te sirven');
  assert.equal(text(1, 1), '1 te sirve');
  assert.equal(text(12, 12, null, true), null);
  assert.equal(text(1, 0, 'SCHEDULE_CONFLICT'), 'No te sirve: se cruza con tu horario');
  assert.equal(text(5, 0, 'SCHEDULE_CONFLICT'), 'Ninguno te sirve: se cruzan con tu horario');
  assert.equal(text(5, 0, 'CREDIT_LIMIT_EXCEEDED'), 'Ninguno te sirve: pasarías de 21 créditos');
  assert.equal(text(5, 0, 'OTRA'), 'Ninguno te sirve');
});

test('R181 y R036: el elegido, los que se pueden y los que no; el elegido nunca se pliega', () => {
  const options = [[1, 'BLOCKED'], [2, 'AVAILABLE'], [3, 'CHOSEN'], [4, 'BLOCKED'], [5, 'AVAILABLE']].map(([id, status]) => ({ id, status }));
  assert.deepEqual(orderGroups(options, 3, null), { first: [3, 2, 5, 1, 4], folded: [] });
  assert.deepEqual(orderGroups(options, 3, [5, 4]), { first: [3, 5, 4], folded: [2, 1] });
});

/** Materia de una página, con las cantidades que diga el servidor. */
const item = (id, counts = { total: 1, selectable: 1, blockedBy: null }) => ({ id, name: `M${id}`, groups: [{ id: id * 10 }], section: null, counts });
const pageOf = (ids, nextCursor = null, total = ids.length) => ({ body: { items: ids.map((id) => item(id)), totals: { subjects: total, groups: total }, nextCursor } });
const schedule = (groupId, color = '#CFB9FF') => ({ id: 7, version: 1, maxCredits: 21, entries: [{ subject: { id: 50 }, group: { id: groupId }, color }], ungrouped: [], blocks: [] });
const ids = () => search.get().results.map(({ id }) => id);

test.beforeEach(() => {
  localStorage.clear();
  offer.set({ status: 'ready', ...lists });
  session.set({ user: { id: '1' } }); // Un horario con número es de una cuenta.
  planner.set({ schedule: schedule(1) });
  search.set({ ...NO_FILTERS, status: 'loading', results: [], next: null, more: 'idle', dropped: [], droppedTypes: false, asking: false });
});

test('la búsqueda envía solo lo que está puesto, y compara con el horario', async () => {
  const calls = fakeApi(() => pageOf([1]));
  const sent = () => Object.fromEntries(new URLSearchParams(calls.at(-1).url.split('?')[1]));
  await runSearch();
  assert.deepEqual(sent(), { limit: '30', scheduleId: '7', counts: 'true', onlyCompatible: 'false' });
  await api.searchSubjects(FULL, { compared: { groupIds: [4], subjectIds: [9], blocks: [{ day: 1, startHour: 6, endHour: 8 }] }, cursor: 'x' });
  assert.deepEqual(sent(), { limit: '30', q: 'cálculo & más', campusId: '1,2', studyPlanId: '10,11', days: '2,4', bands: 'MANANA,NOCHE', type: 'INTRINSECA,EXTRINSECA',
    group: '020-81', faculty: 'Facultad de Ingeniería,Facultad Tecnológica', teacher: 'Ana María', cursor: 'x', groupIds: '4', ungroupedIds: '9', blocks: '1-6-8', counts: 'true', onlyCompatible: 'true' });
  // Un invitado sin nada no tiene con qué comparar.
  await api.searchSubjects({ fits: true, teacher: 'a b c d e f g' }, { compared: { groupIds: [], subjectIds: [], blocks: [] } });
  assert.deepEqual(sent(), { limit: '30', teacher: 'a b c d e f' });
});

test('R177: carga las páginas sin repetir, y si falla conserva lo que había', async () => {
  const answers = [pageOf([1, 2], 'a', 4), pageOf([2, 3], 'b', 4), { status: 503, body: {} }, pageOf([4], null, 4)];
  const calls = fakeApi(() => answers.shift());
  await runSearch();
  const { round } = search.get();
  await loadMore();
  assert.deepEqual([ids(), search.get().round, search.get().next], [[1, 2, 3], round, 'b']);
  await loadMore();
  assert.deepEqual([ids(), search.get().more], [[1, 2, 3], 'failed']);
  await loadMore();
  assert.deepEqual([ids(), search.get().more, search.get().next], [[1, 2, 3, 4], 'idle', null]);
  await loadMore();
  assert.equal(calls.length, 4);
});

test('R177: una página de una búsqueda anterior se descarta', async () => {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  fakeApi(async ({ url }) => {
    if (url.includes('cursor=')) { await held; return pageOf([2]); }
    return url.includes('q=redes') ? pageOf([9]) : pageOf([1], 'a', 2);
  });
  await runSearch();
  const late = loadMore();
  filterBy({ q: 'redes' });
  await runSearch();
  release();
  await late;
  assert.deepEqual([ids(), search.get().more], [[9], 'idle']);
});

test('R178: al cambiar el horario se piden solo las cantidades, y la lista sigue donde estaba', async () => {
  const calls = fakeApi(({ url, body }) => (url.endsWith('/selectable')
    ? { body: body.candidateIds.map((subjectId) => ({ subjectId, total: 1, selectable: subjectId === 1 ? 1 : 0, blockedBy: subjectId === 1 ? null : 'SCHEDULE_CONFLICT' })) }
    : pageOf([1, 2])));
  await runSearch();
  const { round, results: [first] } = search.get();
  planner.set({ schedule: schedule(2) });
  await followSchedule();
  assert.deepEqual([calls.length, calls[1].url, calls[1].body], [2, '/api/v1/schedules/7/selectable', { candidateIds: [50, 1, 2] }]);
  assert.equal(ownCounts.get().counts.get(50).total, 1, 'la del horario va en la misma petición');
  assert.equal(search.get().round, round);
  assert.equal(search.get().results[0], first, 'la que no cambió es el mismo objeto');
  assert.deepEqual(search.get().results[1].counts, { total: 1, selectable: 0, blockedBy: 'SCHEDULE_CONFLICT' });
});

test('R178: solo hay que contar otra vez si cambian las materias, los grupos o las horas; no con un color ni con un nombre', () => {
  const before = { ...schedule(1), blocks: [{ id: 3, label: 'Trabajo', color: '#E8E8E8', day: 1, startHour: 7, endHour: 9 }] };
  const key = countingKey(before);
  const [block] = before.blocks;
  for (const same of [{ version: 9 }, { name: 'Otro' }, { entries: schedule(1, '#ABEBC6').entries }, { blocks: [{ ...block, label: 'Gimnasio', color: '#ABEBC6' }] }]) {
    assert.equal(countingKey({ ...before, ...same }), key);
  }
  for (const other of [{ id: 8 }, { entries: [] }, { entries: schedule(2).entries }, { ungrouped: [{ subject: { id: 9 } }] }, { blocks: [] }, { blocks: [{ ...block, endHour: 10 }] }, { maxCredits: 23 }]) {
    assert.notEqual(countingKey({ ...before, ...other }), key);
  }
});

test('R178: más de 500 materias se cuentan por partes', async () => {
  const calls = fakeApi(({ body }) => ({ body: body.candidateIds.map((subjectId) => ({ subjectId, total: 1, selectable: 1, blockedBy: null })) }));
  search.set({ status: 'ready', results: Array.from({ length: 501 }, (_, index) => item(index + 1, null)) });
  await followSchedule();
  assert.deepEqual(calls.map(({ body }) => body.candidateIds.length), [500, 1]);
  assert.ok(search.get().results.every(({ counts }) => counts.selectable === 1));
});

test('R163: con «que quepan», un cambio del horario vuelve a pedir lo cargado y lo reemplaza de una vez', async () => {
  const answers = [pageOf([1, 2], 'a', 3), pageOf([3], null, 3), pageOf([1, 3], 'b', 3), pageOf([4], null, 3)];
  const calls = fakeApi(() => answers.shift());
  filterBy({ fits: true });
  await runSearch();
  await loadMore();
  const { round } = search.get();
  planner.set({ schedule: schedule(2) });
  ownCounts.set({ counts: new Map([[50, { total: 1, selectable: 1, blockedBy: null }]]) });
  await followSchedule();
  assert.deepEqual([ids(), search.get().round, search.get().status], [[1, 3, 4], round, 'ready']);
  assert.ok(calls.slice(2).every(({ url }) => url.includes('limit=50') && url.includes('onlyCompatible=true')));
});

test('R163: quitar el último plan quita el tipo y lo dice; elegir uno quita las sedes que no tiene', () => {
  filterByPlan([10, 12]);
  filterBy({ types: ['INTRINSECA'], campusIds: [2] });
  filterByPlan([10]);
  assert.deepEqual([search.get().types, search.get().campusIds, search.get().dropped.map(({ id }) => id), search.get().droppedTypes], [['INTRINSECA'], [], [2], false]);
  filterByPlan([]);
  assert.deepEqual([search.get().types, search.get().droppedTypes], [[], true]);
  filterBy({ q: 'x' });
  assert.equal(search.get().droppedTypes, false);
});

test('R182: sin nada conocido se pregunta una vez; responder u omitir se recuerda', async () => {
  session.set({ user: null });
  await placeCareer(false);
  assert.equal(search.get().asking, true);
  skipCareer();
  assert.deepEqual([search.get().asking, readCareer()], [false, { plans: [], asked: true }]);
  assert.equal(await answerCareer(10), false);
  assert.deepEqual([search.get().studyPlanIds, readCareer()], [[10], { plans: [{ code: '020', number: null }], asked: true }]);
  localStorage.setItem('nexo.career', '{dañado');
  assert.deepEqual(readCareer(), { plans: [], asked: false });
});

test('R182: con cuenta se guarda en ella solo si no tenía, y el navegador no la recuerda', async () => {
  for (const [studyPlan, saved] of [[null, true], [{ id: 12 }, false]]) {
    session.set({ user: { id: `u${saved}` } });
    const calls = fakeApi(() => ({ body: { studyPlan } }));
    assert.equal(await answerCareer(10), saved);
    assert.deepEqual(calls.map(({ method }) => method), saved ? ['GET', 'PUT'] : ['GET']);
    assert.deepEqual(readCareer().plans, []);
  }
});

test('R176: la carrera recordada se pone, pero manda la dirección', async () => {
  rememberCareer({ plans: [{ code: '020', number: 335 }], asked: true });
  // Cada cuenta se consulta una sola vez: con otra persona se vuelve a mirar.
  const arrive = async (user, address) => {
    session.set({ user: { id: user } });
    fakeApi(() => ({ body: { studyPlan: null } }));
    search.set({ ...NO_FILTERS });
    const { given, search: filters } = read(address);
    if (given) applySearch(filters);
    await placeCareer(given);
    return search.get().studyPlanIds;
  };
  assert.deepEqual(await arrive('a', ''), [11]);
  assert.deepEqual(await arrive('b', '?plan=015'), [12]);
  assert.deepEqual(await arrive('c', '?q=redes'), []);
  assert.equal(search.get().asking, false);
});

test('R177: hay que elegir plan solo con una carrera completa que tiene varios vigentes', () => {
  const plan = (id, code, number, current = false) => ({ id, code, number, current });
  const plans = [plan(1, '098', null), plan(2, '098', 315, true), plan(3, '098', 313, true), plan(4, '098', 200), plan(5, '020', null), plan(6, '020', 335, true), plan(7, '020', 205), plan(8, '105', null)];
  assert.deepEqual(plansToChoose(plans, [1]).map(({ number }) => number), [313, 315]);
  for (const ids of [[], [2], [5], [8], [1, 5], [99]]) assert.deepEqual(plansToChoose(plans, ids), [], String(ids));
});
