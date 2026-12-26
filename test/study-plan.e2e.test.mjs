import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { importOffer } from '../dist/offer/offer-import.js';
import { startApp, tokenFor } from './support/app.mjs';
import { createTestDatabase, insertStudent } from './support/database.mjs';
import { place } from './support/offer.mjs';
import { FICTITIOUS_PLAN, fictitiousCsv, fictitiousOffer, PLAN_FILE, planForm } from './support/plans.mjs';

const HEADER = 'codigo,nombre,snies,creditos,semestre,tipo,prerrequisitos';
let database;
let sql;
let app;
let admin;
let student;
let csv;
let careerId;
let planId;
let break_ = null;

before(async () => {
  database = await createTestDatabase();
  // Deja que una prueba haga fallar la consulta que elija, dentro de la transacción.
  sql = { query: database.executor.query, transaction: (work) => database.executor.transaction((tx) => work({
    query: async (text, params) => {
      if (break_?.test(text)) throw new Error('fallo simulado a mitad de la carga');
      return tx.query(text, params);
    } })) };
  app = await startApp(sql);
  admin = await insertStudent(sql);
  student = await insertStudent(sql);
  await sql.query("UPDATE users SET role = 'ADMINISTRADOR' WHERE id = $1", [admin]);
  csv = await fictitiousCsv();
  await importOffer(sql, '2099-1', fictitiousOffer(), true);
  careerId = await idOf(null);
});
after(async () => { await app?.app.close(); await database?.db.close(); });

const idOf = async (number) => (await sql.query('SELECT id::int AS id FROM study_plans WHERE code = $1 AND number IS NOT DISTINCT FROM $2::int',
  [FICTITIOUS_PLAN, number]))[0].id;
async function send(step, form, userId = admin) {
  const response = await fetch(`${app.baseUrl}/api/v1/admin/study-plans/${step}`, { method: 'POST', body: form,
    headers: userId ? { authorization: `Bearer ${await tokenFor(userId)}` } : {} });
  return { status: response.status, body: await response.json() };
}
/** Vista previa y confirmación seguidas. */
async function load(files, options = {}) {
  const preview = await send('preview', planForm(files, options));
  assert.equal(preview.status, 200, JSON.stringify(preview.body));
  return { preview: preview.body, applied: await send('import', planForm(files, { ...options, token: preview.body.token })) };
}
const file = (number) => `plan-${FICTITIOUS_PLAN}-${number}.csv`;
const only = ({ plans: [plan] }) => plan;
/** Todo lo que una carga puede cambiar. */
const snapshot = async () => JSON.stringify([
  await sql.query('SELECT code, name, faculty, number, is_current, incomplete_to FROM study_plans ORDER BY code, number'),
  await sql.query('SELECT internal_code, name, snies_code, credits FROM subjects ORDER BY internal_code'),
  await sql.query('SELECT * FROM plan_subjects ORDER BY study_plan_id, subject_id'),
  await sql.query('SELECT * FROM plan_prerequisites ORDER BY 1, 2, 3')]);
/** Lo que ninguna carga de planes puede tocar. */
const untouchable = async () => JSON.stringify([
  await sql.query('SELECT * FROM course_groups ORDER BY id'), await sql.query('SELECT * FROM course_sessions ORDER BY id'),
  await sql.query('SELECT * FROM schedule_groups ORDER BY 1, 2'), await sql.query('SELECT * FROM plan_subjects WHERE study_plan_id = $1 ORDER BY 2', [careerId]),
  await sql.query('SELECT id FROM study_plans WHERE is_current ORDER BY id')]);
const planned = async (number) => (await sql.query(`SELECT s.internal_code AS code FROM plan_subjects ps JOIN subjects s ON s.id = ps.subject_id
  WHERE ps.study_plan_id = $1 ORDER BY 1`, [await idOf(number)])).map(({ code }) => code);
const credits = async (code) => (await sql.query('SELECT credits FROM subjects WHERE internal_code = $1', [code]))[0]?.credits;

test('R041: solo un administrador carga planes', async () => {
  for (const step of ['preview', 'import']) {
    assert.equal((await send(step, planForm(csv), null)).status, 401);
    assert.equal((await send(step, planForm(csv), student)).status, 403);
  }
});

