import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakeApi } from './browser-globals.mjs';
import { api } from '../../src/api/client.ts';
import { planName, planSummary, planValue } from '../../src/format/plans.ts';
import { offerImport, resumeImport } from '../../src/state/import.ts';

test('R130: el resumen nombra solo lo que hay, en singular y plural', () => {
  const none = { added: [], changed: [], creditConflicts: [], unchanged: 0, untouched: 0, warnings: [], errors: [] };
  assert.equal(planSummary(none), 'El archivo no tiene asignaturas que se puedan leer.');
  assert.equal(planSummary({ ...none, added: [{}], changed: [{}, {}], untouched: 1 }),
    '1 asignatura entra al plan. 2 asignaturas cambian. 1 asignatura del plan que el archivo no nombra: se conserva.');
  assert.equal(planSummary({ ...none, creditConflicts: [{}], unchanged: 3 }), '1 asignatura con créditos distintos. 3 asignaturas sin cambios.');
});

test('R130: los valores y las versiones se entienden', () => {
  assert.equal(planValue('credits', null), 'sin dato');
  assert.equal(planValue('type', 'NINGUNA'), 'obligatoria');
  assert.equal(planValue('prerequisites', ['0913', '1001']), '0913, 1001');
  assert.equal(planName({ code: '020', name: 'Sistemas', version: 'ANTIGUO' }), '020 · Sistemas (pensum antiguo)');
});

test('R131: la confirmación lleva el archivo, lo que se mostró y las decisiones', async () => {
  const calls = fakeApi(() => ({ status: 200, body: {} }));
  await api.admin.importPlan({ planCode: '020', version: 'NUEVO', file: new Blob(['x']) }, 'abc', { 1001: 'NEXO' });
  const { body } = calls.at(-1);
  assert.deepEqual(['planCode', 'version', 'token', 'decisions'].map((name) => body.get(name)), ['020', 'NUEVO', 'abc', '{"1001":"NEXO"}']);
  assert.equal(await body.get('file').text(), 'x');
});

test('R133: al abrir la vista se muestra la última carga, sin pisar la que esté en curso', async () => {
  fakeApi(() => ({ status: 200, body: { job: { id: 'a', status: 'failed', error: 'Se interrumpió.', finishedAt: '2026-12-24T10:00:00Z' } } }));
  await resumeImport();
  assert.deepEqual(offerImport.get(), { status: 'failed', report: null, error: 'Se interrumpió.', finishedAt: '2026-12-24T10:00:00Z' });
  offerImport.set({ status: 'processing' });
  await resumeImport();
  assert.equal(offerImport.get().status, 'processing');
});
