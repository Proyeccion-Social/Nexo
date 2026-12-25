import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { importOffer } from '../dist/offer/offer-import.js';
import { startApp, tokenFor } from './support/app.mjs';
import { createTestDatabase, insertStudent } from './support/database.mjs';
import { FICTITIOUS_PLAN, fictitiousCsv, fictitiousOffer, planForm } from './support/plans.mjs';

const HEADER = 'codigo,nombre,snies,creditos,semestre,tipo,prerrequisitos';
let database;
let sql;
let app;
let admin;
let student;
let csv;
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
  [{ id: planId }] = await sql.query('SELECT id::int AS id FROM study_plans WHERE code = $1', [FICTITIOUS_PLAN]);
});
after(async () => { await app?.app.close(); await database?.db.close(); });

async function send(step, form, userId = admin) {
  const response = await fetch(`${app.baseUrl}/api/v1/admin/study-plans/${step}`, { method: 'POST', body: form,
    headers: userId ? { authorization: `Bearer ${await tokenFor(userId)}` } : {} });
  return { status: response.status, body: await response.json() };
}
/** Vista previa y confirmación seguidas. */
async function load(text, options = {}) {
  const preview = await send('preview', planForm(text, options));
  assert.equal(preview.status, 200, JSON.stringify(preview.body));
  return { preview: preview.body, applied: await send('import', planForm(text, { ...options, token: preview.body.token })) };
}
/** Todo lo que una carga puede cambiar. */
const snapshot = async () => JSON.stringify([
  await sql.query('SELECT code, name, version FROM study_plans ORDER BY code, version'),
  await sql.query('SELECT internal_code, name, snies_code, credits FROM subjects ORDER BY internal_code'),
  await sql.query('SELECT * FROM plan_subjects ORDER BY study_plan_id, subject_id'),
  await sql.query('SELECT * FROM plan_prerequisites ORDER BY 1, 2, 3')]);

test('R041: solo un administrador carga planes', async () => {
  for (const step of ['preview', 'import']) {
    assert.equal((await send(step, planForm(csv), null)).status, 401);
    assert.equal((await send(step, planForm(csv), student)).status, 403);
  }
});

test('R130: la vista previa muestra lo que entra, cambia y avisa, sin guardar nada', async () => {
  const before = await snapshot();
  const { status, body } = await send('preview', planForm(csv));
  assert.equal(status, 200);
  assert.deepEqual(body.plan, { code: FICTITIOUS_PLAN, name: 'PROYECTO FICTICIO', version: 'NUEVO', isNew: false });
  // La oferta ya las había puesto en el plan, sin datos.
  assert.equal(body.changed.length, 7);
  assert.deepEqual([body.added, body.creditConflicts, body.warnings, body.errors], [[], [], [], []]);
  assert.deepEqual(body.changed[3], { line: 5, code: '0990004', name: 'MATERIA FICTICIA CUATRO', changes: [
    { field: 'credits', before: null, after: 4 }, { field: 'level', before: null, after: 2 },
    { field: 'type', before: null, after: 'NINGUNA' }, { field: 'prerequisites', before: null, after: ['0990001', '0990002'] }] });
  assert.equal(await snapshot(), before);
});

test('R130: un error a mitad de la confirmación no cambia nada', async () => {
  const before = await snapshot();
  const { body } = await send('preview', planForm(csv));
  break_ = /INSERT INTO plan_prerequisites/;
  try {
    assert.equal((await send('import', planForm(csv, { token: body.token }))).status, 500);
  } finally { break_ = null; }
  assert.equal(await snapshot(), before);
});

