// Compatibilidad de la búsqueda con un horario (HOR-02, RF-2.2), sobre el catálogo de demostración.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startApp, tokenFor } from './support/app.mjs';
import { createTestDatabase, insertStudent } from './support/database.mjs';

let database;
let app;
let sql;
let anon;
let semester;

before(async () => {
  database = await createTestDatabase();
  sql = database.executor;
  app = await startApp(sql);
  anon = app.client();
  semester = (await anon.get('/catalog/semesters')).body.find((s) => s.active);
});
after(async () => { await app?.app.close(); await database?.db.close(); });

async function student() {
  const id = await insertStudent(sql);
  return { id, api: app.client(await tokenFor(id)) };
}

/** Oferta completa del semestre activo, recorrida con el cursor. */
async function everything(api = anon, query = '') {
  const items = [];
  let cursor = null;
  do {
    const response = await api.get(`/catalog/subjects?limit=50&${query}${cursor ? `&cursor=${cursor}` : ''}`);
    assert.equal(response.status, 200, JSON.stringify(response.body));
    items.push(...response.body.items);
    cursor = response.body.nextCursor;
  } while (cursor);
  return items;
}
const ids = (items) => items.flatMap((item) => item.groups.map((group) => group.id)).sort((a, b) => a - b);
const overlaps = (a, b) => a.day === b.day && a.startHour < b.endHour && b.startHour < a.endHour;

/** Dos grupos de asignaturas distintas que no se cruzan entre sí ni con el bloque. */
async function plannedPair() {
  const all = await everything();
  const block = { day: 6, startHour: 14, endHour: 16 };
  const free = (group, others) => others.every((other) => group.sessions.every((s) => !overlaps(s, other)));
  const [first, ...rest] = all.filter((item) => free(item.groups[0], [block]) && item.groups.length > 1);
  const second = rest.find((item) => free(item.groups[0], first.groups[0].sessions));
  return { all, block, subjects: [first, second] };
}

async function savedSchedule(owner, subjects, block) {
  const { body } = await owner.api.post('/schedules', { name: 'Plan secreto' });
  for (const { groups } of subjects) {
    assert.equal((await owner.api.post(`/schedules/${body.id}/groups`, { groupId: groups[0].id })).status, 201);
  }
  if (block) assert.equal((await owner.api.post(`/schedules/${body.id}/blocks`, { label: 'Trabajo secreto', ...block })).status, 201);
  return body.id;
}

/** Lo que debe devolver la búsqueda: nada que se cruce, sin contar el grupo actual de la propia materia. */
function expected(all, subjects, blocks) {
  return ids(all.map((item) => {
    const busy = [...blocks, ...subjects.filter((s) => s.id !== item.id).flatMap((s) => s.groups[0].sessions)];
    return { ...item, groups: item.groups.filter((g) => g.sessions.every((s) => busy.every((b) => !overlaps(s, b)))) };
  }));
}

test('R030: un invitado envía sus grupos y bloques; 7-9 y 9-11 no se cruzan', async () => {
  const { all, block, subjects } = await plannedPair();
  const query = `groupIds=${subjects.map((s) => s.groups[0].id)}&blocks=${block.day}-${block.startHour}-${block.endHour}`;
  const result = await everything(anon, query);
  assert.deepEqual(ids(result), expected(all, subjects, [block]));
  assert.ok(ids(result).length < ids(all).length);
  // Cambiar de grupo una materia ya puesta: se compara con el resto, no con su grupo actual.
  assert.ok(result.find((item) => item.id === subjects[0].id).groups.some((g) => g.id === subjects[0].groups[0].id));
  const [edge] = subjects[0].groups[0].sessions;
  const touching = await everything(anon, `blocks=${edge.day}-${edge.endHour}-${edge.endHour + 1}`);
  assert.ok(ids(touching).includes(subjects[0].groups[0].id));
});

test('R030: con un horario guardado propio descarta sus grupos y bloques', async () => {
  const { all, block, subjects } = await plannedPair();
  const owner = await student();
  const id = await savedSchedule(owner, subjects, block);
  assert.deepEqual(ids(await everything(owner.api, `scheduleId=${id}`)), expected(all, subjects, [block]));
});