test('R130: la vista previa de un plan que no existe muestra lo que entra, sin guardar nada', async () => {
  const before = await snapshot();
  const { status, body } = await send('preview', planForm(csv));
  assert.equal(status, 200);
  assert.deepEqual([body.semester, body.ready, body.plans.length], ['2099-1', 1, 1]);
  const plan = only(body);
  assert.deepEqual(plan.plan, { code: FICTITIOUS_PLAN, name: 'PROYECTO FICTICIO', number: 1, isNew: true });
  assert.deepEqual(plan.totals, { added: 7, changed: 0, removed: 0, unchanged: 0, warnings: 0 });
  assert.deepEqual([plan.file, plan.cases, plan.errors], [0, [], []]);
  assert.deepEqual(plan.detail.added[3], { line: 5, code: '0990004', name: 'MATERIA FICTICIA CUATRO', changes: [
    { field: 'credits', before: null, after: 4 }, { field: 'level', before: null, after: 2 },
    { field: 'type', before: null, after: 'NINGUNA' }, { field: 'prerequisites', before: null, after: ['0990001', '0990002'] }] });
  assert.equal(await snapshot(), before);
});

test('R130: un error a mitad de la confirmación no cambia ningún plan', async () => {
  const before = await snapshot();
  const files = [[PLAN_FILE, csv], [file(2), `${HEADER}\n0990001,,,,,,0990009\n0990009,Nueva,,3,,,\n`]];
  const { body } = await send('preview', planForm(files));
  assert.equal(body.ready, 2);
  break_ = /INSERT INTO plan_prerequisites/;
  try {
    assert.equal((await send('import', planForm(files, { token: body.token }))).status, 500);
  } finally { break_ = null; }
  assert.equal(await snapshot(), before);
});

test('R041: al confirmar queda todo el plan, sin tocar la carrera, los grupos ni los horarios, y repetirlo no cambia nada', async () => {
  const kept = await untouchable();
  const { applied } = await load(csv);
  assert.deepEqual(applied, { status: 200, body: { skipped: 0, plans: [{
    plan: { code: FICTITIOUS_PLAN, name: 'PROYECTO FICTICIO', number: 1 }, added: 7, changed: 0, removed: 0, unchanged: 0, warnings: 0 }] } });
  planId = await idOf(1);
  assert.equal(await untouchable(), kept);
  const [first] = await sql.query("SELECT snies_code, credits, name FROM subjects WHERE internal_code = '0990001'");
  assert.deepEqual(first, { snies_code: 'FICTICIO-1', credits: 4, name: 'MATERIA FICTICIA UNO' });
  const [plan, career] = await sql.query('SELECT name, faculty, is_current FROM study_plans WHERE code = $1 ORDER BY number NULLS LAST', [FICTITIOUS_PLAN]);
  assert.deepEqual(plan, career);
  assert.equal(plan.is_current, false);

  const before = await snapshot();
  const again = await load(csv);
  assert.equal(again.preview.ready, 0);
  assert.deepEqual(only(again.preview).totals, { added: 0, changed: 0, removed: 0, unchanged: 7, warnings: 0 });
  assert.equal(again.applied.status, 200);
  assert.equal(await snapshot(), before);
});

test('R134: la consulta del plan trae los prerrequisitos', async () => {
  const response = await app.client().get(`/catalog/study-plans/${planId}/subjects`);
  assert.equal(response.status, 200);
  const byCode = new Map(response.body.map((subject) => [subject.internalCode, subject]));
  assert.deepEqual(byCode.get('0990004').prerequisites.map(({ internalCode, name }) => [internalCode, name]),
    [['0990002', 'MATERIA FICTICIA DOS'], ['0990001', 'MATERIA FICTICIA UNO']]);
  assert.equal(byCode.get('0990004').prerequisites[1].id, byCode.get('0990001').id);
  assert.deepEqual(byCode.get('0990007').prerequisites, []);
});

