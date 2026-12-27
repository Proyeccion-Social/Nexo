import assert from 'node:assert/strict';
import test from 'node:test';
import { crossings } from '../../src/format/crossings.ts';

const entry = (id, name, color = '#CFB9FF') => ({ subject: { id, name }, group: { id: id * 10, code: '020-81' }, color });
const block = (id, label, day, startHour = 14, endHour = 18, color = '#E8E8E8') => ({ id, label, day, startHour, endHour, color });
const OWN = { kind: 'group', id: 99, label: 'Física (020-82)' };
const subject = (id, name, startHour, endHour) => ({ kind: 'group', id: id * 10, label: `${name} (020-81)`, startHour, endHour });
const conflict = (day, other, swapped = false) => {
  const own = { ...OWN, startHour: other.startHour, endHour: other.endHour };
  return { day, first: swapped ? other : own, second: swapped ? own : other };
};
const schedule = { entries: [entry(1, 'Matemáticas discretas'), entry(2, 'Química (teórica)', '#ABEBC6'), entry(3, 'Química (teórica)', '#FAE9B7')], blocks: [] };
const read = (conflicts, of = schedule) => crossings(conflicts, 99, of).map(({ name, color, when }) => [name, color, when]);

test('R036: dos días a la misma hora se dicen juntos, y a horas distintas, cada una una vez', () => {
  const math = (start, end) => subject(1, 'Matemáticas discretas', start, end);
  assert.deepEqual(read([conflict(2, math(16, 18)), conflict(4, math(16, 18), true)]), [['Matemáticas discretas', '#CFB9FF', 'Mar y Jue, 16:00 a 18:00']]);
  assert.deepEqual(read([conflict(4, math(14, 16)), conflict(2, math(16, 18))]), [['Matemáticas discretas', '#CFB9FF', 'Mar, 16:00 a 18:00 · Jue, 14:00 a 16:00']]);
});

test('R036: cada materia tiene su renglón, aunque dos se llamen igual', () => {
  assert.deepEqual(read([conflict(1, subject(1, 'Matemáticas discretas', 8, 10)), conflict(1, subject(2, 'Química (teórica)', 8, 10)), conflict(3, subject(3, 'Química (teórica)', 8, 10))]),
    [['Matemáticas discretas', '#CFB9FF', 'Lun, 8:00 a 10:00'], ['Química (teórica)', '#ABEBC6', 'Lun, 8:00 a 10:00'], ['Química (teórica)', '#FAE9B7', 'Mié, 8:00 a 10:00']]);
});

test('R036: un bloque personal de varios días sale una vez, y dos distintos con el mismo nombre, dos', () => {
  const blocks = [block(1, 'Trabajo', 1), block(2, 'Trabajo', 3), block(3, 'Trabajo', 5, 14, 18, '#FCD5D8')];
  const side = (one) => ({ kind: 'block', id: one.id, label: one.label, startHour: one.startHour, endHour: one.endHour });
  assert.deepEqual(read(blocks.map((one) => conflict(one.day, side(one))), { entries: [], blocks }),
    [['Trabajo', '#E8E8E8', 'Lun y Mié, 14:00 a 18:00'], ['Trabajo', '#FCD5D8', 'Vie, 14:00 a 18:00']]);
  // En un horario de invitado los bloques llegan sin id.
  assert.deepEqual(read(blocks.map((one) => conflict(one.day, { ...side(one), id: null })), { entries: [], blocks }),
    [['Trabajo', '#E8E8E8', 'Lun y Mié, 14:00 a 18:00'], ['Trabajo', '#FCD5D8', 'Vie, 14:00 a 18:00']]);
  // Uno con el mismo id que el grupo no se confunde con él.
  const same = block(99, 'Gimnasio', 2);
  assert.deepEqual(read([conflict(2, side(same), true)], { entries: [], blocks: [same] }), [['Gimnasio', '#E8E8E8', 'Mar, 14:00 a 18:00']]);
});

test('R036: si lo que se cruza ya no está en el horario, queda como lo dice el servidor', () => {
  assert.deepEqual(read([conflict(1, subject(7, 'Ética', 8, 10))]), [['Ética (020-81)', null, 'Lun, 8:00 a 10:00']]);
});
