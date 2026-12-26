// Diferencias entre dos horarios (R180, D235).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { differenceNotes, differences, differenceText } from '../../src/format/compare.ts';

const subject = (id) => ({ id, name: `Materia ${id}` });
const entry = (id, groupId, position = id) => ({ subject: subject(id), group: { id: groupId, code: `G${groupId}` }, position, color: '#fff' });
const loose = (id, position = id) => ({ subject: subject(id), position, color: '#fff' });
const plan = (entries, ungrouped = []) => ({ entries, ungrouped });
const seen = (found) => found.map(({ subject: { id }, first, second }) => [id, first && first.id, second && second.id]);

test('R180: iguales, aunque cambien el orden o el color', () => {
  assert.deepEqual(differences(plan([entry(1, 10), entry(2, 20)], [loose(3)]), plan([entry(2, 20, 1), { ...entry(1, 10, 2), color: '#000' }], [loose(3)])), []);
  assert.deepEqual(differences(plan([]), plan([])), []);
});

test('R180: solo en uno, otro grupo y sin grupo, en el orden del primero', () => {
  const found = differences(plan([entry(1, 10), entry(2, 20), entry(3, 30)], [loose(4), loose(5)]), plan([entry(2, 21), entry(3, 30), entry(4, 40), entry(6, 60)], [loose(7)]));
  assert.deepEqual(seen(found), [[1, 10, undefined], [2, 20, 21], [4, null, 40], [5, null, undefined], [6, undefined, 60], [7, undefined, null]]);
  assert.deepEqual([...differenceNotes(found)], [[1, 'Solo aquí'], [2, 'Otro grupo'], [4, 'Otro grupo'], [5, 'Solo aquí'], [6, 'Solo aquí'], [7, 'Solo aquí']]);
  assert.deepEqual(found.map((one) => differenceText(one, ['A', 'B'])), ['Solo en «A», grupo G10.', 'Grupo G20 en «A» y grupo G21 en «B».', 'Sin grupo en «A» y grupo G40 en «B».',
    'Solo en «A», sin grupo.', 'Solo en «B», grupo G60.', 'Solo en «B», sin grupo.']);
});