test('R030: coincide con los grupos CHOSEN y AVAILABLE de las dos rutas de grupos, en todas las materias', async () => {
  const { all, block, subjects } = await plannedPair();
  const owner = await student();
  const id = await savedSchedule(owner, subjects, block);
  const groupIds = subjects.map((s) => s.groups[0].id);
  const saved = await everything(owner.api, `scheduleId=${id}`);
  const guest = await everything(anon, `groupIds=${groupIds}&blocks=${block.day}-${block.startHour}-${block.endHour}`);
  let compared = 0;
  for (const item of all) {
    const options = await anon.post('/planner/options', { subjectId: item.id, groupIds, blocks: [block] });
    const stored = await owner.api.get(`/schedules/${id}/subjects/${item.id}/groups`);
    for (const [route, result] of [[options, guest], [stored, saved]]) {
      assert.equal(route.status, 200);
      const allowed = route.body.filter((g) => g.status !== 'BLOCKED').map((g) => g.id).sort((a, b) => a - b);
      assert.deepEqual(ids(result.filter((i) => i.id === item.id)), allowed, item.name);
      compared += route.body.length;
    }
  }
  assert.ok(compared > 100, String(compared));
});

test('R030: D060, la búsqueda solo mira horas: muestra lo que las rutas bloquean por créditos o por un cruce previo', async () => {
  const { block, subjects } = await plannedPair();
  const owner = await student();
  const id = await savedSchedule(owner, subjects, block);
  const shown = async () => ids(await everything(owner.api, `scheduleId=${id}`));
  const allowedOf = async (subjectId) => (await owner.api.get(`/schedules/${id}/subjects/${subjectId}/groups`)).body
    .filter((g) => g.status !== 'BLOCKED').map((g) => g.id);
  const other = (await everything(owner.api, `scheduleId=${id}`)).find((i) => !subjects.some((s) => s.id === i.id));

  // Tope de 21 créditos.
  const before = await shown();
  const credits = await sql.query('SELECT id, credits FROM subjects WHERE id = ANY($1::bigint[])',
    [[subjects[0].id, other.id]]);
  await sql.query('UPDATE subjects SET credits = 21 WHERE id = $1', [subjects[0].id]);
  await sql.query('UPDATE subjects SET credits = 3 WHERE id = $1', [other.id]);
  assert.deepEqual(await allowedOf(other.id), []);
  assert.deepEqual(await shown(), before);
  for (const row of credits) await sql.query('UPDATE subjects SET credits = $2 WHERE id = $1', [row.id, row.credits]);

  // Un cruce que llegó después, como al volver a importar la oferta.
  const [session] = subjects[0].groups[0].sessions;
  await sql.query(`INSERT INTO schedule_blocks (schedule_id, label, day, start_hour, end_hour, color)
    VALUES ($1, 'Cruce', $2, $3, $4, '#000000')`, [id, session.day, session.startHour, session.endHour]);
  const free = (await everything(owner.api, `scheduleId=${id}`)).find((i) => !subjects.some((s) => s.id === i.id));
  assert.ok(free.groups.length > 0);
  assert.deepEqual(await allowedOf(free.id), []);
});

test('R030: D060, en un semestre cerrado las rutas bloquean y la búsqueda de ese semestre filtra igual', async () => {
  const { subjects } = await plannedPair();
  const owner = await student();
  const id = await savedSchedule(owner, subjects);
  const closed = (await anon.get('/catalog/semesters')).body.find((s) => !s.active);
  await sql.query('UPDATE semesters SET active = FALSE');
  await sql.query('UPDATE semesters SET active = TRUE WHERE id = $1', [closed.id]);
  try {
    const result = await everything(owner.api, `semesterId=${semester.id}&scheduleId=${id}`);
    assert.ok(ids(result).length > 0);
    const options = await owner.api.get(`/schedules/${id}/subjects/${subjects[0].id}/groups`);
    assert.ok(options.body.every((g) => g.status !== 'AVAILABLE'));
  } finally {
    await sql.query('UPDATE semesters SET active = FALSE');
    await sql.query('UPDATE semesters SET active = TRUE WHERE id = $1', [semester.id]);
  }
});

