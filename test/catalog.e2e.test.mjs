import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { importOffer } from '../dist/offer/offer-import.js';
import { parseCareers, writeCareers } from '../dist/offer/plan-lists.js';
import { createTestDatabase } from './support/database.mjs';
import { startApp } from './support/app.mjs';
import { place } from './support/offer.mjs';

let ctx;
let api;
let ids;

before(async () => {
  const { db, executor } = await createTestDatabase();
  ctx = await startApp(executor);
  api = ctx.client();
  const one = async (sql, params) => Number((await executor.query(sql, params))[0].id);
  ids = {
    sistemas: await one(`SELECT id FROM study_plans WHERE code = '020' AND number = 335`),
    sistemasAntiguo: await one(`SELECT id FROM study_plans WHERE code = '020' AND number = 205`),
    industrial: await one(`SELECT id FROM study_plans WHERE code = '015' AND number IS NULL`),
    porvenir: await one(`SELECT id FROM campuses WHERE name = 'Ciudadela Universitaria Bosa Porvenir'`),
    history: await one(`SELECT id FROM semesters WHERE code = '2026-3'`),
  };
  ctx.db = db;
});

after(async () => { await ctx?.app.close(); await ctx?.db.close(); });

test('R011: semestres, sedes y planes son públicos; un único semestre activo, y cada carrera con sus planes', async () => {
  const semesters = await api.get('/catalog/semesters');
  assert.equal(semesters.status, 200);
  assert.deepEqual(semesters.body.filter((s) => s.active).map((s) => s.code), ['2027-1']);
  const campuses = await api.get('/catalog/campuses');
  assert.equal(campuses.status, 200);
  assert.ok(campuses.body.some((c) => c.name === 'Sede Ingeniería (Calle 40)'));
  const plans = await api.get('/catalog/study-plans');
  assert.equal(plans.status, 200);
  const sistemas = plans.body.filter((p) => p.code === '020');
  assert.deepEqual(sistemas.map(({ number, current, incompleteTo }) => [number, current, incompleteTo]),
    [[null, false, null], [335, true, null], [205, false, null]]);
  // Los planes van enseguida de su carrera.
  const at = plans.body.indexOf(sistemas[0]);
  assert.deepEqual(plans.body.slice(at, at + 3), sistemas);
  const careers = plans.body.filter((p) => p.number === null).map((p) => p.code);
  assert.equal(new Set(careers).size, careers.length);
  assert.ok(plans.body.some((p) => p.name.startsWith('Licenciatura')), 'licenciaturas en los datos semilla');
});

test('R011: la base rechaza un segundo semestre activo, una carrera o un plan repetidos y los estados imposibles', async () => {
  await assert.rejects(ctx.db.query(`UPDATE semesters SET active = TRUE WHERE code = '2026-3'`));
  const insert = (columns, values) => ctx.db.query(`INSERT INTO study_plans (code, name, faculty${columns}) VALUES ('020', 'x', 'y'${values})`);
  await assert.rejects(insert('', ''), /uq_study_plans_career/);
  await assert.rejects(insert(', number', ', 335'), /uq_study_plans_number/);
  await assert.rejects(insert(', number', ', 0'), /ck_study_plans_number/);
  await assert.rejects(insert(', number, incomplete_to', ', 400, 13'), /ck_study_plans_incomplete/);
  await assert.rejects(insert(', number, incomplete_to, is_current', ', 400, 6, TRUE'), /ck_study_plans_state/);
  await assert.rejects(ctx.db.query("UPDATE study_plans SET is_current = TRUE WHERE code = '020' AND number IS NULL"), /ck_study_plans_state/);
});

