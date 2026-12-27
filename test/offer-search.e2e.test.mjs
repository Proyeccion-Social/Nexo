// Búsqueda de la oferta (HOR-02, RF-2.1) sobre un semestre propio, para controlar cada dato.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { importOffer } from '../dist/offer/offer-import.js';
import { startApp } from './support/app.mjs';
import { createTestDatabase } from './support/database.mjs';
import { place } from './support/offer.mjs';

const C40 = 'Sede Ingeniería (Calle 40)';
const MAC_A = 'Sede Macarena A';
const MAC_B = 'Sede Macarena B';
const TEC = 'Sede Tecnológica';

let database;
let app;
let sql;
let api;
const campus = {};
const plan = {};

const id = async (text, params) => Number((await sql.query(text, params))[0].id);

/** Asignatura en los planes dados ([código, tipo, semestre]) con grupos [código, docente, sesiones]. */
async function subject(code, name, plans, groups, semester = '2030-1') {
  const subjectId = await id('INSERT INTO subjects (internal_code, name, credits) VALUES ($1, $2, 3) RETURNING id', [code, name]);
  for (const [planCode, type, level] of plans) {
    await sql.query('INSERT INTO plan_subjects (study_plan_id, subject_id, elective_type, level) VALUES ($1, $2, $3, $4)',
      [plan[planCode], subjectId, type, level]);
  }
  for (const [group, teacher, sessions] of groups) {
    const groupId = await id(`INSERT INTO course_groups (semester_id, subject_id, code, teacher)
      SELECT id, $1, $2, $3 FROM semesters WHERE code = $4 RETURNING id`, [subjectId, group, teacher, semester]);
    for (const [day, start, end, place] of sessions) {
      await sql.query(`INSERT INTO course_sessions (group_id, day, start_hour, end_hour, campus_id, room)
        VALUES ($1, $2, $3, $4, $5, 'Aula')`, [groupId, day, start, end, place ? campus[place] : null]);
    }
  }
}

before(async () => {
  database = await createTestDatabase();
  sql = database.executor;
  app = await startApp(sql);
  api = app.client();
  for (const row of await sql.query('SELECT id, name FROM campuses')) campus[row.name] = Number(row.id);
  // Cada carrera queda como antes de cargarle planes por número: manda lo que se le registre aquí.
  await sql.query('DELETE FROM study_plans WHERE number IS NOT NULL');
  for (const row of await sql.query("SELECT id, code FROM study_plans WHERE number IS NULL")) plan[row.code] = Number(row.id);
  await sql.query('UPDATE semesters SET active = FALSE');
  await sql.query("INSERT INTO semesters (code, active) VALUES ('2030-1', TRUE)");

  await subject('S01', 'Cálculo Uno', [['020', 'NINGUNA', 1]], [
    ['020-81', 'José Gómez Pérez', [[1, 6, 8, C40], [3, 6, 8, C40]]],
    ['020-82', 'Ana Ruiz', [[2, 18, 20, C40], [4, 18, 20, C40]]],
    ['015-83', 'Luis Díaz', [[2, 11, 13, MAC_A], [4, 14, 16, MAC_B]]],
  ]);
  await subject('S02', 'Redes', [['020', 'INTRINSECA', 5]], [['578-1', 'María López', [[5, 10, 12, TEC], [6, 8, 10, null]]]]);
  await subject('S03', 'Optativa', [['020', 'EXTRINSECA', null]], [['020-1~abc123', 'Ana Ruiz', [[1, 7, 9, C40]]]]);
  await subject('S04', 'Sin Horario', [['020', null, null]], [['020-S1a2b3c', 'POR ASIGNAR', []]]);
  await subject('S05', 'Redes', [['015', 'NINGUNA', 1]], [['015-81', 'Pedro Gil', [[3, 18, 22, C40]]]]);
  await subject('S06', 'Bases', [['020', 'NINGUNA', 2]], [['020-5', 'Ana Ruiz', [[6, 11, 13, C40]]]]);
  await subject('S07', 'Zoología', [['007', null, null]], [['007-1', 'x', [[1, 10, 12, C40]]]]);
  await subject('S08', 'Álgebra', [['007', null, null]], [['007-1', 'x', [[1, 10, 12, C40]]]]);
});
after(async () => { await app?.app.close(); await database?.db.close(); });