test('R030: un horario ajeno o inexistente responde 404 igual; sin token válido, 401', async () => {
  const { subjects } = await plannedPair();
  const owner = await student();
  const id = await savedSchedule(owner, subjects);
  const stranger = await student();
  const foreign = await stranger.api.get(`/catalog/subjects?scheduleId=${id}`);
  const missing = await stranger.api.get('/catalog/subjects?scheduleId=999999');
  assert.deepEqual([foreign.status, foreign.body], [404, missing.body]);
  assert.equal(missing.status, 404);
  for (const client of [anon, app.client('no-es-un-token')]) {
    assert.equal((await client.get(`/catalog/subjects?scheduleId=${id}`)).status, 401);
  }
  // Un token vencido o inválido no impide una búsqueda normal.
  assert.equal((await app.client('no-es-un-token').get('/catalog/subjects')).status, 200);
  // El 404 va antes que cualquier 400, para no revelar nada del horario ajeno.
  const closed = (await anon.get('/catalog/semesters')).body.find((s) => !s.active);
  assert.equal((await stranger.api.get(`/catalog/subjects?scheduleId=${id}&semesterId=${closed.id}`)).status, 404);
  assert.equal((await owner.api.get(`/catalog/subjects?scheduleId=${id}&semesterId=${closed.id}`)).status, 400);
  assert.equal((await anon.get(`/catalog/subjects?groupIds=${subjects[0].groups[0].id}&semesterId=${closed.id}`)).status, 400);
  assert.equal((await owner.api.get(`/catalog/subjects?scheduleId=${id}&groupIds=1`)).status, 400);
  assert.equal((await owner.api.get(`/catalog/subjects?scheduleId=${id}&blocks=1-6-8`)).status, 400);
});

test('R031: la respuesta de un horario no revela su contenido y no se guarda en cachés', async () => {
  const { block, subjects } = await plannedPair();
  const owner = await student();
  const id = await savedSchedule(owner, subjects, block);
  const response = await owner.api.get(`/catalog/subjects?scheduleId=${id}`);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(Object.keys(response.body).sort(), ['items', 'nextCursor', 'semester', 'totals']);
  assert.doesNotMatch(JSON.stringify(response.body), /secreto|conflict|reason/i);
  assert.equal((await anon.get('/catalog/subjects')).headers.get('cache-control'), null);
});

test('R030: los filtros coinciden con el mismo cálculo hecho sobre toda la oferta', async () => {
  const all = await everything();
  const campus = all.flatMap((i) => i.groups).flatMap((g) => g.sessions).find((s) => s.campus).campus.id;
  const cases = [
    ['days=1,3', (g) => g.sessions.every((s) => [1, 3].includes(s.day))],
    ['bands=NOCHE', (g) => g.sessions.every((s) => s.startHour >= 18 && s.endHour <= 22)],
    [`campusId=${campus}`, (g) => g.sessions.some((s) => s.campus?.id === campus)],
    ['group=82', (g) => g.code.split('-')[1] === '82'],
    ['teacher=demo%2001', (g) => g.teacher.toLowerCase().includes('demo') && g.teacher.includes('01')],
  ];
  for (const [query, keeps] of cases) {
    const want = ids(all.map((i) => ({ ...i, groups: i.groups.filter((g) => g.sessions.length > 0 && keeps(g)) })));
    const response = await anon.get(`/catalog/subjects?limit=50&${query}`);
    assert.ok(want.length > 0, query);
    assert.equal(response.body.totals.groups, want.length, query);
    assert.deepEqual(ids(await everything(anon, query)), want, query);
  }
});

/** Cuántos grupos sirven según la ruta que da el estado de cada uno, que es con la que se compara todo lo demás. */
function countOf(options) {
  const reasons = new Set(options.map(({ blockedBy }) => blockedBy));
  const selectable = options.filter(({ status }) => status !== 'BLOCKED').length;
  return { total: options.length, selectable, blockedBy: selectable || !options.length ? null : [...reasons].find((code) => code !== 'SCHEDULE_CONFLICT') ?? 'SCHEDULE_CONFLICT' };
}
const byId = (items) => Object.fromEntries(items.map(({ id, counts }) => [id, counts]));