test('R011: carreras.csv y los datos de referencia dicen lo mismo, y cargarlos otra vez no cambia nada', async () => {
  const read = (path) => readFile(new URL(`../${path}`, import.meta.url));
  const { careers, errors } = parseCareers(await read('data/study-plans/carreras.csv'));
  assert.deepEqual(errors, []);
  // Las que tenía al compararla con el SGA. Puede crecer, pero no perder ninguna: una repetida se queda en la lista, marcada.
  assert.ok(careers.length >= 72, String(careers.length));
  assert.equal(writeCareers(careers).replaceAll('\n', '\r\n'), (await read('data/study-plans/carreras.csv')).toString('utf8').replace(/\r?\n/g, '\r\n'));
  const database = await createTestDatabase({ seed: false });
  try {
    const reference = (await read('migrations/seed/reference.sql')).toString('utf8');
    const stored = () => database.executor.query('SELECT id::int AS id, code, name, faculty, number, is_current, incomplete_to FROM study_plans ORDER BY code, number');
    await database.db.exec(reference);
    const first = await stored();
    const listed = careers.filter(({ repeats }) => !repeats).map(({ code, name, faculty }) => [code, name, faculty]).sort(([a], [b]) => (a < b ? -1 : 1));
    assert.deepEqual(first.map(({ code, name, faculty }) => [code, name, faculty]), listed);
    // Con un nombre viejo y un plan vigente, volver a cargarla pone el de la lista y no toca el plan.
    await database.db.exec("UPDATE study_plans SET name = 'Un nombre viejo' WHERE code = '573'; INSERT INTO study_plans (code, name, faculty, number, is_current) VALUES ('020', 'Mi plan', 'F', 335, TRUE)");
    await database.db.exec(reference);
    const second = await stored();
    assert.deepEqual(second.filter(({ number }) => number === null), first);
    assert.deepEqual(second.filter(({ number }) => number !== null).map(({ name, is_current: current }) => [name, current]), [['Mi plan', true]]);
    await database.db.exec(reference);
    assert.deepEqual(await stored(), second);
  } finally { await database.db.close(); }
});

test('R166: las sedes de una carrera salen de los grupos que abre, y sus planes tienen las mismas', async () => {
  const campuses = Object.fromEntries((await api.get('/catalog/campuses')).body.map(({ id, name }) => [name, id]));
  const [C40, MAC, BOSA] = [campuses['Sede Ingeniería (Calle 40)'], campuses['Sede Macarena A'], campuses['Ciudadela Universitaria Bosa Porvenir']];
  const query = (text, params) => ctx.db.query(text, params).then(({ rows }) => rows);
  /** Sedes por carrera; falla si alguno de sus planes no trae las mismas. */
  const of = async (code, semester) => {
    const plans = (await api.get(`/catalog/study-plans${semester ? `?semesterId=${semester}` : ''}`)).body.filter((plan) => plan.code === code);
    for (const plan of plans) assert.deepEqual(plan.campusIds, plans[0].campusIds, `${code}-${plan.number}`);
    return plans[0].campusIds;
  };
  const subject = (code, sessions, group = `${code}-1`) => ({ codigo: 'SEDES', nombre: 'Compartida', facultad: 'Pruebas', carrera: 'X', carrera_codigo: code,
    grupos: [{ grupo: group, docente: 'X', horarios: sessions.map(([dia, sede]) => ({ dia, horaInicio: 6, horaFin: 8, ...place(sede) })) }] });
  assert.equal((await of('020')).length, 2);

  const executor = { query, transaction: (work) => ctx.db.transaction((tx) => work({ query: async (text, params = []) => (await tx.query(text, params)).rows })) };
  const semester = async (code) => Number((await query('SELECT id FROM semesters WHERE code = $1', [code]))[0].id);
  // La misma materia: la 005 la da en Calle 40 y un día en Macarena A, y la 007 en Bosa.
  await importOffer(executor, '2040-1', [subject('005', [['LUNES', 'CALLE 40'], ['MARTES', 'CALLE 40'], ['JUEVES', 'MACARENA - A']]),
    subject('007', [['LUNES', 'BOSA PORVENIR']]), subject('015', [['LUNES', 'POR ASIGNAR'], ['MARTES', 'VIRTUAL']])], false);
  const first = await semester('2040-1');
  assert.deepEqual(await of('005', first), [C40, MAC].sort((a, b) => a - b));
  assert.deepEqual(await of('007', first), [BOSA]);
  assert.deepEqual([await of('015', first), await of('020', first)], [[], []]);
  // El semestre activo no cambió, y en él la 005 no abre grupos.
  assert.deepEqual(await of('005'), []);
  // Al cargar otra vez los horarios cambian solas.
  await importOffer(executor, '2040-1', [subject('005', [['LUNES', 'BOSA PORVENIR']])], false);
  assert.deepEqual(await of('005', first), [BOSA]);

  const [{ id: active }] = await query('SELECT id FROM semesters WHERE active');
  const activate = (id) => query('UPDATE semesters SET active = (id = $1) WHERE id = $1 OR active', [id]);
  await query('UPDATE semesters SET active = FALSE');
  assert.deepEqual(await of('020'), [], 'sin semestre activo');
  await activate(first);
  assert.deepEqual([await of('005'), await of('020')], [[BOSA], []]);
  await query('UPDATE semesters SET active = FALSE');
  await activate(active);
  assert.equal((await of('020')).length, 2);

  assert.equal((await api.get('/catalog/study-plans?semesterId=999999')).status, 404);
  assert.equal((await api.get('/catalog/study-plans?semesterId=x')).status, 400);
});

