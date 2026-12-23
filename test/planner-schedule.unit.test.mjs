import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { InvalidValue, NotInSchedule, RuleViolation } from '../dist/planner/domain/errors.js';
import { personalBlock, Schedule } from '../dist/planner/domain/schedule.js';

const offered = (groupId, subjectId, sessions, { credits = 3, semesterId = 1 } = {}) => ({
  groupId, subjectId, credits, semesterId, subjectName: `Asignatura ${subjectId}`, groupCode: `G${groupId}`,
  sessions: sessions.map(([day, startHour, endHour]) => ({ day, startHour, endHour })),
});
const planned = (color, ...args) => ({ ...offered(...args), color });
const work = { id: 9, label: 'Trabajo', day: 3, startHour: 14, endHour: 18, color: '#9E9E9E' };

/** Asignaturas 1 (lunes 7-9), 2 (martes 7-9) y 3 (jueves 7-9), y trabajo el miércoles de 14 a 18. */
const sample = (extra = {}) => new Schedule({ semesterId: 1, blocks: [work], groups: [
  planned('#111111', 10, 1, [[1, 7, 9]]), planned('#222222', 20, 2, [[2, 7, 9]]), planned('#333333', 30, 3, [[4, 7, 9]]),
], ...extra });

function rejects(schedule, change, expected) {
  const before = structuredClone(schedule.contents());
  assert.throws(() => change(schedule), expected);
  assert.deepEqual(schedule.contents(), before, 'un cambio rechazado no modifica el horario');
  assert.deepEqual(schedule.changes, []);
}

test('R035: cambiar de grupo conserva el color y el lugar de la asignatura', () => {
  const schedule = sample();
  schedule.changeGroup(2, offered(21, 2, [[5, 7, 9]]));
  assert.deepEqual(schedule.contents().groups.map(({ groupId, color }) => [groupId, color]),
    [[10, '#111111'], [21, '#222222'], [30, '#333333']]);
  assert.deepEqual(schedule.changes, [{ type: 'groupChanged', subjectId: 2, groupId: 21 }]);
  assert.equal(schedule.evaluate().totalCredits, 9);
});

test('R035: las horas que solo coinciden con el grupo reemplazado no son un cruce', () => {
  const schedule = sample();
  schedule.changeGroup(2, offered(21, 2, [[2, 8, 10]]));
  assert.equal(schedule.contents().groups[1].groupId, 21);
});

test('R035: un grupo que se cruza con otra asignatura o con un bloque se rechaza', () => {
  rejects(sample(), (s) => s.changeGroup(2, offered(21, 2, [[1, 8, 10]])), (error) => {
    assert.ok(error instanceof RuleViolation);
    assert.equal(error.code, 'SCHEDULE_CONFLICT');
    assert.equal(error.message, 'Asignatura 1 (G10) (7-9 h) se cruza con Asignatura 2 (G21) (8-10 h) el lunes');
    assert.deepEqual([error.conflicts.length, error.conflicts[0].second.id], [1, 21]);
    return true;
  });
  rejects(sample(), (s) => s.changeGroup(2, offered(22, 2, [[3, 17, 19]])), { code: 'SCHEDULE_CONFLICT',
    message: 'Asignatura 2 (G22) (17-19 h) se cruza con Trabajo (14-18 h) el miércoles' });
});

test('R035: asignatura ausente, grupo de otra asignatura, otro semestre y semestre cerrado', () => {
  rejects(sample(), (s) => s.changeGroup(8, offered(80, 8, [[5, 7, 9]])), NotInSchedule);
  rejects(sample(), (s) => s.changeGroup(2, offered(11, 1, [[5, 7, 9]])), InvalidValue);
  rejects(sample(), (s) => s.changeGroup(2, offered(21, 2, [[5, 7, 9]], { semesterId: 2 })), { code: 'GROUP_NOT_IN_SEMESTER' });
  rejects(sample({ closed: true }), (s) => s.changeGroup(2, offered(21, 2, [[5, 7, 9]])), { code: 'SEMESTER_CLOSED' });
});

test('R035: elegir el grupo que ya está no cambia nada', () => {
  const schedule = sample();
  schedule.changeGroup(2, offered(20, 2, [[2, 7, 9]]));
  assert.deepEqual(schedule.changes, []);
});

