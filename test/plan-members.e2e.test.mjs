// Qué materias tiene un plan o una carrera, con qué tipo, semestre y prerrequisitos (D170). Cada fila de su tabla tiene un caso.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startApp, tokenFor } from './support/app.mjs';
import { createTestDatabase, insertStudent } from './support/database.mjs';

let database;
let sql;
let app;

before(async () => {
  database = await createTestDatabase();
  sql = database.executor;
  app = await startApp(sql);
  await sql.query(`INSERT INTO subjects (internal_code, name, credits)
    SELECT 'R' || letter, 'Materia ' || letter, 3 FROM unnest(ARRAY['A', 'B', 'C', 'D', 'E', 'F']) AS letter`);
  await sql.query(`INSERT INTO course_groups (semester_id, subject_id, code, teacher)
    SELECT x.id, s.id, '901-1', 'X' FROM semesters x, subjects s WHERE x.active AND s.internal_code LIKE 'R%' AND length(s.internal_code) = 2`);
  // Los horarios le asignan a la carrera todas menos la F.
  await plan('901', null, { A: [], B: [], C: [], D: [], E: [] });
  await plan('901', 10, { B: ['INTRINSECA', 3], A: ['NINGUNA', 1], C: ['NINGUNA', 2, ['A']] });
  await plan('901', 20, { A: ['NINGUNA', 2], B: ['NINGUNA', 3], C: ['NINGUNA', 2, ['B']], D: ['EXTRINSECA', null, ['A', 'B']], F: ['PROPEDEUTICA', 7] });
  // Cargada antes de que existieran los planes por número.
  await plan('902', null, { C: ['NINGUNA', 1], A: ['NINGUNA', 2, ['C']], B: [] });
});
after(async () => { await app?.app.close(); await database?.db.close(); });

const ids = new Map();
/** Crea un plan con sus materias: letra a `[tipo, semestre, prerrequisitos]`. */
async function plan(code, number, subjects) {
  const [{ id }] = await sql.query("INSERT INTO study_plans (code, name, faculty, number) VALUES ($1, $3, 'Pruebas', $2) RETURNING id::int AS id", [code, number, `Carrera ${code}`]);
  ids.set(`${code}-${number ?? ''}`, id);
  for (const [letter, [type = null, level = null]] of Object.entries(subjects)) {
    await sql.query("INSERT INTO plan_subjects (study_plan_id, subject_id, elective_type, level) SELECT $1, id, $3, $4 FROM subjects WHERE internal_code = 'R' || $2", [id, letter, type, level]);
  }
  for (const [letter, [, , required = []]] of Object.entries(subjects)) {
    for (const other of required) {
      await sql.query("INSERT INTO plan_prerequisites SELECT $1, s.id, q.id FROM subjects s, subjects q WHERE s.internal_code = 'R' || $2 AND q.internal_code = 'R' || $3", [id, letter, other]);
    }
  }
}
const setCurrent = async (...numbers) => sql.query("UPDATE study_plans SET is_current = number = ANY($1::int[]) WHERE code = '901' AND number IS NOT NULL", [numbers]);
/** `[letra, tipo, semestre, prerrequisitos]` de cada materia, en el orden en que salen. */
async function subjects(key) {
  const { status, body } = await app.client().get(`/catalog/study-plans/${ids.get(key)}/subjects`);
  assert.equal(status, 200);
  return body.map((item) => [item.internalCode.slice(1), item.electiveType, item.level, item.prerequisites.map((other) => other.internalCode.slice(1)).join('')]);
}
const search = async (keys, query = '') => {
  const { status, body } = await app.client().get(`/catalog/subjects?limit=50&studyPlanId=${keys.map((key) => ids.get(key)).join(',')}${query}`);
  assert.equal(status, 200, JSON.stringify(body));
  return body.items.map((item) => [item.internalCode.slice(1), item.electiveType, item.level]);
};
const withoutPrerequisites = (rows) => rows.map((row) => row.slice(0, 3));

test('R165: un plan por su número trae solo lo suyo, por semestre', async () => {
  const expected = [['A', 'NINGUNA', 1, ''], ['C', 'NINGUNA', 2, 'A'], ['B', 'INTRINSECA', 3, '']];
  assert.deepEqual(await subjects('901-10'), expected);
  assert.deepEqual(await search(['901-10']), withoutPrerequisites(expected));
});

test('R165: una carrera con un solo plan vigente toma sus datos, y lo que no está en él va al final', async () => {
  await setCurrent(10);
  const expected = [['A', 'NINGUNA', 1, ''], ['C', 'NINGUNA', 2, 'A'], ['B', 'INTRINSECA', 3, ''],
    // La E solo la trae la fila de la carrera, que no dice tipo ni semestre. Lo del plan 20, que no es el vigente, va después (R033).
    ['E', null, null, ''], ['D', 'EXTRINSECA', null, 'AB'], ['F', 'PROPEDEUTICA', 7, '']];
  assert.deepEqual(await subjects('901-'), expected);
  assert.deepEqual(await search(['901-']), withoutPrerequisites(expected));
});

