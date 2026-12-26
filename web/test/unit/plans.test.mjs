import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakeApi } from './browser-globals.mjs';
import { api } from '../../src/api/client.ts';
import { changesPlan, importSummary, planInFileName, planName, plansSummary, planSummary, planValue } from '../../src/format/plans.ts';
import { offerImport, resumeImport } from '../../src/state/import.ts';

const NONE = { added: 0, changed: 0, removed: 0, unchanged: 0, warnings: 0 };

test('R130: el resumen nombra solo lo que hay, en singular y plural', () => {
  assert.equal(planSummary(NONE), 'No hay asignaturas para cargar.');
  assert.equal(planSummary({ ...NONE, added: 1, changed: 2, removed: 1 }), '1 asignatura entra al plan. 2 asignaturas cambian. 1 asignatura sale del plan.');
  assert.equal(planSummary({ ...NONE, removed: 2, unchanged: 3 }), '2 asignaturas salen del plan. 3 asignaturas sin cambios.');
});

test('R130: el resumen de varios archivos separa los que cambian, los que no y los que tienen errores', () => {
  const plan = (changes = {}) => ({ plan: { isNew: false }, totals: NONE, cases: [], errors: [], ...changes });
  assert.equal(plansSummary({ ready: 1, plans: [plan(), plan(), plan({ errors: [{}] })] }),
    '1 plan con cambios. 1 plan sin cambios. 1 archivo con errores, que no se cargará.');
  assert.equal(plansSummary({ ready: 2, plans: [plan({ cases: [{}] }), plan({ cases: [{}, {}] })] }), '2 planes con cambios. 3 casos con sugerencia, que puedes cambiar.');
  assert.equal(changesPlan(plan()), false);
  assert.equal(changesPlan(plan({ plan: { isNew: true } })), true);
  assert.equal(changesPlan(plan({ totals: { ...NONE, removed: 1 } })), true);
});

test('R041: el aviso dice qué quedó guardado', () => {
  const plan = { ...NONE, plan: { code: '020', name: 'Sistemas', number: 335 }, added: 1, removed: 1 };
  assert.equal(importSummary({ plans: [plan], skipped: 0 }), 'Plan 335 de Sistemas actualizado: 1 asignatura agregada, 0 con cambios y 1 retirada.');
  assert.equal(importSummary({ plans: [plan, { ...plan, added: 0, removed: 0, unchanged: 9 }], skipped: 0 }), importSummary({ plans: [plan], skipped: 0 }));
  assert.equal(importSummary({ plans: [plan, plan], skipped: 2 }), '2 planes actualizados: 2 asignaturas agregadas, 0 con cambios y 2 retiradas. 2 archivos con errores sin cargar.');
});

test('R130: los valores y los planes se entienden', () => {
  assert.equal(planValue('credits', null), 'sin dato');
  assert.equal(planValue('type', 'NINGUNA'), 'obligatoria');
  assert.equal(planValue('type', 'PROPEDEUTICA'), 'propedéutica');
  assert.equal(planValue('prerequisites', ['0913', '1001']), '0913, 1001');
  assert.equal(planValue('prerequisites', []), 'ninguno');
  assert.equal(planName({ code: '020', name: 'Sistemas', number: null }), '020 · Sistemas');
  assert.equal(planName({ code: '020', name: 'Sistemas', number: 335 }), '020 · Sistemas, plan 335');
});

test('R130: el nombre del archivo dice la carrera y el número, o hay que pedirlos', () => {
  assert.deepEqual(planInFileName('plan-020-335.csv'), { code: '020', number: 335 });
  assert.deepEqual(planInFileName('PLAN-f99-1.CSV'), { code: 'F99', number: 1 });
  for (const name of ['sistemas.csv', 'plan-020.csv', 'plan-020-0.csv', 'plan-020-335 (1).csv', 'plan-020-335.txt', 'mi-plan-020-335.csv']) assert.equal(planInFileName(name), null, name);
});

test('R130, R131: la confirmación lleva los archivos, a qué plan van, lo que se mostró y lo elegido', async () => {
  const calls = fakeApi(() => ({ status: 200, body: {} }));
  const uploads = [{ name: 'plan-020-335.csv', file: new Blob(['x']), target: null }, { name: 'otro.csv', file: new Blob(['y']), target: { planCode: '015', number: 2 } }];
  await api.admin.importPlans(uploads, { 'a/b/c': 'ARCHIVO' }, 'abc');
  const { body } = calls.at(-1);
  assert.deepEqual(['targets', 'choices', 'token'].map((name) => body.get(name)), ['{"1":{"planCode":"015","number":2}}', '{"a/b/c":"ARCHIVO"}', 'abc']);
  assert.deepEqual(await Promise.all(body.getAll('files').map(async (file) => [file.name, await file.text()])), [['plan-020-335.csv', 'x'], ['otro.csv', 'y']]);
  await api.admin.previewPlans(uploads, {}, 1);
  assert.equal(calls.at(-1).body.get('detail'), '1');
  await api.admin.previewPlans(uploads, {});
  assert.equal(calls.at(-1).body.has('detail'), false);
});

test('R133: al abrir la vista se muestra la última carga, sin pisar la que esté en curso', async () => {
  fakeApi(() => ({ status: 200, body: { job: { id: 'a', status: 'failed', error: 'Se interrumpió.', finishedAt: '2026-12-24T10:00:00Z' } } }));
  await resumeImport();
  assert.deepEqual(offerImport.get(), { status: 'failed', report: null, error: 'Se interrumpió.', finishedAt: '2026-12-24T10:00:00Z' });
  offerImport.set({ status: 'processing' });
  await resumeImport();
  assert.equal(offerImport.get().status, 'processing');
});
