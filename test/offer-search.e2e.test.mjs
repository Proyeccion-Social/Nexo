// Búsqueda de la oferta (HOR-02, RF-2.1) sobre un semestre propio, para controlar cada dato.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { importOffer } from '../dist/offer/offer-import.js';
import { startApp } from './support/app.mjs';
import { createTestDatabase } from './support/database.mjs';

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
  for (const row of await sql.query("SELECT id, code FROM study_plans WHERE version = 'NUEVO'")) plan[row.code] = Number(row.id);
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
      horarios: [{ dia: 'LUNES', horaInicio: 6, horaFin: 8, ubicacion: 'MACARENA - B AULA 1' }] }] }], false);
  const semester = await id("SELECT id FROM semesters WHERE code = '2031-1'");
  const result = await search(`semesterId=${semester}&studyPlanId=${plan['020']}&campusId=${campus[MAC_B]}`);
  assert.deepEqual(result.items.map((i) => [i.internalCode, i.electiveType]), [['P01', null]]);
});

test('R030: parámetros inválidos responden 400 y un semestre inexistente 404', async () => {
  for (const query of ['days=8', 'days=1&days=2', 'bands=DIA', 'type=NINGUNA', 'blocks=1-9-9', 'blocks=1-10-8',
    'groupIds=999999', 'teacher=', 'campusId=1&campusId=2', 'otro=1']) {
    assert.equal((await api.get(`/catalog/subjects?${query}`)).status, 400, query);
  }
  assert.equal((await api.get('/catalog/subjects?semesterId=999999')).status, 404);
});