test('R165: sin un único plan vigente, por nombre y solo con los datos en los que coinciden', async () => {
  const expected = [['A', 'NINGUNA', null, ''], ['B', null, 3, ''], ['C', 'NINGUNA', 2, ''], ['D', 'EXTRINSECA', null, 'AB'],
    ['E', null, null, ''], ['F', 'PROPEDEUTICA', 7, '']];
  for (const current of [[], [10, 20]]) {
    await setCurrent(...current);
    assert.deepEqual(await subjects('901-'), expected, `${current.length} vigentes`);
    assert.deepEqual(await search(['901-']), withoutPrerequisites(expected));
  }
});

test('R165: una carrera que aún no tiene planes con número usa lo que se le cargó', async () => {
  const expected = [['C', 'NINGUNA', 1, ''], ['A', 'NINGUNA', 2, 'C'], ['B', null, null, '']];
  assert.deepEqual(await subjects('902-'), expected);
  assert.deepEqual(await search(['902-']), withoutPrerequisites(expected));
});

test('R165: con dos opciones, por nombre y solo con lo que coincide; el tipo se encuentra en cualquiera', async () => {
  await setCurrent(10);
  const both = [['A', 'NINGUNA', null], ['B', null, 3], ['C', 'NINGUNA', 2], ['D', 'EXTRINSECA', null], ['F', 'PROPEDEUTICA', 7]];
  assert.deepEqual(await search(['901-10', '901-20']), both);
  assert.deepEqual(await search(['901-20', '901-10']), both);
  const byType = async (type) => (await search(['901-10', '901-20'], `&type=${type}`)).map(([letter]) => letter).join('');
  assert.deepEqual([await byType('OBLIGATORIA'), await byType('INTRINSECA'), await byType('EXTRINSECA'), await byType('PROPEDEUTICA')], ['ABC', 'B', 'D', 'F']);
  // La carrera y uno de sus planes son dos opciones, y no repiten nada.
  assert.deepEqual((await search(['901-', '901-10'])).map(([letter]) => letter).join(''), 'ABCDEF');
  // La fila de la 902 no opina: el plan 10 trae esas tres materias.
  assert.deepEqual(await search(['901-10', '902-']), [['A', 'NINGUNA', 1], ['B', 'INTRINSECA', 3], ['C', 'NINGUNA', 2]]);
});

test('R014: la lista común decide solo donde ningún plan habla de la materia', async () => {
  await setCurrent(10);
  await sql.query("UPDATE subjects SET common_elective = TRUE WHERE internal_code IN ('RB', 'RE', 'RF')");
  try {
    const types = async (key) => Object.fromEntries((await subjects(key)).map(([letter, type]) => [letter, type]));
    assert.deepEqual(await types('901-10'), { A: 'NINGUNA', B: 'INTRINSECA', C: 'NINGUNA' });
    // La E solo llega por los horarios; la B y la F tienen el tipo que dice su plan.
    assert.deepEqual(await types('901-'), { A: 'NINGUNA', B: 'INTRINSECA', C: 'NINGUNA', D: 'EXTRINSECA', E: 'EXTRINSECA', F: 'PROPEDEUTICA' });
    assert.deepEqual(await types('902-'), { A: 'NINGUNA', B: 'EXTRINSECA', C: 'NINGUNA' });
    // Un tipo vacío en un plan con número se respeta.
    await sql.query("UPDATE plan_subjects SET elective_type = NULL WHERE study_plan_id = $1 AND subject_id = (SELECT id FROM subjects WHERE internal_code = 'RB')", [ids.get('901-10')]);
    assert.equal((await types('901-10')).B, null);
    const free = (await app.client().get('/catalog/subjects?limit=50&q=materia')).body.items.filter((item) => /^R[A-F]$/.test(item.internalCode));
    assert.deepEqual(free.map((item) => item.electiveType), [null, 'EXTRINSECA', null, null, 'EXTRINSECA', 'EXTRINSECA']);
  } finally {
    await sql.query("UPDATE subjects SET common_elective = FALSE");
    await sql.query("UPDATE plan_subjects SET elective_type = 'INTRINSECA' WHERE study_plan_id = $1 AND subject_id = (SELECT id FROM subjects WHERE internal_code = 'RB')", [ids.get('901-10')]);
  }
});