test('R036: cada grupo dice si está elegido, si se puede elegir o por qué no', () => {
  const schedule = sample();
  const before = structuredClone(schedule.contents());
  assert.deepEqual(schedule.optionsFor([offered(20, 2, [[2, 7, 9]]), offered(21, 2, [[2, 8, 10]]), offered(22, 2, [[1, 8, 10]])]), [
    { groupId: 20, status: 'CHOSEN', reason: null },
    { groupId: 21, status: 'AVAILABLE', reason: null },
    { groupId: 22, status: 'BLOCKED', reason: 'Asignatura 1 (G10) (7-9 h) se cruza con Asignatura 2 (G22) (8-10 h) el lunes' },
  ]);
  assert.deepEqual(schedule.contents(), before);
  assert.deepEqual(schedule.changes, []);
});

test('R036: también para una asignatura que no está, con las reglas de agregar', () => {
  const heavy = { credits: 13 };
  assert.deepEqual(sample().optionsFor([offered(80, 8, [[5, 7, 9]]), offered(81, 8, [[4, 8, 9]]), offered(82, 8, [[5, 7, 9]], heavy)])
    .map(({ status, reason }) => [status, reason]), [
    ['AVAILABLE', null],
    ['BLOCKED', 'Asignatura 3 (G30) (7-9 h) se cruza con Asignatura 8 (G81) (8-9 h) el jueves'],
    ['BLOCKED', 'El horario suma 22 créditos y el máximo por semestre es 21'],
  ]);
});

test('R036: en un semestre cerrado solo se ve el grupo elegido', () => {
  assert.deepEqual(sample({ closed: true }).optionsFor([offered(20, 2, [[2, 7, 9]]), offered(21, 2, [[5, 7, 9]])])
    .map(({ status }) => status), ['CHOSEN', 'BLOCKED']);
});

test('R022: un semestre cerrado rechaza cualquier cambio', () => {
  for (const change of [
    (s) => s.ensureOpen(), (s) => s.rename('x'), (s) => s.annotate('x'), (s) => s.addGroup(offered(80, 8, [[5, 7, 9]])),
    (s) => s.recolorGroup(10, '#000000'), (s) => s.removeGroup(10), (s) => s.removeBlock(9),
    (s) => s.updateBlock(9, { day: 5 }), (s) => s.addBlock(personalBlock({ label: 'x', day: 5, startHour: 7, endHour: 8 })),
  ]) rejects(sample({ closed: true }), change, { code: 'SEMESTER_CLOSED' });
});

test('R017, R019 y R020: agregar, quitar y recolorear registran solo lo que cambió', () => {
  const schedule = sample();
  schedule.addGroup(offered(80, 8, [[5, 7, 9]]));
  schedule.recolorGroup(10, '#ABCDEF');
  schedule.removeGroup(20);
  schedule.updateBlock(9, { day: 6 });
  schedule.removeBlock(9);
  assert.deepEqual(schedule.changes.map(({ type }) => type),
    ['groupAdded', 'groupRecolored', 'groupRemoved', 'blockUpdated', 'blockRemoved']);
  assert.equal(schedule.changes[0].group.color, '#3F51B5');
  assert.deepEqual(schedule.changes[3].block, { ...work, day: 6 });
  rejects(sample(), (s) => s.addGroup(offered(10, 1, [[1, 7, 9]])),
    { code: 'SUBJECT_ALREADY_IN_SCHEDULE', message: 'El grupo ya está en el horario' });
  rejects(sample(), (s) => s.addGroup(offered(11, 1, [[5, 7, 9]])),
    { code: 'SUBJECT_ALREADY_IN_SCHEDULE', message: 'Asignatura 1 ya está en el horario con el grupo G10' });
  rejects(sample(), (s) => s.removeGroup(99), NotInSchedule);
  rejects(sample(), (s) => s.updateBlock(99, {}), NotInSchedule);
});

test('un bloque personal exige etiqueta y horas en orden, y no se puede poner sobre una clase', () => {
  assert.throws(() => personalBlock({ label: 'x', day: 1, startHour: 9, endHour: 9 }), InvalidValue);
  assert.throws(() => personalBlock({ label: '  ', day: 1, startHour: 9, endHour: 10 }), InvalidValue);
  rejects(sample(), (s) => s.updateBlock(9, { endHour: 14 }), InvalidValue);
  rejects(sample(), (s) => s.updateBlock(9, { day: 1, startHour: 8, endHour: 9 }), { code: 'SCHEDULE_CONFLICT' });
});

test('D050: el dominio no importa Nest, SQL ni otra capa', async () => {
  const folder = new URL('../src/planner/domain/', import.meta.url);
  const files = await readdir(folder);
  assert.ok(files.length >= 4);
  for (const file of files) {
    const source = await readFile(new URL(file, folder), 'utf8');
    for (const [, path] of source.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
      assert.match(path, /^\.\/[a-z-]+\.js$/, `${file} importa ${path}`);
    }
  }
});
