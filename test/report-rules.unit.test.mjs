// R050, R053 y R110: reglas de los reportes sin base de datos.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pathOnly, statusConflict } from '../dist/feedback/report-rules.js';

test('R050: de la ruta queda solo el camino', () => {
  for (const [path, expected] of [['/', '/'], ['/planificador?groupIds=1,2&blocks=1-6-8', '/planificador'],
    ['/verificar#token=secreto', '/verificar'], ['/a#x?y', '/a'], ['/a?x#y', '/a'], ['#token=x', ''], ['', '']]) {
    assert.equal(pathOnly(path), expected);
  }
});

test('R053, R110: un cambio exige la versión vigente y un estado distinto', () => {
  const current = { status: 'EN_REVISION', version: 3 };
  assert.equal(statusConflict(current, { status: 'RESUELTO', version: 3 }), null);
  assert.equal(statusConflict(current, { status: 'PENDIENTE', version: 3 }), null);
  assert.equal(statusConflict(current, { status: 'EN_REVISION', version: 3 }), 'REPORT_STATUS_UNCHANGED');
  for (const version of [2, 4]) assert.equal(statusConflict(current, { status: 'RESUELTO', version }), 'REPORT_CHANGED');
  // Con la versión vieja manda el conflicto, aunque el estado coincida: el historial cambió.
  assert.equal(statusConflict(current, { status: 'EN_REVISION', version: 2 }), 'REPORT_CHANGED');
});