const search = async (query = '') => {
  const response = await api.get(`/catalog/subjects${query && `?${query}`}`);
  assert.equal(response.status, 200, JSON.stringify(response.body));
  return response.body;
};
/** «materia:grupo» de todo lo que devuelve una búsqueda de una sola página. */
const found = async (query) => (await search(`limit=50&${query}`)).items
  .flatMap((item) => item.groups.map((group) => `${item.internalCode}:${group.code}`)).sort();

async function walk(query, limit) {
  const pages = [];
  let cursor = null;
  do {
    const page = await search(`${query}&limit=${limit}${cursor ? `&cursor=${cursor}` : ''}`);
    pages.push(page);
    cursor = page.nextCursor;
  } while (cursor);
  return pages;
}

test('R029 HOR-02: el cursor recorre todas las materias una vez y los totales cubren toda la búsqueda', async () => {
  for (const query of ['', `studyPlanId=${plan['020']}`]) {
    const all = await search(`limit=50&${query}`);
    assert.equal(all.nextCursor, null);
    assert.equal(all.semester.code, '2030-1');
    assert.deepEqual(all.totals, { subjects: all.items.length, groups: all.items.flatMap((i) => i.groups).length });
    const pages = await walk(query, 2);
    assert.deepEqual(pages.flatMap((page) => page.items.map((i) => i.id)), all.items.map((i) => i.id));
    assert.ok(pages.every((page) => page.items.length <= 2));
    for (const page of pages) assert.deepEqual(page.totals, all.totals);
  }
  assert.equal((await search(`studyPlanId=${plan['020']}`)).totals.subjects, 5);
});

test('R029: sin resultados responde 200 con totales en cero y sin cursor', async () => {
  const empty = await search('q=noexiste');
  assert.deepEqual([empty.items, empty.totals, empty.nextCursor], [[], { subjects: 0, groups: 0 }, null]);
});

test('R029: un cursor mal formado, de otros filtros o de otro semestre responde 400', async () => {
  const { nextCursor } = await search('limit=2');
  assert.ok(nextCursor);
  const other = await id("SELECT id FROM semesters WHERE code = '2027-1'");
  for (const query of ['cursor=abc', `cursor=${nextCursor}&days=1`, `cursor=${nextCursor}&semesterId=${other}`]) {
    assert.equal((await api.get(`/catalog/subjects?${query}`)).status, 400, query);
  }
  // Uno de la versión anterior seguiría en un lugar equivocado: antes un plan sin semestres se ordenaba distinto.
  const [, ...rest] = JSON.parse(Buffer.from(nextCursor, 'base64url'));
  const old = Buffer.from(JSON.stringify([2, ...rest])).toString('base64url');
  assert.equal((await api.get(`/catalog/subjects?cursor=${old}`)).status, 400);
  // El tamaño de página no es un filtro.
  assert.equal((await api.get(`/catalog/subjects?cursor=${nextCursor}&limit=50`)).status, 200);
});

test('R030: días exige que todas las sesiones caigan en los días elegidos', async () => {
  assert.deepEqual(await found('days=2,4'), ['S01:015-83', 'S01:020-82']);
  assert.deepEqual(await found('days=2'), []);
});

test('R030: franjas; una sesión de 11 a 13 solo cabe con mañana y tarde', async () => {
  assert.ok(!(await found('bands=MANANA')).includes('S01:015-83'));
  assert.ok((await found('bands=MANANA,TARDE')).includes('S01:015-83'));
  assert.deepEqual(await found('bands=NOCHE'), ['S01:020-82', 'S05:015-81']);
});

test('R030: un grupo sin sesiones no cumple los filtros de días ni de franja', async () => {
  assert.ok((await found('')).includes('S04:020-S1a2b3c'));
  for (const query of ['days=1,2,3,4,5,6,7', 'bands=MANANA,TARDE,NOCHE']) {
    assert.ok(!(await found(query)).includes('S04:020-S1a2b3c'), query);
  }
});

test('R030: docente en cualquier orden, sin tildes ni mayúsculas', async () => {
  assert.deepEqual(await found('teacher=gomez%20JOSE'), ['S01:020-81']);
  assert.deepEqual(await found(`teacher=${encodeURIComponent('PÉREZ gómez')}`), ['S01:020-81']);
  assert.deepEqual(await found('teacher=%25'), []);
});

