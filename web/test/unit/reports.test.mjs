import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakeApi } from './browser-globals.mjs';
import { api } from '../../src/api/client.ts';
import { attendProblem, excerpt, reportedSession, reportedText, reportPath, reportProblem } from '../../src/format/reports.ts';

test('R122: dice lo que falta y cuenta los caracteres como la API', () => {
  assert.match(reportProblem('', 'El aula cambió.'), /Elige/);
  assert.match(reportProblem('CAMBIO_SALON', `   ${'a'.repeat(9)}   `), /al menos 10/);
  assert.equal(reportProblem('CAMBIO_SALON', 'a'.repeat(10)), null);
  assert.equal(reportProblem('SUGERENCIA', '🙂'.repeat(2000)), null);
  assert.match(reportProblem('SUGERENCIA', 'a'.repeat(2001)), /2001/);
});

test('R124: el cambio de estado exige un estado y una nota', () => {
  assert.match(attendProblem('', 'Corregido.'), /estado/);
  assert.match(attendProblem('RESUELTO', '   '), /nota/);
  assert.match(attendProblem('RESUELTO', 'a'.repeat(1001)), /1001/);
  assert.equal(attendProblem('RESUELTO', 'Corregido.'), null);
});

test('R122: la ruta enviada siempre es una que la API acepta', () => {
  for (const [pathname, sent] of [['/', '/'], ['/horarios/12', '/horarios/12'], ['/mis-reportes', '/mis-reportes'],
    ['/no.existe/%C3%A1', '/noexiste/C3A1'], ['//otro', '/otro'], ['/%%', '/']]) {
    assert.equal(reportPath(pathname), sent);
  }
  const long = reportPath(`/${'a'.repeat(400)}`);
  assert.equal(long.length, 200);
  assert.match(long, /^\/[A-Za-z0-9/_-]*$/);
});

test('R123: lo reportado se lee completo y omite lo que falta', () => {
  const target = { kind: 'GROUP', semester: '2027-1', subject: { code: '1001', name: 'Cálculo' } };
  assert.equal(reportedText(target), 'Cálculo (cód. 1001). 2027-1');
  assert.equal(reportedText({ ...target, group: { code: '020-81', teacher: 'ANA' } }), 'Cálculo (cód. 1001), grupo 020-81 con ANA. 2027-1');
  assert.equal(reportedText({ ...target, group: { code: '020-81', teacher: '' } }), 'Cálculo (cód. 1001), grupo 020-81. 2027-1');
  assert.equal(reportedSession({ day: 1, startHour: 7, endHour: 9, campus: 'Macarena A', room: 'Aula 301' }), 'Lun 7:00 a 9:00, Macarena A, Aula 301');
  assert.equal(reportedSession({ day: 1, startHour: 7, endHour: 9, campus: null, room: '' }), 'Lun 7:00 a 9:00');
});

test('R124: la bandeja muestra el comienzo de una descripción larga sin partir un emoji', () => {
  assert.equal(excerpt('Uno\n\ndos  tres'), 'Uno dos tres');
  assert.equal(excerpt('🙂'.repeat(161)), `${'🙂'.repeat(160)}…`);
});

test('las listas de reportes solo envían los filtros elegidos', async () => {
  const calls = fakeApi(() => ({ body: { total: 0, nextCursor: null, items: [] } }));
  await api.myReports(null);
  await api.myReports(31);
  await api.admin.reports({ status: '', type: '', subject: '' }, null);
  await api.admin.reports({ status: 'PENDIENTE', type: '', subject: 'cálculo' }, 7);
  assert.deepEqual(calls.map(({ url }) => url), ['/api/v1/me/reports', '/api/v1/me/reports?cursor=31', '/api/v1/admin/reports',
    '/api/v1/admin/reports?status=PENDIENTE&subject=c%C3%A1lculo&cursor=7']);
});
