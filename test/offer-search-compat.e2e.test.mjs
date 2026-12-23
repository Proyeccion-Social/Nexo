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
