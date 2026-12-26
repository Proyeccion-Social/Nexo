import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakeApi } from './browser-globals.mjs';
import { checkHours, HalfSaved, saveActivity } from '../../src/state/activity.ts';

const slot = (day, startHour, endHour) => ({ day, startHour, endHour });
const block = (id, day, changes = {}) => ({ id, label: 'Gimnasio', color: '#CFB9FF', ...slot(day, 6, 8), ...changes });
const schedule = (blocks) => ({ id: 3, entries: [{ groupId: 81 }], blocks });

/** Servidor con los bloques en memoria. `fails` recibe el número de la petición y dice si esa falla. */
function server(initial, fails = () => false) {
  let blocks = initial;
  let nextId = 100;
  const calls = fakeApi(({ method, url, body }) => {
    const id = Number(url.split('/').at(-1));
    if (fails(calls.length)) return { status: 500, body: { message: 'Falló' } };
    if (method === 'DELETE') blocks = blocks.filter((one) => one.id !== id);
    else if (method === 'PATCH') blocks = blocks.map((one) => (one.id === id ? { ...one, ...body } : one));
    else blocks = [...blocks, { ...body, id: nextId++ }];
    return { body: schedule(blocks) };
  });
  return { calls, plain: () => blocks.map(({ id: _id, ...rest }) => rest) };
}
const plain = (blocks) => blocks.map(({ id: _id, ...rest }) => rest);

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

test('R162: primero se borra, luego se cambia y al final se crea', async () => {
  const [monday, friday] = [block(1, 1), block(2, 5)];
  const { calls, plain: left } = server([monday, friday]);
  let shown;
  await saveActivity(3, { remove: [monday], update: [{ block: friday, changes: { label: 'Natación' } }], create: plain([block(0, 2, { label: 'Natación' })]) }, (next) => { shown = next; });
  assert.deepEqual(calls.map(({ method }) => method), ['DELETE', 'PATCH', 'POST']);
  assert.deepEqual(left().map(({ day, label }) => [day, label]), [[5, 'Natación'], [2, 'Natación']]);
  assert.deepEqual(plain(shown.blocks), left());
});

test('R162: si algo falla a la mitad, todo vuelve a como estaba', async () => {
  const blocks = [block(1, 1), block(2, 5)];
  const change = { remove: [blocks[0]], update: [{ block: blocks[1], changes: { color: '#ABEBC6' } }], create: plain([block(0, 2), block(0, 3)]) };
  for (const failing of [1, 2, 3, 4]) {
    const { plain: left } = server(blocks, (call) => call === failing);
    let shown = null;
    await assert.rejects(saveActivity(3, change, (next) => { shown = next; }), { message: 'Falló' });
    const byDay = (a, b) => a.day - b.day;
    assert.deepEqual(left().sort(byDay), plain(blocks), `falla la petición ${failing}`);
    // Lo que se ve es lo que quedó en el servidor; si no alcanzó a cambiar nada, no hay nada que mostrar.
    if (failing === 1) assert.equal(shown, null);
    else assert.deepEqual(plain(shown.blocks).sort(byDay), plain(blocks));
  }
});

test('R162: si tampoco se puede deshacer, se sabe en qué días quedó el cambio', async () => {
  const { plain: left } = server([], (call) => call >= 3);
  let shown;
  await assert.rejects(saveActivity(3, { remove: [], update: [], create: plain([block(0, 5), block(0, 1), block(0, 3)]) }, (next) => { shown = next; }), (error) => {
    assert.ok(error instanceof HalfSaved);
    assert.deepEqual([error.message, error.days], ['Falló', [1, 5]]);
    return true;
  });
  assert.deepEqual(left().map(({ day }) => day), [5, 1]);
  assert.deepEqual(plain(shown.blocks), left());
});