test('R041: con los datos del plan, la búsqueda ordena por semestre y filtra por tipo', async () => {
  const search = async (query) => (await app.client().get(`/catalog/subjects?studyPlanId=${planId}&${query}`)).body.items.map((item) => item.internalCode);
  // Semestre 1, 2, 3 con la electiva al final, y la que no tiene semestre.
  assert.deepEqual(await search('limit=50'), ['0990002', '0990001', '0990004', '0990003', '0990005', '0990006', '0990007']);
  assert.deepEqual(await search('type=INTRINSECA'), ['0990006']);
  assert.deepEqual(await search('type=EXTRINSECA'), ['0990007']);
  assert.equal((await search('type=OBLIGATORIA')).length, 5);
});

test('R041 y R134: el tope de 21 créditos se aplica y los prerrequisitos no bloquean', async () => {
  const api = app.client(await tokenFor(student));
  const { body: { id } } = await api.post('/schedules', { name: 'Con créditos ficticios' });
  const groups = await sql.query(`SELECT g.id::int AS id FROM course_groups g JOIN subjects s ON s.id = g.subject_id
    WHERE s.internal_code LIKE '099%' ORDER BY s.internal_code DESC`);
  const answers = [];
  // De la 7 a la 1: la 5 pide la 4 y la 4 pide la 1 y la 2, que aún no están.
  for (const group of groups) answers.push(await api.post(`/schedules/${id}/groups`, { groupId: group.id }));
  assert.deepEqual(answers.map((answer) => answer.body.code ?? answer.status),
    [201, 201, 201, 201, 201, 'CREDIT_LIMIT_EXCEEDED', 'CREDIT_LIMIT_EXCEEDED']);
  assert.equal((await api.get(`/schedules/${id}`)).body.totalCredits, 18);
});

test('R041 y R130: un campo vacío conserva lo que había, y lo que el archivo no trae sale solo de ese plan', async () => {
  const kept = await untouchable();
  const text = `${HEADER}\n0990001,,,,,,\n0990002,,,,,,\n0990004,,,,,,\n0990005,,,,,,\n0990006,,,,,,\n0990007,,,,,,\n`;
  const { body } = await send('preview', planForm(text));
  assert.deepEqual(only(body).totals, { added: 0, changed: 0, removed: 1, unchanged: 6, warnings: 0 });
  assert.deepEqual(only(body).detail.removed, [{ code: '0990003', name: 'MATERIA FICTICIA TRES' }]);
  const [leaving] = only(body).cases;
  assert.deepEqual([leaving.id, leaving.kind, leaving.suggested, leaving.chosen], [`${FICTITIOUS_PLAN}-1/LEAVING/0990003`, 'LEAVING', 'SACAR', 'SACAR']);

  const before = await snapshot();
  const stays = await load(text, { choices: { [leaving.id]: 'CONSERVAR' } });
  assert.deepEqual([stays.preview.ready, stays.applied.status], [0, 200]);
  assert.equal(await snapshot(), before);

  assert.equal((await load(text)).applied.status, 200);
  assert.deepEqual(await planned(1), ['0990001', '0990002', '0990004', '0990005', '0990006', '0990007']);
  assert.ok((await planned(null)).includes('0990003'));
  assert.equal(await credits('0990003'), 4);
  assert.equal(await untouchable(), kept);
  assert.equal((await load(csv)).applied.status, 200);
  assert.equal(await snapshot(), before);
});

