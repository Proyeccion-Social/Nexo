import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluate, findConflicts, MAX_CREDITS, MAX_SCHEDULES, overlaps } from '../dist/planner/planner-rules.js';

const group = (groupId, subjectId, credits, sessions, semesterId = 1) => ({
  groupId, subjectId, credits, semesterId, subjectName: `Asignatura ${subjectId}`, groupCode: `020-${groupId}`,
  sessions: sessions.map(([day, startHour, endHour]) => ({ day, startHour, endHour })),
});
const block = (id, day, startHour, endHour) => ({ id, label: `Bloque ${id}`, day, startHour, endHour });

test('los límites son 21 créditos y cinco horarios', () => {
  assert.equal(MAX_CREDITS, 21);
  assert.equal(MAX_SCHEDULES, 5);
});

test('detecta cruces el mismo día y acepta sesiones contiguas u otros días', () => {
  assert.equal(overlaps({ day: 1, startHour: 7, endHour: 9 }, { day: 1, startHour: 8, endHour: 10 }), true);
  assert.equal(overlaps({ day: 1, startHour: 7, endHour: 9 }, { day: 1, startHour: 9, endHour: 11 }), false);
  assert.equal(overlaps({ day: 1, startHour: 7, endHour: 9 }, { day: 2, startHour: 7, endHour: 9 }), false);
  assert.equal(overlaps({ day: 3, startHour: 6, endHour: 12 }, { day: 3, startHour: 8, endHour: 9 }), true);
});

test('el cruce entre un grupo y un bloque manual se reporta con ambos lados', () => {
  const conflicts = findConflicts([group(1, 1, 3, [[1, 7, 9]])], [block(5, 1, 8, 10)]);
  assert.equal(conflicts.length, 1);
  assert.deepEqual(conflicts[0].first, { day: 1, startHour: 7, endHour: 9, kind: 'group', id: 1,
    label: 'Asignatura 1 (020-1)' });
  assert.equal(conflicts[0].second.kind, 'block');
  assert.equal(conflicts[0].second.id, 5);
});

test('no compara sesiones del mismo grupo entre sí', () => {
  assert.deepEqual(findConflicts([group(1, 1, 3, [[1, 7, 9], [1, 8, 10]])], []), []);
});

test('21 créditos son válidos y 22 exceden el límite', () => {
  const seven = [group(1, 1, 7, [[1, 7, 8]]), group(2, 2, 7, [[1, 8, 9]]), group(3, 3, 7, [[1, 9, 10]])];
  const ok = evaluate(seven, [], 1);
  assert.equal(ok.valid, true);
  assert.equal(ok.totalCredits, 21);
  const exceeded = evaluate([...seven, group(4, 4, 1, [[2, 7, 8]])], [], 1);
  assert.equal(exceeded.valid, false);
  assert.equal(exceeded.totalCredits, 22);
  assert.deepEqual(exceeded.violations.map((v) => v.code), ['CREDIT_LIMIT_EXCEEDED']);
});

test('R072: 0 créditos no cuentan para el tope', () => {
  const seven = [group(1, 1, 7, [[1, 7, 8]]), group(2, 2, 7, [[1, 8, 9]]), group(3, 3, 7, [[1, 9, 10]])];
  const result = evaluate([...seven, group(4, 4, 0, [[2, 7, 8]])], [], 1);
  assert.equal(result.valid, true);
  assert.equal(result.totalCredits, 21);
  assert.deepEqual(result.violations, []);
});

test('una asignatura solo puede aparecer una vez', () => {
  const result = evaluate([group(1, 9, 3, [[1, 7, 9]]), group(2, 9, 3, [[2, 7, 9]])], [], 1);
  assert.deepEqual(result.violations.map((v) => v.code), ['SUBJECT_ALREADY_IN_SCHEDULE']);
});

test('rechaza grupos de otro semestre y acepta asignaturas de planes distintos', () => {
  const result = evaluate([group(1, 1, 3, [[1, 7, 9]], 2)], [], 1);
  assert.deepEqual(result.violations.map((v) => v.code), ['GROUP_NOT_IN_SEMESTER']);
  // Las reglas no conocen el plan: dos asignaturas de proyectos curriculares distintos son válidas.
  assert.equal(evaluate([group(1, 100, 3, [[1, 7, 9]]), group(2, 200, 3, [[2, 7, 9]])], [], 1).valid, true);
});

test('reporta todas las violaciones a la vez para la validación pública', () => {
  const result = evaluate([group(1, 1, 12, [[1, 7, 9]]), group(2, 2, 12, [[1, 8, 10]])], [block(null, 1, 9, 11)], 1);
  assert.equal(result.valid, false);
  assert.deepEqual(result.violations.map((v) => v.code).sort(), ['CREDIT_LIMIT_EXCEEDED', 'SCHEDULE_CONFLICT']);
  assert.equal(result.conflicts.length, 2);
  assert.match(result.violations.find((v) => v.code === 'SCHEDULE_CONFLICT').message, /lunes/);
});

test('no existe regla de prerrequisitos: evaluate no recibe ni valida historial académico', () => {
  assert.equal(evaluate.length, 3);
  assert.equal(evaluate([group(1, 1051, 3, [[1, 7, 9]])], [], 1).valid, true);
});