test('R030: grupo por código completo o por número en cualquier proyecto, sin el sufijo de la carga', async () => {
  assert.deepEqual(await found('group=020-81'), ['S01:020-81']);
  assert.deepEqual(await found('group=81'), ['S01:020-81', 'S05:015-81']);
  assert.deepEqual(await found('group=020-1'), ['S03:020-1~abc123']);
  assert.deepEqual(await found('group=020-S1a2b3c'), ['S04:020-S1a2b3c']);
});

test('R030: facultad del proyecto que ofrece el grupo, no la de la sede', async () => {
  assert.deepEqual(await found(`faculty=${encodeURIComponent('Facultad Tecnológica')}`), ['S02:578-1']);
  assert.deepEqual(await found('faculty=otra'), []);
});

test('R030 RF-2.4: el tipo es respecto del plan, sin dato no cumple ninguno y sin plan responde 400', async () => {
  const codes = async (type) => (await search(`studyPlanId=${plan['020']}&type=${type}`)).items.map((i) => i.internalCode);
  assert.deepEqual(await codes('OBLIGATORIA'), ['S01', 'S06']);
  assert.deepEqual(await codes('INTRINSECA'), ['S02']);
  assert.deepEqual(await codes('EXTRINSECA'), ['S03']);
  assert.equal((await api.get('/catalog/subjects?type=INTRINSECA')).status, 400);
});

test('R030: con varios tipos o facultades basta con uno, y con materias elegidas solo salen esas', async () => {
  const codes = async (query) => (await search(query)).items.map((i) => i.internalCode).sort();
  const inPlan = `studyPlanId=${plan['020']}`;
  assert.deepEqual(await codes(`${inPlan}&type=INTRINSECA,EXTRINSECA`), ['S02', 'S03']);
  assert.deepEqual(await codes(`${inPlan}&type=PROPEDEUTICA,OBLIGATORIA`), ['S01', 'S06']);
  const [engineering, technological] = ['Facultad de Ingeniería', 'Facultad Tecnológica'].map(encodeURIComponent);
  const only = async (faculty) => found(`faculty=${faculty}`);
  assert.deepEqual(await only(`${engineering},${technological}`), [...await only(engineering), ...await only(technological)].sort());
  assert.ok((await only(engineering)).length > 0);
  const [first, second] = await Promise.all(['S01', 'S02'].map((code) => id('SELECT id FROM subjects WHERE internal_code = $1', [code])));
  assert.deepEqual(await codes(`subjectId=${first},${second}`), ['S01', 'S02']);
  assert.deepEqual(await found(`subjectId=${first}&days=2,4`), ['S01:015-83', 'S01:020-82']);
  assert.deepEqual(await codes('subjectId=999999'), []);
  // El orden en que se escriben no cambia la búsqueda.
  const { nextCursor } = await search(`${inPlan}&type=INTRINSECA,OBLIGATORIA&limit=1`);
  assert.equal((await api.get(`/catalog/subjects?${inPlan}&type=OBLIGATORIA,INTRINSECA&limit=1&cursor=${nextCursor}`)).status, 200);
});

test('R030: los filtros de grupo se cumplen en un mismo grupo y solo se muestran los que cumplen', async () => {
  // Cálculo Uno tiene a Ana Ruiz y tiene clase el lunes, pero en grupos distintos.
  assert.deepEqual(await found('teacher=ruiz&days=1'), ['S03:020-1~abc123']);
  assert.deepEqual(await found(`teacher=ruiz&campusId=${campus[C40]}&bands=NOCHE`), ['S01:020-82']);
  const filtered = await search(`teacher=ruiz&bands=NOCHE`);
  assert.deepEqual(filtered.totals, { subjects: 1, groups: 1 });
});

test('R031: la misma URL repite la misma búsqueda', async () => {
  const query = `studyPlanId=${plan['020']}&days=1,3&bands=MANANA&limit=1`;
  assert.deepEqual(await search(query), await search(query));
});

test('R033 RF-2.6: con plan, por semestre, luego electivas y al final sin semestre', async () => {
  const { items } = await search(`studyPlanId=${plan['020']}`);
  assert.deepEqual(items.map((i) => [i.name, i.level, i.electiveType]), [
    ['Cálculo Uno', 1, 'NINGUNA'], ['Bases', 2, 'NINGUNA'], ['Optativa', null, 'EXTRINSECA'], ['Redes', 5, 'INTRINSECA'],
    ['Sin Horario', null, null]]);
});