test('R131: con créditos distintos se conservan los de Nexo, salvo que se elijan los del archivo', async () => {
  const text = `${HEADER}\n0990001,Materia ficticia uno,,3,2,,\n0990002,MATERIA DOS,,4,,,\n0990008,MATERIA FICTICIA OCHO,,5,1,,0990001\n`;
  const files = [[file(2), text]];
  const before = await snapshot();
  const { body: preview } = await send('preview', planForm(files));
  const [conflict] = only(preview).cases;
  assert.deepEqual([conflict.id, conflict.line, conflict.suggested], [`${FICTITIOUS_PLAN}-2/CREDITS/0990001`, 2, 'CONSERVAR']);
  assert.match(conflict.message, /4 créditos.*3 créditos.*F99 · PROYECTO FICTICIO, plan 1\.$/);
  assert.deepEqual(only(preview).detail.warnings.map(({ line, kind }) => [line, kind]), [[3, 'NAME'], [4, 'NEW_SUBJECT']]);
  for (const choices of [{ [conflict.id]: 'OTRO' }, { [conflict.id]: 3 }, ['CONSERVAR'], 'no es JSON']) {
    assert.equal((await send('preview', planForm(files, { choices }))).status, 400, JSON.stringify(choices));
  }
  assert.equal(await snapshot(), before);

  // Sin decidir nada se carga lo demás.
  assert.equal((await send('import', planForm(files, { token: preview.token }))).status, 200);
  const subjects = () => sql.query("SELECT internal_code AS code, name, credits FROM subjects WHERE internal_code IN ('0990001', '0990002', '0990008') ORDER BY 1");
  assert.deepEqual(await subjects(), [{ code: '0990001', name: 'MATERIA FICTICIA UNO', credits: 4 },
    { code: '0990002', name: 'MATERIA FICTICIA DOS', credits: 4 }, { code: '0990008', name: 'MATERIA FICTICIA OCHO', credits: 5 }]);
  // Al repetir, el caso vuelve con su sugerencia; el token de una elección no sirve para otra.
  const again = (await send('preview', planForm(files))).body;
  assert.deepEqual([again.ready, only(again).cases.map(({ id, chosen }) => [id, chosen])], [0, [[conflict.id, 'CONSERVAR']]]);
  const choices = { [conflict.id]: 'ARCHIVO' };
  assert.equal((await send('import', planForm(files, { token: again.token, choices }))).body.code, 'PLAN_PREVIEW_CHANGED');
  assert.equal((await load(files, { choices })).applied.status, 200);
  assert.equal(await credits('0990001'), 3);
  await sql.query("UPDATE subjects SET credits = 4 WHERE internal_code = '0990001'");
});

test('R041: cargar un plan no cambia los demás de la carrera, y buscar por él trae solo sus materias', async () => {
  const search = async (id) => (await app.client().get(`/catalog/subjects?limit=50&studyPlanId=${id}`)).body.items.map((item) => item.internalCode).sort();
  // La 0990008 está en el plan 2, pero no tiene grupos.
  assert.deepEqual(await search(await idOf(2)), ['0990001', '0990002']);
  assert.equal((await search(planId)).length, 7);
  assert.equal((await search(careerId)).length, 7);
});

test('R130: varios archivos se revisan y se guardan juntos, y el que tiene errores se queda por fuera', async () => {
  const files = [[file(12), `${HEADER}\n0990011,Nueva once,,2,1,,0990012\n`], [file(13), `${HEADER}\n0990001,,,45,,,\n0990002,,,,,,\n0990002,,,,,,\n`],
    ['sistemas.csv', `${HEADER}\n0990012,Nueva doce,,3,1,PROPEDEUTICA,\n`]];
  const unnamed = (await send('preview', planForm(files))).body;
  assert.deepEqual(unnamed.plans.map(({ file: position, plan, errors }) => [position, plan?.number ?? null, errors.length]), [[2, null, 1], [0, 12, 0], [1, 13, 2]]);
  assert.match(unnamed.plans[0].errors[0].message, /^El nombre del archivo no dice de qué plan es/);
  assert.deepEqual(unnamed.plans[2].errors.map(({ line }) => line), [2, 4]);
  // Sin el archivo que trae la materia, el prerrequisito no existe.
  assert.equal(unnamed.plans[1].totals.warnings, 2);

  const targets = { 2: { planCode: FICTITIOUS_PLAN, number: 14 } };
  const { preview, applied } = await load(files, { targets });
  assert.deepEqual([preview.ready, preview.plans.map(({ plan, detail }) => [plan.number, detail])], [2, [[12, null], [13, null], [14, null]]]);
  assert.deepEqual([applied.status, applied.body.skipped, applied.body.plans.map(({ plan, added }) => [plan.number, added])], [200, 1, [[12, 1], [14, 1]]]);
  assert.deepEqual(await sql.query(`SELECT q.internal_code AS code FROM plan_prerequisites r JOIN subjects q ON q.id = r.prerequisite_id
    WHERE r.study_plan_id = $1`, [await idOf(12)]), [{ code: '0990012' }]);
  await assert.rejects(idOf(13));
  const [subject] = (await app.client().get(`/catalog/study-plans/${await idOf(14)}/subjects`)).body;
  assert.equal(subject.electiveType, 'PROPEDEUTICA');

  // El detalle se pide para uno, y el token no depende de cuál.
  const detailed = (await send('preview', planForm(files, { targets, detail: 2 }))).body;
  assert.deepEqual(detailed.plans.map(({ detail }) => detail?.warnings.length ?? null), [null, null, 1]);
  assert.equal(detailed.token, (await send('preview', planForm(files, { targets }))).body.token);
});