test('R174: la cantidad coincide con el estado de los grupos en todas las materias, con cuenta y sin ella', async () => {
  const { all, block, subjects } = await plannedPair();
  const owner = await student();
  const waiting = all.find((item) => !subjects.some(({ id }) => id === item.id));
  // Una materia de varios grupos cuyas horas no se cruzan entre sí: con un bloque en cada una no queda ningún grupo.
  const slots = (item) => [...new Map(item.groups.flatMap((g) => g.sessions).map(({ day, startHour, endHour }) => [`${day}-${startHour}-${endHour}`, { day, startHour, endHour }])).values()];
  const covered = all.map((item) => ({ item, busy: slots(item) })).find(({ item, busy }) => item.groups.length > 1 && item.groups.every((g) => g.sessions.length > 0)
    && busy.length <= 30 && busy.every((a, i) => busy.every((b, j) => i === j || !overlaps(a, b)))).busy;
  const candidateIds = all.map(({ id }) => id);
  const credits = await sql.query('SELECT id, credits FROM subjects WHERE id = ANY($1::bigint[])', [candidateIds]);
  const seen = new Set();
  // Vacío, con materias y bloque, con todas las horas de una materia ocupadas, y con tantos créditos que unas materias caben y otras no.
  for (const [chosen, blocks, heavy] of [[[], [], 0], [subjects, [block], 0], [[], covered, 0], [subjects, [block], 19]]) {
    if (heavy) await sql.query('UPDATE subjects SET credits = CASE WHEN id = $1 THEN $2::int WHEN id = $3 THEN 1 ELSE 1 + id % 2 END WHERE id = ANY($4::bigint[])', [subjects[0].id, heavy, subjects[1].id, candidateIds]);
    try {
      const id = await savedSchedule(owner, chosen);
      for (const slot of blocks) assert.equal((await owner.api.post(`/schedules/${id}/blocks`, { label: 'Ocupado', ...slot })).status, 201);
      assert.equal((await owner.api.post(`/schedules/${id}/subjects`, { subjectId: waiting.id })).status, 201);
      const guest = { groupIds: chosen.map(({ groups }) => groups[0].id), subjectIds: [waiting.id], blocks };
      const expected = {};
      for (const { id: subjectId } of all) {
        expected[subjectId] = countOf((await owner.api.get(`/schedules/${id}/subjects/${subjectId}/groups`)).body);
        assert.deepEqual(countOf((await anon.post('/planner/options', { ...guest, subjectId })).body), expected[subjectId]);
      }
      for (const { blockedBy } of Object.values(expected)) seen.add(blockedBy);
      const query = `counts=true&onlyCompatible=false&ungroupedIds=${waiting.id}${chosen.length ? `&groupIds=${guest.groupIds}` : ''}${blocks.length ? `&blocks=${blocks.map((b) => `${b.day}-${b.startHour}-${b.endHour}`)}` : ''}`;
      const [saved, sent] = [await everything(owner.api, `counts=true&onlyCompatible=false&scheduleId=${id}`), await everything(anon, query)];
      // Sin filtrar por compatibilidad salen las mismas materias y grupos que sin horario.
      for (const found of [saved, sent]) assert.deepEqual([found.map((item) => item.id), ids(found), byId(found)], [candidateIds, ids(all), expected]);
      // Las rutas que solo cuentan dicen lo mismo, en el orden en que se piden.
      const backwards = [...candidateIds].reverse();
      const routes = [await owner.api.post(`/schedules/${id}/selectable`, { candidateIds: backwards }), await anon.post('/planner/selectable', { ...guest, candidateIds: backwards })];
      for (const { status, body } of routes) assert.deepEqual([status, body], [200, backwards.map((subjectId) => ({ subjectId, ...expected[subjectId] }))]);
      await owner.api.del(`/schedules/${id}`);
    } finally {
      for (const row of credits) await sql.query('UPDATE subjects SET credits = $2 WHERE id = $1', [row.id, row.credits]);
    }
  }
  assert.deepEqual([...seen].sort(), ['CREDIT_LIMIT_EXCEEDED', 'SCHEDULE_CONFLICT', null], 'se probaron las dos razones');
});