test('R177: cada materia dice su semestre, si es electiva o si no tiene semestre; sin un solo plan no dice nada', async () => {
  const sections = async (query) => (await search(`limit=50&${query}`)).items.map((i) => i.section);
  assert.deepEqual(await sections(`studyPlanId=${plan['020']}`), [1, 2, 'ELECTIVES', 'ELECTIVES', 'UNPLACED']);
  assert.deepEqual(await sections(`studyPlanId=${plan['020']}&q=horario`), ['UNPLACED'], 'no depende de lo que se encuentre');
  for (const query of ['', `studyPlanId=${plan['020']},${plan['015']}`, `studyPlanId=${plan['007']}`]) {
    assert.deepEqual([...new Set(await sections(query))], [null], query);
  }
});

test('R033: lo que solo está en otros planes de la carrera va al final y se distingue de lo que no tiene semestre', async () => {
  const add = (number, current) => id("INSERT INTO study_plans (code, name, faculty, number, is_current) VALUES ('020', 'Sistemas', 'Ingeniería', $1, $2) RETURNING id", [number, current]);
  const [now, before] = [await add(335, true), await add(205, false)];
  const put = (planId, code, type, level) => sql.query('INSERT INTO plan_subjects (study_plan_id, subject_id, elective_type, level) SELECT $1, id, $3, $4 FROM subjects WHERE internal_code = $2', [planId, code, type, level]);
  await put(now, 'S01', 'NINGUNA', 1);
  await put(now, 'S02', 'INTRINSECA', 5);
  await put(now, 'S03', null, null);
  await put(before, 'S01', 'NINGUNA', 2);
  await put(before, 'S06', 'NINGUNA', 2);
  const rows = async (query) => (await walk(`studyPlanId=${query}`, 2)).flatMap((page) => page.items).map((i) => [i.internalCode, i.section, i.outsidePlan]);
  try {
    // La S04 la ofrece la carrera y no está en ningún plan: no es de planes anteriores.
    assert.deepEqual(await rows(plan['020']), [['S01', 1, false], ['S02', 'ELECTIVES', false], ['S03', 'UNPLACED', false], ['S04', 'UNPLACED', false], ['S06', 'UNPLACED', true]]);
    assert.deepEqual(await rows(`${plan['020']}&q=bases`), [['S06', 'UNPLACED', true]], 'se encuentra al buscarla');
    for (const query of [now, before, `${plan['020']},${plan['015']}`]) assert.ok((await rows(query)).every(([, , outside]) => outside === false), String(query));
    for (const current of [true, false]) {
      await sql.query('UPDATE study_plans SET is_current = $2 WHERE id = ANY($1)', [[now, before], current]);
      const all = await rows(plan['020']);
      assert.ok(all.length === 5 && all.every(([, section, outside]) => section === null && outside === false), current ? 'varios vigentes' : 'ninguno vigente');
    }
  } finally {
    await sql.query('DELETE FROM study_plans WHERE id = ANY($1)', [[now, before]]);
  }
});

test('R177: un plan sin semestres registrados sale por nombre, también con electivas, y sus páginas no repiten nada', async () => {
  const planId = await id("INSERT INTO study_plans (code, name, faculty, number) VALUES ('020', 'Sistemas', 'Ingeniería', 500) RETURNING id");
  await sql.query(`INSERT INTO plan_subjects (study_plan_id, subject_id, elective_type) SELECT $1, id, CASE internal_code WHEN 'S01' THEN 'NINGUNA' ELSE 'INTRINSECA' END
    FROM subjects WHERE internal_code IN ('S01', 'S02', 'S06')`, [planId]);
  try {
    const items = (await walk(`studyPlanId=${planId}`, 1)).flatMap((page) => page.items);
    assert.deepEqual(items.map((i) => [i.name, i.section]), [['Bases', null], ['Cálculo Uno', null], ['Redes', null]]);
  } finally {
    await sql.query('DELETE FROM study_plans WHERE id = $1', [planId]);
  }
});

test('R033: sin semestres registrados en el plan, o sin plan, se ordena por nombre', async () => {
  const names = async (query) => (await search(query)).items.map((i) => i.name);
  assert.deepEqual(await names(`studyPlanId=${plan['007']}`), ['Álgebra', 'Zoología']);
  assert.deepEqual(await names(''), ['Álgebra', 'Bases', 'Cálculo Uno', 'Optativa', 'Redes', 'Redes', 'Sin Horario', 'Zoología']);
});