test('R014: un horario y el progreso dicen lo mismo que el catálogo, con cualquiera de los cuatro tipos y sin tipo', async () => {
  await setCurrent(10);
  const api = app.client(await tokenFor(await insertStudent(sql)));
  const schedule = (await api.post('/schedules', { name: 'Tipos' })).body.id;
  for (const { id } of await sql.query("SELECT id::int AS id FROM course_groups WHERE code = '901-1' ORDER BY subject_id")) {
    assert.equal((await api.post(`/schedules/${schedule}/groups`, { groupId: id })).status, 201);
  }
  const types = async () => Object.fromEntries((await api.get(`/schedules/${schedule}`)).body.entries.map(({ subject }) => [subject.internalCode.slice(1), subject.electiveType]));
  const none = { A: null, B: null, C: null, D: null, E: null, F: null };
  assert.deepEqual(await types(), none);
  for (const key of ['901-', '901-10', '901-20']) {
    assert.equal((await api.put('/me/study-plan', { studyPlanId: ids.get(key) })).status, 200);
    const expected = await subjects(key);
    assert.deepEqual(await types(), { ...none, ...Object.fromEntries(expected.map(([letter, type]) => [letter, type])) }, key);
    const progress = (await api.get('/me/progress')).body;
    assert.deepEqual([progress.totalSubjects, progress.totalCredits], [expected.length, expected.length * 3]);
  }
  // Con la carrera completa se puede marcar una materia de cualquiera de sus planes; al pasar a un plan quedan solo las suyas.
  const [d, a] = await Promise.all(['RD', 'RA'].map(async (code) => (await sql.query('SELECT id::int AS id FROM subjects WHERE internal_code = $1', [code]))[0].id));
  await api.put('/me/study-plan', { studyPlanId: ids.get('901-') });
  assert.equal((await api.put('/me/approved-subjects', { subjectIds: [a, d] })).status, 200);
  assert.deepEqual((await api.put('/me/study-plan', { studyPlanId: ids.get('901-10') })).body.approvedSubjectIds, [a]);
});

/** `{ plan: prerrequisitos }` de una materia, con las claves de `ids`. */
async function prerequisites(letter, keys) {
  const [{ id }] = await sql.query("SELECT id::int AS id FROM subjects WHERE internal_code = 'R' || $1", [letter]);
  const { status, body } = await app.client().get(`/catalog/subjects/${id}/prerequisites?studyPlanId=${keys.map((key) => ids.get(key)).join(',')}`);
  assert.equal(status, 200, JSON.stringify(body));
  return Object.fromEntries(body.map(({ studyPlan: { code, number }, prerequisites: list }) => [`${code}-${number ?? ''}`, list.map(({ internalCode }) => internalCode.slice(1)).join('')]));
}

test('R179: los prerrequisitos de una materia son los mismos que en el plan completo, y cada plan sale con los suyos', async () => {
  const keys = [...ids.keys()];
  for (const current of [[], [10], [10, 20]]) {
    await setCurrent(...current);
    const expected = {};
    for (const key of keys) {
      for (const [letter, , , list] of await subjects(key)) if (list) (expected[letter] ??= {})[key] = list;
    }
    for (const letter of 'ABCDEF') assert.deepEqual(await prerequisites(letter, keys), expected[letter] ?? {}, `${letter} con ${current.length} vigentes`);
  }
  // Los dos planes piden otra cosa para la C, y la A no tiene nada registrado en ninguno de los dos.
  assert.deepEqual(await prerequisites('C', ['901-10', '901-20']), { '901-10': 'A', '901-20': 'B' });
  assert.deepEqual(await prerequisites('A', ['901-10', '901-20']), {});
});

test('R179: prerrequisitos, lo que no existe y los datos inválidos', async () => {
  const [{ id }] = await sql.query("SELECT id::int AS id FROM subjects WHERE internal_code = 'RC'");
  const plan = ids.get('901-10');
  const get = (path) => app.client().get(`/catalog/subjects/${path}`);
  const { body } = await get(`${id}/prerequisites?studyPlanId=${plan},999999`);
  const [{ id: required }] = await sql.query("SELECT id::int AS id FROM subjects WHERE internal_code = 'RA'");
  assert.deepEqual(body, [{ studyPlan: { id: plan, code: '901', name: 'Carrera 901', number: 10 }, prerequisites: [{ id: required, internalCode: 'RA', name: 'Materia A' }] }]);
  assert.equal((await get(`999999/prerequisites?studyPlanId=${plan}`)).status, 404);
  for (const query of ['', '?studyPlanId=', '?studyPlanId=a', '?studyPlanId=1,1', '?studyPlanId=1&otro=1']) assert.equal((await get(`${id}/prerequisites${query}`)).status, 400, query);
  assert.equal((await get(`x/prerequisites?studyPlanId=${plan}`)).status, 400);
  const { paths } = await (await fetch(`${app.baseUrl}/api-json`)).json();
  const codes = Object.keys(paths['/api/v1/catalog/subjects/{id}/prerequisites'].get.responses);
  for (const code of ['200', '400', '404']) assert.ok(codes.includes(code), code);
});
