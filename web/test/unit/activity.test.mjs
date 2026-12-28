import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakeApi } from './browser-globals.mjs';
import { checkHours } from '../../src/state/activity.ts';

const slot = (day, startHour, endHour) => ({ day, startHour, endHour });
const block = (id, day, changes = {}) => ({ id, label: 'Gimnasio', color: '#CFB9FF', ...slot(day, 6, 8), ...changes });
const schedule = (blocks) => ({ id: 3, entries: [{ groupId: 81 }], blocks });

test('R162: el servidor recibe todas las horas juntas, y cada cruce vuelve con su hora', async () => {
  const label = (call, index) => call.body.blocks[index].label;
  const calls = fakeApi((call) => ({ body: { valid: false, violations: [], conflicts: [
    { day: 1, first: { kind: 'group', id: 81, label: 'Física (81)', ...slot(1, 7, 9) }, second: { kind: 'block', id: null, label: label(call, 1), ...slot(1, 6, 8) } },
    { day: 2, first: { kind: 'block', id: null, label: label(call, 2), ...slot(2, 6, 8) }, second: { kind: 'block', id: null, label: label(call, 3), ...slot(2, 7, 9) } },
  ] } }));
  const answer = await checkHours(schedule([block(1, 5), block(2, 6, { label: 'Trabajo' })]), [1], [slot(1, 6, 8), slot(2, 6, 8), slot(2, 7, 9), slot(4, 6, 8)]);
  assert.deepEqual(answer.map((crossing) => crossing?.label ?? crossing), ['Física (81)', 'own', 'own', null]);
  // El bloque que se va a reemplazar no cuenta.
  assert.deepEqual([calls[0].body.groupIds, calls[0].body.blocks.map(({ day }) => day)], [[81], [6, 1, 2, 2, 4]]);
});

test('R162: pasar de 30 bloques se dice antes de preguntar, y 30 justos se aceptan', async () => {
  const calls = fakeApi(() => ({ body: { valid: true, violations: [], conflicts: [] } }));
  const full = schedule(Array.from({ length: 29 }, (_, index) => block(index + 1, 1)));
  await assert.rejects(checkHours(full, [], [slot(1, 6, 8), slot(2, 6, 8)]), /hasta 30 bloques/);
  assert.equal(calls.length, 0);
  assert.deepEqual(await checkHours(full, [], [slot(1, 6, 8)]), [null]);
  assert.deepEqual(await checkHours(full, [1], [slot(1, 6, 8), slot(2, 6, 8)]), [null, null]);
  assert.deepEqual(await checkHours(full, [], []), []);
});
