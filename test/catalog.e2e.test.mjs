import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createTestDatabase } from './support/database.mjs';
import { startApp } from './support/app.mjs';

let ctx;
let api;
let ids;

before(async () => {
  const { db, executor } = await createTestDatabase();
  ctx = await startApp(executor);
  api = ctx.client();
  const one = async (sql, params) => Number((await executor.query(sql, params))[0].id);
  ids = {
    sistemas: await one(`SELECT id FROM study_plans WHERE code = '020' AND version = 'NUEVO'`),
    sistemasAntiguo: await one(`SELECT id FROM study_plans WHERE code = '020' AND version = 'ANTIGUO'`),
    industrial: await one(`SELECT id FROM study_plans WHERE code = '015' AND version = 'NUEVO'`),
    porvenir: await one(`SELECT id FROM campuses WHERE name = 'Ciudadela Universitaria Bosa Porvenir'`),
    history: await one(`SELECT id FROM semesters WHERE code = '2026-3'`),
  };
  ctx.db = db;
});

after(async () => { await ctx?.app.close(); await ctx?.db.close(); });

test('R011: semestres, sedes y planes son públicos; un único semestre activo y planes con versión', async () => {
  const semesters = await api.get('/catalog/semesters');
  assert.equal(semesters.status, 200);
  assert.deepEqual(semesters.body.filter((s) => s.active).map((s) => s.code), ['2027-1']);
  const campuses = await api.get('/catalog/campuses');
  assert.equal(campuses.status, 200);
  assert.ok(campuses.body.some((c) => c.name === 'Sede Ingeniería (Calle 40)'));
  const plans = await api.get('/catalog/study-plans');
  assert.equal(plans.status, 200);
  assert.ok(plans.body.every((p) => ['ANTIGUO', 'NUEVO'].includes(p.version)));
  const sistemas = plans.body.filter((p) => p.code === '020').map((p) => p.version).sort();
  assert.deepEqual(sistemas, ['ANTIGUO', 'NUEVO']);
  assert.ok(plans.body.some((p) => p.name.startsWith('Licenciatura')), 'RF-34: licenciaturas en datos semilla');
});

test('R011: la base rechaza un segundo semestre activo y un plan repetido en la misma versión', async () => {
  await assert.rejects(ctx.db.query(`UPDATE semesters SET active = TRUE WHERE code = '2026-3'`));
  await assert.rejects(ctx.db.query(
    `INSERT INTO study_plans (code, name, faculty, version) VALUES ('020', 'x', 'y', 'NUEVO')`));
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
  assert.ok(pensum.body.some((s) => s.internalCode === '0913'), 'RF-31: códigos del pensum antiguo');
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