test('R033: las homónimas se distinguen por el código y por el proyecto de cada grupo', async () => {
  const { items } = await search('q=redes');
  assert.deepEqual(items.map((i) => i.internalCode), ['S02', 'S05']);
  assert.deepEqual(items.map((i) => i.groups[0].project.code), ['578', '015']);
  assert.deepEqual(items[1].groups[0].project,
    { code: '015', name: 'Ingeniería Industrial', faculty: 'Facultad de Ingeniería' });
});

test('R034: al filtrar por sede cada sesión dice si es de ella, de otra o sin sede', async () => {
  const statuses = async (place, group) => (await search(`campusId=${campus[place]}&group=${group}`))
    .items[0].groups[0].sessions.map((s) => s.campusStatus);
  assert.deepEqual(await statuses(MAC_A, '015-83'), ['REQUESTED', 'OTHER']);
  assert.deepEqual(await statuses(MAC_B, '015-83'), ['OTHER', 'REQUESTED']);
  assert.deepEqual(await statuses(TEC, '578-1'), ['REQUESTED', 'UNKNOWN']);
  assert.deepEqual((await search('group=578-1')).items[0].groups[0].sessions.map((s) => s.campusStatus), [null, null]);
});

test('R014: una materia cargada desde los PDF no tiene tipo registrado', async () => {
  await importOffer(sql, '2031-1', [{ codigo: 'P01', nombre: 'DESDE PDF', facultad: 'Ingenieria', carrera: 'SISTEMAS',
    carrera_codigo: '020', grupos: [{ grupo: '020-81', docente: 'X',
      horarios: [{ dia: 'LUNES', horaInicio: 6, horaFin: 8, ...place('MACARENA - B', 'BLOQUE 1', 'AULA 1') }] }] }], false);
  const semester = await id("SELECT id FROM semesters WHERE code = '2031-1'");
  const result = await search(`semesterId=${semester}&studyPlanId=${plan['020']}&campusId=${campus[MAC_B]}`);
  assert.deepEqual(result.items.map((i) => [i.internalCode, i.electiveType]), [['P01', null]]);
});

/** Resultado que no pasa por la búsqueda: grupos con una clase en alguna de esas sedes, de materias de esas filas. */
const apart = async (planIds, campusIds) => (await sql.query(`SELECT DISTINCT s.internal_code || ':' || g.code AS found
  FROM plan_subjects ps JOIN subjects s ON s.id = ps.subject_id JOIN course_groups g ON g.subject_id = s.id JOIN semesters x ON x.id = g.semester_id
  WHERE x.active AND ps.study_plan_id = ANY($1::bigint[])
    AND EXISTS (SELECT 1 FROM course_sessions c WHERE c.group_id = g.id AND c.campus_id = ANY($2::bigint[]))`, [planIds, campusIds]))
  .map((row) => row.found).sort();

test('R165: varias sedes traen los grupos con una clase en cualquiera, y solo la de otra se marca así', async () => {
  const query = `campusId=${campus[MAC_A]},${campus[TEC]}`;
  assert.deepEqual(await found(query), ['S01:015-83', 'S02:578-1']);
  assert.deepEqual(await found(`campusId=${campus[TEC]},${campus[MAC_A]}`), await found(query));
  const statuses = async (sedes) => (await search(`campusId=${sedes.map((name) => campus[name]).join(',')}&group=015-83`)).items[0].groups[0].sessions.map((s) => s.campusStatus);
  assert.deepEqual(await statuses([MAC_A, MAC_B]), ['REQUESTED', 'REQUESTED']);
  assert.deepEqual(await statuses([MAC_A, C40]), ['REQUESTED', 'OTHER']);
});