test('R130: dos archivos del mismo plan se señalan los dos, y sin ninguno para cargar no se confirma', async () => {
  const before = await snapshot();
  const files = [[PLAN_FILE, csv], ['copia.csv', csv]];
  const { preview, applied } = await load(files, { targets: { 1: { planCode: FICTITIOUS_PLAN, number: 1 } } });
  assert.deepEqual(preview.plans.map(({ errors }) => errors.map(({ line, message }) => [line, message])),
    Array(2).fill([[null, 'Hay otro archivo para este mismo plan. Quita uno.']]));
  assert.deepEqual([applied.status, applied.body.code], [400, 'PLAN_FILE_INVALID']);
  // El nombre manda sobre lo que se indique aparte.
  const named = (await send('preview', planForm(csv, { targets: { 0: { planCode: 'OTRA', number: 9 } } }))).body;
  assert.equal(only(named).plan.number, 1);
  assert.match(only((await send('preview', planForm([['plan-ZZZ-1.csv', csv]]))).body).errors[0].message, /^No hay una carrera con el código ZZZ/);
  assert.equal(await snapshot(), before);
});

test('R132: un código sin sus ceros es la materia de Nexo, y nunca queda otra', async () => {
  const before = await snapshot();
  const text = csv.replace('0990001,MATERIA', '990001,MATERIA').replace('"0990001;0990002"', '"990001;990002"');
  const { preview, applied } = await load(text);
  assert.deepEqual(only(preview).cases.map(({ kind, code, chosen }) => [kind, code, chosen]), [['ZEROS', '990001', '0990001'], ['PREREQUISITE_ZEROS', '990002', '0990002']]);
  assert.deepEqual([preview.ready, applied.status], [0, 200]);
  assert.equal(await snapshot(), before);
});

test('R132: un ciclo se guarda como viene o se quita, y se puede corregir después', async () => {
  const before = await snapshot();
  const text = csv.replace(/NINGUNA,(?=\r?\n)/, 'NINGUNA,0990005');
  const { preview, applied } = await load(text);
  assert.deepEqual(only(preview).cases.map(({ kind, message }) => [kind, message]),
    [['CYCLE', 'Los prerrequisitos forman un ciclo: 0990001 → 0990005 → 0990004 → 0990001.']]);
  assert.equal(applied.status, 200);
  const loop = only(preview).cases[0].id;
  assert.equal((await load(text, { choices: { [loop]: 'QUITAR' } })).applied.status, 200);
  // Solo se quitan los que forman el ciclo: la 4 conserva el de la 2.
  assert.deepEqual((await sql.query(`SELECT right(s.internal_code, 1) || right(q.internal_code, 1) AS pair FROM plan_prerequisites r
    JOIN subjects s ON s.id = r.subject_id JOIN subjects q ON q.id = r.prerequisite_id WHERE r.study_plan_id = $1 ORDER BY 1`, [planId])).map(({ pair }) => pair), ['31', '42']);
  await sql.query('DELETE FROM plan_prerequisites WHERE study_plan_id = $1', [planId]);
  assert.equal((await load(csv)).applied.status, 200);
  assert.equal(await snapshot(), before);
});

test('R130: si algo cambió desde la vista previa, hay que volver a revisar', async () => {
  const text = `${HEADER}\n0990006,,,,4,,\n`;
  const { body: { token } } = await send('preview', planForm(text));
  await sql.query("UPDATE plan_subjects SET level = 9 WHERE study_plan_id = $1 AND subject_id = (SELECT id FROM subjects WHERE internal_code = '0990006')", [planId]);
  const before = await snapshot();
  const { status, body } = await send('import', planForm(text, { token }));
  assert.deepEqual([status, body.code], [409, 'PLAN_PREVIEW_CHANGED']);
  // El token tampoco sirve para otro archivo.
  assert.equal((await send('import', planForm(csv, { token }))).body.code, 'PLAN_PREVIEW_CHANGED');
  assert.equal(await snapshot(), before);
  assert.equal((await load(csv)).applied.status, 200);
});