test('R012: búsqueda por palabras clave sin tildes ni mayúsculas, por código interno y por SNIES', async () => {
  const byName = await api.get('/catalog/subjects?q=CALCULO');
  assert.equal(byName.status, 200);
  const names = byName.body.items.map((s) => s.name);
  assert.ok(names.includes('Cálculo Diferencial') && names.includes('Cálculo Integral'), names.join());
  assert.ok(byName.body.items.every((s) => s.groups.length > 0));
  const twoWords = await api.get(`/catalog/subjects?q=${encodeURIComponent('álgebra LINEAL')}`);
  assert.deepEqual(twoWords.body.items.map((s) => s.internalCode), ['1012']);
  assert.deepEqual((await api.get('/catalog/subjects?q=1033')).body.items.map((s) => s.name), ['Bases de Datos I']);
  assert.deepEqual((await api.get('/catalog/subjects?q=90001033')).body.items.map((s) => s.internalCode), ['1033']);
  assert.deepEqual((await api.get('/catalog/subjects?q=%25')).body.items, [], 'los comodines se escapan');
});

test('R012: el pensum antiguo sin oferta no aparece en la búsqueda del semestre activo', async () => {
  const result = await api.get('/catalog/subjects?q=pensum%20antiguo');
  assert.deepEqual(result.body.items, []);
});

test('R013: filtra por sede y por plan', async () => {
  const byCampus = await api.get(`/catalog/subjects?campusId=${ids.porvenir}&limit=50`);
  assert.equal(byCampus.status, 200);
  assert.ok(byCampus.body.items.length > 0);
  for (const subject of byCampus.body.items) {
    for (const group of subject.groups) {
      assert.ok(group.sessions.some((s) => s.campus?.id === ids.porvenir), `${subject.name} ${group.code}`);
    }
  }
  const industrial = await api.get(`/catalog/subjects?studyPlanId=${ids.industrial}&limit=50`);
  const codes = industrial.body.items.map((s) => s.internalCode).sort();
  assert.ok(codes.includes('2001') && codes.includes('1001'));
  assert.ok(!codes.includes('1033'), 'Bases de Datos I no pertenece a Industrial');
});

test('R014: cada asignatura expone códigos, créditos y tipo de electiva respecto del plan', async () => {
  const result = await api.get(`/catalog/subjects?studyPlanId=${ids.sistemas}&q=inteligencia`);
  assert.deepEqual(result.body.items.map(({ internalCode, sniesCode, credits, electiveType }) =>
    ({ internalCode, sniesCode, credits, electiveType })),
  [{ internalCode: '1061', sniesCode: '90001061', credits: 3, electiveType: 'INTRINSECA' }]);
  const extrinsic = await api.get(`/catalog/subjects?studyPlanId=${ids.sistemas}&q=emprendimiento`);
  assert.equal(extrinsic.body.items[0].electiveType, 'EXTRINSECA');
  const withoutPlan = await api.get('/catalog/subjects?q=emprendimiento');
  assert.equal(withoutPlan.body.items[0].electiveType, null);
  const pensum = await api.get(`/catalog/study-plans/${ids.sistemasAntiguo}/subjects`);
  assert.equal(pensum.status, 200);
  assert.ok(pensum.body.some((s) => s.internalCode === '0913'), 'códigos del pensum antiguo');
  assert.equal((await api.get('/catalog/study-plans/999999/subjects')).status, 404);
});

test('R015: los grupos exponen docente y sesiones con día, horas, sede y salón', async () => {
  const [subject] = (await api.get('/catalog/subjects?q=1001')).body.items;
  assert.ok(subject.groups.length >= 2);
  for (const group of subject.groups) {
    assert.match(group.code, /^020-\d+$/);
    assert.ok(group.teacher.length > 0);
    for (const session of group.sessions) {
      assert.ok(session.day >= 1 && session.day <= 7);
      assert.ok(session.startHour < session.endHour);
      assert.equal(typeof session.campus.name, 'string');
      assert.ok(session.room.length > 0);
    }
  }
  const history = await api.get(`/catalog/subjects?semesterId=${ids.history}&q=1001`);
  assert.equal(history.body.items[0].groups.every((g) => g.semesterId === ids.history), true);
});

test('valida parámetros de búsqueda', async () => {
  for (const query of ['limit=0', 'limit=51', 'campusId=abc', 'semesterId=-1', `q=${'x'.repeat(101)}`, 'otro=1']) {
    assert.equal((await api.get(`/catalog/subjects?${query}`)).status, 400, query);
  }
  assert.equal((await api.get('/catalog/subjects?semesterId=999999')).status, 404);
});
