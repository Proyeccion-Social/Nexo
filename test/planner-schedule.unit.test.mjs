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
    assert.equal(error.message, 'Asignatura 1 (G10) (7:00 a 9:00) se cruza con Asignatura 2 (G21) (8:00 a 10:00) el lunes');
    assert.deepEqual([error.conflicts.length, error.conflicts[0].second.id], [1, 21]);
    return true;
  });
  rejects(sample(), (s) => s.changeGroup(2, offered(22, 2, [[3, 17, 19]])), { code: 'SCHEDULE_CONFLICT',
    message: 'Asignatura 2 (G22) (17:00 a 19:00) se cruza con Trabajo (14:00 a 18:00) el miércoles' });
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
  const free = { reason: null, blockedBy: null, conflicts: [] };
  assert.deepEqual(schedule.optionsFor([offered(20, 2, [[2, 7, 9]]), offered(21, 2, [[2, 8, 10]]), offered(22, 2, [[1, 8, 10]])]), [
    { groupId: 20, status: 'CHOSEN', ...free },
    { groupId: 21, status: 'AVAILABLE', ...free },
    { groupId: 22, status: 'BLOCKED', reason: 'Asignatura 1 (G10) (7:00 a 9:00) se cruza con Asignatura 2 (G22) (8:00 a 10:00) el lunes',
      blockedBy: 'SCHEDULE_CONFLICT', conflicts: [{ day: 1,
        first: { kind: 'group', id: 10, label: 'Asignatura 1 (G10)', day: 1, startHour: 7, endHour: 9 },
        second: { kind: 'group', id: 22, label: 'Asignatura 2 (G22)', day: 1, startHour: 8, endHour: 10 } }] },
  ]);
  assert.deepEqual(schedule.contents(), before);
  assert.deepEqual(schedule.changes, []);
});