test('R041: al confirmar queda todo el plan, y repetirlo no cambia nada', async () => {
  const { applied } = await load(csv);
  assert.deepEqual(applied, { status: 200, body: {
    plan: { code: FICTITIOUS_PLAN, name: 'PROYECTO FICTICIO', version: 'NUEVO' }, added: 0, changed: 7 } });
  const [first] = await sql.query("SELECT snies_code, credits, name FROM subjects WHERE internal_code = '0990001'");
  assert.deepEqual(first, { snies_code: 'FICTICIO-1', credits: 4, name: 'MATERIA FICTICIA UNO' });

  const before = await snapshot();
  const again = await load(csv);
  assert.deepEqual([again.preview.added, again.preview.changed, again.preview.unchanged], [[], [], 7]);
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

test('R041: un campo vacío conserva lo que había', async () => {
  const before = await snapshot();
  const { preview, applied } = await load(`${HEADER}\n0990004,,,,,,\n`);
  assert.deepEqual([preview.changed, preview.unchanged, preview.untouched, applied.status], [[], 1, 6, 200]);
  assert.equal(await snapshot(), before);
});

test('R131: unos créditos distintos exigen elegir, y se respeta la elección', async () => {
  // El mismo proyecto en otra versión, que no existe todavía.
  const text = `${HEADER}\n0990001,Materia ficticia uno,,3,2,,\n0990002,Otro nombre,,4,,,\n0990008,MATERIA FICTICIA OCHO,,5,1,,0990001\n`;
  const target = { version: 'ANTIGUO' };
  const before = await snapshot();
  const { preview, applied } = await load(text, target);
  assert.equal(preview.plan.isNew, true);
  assert.deepEqual(preview.creditConflicts, [{ line: 2, code: '0990001', name: 'MATERIA FICTICIA UNO', current: 4, proposed: 3,
    plans: [{ code: FICTITIOUS_PLAN, name: 'PROYECTO FICTICIO', version: 'NUEVO' }] }]);
  assert.deepEqual(preview.warnings.map(({ line, kind }) => [line, kind]), [[3, 'NAME'], [4, 'NEW_SUBJECT']]);
  assert.deepEqual([applied.status, applied.body.code], [409, 'CREDITS_DECISION_REQUIRED']);
  assert.match(applied.body.message, /0990001/);
  assert.equal(await snapshot(), before);

  const { token } = preview;
  for (const decisions of [{ '0990001': 'OTRO' }, ['NEXO']]) {
    assert.equal((await send('import', planForm(text, { ...target, token, decisions }))).status, 400);
  }
  const kept = await send('import', planForm(text, { ...target, token, decisions: { '0990001': 'NEXO' } }));
  assert.equal(kept.status, 200, JSON.stringify(kept.body));
  const subjects = () => sql.query("SELECT internal_code AS code, name, credits FROM subjects WHERE internal_code IN ('0990001', '0990002', '0990008') ORDER BY 1");
  assert.deepEqual(await subjects(), [{ code: '0990001', name: 'MATERIA FICTICIA UNO', credits: 4 },
    { code: '0990002', name: 'MATERIA FICTICIA DOS', credits: 4 }, { code: '0990008', name: 'MATERIA FICTICIA OCHO', credits: 5 }]);
  const versions = await sql.query('SELECT version, name, faculty FROM study_plans WHERE code = $1 ORDER BY version', [FICTITIOUS_PLAN]);
  assert.deepEqual(versions.map(({ version }) => version), ['ANTIGUO', 'NUEVO']);
  assert.equal(versions[0].faculty, versions[1].faculty);

  const again = (await send('preview', planForm(text, target))).body;
  assert.equal(again.creditConflicts.length, 1);
  assert.equal((await send('import', planForm(text, { ...target, token: again.token, decisions: { '0990001': 'ARCHIVO' } }))).status, 200);
  assert.equal((await subjects())[0].credits, 3);
  await sql.query("UPDATE subjects SET credits = 4 WHERE internal_code = '0990001'");
});

test('R132: un ciclo con lo que ya tenía el plan no se puede confirmar', async () => {
  const before = await snapshot();
  const { preview, applied } = await load(`${HEADER}\n0990001,,,,,,0990005\n`);
  assert.deepEqual(preview.errors, [{ line: 2, message: 'Los prerrequisitos forman un ciclo: 0990001 → 0990005 → 0990004 → 0990001.' }]);
  assert.deepEqual([applied.status, applied.body.code], [400, 'PLAN_FILE_INVALID']);
  assert.equal(await snapshot(), before);
});

test('R132: un código o un prerrequisito sin sus ceros a la izquierda no se puede confirmar', async () => {
  const before = await snapshot();
  const { preview, applied } = await load(`${HEADER}\n990001,MATERIA FICTICIA UNO,,4,1,,\n0990003,,,,,,990002\n`);
  assert.equal(preview.errors.length, 2);
  assert.deepEqual(preview.errors.map(({ line }) => line), [2, 3]);
  assert.match(preview.errors[0].message, /^El código 990001 .*0990001.*Excel suele quitarlos/);
  assert.match(preview.errors[1].message, /^El prerrequisito 990002 .*0990002.*Excel suele quitarlos/);
  assert.deepEqual([preview.added, preview.warnings], [[], []]);
  assert.deepEqual([applied.status, applied.body.code], [400, 'PLAN_FILE_INVALID']);
  assert.equal(await snapshot(), before);
});

test('R130: si algo cambió desde la vista previa, hay que volver a revisar', async () => {
  const text = `${HEADER}\n0990006,,,,4,,\n`;
  const { body: { token } } = await send('preview', planForm(text));
  await sql.query("UPDATE plan_subjects SET level = 9 WHERE subject_id = (SELECT id FROM subjects WHERE internal_code = '0990006')");
  const before = await snapshot();
  const { status, body } = await send('import', planForm(text, { token }));
  assert.deepEqual([status, body.code], [409, 'PLAN_PREVIEW_CHANGED']);
  // El token tampoco sirve para otro archivo.
  assert.equal((await send('import', planForm(csv, { token }))).body.code, 'PLAN_PREVIEW_CHANGED');
  assert.equal(await snapshot(), before);
});

test('R130: solicitudes incompletas', async () => {
  assert.equal((await send('preview', planForm(null))).status, 400);
  assert.equal((await send('preview', planForm(csv, { version: 'OTRA' }))).status, 400);
  assert.equal((await send('preview', planForm(csv, { planCode: 'NOEXISTE' }))).status, 404);
  assert.equal((await send('import', planForm(csv))).status, 400);
  assert.equal((await send('preview', planForm(Buffer.alloc(1024 * 1024 + 1, 'a')))).status, 413);
});
