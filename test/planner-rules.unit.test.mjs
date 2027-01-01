import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_CREDITS, Schedule } from '../dist/planner/domain/schedule.js';
import { MAX_SCHEDULES, SemesterPlan } from '../dist/planner/domain/semester-plan.js';
import { TimeSlot } from '../dist/planner/domain/time-slot.js';

const group = (groupId, subjectId, credits, sessions, semesterId = 1) => ({
  groupId, subjectId, credits, semesterId, subjectName: `Asignatura ${subjectId}`, groupCode: `020-${groupId}`,
  color: '#3F51B5', sessions: sessions.map(([day, startHour, endHour]) => ({ day, startHour, endHour })),
});
const block = (id, day, startHour, endHour) => ({ id, label: `Bloque ${id}`, day, startHour, endHour, color: '#9E9E9E' });
const evaluate = (groups, blocks, semesterId) => new Schedule({ semesterId, groups, blocks }).evaluate();
const overlaps = (a, b) => new TimeSlot(a).overlaps(new TimeSlot(b));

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
  const { conflicts } = evaluate([group(1, 1, 3, [[1, 7, 9]])], [block(5, 1, 8, 10)], 1);
  assert.equal(conflicts.length, 1);
  assert.deepEqual(conflicts[0].first, { day: 1, startHour: 7, endHour: 9, kind: 'group', id: 1,
    label: 'Asignatura 1 (020-1)' });
  assert.equal(conflicts[0].second.kind, 'block');
  assert.equal(conflicts[0].second.id, 5);
});

test('no compara sesiones del mismo grupo entre sí', () => {
  assert.deepEqual(evaluate([group(1, 1, 3, [[1, 7, 9], [1, 8, 10]])], [], 1).conflicts, []);
});

test('21 créditos son válidos y 22 exceden el límite', () => {
  const seven = [group(1, 1, 7, [[1, 7, 8]]), group(2, 2, 7, [[1, 8, 9]]), group(3, 3, 7, [[1, 9, 10]])];
  const ok = evaluate(seven, [], 1);
  assert.equal(ok.valid, true);
  assert.equal(ok.totalCredits, 21);
  const exceeded = evaluate([...seven, group(4, 4, 1, [[2, 7, 8]])], [], 1);
  assert.equal(exceeded.valid, false);
  assert.equal(exceeded.totalCredits, 22);
  assert.deepEqual(exceeded.violations, [{ code: 'CREDIT_LIMIT_EXCEEDED',
    message: 'El horario suma 22 créditos y el máximo por semestre es 21' }]);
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
  assert.deepEqual(result.violations, [{ code: 'SUBJECT_ALREADY_IN_SCHEDULE',
    message: 'Asignatura 9 ya está en el horario con el grupo 020-1' }]);
});

test('rechaza grupos de otro semestre y acepta asignaturas de planes distintos', () => {
  const result = evaluate([group(1, 1, 3, [[1, 7, 9]], 2)], [], 1);
  assert.deepEqual(result.violations, [{ code: 'GROUP_NOT_IN_SEMESTER',
    message: 'El grupo 020-1 de Asignatura 1 no pertenece al semestre del horario' }]);
  // Las reglas no conocen el plan: dos asignaturas de proyectos curriculares distintos son válidas.
  assert.equal(evaluate([group(1, 100, 3, [[1, 7, 9]]), group(2, 200, 3, [[2, 7, 9]])], [], 1).valid, true);
});

test('reporta todas las violaciones a la vez para la validación pública', () => {
  const result = evaluate([group(1, 1, 12, [[1, 7, 9]]), group(2, 2, 12, [[1, 8, 10]])], [block(null, 1, 9, 11)], 1);
  assert.equal(result.valid, false);
  assert.deepEqual(result.violations.map((v) => v.code).sort(), ['CREDIT_LIMIT_EXCEEDED', 'SCHEDULE_CONFLICT']);
  assert.equal(result.conflicts.length, 2);
  assert.equal(result.violations.find((v) => v.code === 'SCHEDULE_CONFLICT').message,
    'Asignatura 1 (020-1) (7:00 a 9:00) se cruza con Asignatura 2 (020-2) (8:00 a 10:00) el lunes; '
    + 'Asignatura 2 (020-2) (8:00 a 10:00) se cruza con Bloque null (9:00 a 11:00) el lunes');
});

test('no existe regla de prerrequisitos: el horario no recibe ni valida historial académico', () => {
  assert.deepEqual(Object.keys(new Schedule({ semesterId: 1 }).contents()).sort(), ['blocks', 'closed', 'groups', 'semesterId', 'ungrouped', 'version']);
  assert.equal(evaluate([group(1, 1051, 3, [[1, 7, 9]])], [], 1).valid, true);
});

test('R016: el sexto horario del semestre se rechaza', () => {
  const semester = { id: 7, code: '2027-1' };
  assert.deepEqual(new SemesterPlan(semester, 4).open(' Plan A ', 'n'), { semesterId: 7, name: 'Plan A', notes: 'n' });
  assert.throws(() => new SemesterPlan(semester, 5).open('Plan F'), { code: 'SCHEDULE_LIMIT_REACHED',
    message: 'Ya tienes 5 horarios en el semestre 2027-1; elimina uno para crear otro' });
});