test('R165: dos planes que comparten una materia la traen una vez, con todos sus grupos', async () => {
  const [{ id: shared }] = await sql.query("SELECT id FROM subjects WHERE internal_code = 'S02'");
  await sql.query("INSERT INTO plan_subjects (study_plan_id, subject_id, elective_type, level) VALUES ($1, $2, 'NINGUNA', 5)", [plan['015'], shared]);
  try {
    const both = await search(`limit=50&studyPlanId=${plan['020']},${plan['015']}`);
    assert.deepEqual(both.items.map((i) => i.internalCode), ['S06', 'S01', 'S03', 'S02', 'S05', 'S04']);
    assert.deepEqual(both.totals, { subjects: 6, groups: 8 });
    // Es electiva en una y obligatoria en la otra: no tiene un tipo, y se encuentra con los dos.
    const item = both.items.find((i) => i.internalCode === 'S02');
    assert.deepEqual([item.electiveType, item.level, item.groups.length], [null, 5, 1]);
    for (const type of ['OBLIGATORIA', 'INTRINSECA']) assert.ok((await found(`studyPlanId=${plan['020']},${plan['015']}&type=${type}`)).includes('S02:578-1'), type);
    assert.ok(!(await found(`studyPlanId=${plan['020']},${plan['015']}&type=EXTRINSECA`)).includes('S02:578-1'));
  } finally {
    await sql.query('DELETE FROM plan_subjects WHERE study_plan_id = $1 AND subject_id = $2', [plan['015'], shared]);
  }
});

test('R165: con varias sedes y varios planes, recorrer las páginas da cada materia una vez y todo lo que cumple', async () => {
  const plans = [plan['020'], plan['015'], plan['007']];
  const campuses = [campus[C40], campus[MAC_B], campus[TEC]];
  const query = `studyPlanId=${plans}&campusId=${campuses}`;
  const expected = await apart(plans, campuses);
  assert.ok(expected.length > 5);
  const pages = await walk(query, 2);
  const items = pages.flatMap((page) => page.items);
  assert.ok(pages.length > 2);
  assert.equal(new Set(items.map((i) => i.id)).size, items.length);
  assert.deepEqual(items.flatMap((i) => i.groups.map((g) => `${i.internalCode}:${g.code}`)).sort(), expected);
  for (const page of pages) assert.deepEqual(page.totals, { subjects: items.length, groups: expected.length });
  // El orden en que se escriben no cambia la búsqueda, así que el cursor sigue sirviendo.
  assert.equal((await api.get(`/catalog/subjects?limit=2&studyPlanId=${[...plans].reverse()}&campusId=${[...campuses].reverse()}&cursor=${pages[0].nextCursor}`)).status, 200);
  assert.equal((await api.get(`/catalog/subjects?limit=2&studyPlanId=${plans.slice(1)}&campusId=${campuses}&cursor=${pages[0].nextCursor}`)).status, 400);
});

test('R165: la carrera completa suma sus planes, y un plan por su número trae solo los suyos', async () => {
  const numbered = async (number, ...codes) => {
    const planId = await id("INSERT INTO study_plans (code, name, faculty, number) VALUES ('020', 'Sistemas', 'Ingeniería', $1) RETURNING id", [number]);
    await sql.query("INSERT INTO plan_subjects (study_plan_id, subject_id, elective_type, level) SELECT $1, id, 'NINGUNA', 1 FROM subjects WHERE internal_code = ANY($2::text[])", [planId, codes]);
    return planId;
  };
  const [old, recent] = [await numbered(205, 'S07', 'S01'), await numbered(335, 'S05', 'S01', '1001')];
  try {
    const codes = async (...ids) => (await search(`limit=50&studyPlanId=${ids}`)).items.map((i) => i.internalCode).sort();
    // La 1001 no se ofrece en este semestre.
    assert.deepEqual(await codes(recent), ['S01', 'S05']);
    assert.deepEqual(await codes(old), ['S01', 'S07']);
    assert.deepEqual(await codes(old, recent), ['S01', 'S05', 'S07']);
    assert.deepEqual(await codes(plan['020']), ['S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07']);
    assert.equal((await search(`studyPlanId=${plan['020']}`)).totals.subjects, 7);
  } finally {
    await sql.query('DELETE FROM study_plans WHERE number IS NOT NULL');
  }
});

test('R030: parámetros inválidos responden 400 y un semestre inexistente 404', async () => {
  for (const query of ['days=8', 'days=1&days=2', 'bands=DIA', 'type=NINGUNA', 'blocks=1-9-9', 'blocks=1-10-8',
    'groupIds=999999', 'teacher=', 'campusId=1&campusId=2', 'campusId=1,1', 'studyPlanId=1,a', 'studyPlanId=', 'otro=1', 'counts=true', 'counts=1', 'subjectId=0', 'faculty=a,a']) {
    assert.equal((await api.get(`/catalog/subjects?${query}`)).status, 400, query);
  }
  assert.equal((await api.get('/catalog/subjects?semesterId=999999')).status, 404);
});