test('R174: cuenta todos los grupos de la materia, aunque los filtros muestren menos', async () => {
  const { block, subjects } = await plannedPair();
  const [{ id, groups }] = subjects;
  const query = `subjectId=${id}&group=${groups[0].code}&blocks=${block.day}-${block.startHour}-${block.endHour}`;
  const [item] = (await anon.get(`/catalog/subjects?${query}&counts=true`)).body.items;
  assert.deepEqual([item.groups.length, item.counts.total], [1, groups.length]);
  assert.equal((await anon.get(`/catalog/subjects?${query}`)).body.items[0].counts, null);
});

test('R178: sin descartar grupos, la lista se sigue cargando después de cambiar el horario; si los descarta, no', async () => {
  const { all, block, subjects } = await plannedPair();
  const slot = `blocks=${block.day}-${block.startHour}-${block.endHour}`;
  const next = (query, cursor) => anon.get(`/catalog/subjects?limit=5&${query}&cursor=${cursor}`);
  const first = (await anon.get(`/catalog/subjects?limit=5&counts=true&onlyCompatible=false&${slot}`)).body;
  for (const query of [`counts=true&onlyCompatible=false&groupIds=${subjects[0].groups[0].id}`, 'onlyCompatible=true']) {
    const { status, body } = await next(query, first.nextCursor);
    assert.equal(status, 200, query);
    assert.deepEqual(body.items.map((item) => item.id), all.slice(5, 10).map((item) => item.id));
  }
  assert.equal((await next(slot, first.nextCursor)).status, 400);
});

test('R174: horario ajeno, 404; sin sesión, 401; y sin horario o con una lista inválida, 400', async () => {
  const { all, subjects } = await plannedPair();
  const [owner, stranger] = [await student(), await student()];
  const id = await savedSchedule(owner, subjects);
  const body = { candidateIds: [all[0].id] };
  for (const [api, status] of [[stranger.api, 404], [anon, 401]]) {
    assert.equal((await api.get(`/catalog/subjects?counts=true&scheduleId=${id}`)).status, status);
    assert.equal((await api.post(`/schedules/${id}/selectable`, body)).status, status);
  }
  assert.equal((await anon.get('/catalog/subjects?counts=true')).status, 400);
  // El semestre que no existe se dice antes que el horario que falta.
  assert.equal((await anon.get('/catalog/subjects?counts=true&semesterId=999999')).status, 404);
  assert.equal((await owner.api.get(`/catalog/subjects?scheduleId=${id}&ungroupedIds=${all[0].id}`)).status, 400);
  const guest = { groupIds: [] };
  for (const candidateIds of [undefined, [0], ['1'], [1, 1], Array.from({ length: 501 }, (_, index) => index + 1)]) {
    assert.equal((await owner.api.post(`/schedules/${id}/selectable`, { candidateIds })).status, 400);
    assert.equal((await anon.post('/planner/selectable', { ...guest, candidateIds })).status, 400);
  }
  assert.equal((await anon.post('/planner/selectable', { ...guest, candidateIds: Array.from({ length: 500 }, (_, index) => index + 1) })).status, 200);
  // Una materia sin grupos en el semestre no es un error: puede perderlos en una carga posterior.
  assert.deepEqual((await anon.post('/planner/selectable', { ...guest, candidateIds: [999999] })).body, [{ subjectId: 999999, total: 0, selectable: 0, blockedBy: null }]);
});

test('R174: Swagger documenta las rutas de la cuenta y los filtros nuevos', async () => {
  const { paths } = await (await fetch(`${app.baseUrl}/api-json`)).json();
  const codes = (path) => Object.keys(paths[`/api/v1/${path}`].post.responses);
  for (const code of ['200', '400', '404']) assert.ok(codes('planner/selectable').includes(code), code);
  for (const code of ['200', '400', '401', '404']) assert.ok(codes('schedules/{id}/selectable').includes(code), code);
  const names = paths['/api/v1/catalog/subjects'].get.parameters.map(({ name }) => name);
  for (const name of ['subjectId', 'onlyCompatible', 'counts', 'ungroupedIds']) assert.ok(names.includes(name), name);
});