test('R036: también para una asignatura que no está, con las reglas de agregar', () => {
  const heavy = { credits: 13 };
  assert.deepEqual(sample().optionsFor([offered(80, 8, [[5, 7, 9]]), offered(81, 8, [[4, 8, 9]]), offered(82, 8, [[5, 7, 9]], heavy)])
    .map(({ status, reason }) => [status, reason]), [
    ['AVAILABLE', null],
    ['BLOCKED', 'Asignatura 3 (G30) (7:00 a 9:00) se cruza con Asignatura 8 (G81) (8:00 a 9:00) el jueves'],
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

const waiting = (subjectId, credits = 3, color = '#444444') => ({ subjectId, subjectName: `Asignatura ${subjectId}`, credits, color });

test('R170: una materia sin grupo no suma créditos ni ocupa horas, y conserva su color al recibir uno', () => {
  const schedule = sample();
  schedule.addSubject({ subjectId: 8, subjectName: 'Asignatura 8', credits: 4 }, '#ABCDEF');
  const { valid, totalCredits, credits } = schedule.evaluate();
  assert.deepEqual({ valid, totalCredits, credits },
    { valid: true, totalCredits: 9, credits: { status: 'NORMAL', ungroupedSubjects: 1, ungroupedCredits: 4 } });
  schedule.changeGroup(8, offered(80, 8, [[5, 7, 9]], { credits: 4 }));
  assert.equal(schedule.contents().groups.at(-1).color, '#ABCDEF');
  assert.deepEqual(schedule.contents().ungrouped, []);
  assert.equal(schedule.evaluate().totalCredits, 13);
  schedule.releaseGroup(8);
  schedule.releaseGroup(8);
  schedule.recolorSubject(8, '#000000');
  assert.deepEqual(schedule.contents().ungrouped, [waiting(8, 4, '#000000')]);
  schedule.removeSubject(8);
  schedule.removeSubject(1);
  assert.deepEqual(schedule.contents().groups.map(({ subjectId }) => subjectId), [2, 3]);
  assert.deepEqual(schedule.changes.slice(1), [
    { type: 'groupChanged', subjectId: 8, groupId: 80 }, { type: 'groupChanged', subjectId: 8, groupId: null },
    { type: 'subjectRecolored', subjectId: 8, color: '#000000' }, { type: 'subjectRemoved', subjectId: 8 },
    { type: 'subjectRemoved', subjectId: 1 },
  ]);
  assert.equal(schedule.changes[0].type, 'subjectAdded');
});

test('R170: rechazos de una materia sin grupo', () => {
  const subject8 = { subjectId: 8, subjectName: 'Asignatura 8', credits: 3 };
  const with8 = (extra) => sample({ ungrouped: [waiting(8)], ...extra });
  const repeated = { code: 'SUBJECT_ALREADY_IN_SCHEDULE', message: 'Asignatura 8 ya está en el horario' };
  rejects(with8(), (s) => s.addSubject(subject8), repeated);
  rejects(with8(), (s) => s.addGroup(offered(80, 8, [[5, 7, 9]])), repeated);
  rejects(sample(), (s) => s.addSubject({ subjectId: 1, subjectName: 'Asignatura 1', credits: 3 }), { code: 'SUBJECT_ALREADY_IN_SCHEDULE' });
  rejects(with8(), (s) => s.changeGroup(8, offered(80, 8, [[1, 8, 10]])), { code: 'SCHEDULE_CONFLICT' });
  rejects(with8(), (s) => s.changeGroup(8, offered(80, 8, [[5, 7, 9]], { credits: 13 })), { code: 'CREDIT_LIMIT_EXCEEDED' });
  rejects(with8(), (s) => s.changeGroup(8, offered(20, 2, [[2, 7, 9]])), InvalidValue);
  for (const change of [(s) => s.releaseGroup(9), (s) => s.recolorSubject(9, '#000000'), (s) => s.removeSubject(9)]) {
    rejects(with8(), change, NotInSchedule);
  }
  for (const change of [(s) => s.addSubject({ ...subject8, subjectId: 9 }), (s) => s.changeGroup(8, offered(80, 8, [[5, 7, 9]])),
    (s) => s.releaseGroup(1), (s) => s.recolorSubject(8, '#000000'), (s) => s.removeSubject(8)]) {
    rejects(with8({ closed: true }), change, { code: 'SEMESTER_CLOSED' });
  }
});

test('R170: un horario admite 30 materias, con grupo o sin él', () => {
  const full = () => sample({ ungrouped: Array.from({ length: 27 }, (_, index) => waiting(100 + index)) });
  const next = { subjectId: 8, subjectName: 'Asignatura 8', credits: 3 };
  rejects(full(), (s) => s.addSubject(next), { code: 'SUBJECT_LIMIT_REACHED' });
  rejects(full(), (s) => s.addGroup(offered(80, 8, [[5, 7, 9]])), { code: 'SUBJECT_LIMIT_REACHED' });
  const schedule = full();
  schedule.changeGroup(100, offered(90, 100, [[5, 7, 9]]));
  schedule.removeSubject(101);
  schedule.addSubject(next);
  assert.equal(schedule.contents().ungrouped.length, 26);
});

test('R172: un horario de más de 21 créditos se puede usar mientras no sume más', () => {
  const exceeded = () => sample({ groups: [planned('#111111', 10, 1, [[1, 7, 9]], { credits: 12 }), planned('#222222', 20, 2, [[2, 7, 9]], { credits: 11 })],
    ungrouped: [waiting(8)] });
  assert.equal(exceeded().evaluate().credits.status, 'EXCEEDED');
  const schedule = exceeded();
  schedule.updateBlock(9, { day: 5 });
  schedule.addBlock(personalBlock({ label: 'Gym', day: 6, startHour: 7, endHour: 8 }));
  schedule.changeGroup(1, offered(11, 1, [[4, 7, 9]], { credits: 12 }));
  schedule.addSubject({ subjectId: 7, subjectName: 'Asignatura 7', credits: 3 });
  assert.equal(schedule.changes.length, 4);
  rejects(exceeded(), (s) => s.changeGroup(8, offered(80, 8, [[5, 7, 9]], { credits: 0 })), { code: 'CREDIT_LIMIT_EXCEEDED' });
  rejects(exceeded(), (s) => s.addGroup(offered(70, 7, [[5, 7, 9]])), { code: 'CREDIT_LIMIT_EXCEEDED' });
  assert.deepEqual(exceeded().optionsFor([offered(11, 1, [[4, 7, 9]], { credits: 12 }), offered(80, 8, [[5, 7, 9]])]).map(({ status, blockedBy }) => [status, blockedBy]),
    [['AVAILABLE', null], ['BLOCKED', 'CREDIT_LIMIT_EXCEEDED']]);
  schedule.removeSubject(2);
  assert.equal(schedule.evaluate().credits.status, 'NORMAL');
});

test('R172: cada total de créditos da su estado', () => {
  const status = (credits) => new Schedule({ semesterId: 1, groups: [planned('#111111', 10, 1, [], { credits })] }).evaluate().credits.status;
  assert.deepEqual([0, 17, 18, 20, 21, 22, 23].map(status), ['NORMAL', 'NORMAL', 'NEAR', 'NEAR', 'FULL', 'EXCEEDED', 'EXCEEDED']);
});

test('R174: cuenta los grupos que se pueden elegir, con el elegido, y dice qué regla los impide todos', () => {
  const count = (schedule, ...groups) => { const { total, selectable, blockedBy } = schedule.countFor(groups); return [total, selectable, blockedBy]; };
  const [free, crossed, onWork] = [offered(40, 4, [[5, 7, 9]]), offered(41, 4, [[1, 8, 10]]), offered(42, 4, [[3, 14, 16]])];
  assert.deepEqual(count(sample(), free, crossed, onWork), [3, 1, null]);
  assert.deepEqual(count(sample(), crossed, onWork), [2, 0, 'SCHEDULE_CONFLICT']);
  assert.deepEqual(count(sample()), [0, 0, null], 'una materia sin grupos');
  // El elegido cuenta aunque los demás se crucen.
  assert.deepEqual(count(sample(), offered(20, 2, [[2, 7, 9]]), offered(21, 2, [[1, 7, 9]])), [2, 1, null]);
  // Pasarse del tope es de toda la materia: se dice aunque algún grupo además se cruce.
  const heavy = (group) => ({ ...group, credits: 13 });
  assert.deepEqual(count(sample(), heavy(crossed), heavy(free)), [2, 0, 'CREDIT_LIMIT_EXCEEDED']);
  const full = sample({ ungrouped: Array.from({ length: 27 }, (_, index) => ({ subjectId: 100 + index, subjectName: 'x', credits: 0, color: '#000000' })) });
  assert.deepEqual(count(full, crossed, free), [2, 0, 'SUBJECT_LIMIT_REACHED']);
  assert.deepEqual(count(sample({ closed: true }), free), [1, 0, 'SEMESTER_CLOSED']);
});