test('R168: los horarios que llegan después toman la materia que creó el plan, con sus créditos y sus planes', async () => {
  const offer = (...codes) => importOffer(sql, '2099-1', codes.map((codigo, index) => ({ codigo, nombre: `DE LOS HORARIOS ${codigo}`, facultad: 'Pruebas',
    carrera: 'PROYECTO FICTICIO', carrera_codigo: FICTITIOUS_PLAN, grupos: [{ grupo: `${FICTITIOUS_PLAN}-${index + 50}`, docente: 'X',
      horarios: [{ dia: 'LUNES', horaInicio: 6, horaFin: 8, ...place() }] }] })), false);
  await load([[file(30), `${HEADER}\n88001,Plan uno,,3,1,NINGUNA,\n88002,Plan dos,,2,1,NINGUNA,88001\n`]]);
  await sql.query("INSERT INTO subjects (internal_code, name, credits) VALUES ('088002', 'Otra igual', 0)");
  const similar = () => sql.query(`SELECT s.internal_code AS code, s.credits, count(g.id)::int AS groups,
      (SELECT count(*)::int FROM plan_subjects ps WHERE ps.subject_id = s.id) AS plans
    FROM subjects s LEFT JOIN course_groups g ON g.subject_id = s.id WHERE ltrim(s.internal_code, '0') LIKE '8800%'
    GROUP BY s.id ORDER BY ltrim(s.internal_code, '0'), s.internal_code`);
  await offer('088001', '0088002');
  // La 88002 tenía dos parecidas: no se sabe cuál es y no se une ninguna.
  const expected = [{ code: '088001', credits: 3, groups: 1, plans: 2 }, { code: '0088002', credits: 0, groups: 1, plans: 1 },
    { code: '088002', credits: 0, groups: 0, plans: 0 }, { code: '88002', credits: 2, groups: 0, plans: 1 }];
  assert.deepEqual(await similar(), expected);
  const before = await snapshot();
  await offer('088001', '0088002');
  assert.deepEqual(await similar(), expected);
  assert.equal(await snapshot(), before);
  // Dos formas en los mismos horarios son dos materias.
  await load([[file(31), `${HEADER}\n88003,Plan tres,,3,1,NINGUNA,\n`]]);
  await offer('088003', '0088003');
  assert.deepEqual((await similar()).filter(({ code }) => code.endsWith('3')).map(({ code, credits: count }) => [code, count]), [['0088003', 0], ['088003', 0], ['88003', 3]]);
});

test('R130: solicitudes incompletas o demasiado grandes', async () => {
  const MB = 1024 * 1024;
  assert.equal((await send('preview', planForm([]))).status, 400);
  for (const targets of [{ 0: { planCode: 'F99' } }, { 0: { planCode: 'F99', number: 0 } }, { 0: { planCode: 'F99', number: '1' } }, { 0: null }, [], '1']) {
    assert.equal((await send('preview', planForm(csv, { targets }))).status, 400, JSON.stringify(targets));
  }
  assert.equal((await send('preview', planForm(csv, { detail: 'todos' }))).status, 400);
  assert.equal((await send('import', planForm(csv))).status, 400);
  const many = (count) => Array.from({ length: count }, (_, index) => [file(index + 1000), `${HEADER}\n0990001,,,,,,\n`]);
  assert.equal((await send('preview', planForm(many(200)))).status, 200);
  const extra = await send('preview', planForm(many(201)));
  assert.deepEqual([extra.status, extra.body.message], [400, 'Se pueden cargar hasta 200 archivos a la vez, en el campo «files».']);
  const big = await send('preview', planForm(Buffer.alloc(MB + 1, 'a')));
  assert.deepEqual([big.status, big.body.message], [413, 'Cada archivo puede pesar hasta 1 MB.']);
  const total = await send('preview', planForm(Array.from({ length: 5 }, (_, index) => [file(index + 1), Buffer.alloc(0.9 * MB, 'a')])));
  assert.deepEqual([total.status, total.body.message], [413, 'Los archivos suman más de 4 MB. Cárgalos por partes.']);
});
