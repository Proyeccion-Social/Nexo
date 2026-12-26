import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { fakeApi } from './browser-globals.mjs';
import { forgetSavedNote, notes, saveNote, saveNotesOnLeave, writeNote } from '../../src/state/notes.ts';
import { planner } from '../../src/state/planner.ts';

const schedule = { id: 3, name: 'Uno', notes: '', entries: [], blocks: [] };
const settled = async () => { for (let turn = 0; turn < 20; turn++) await Promise.resolve(); await new Promise((resolve) => { setImmediate(resolve); }); };
const draft = (id = 3) => notes.get().drafts[id];

beforeEach(() => {
  notes.set({ drafts: {} });
  planner.set({ status: 'ready', schedule, saved: [] });
});

test('R161: las notas se guardan 800 ms después de la última tecla, una sola vez', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const calls = fakeApi(({ body }) => ({ body: { ...schedule, notes: body.notes } }));
    writeNote(3, 'Ho');
    mock.timers.tick(700);
    writeNote(3, 'Hola');
    mock.timers.tick(799);
    assert.equal(calls.length, 0);
    mock.timers.tick(1);
    await settled();
    assert.deepEqual(calls.map(({ method, url, body }) => [method, url, body]), [['PATCH', '/api/v1/schedules/3', { notes: 'Hola' }]]);
    assert.equal(draft().status, 'saved');
    assert.equal(planner.get().schedule.notes, 'Hola');
  } finally {
    mock.timers.reset();
  }
});

test('R161: si el servidor falla, el texto sigue ahí y se puede reintentar', async () => {
  let status = 500;
  fakeApi(({ body }) => ({ status, body: status === 500 ? { message: 'Falló' } : { ...schedule, notes: body.notes } }));
  writeNote(3, 'Importante');
  await saveNote(3);
  assert.deepEqual(draft(), { text: 'Importante', status: 'failed', error: 'Falló' });
  forgetSavedNote(3);
  assert.equal(draft().text, 'Importante');
  status = 200;
  await saveNote(3);
  assert.deepEqual(draft(), { text: 'Importante', status: 'saved', error: null });
  forgetSavedNote(3);
  assert.equal(draft(), undefined);
});

test('R161: lo que se escribe mientras se guarda no se pierde ni se da por guardado', async () => {
  const calls = fakeApi(({ body }) => {
    if (calls.length === 1) writeNote(3, 'Hola y más');
    return { body: { ...schedule, notes: body.notes } };
  });
  writeNote(3, 'Hola');
  await saveNote(3);
  assert.deepEqual([draft().text, draft().status], ['Hola y más', 'written']);
  await saveNote(3);
  assert.deepEqual([draft().status, planner.get().schedule.notes], ['saved', 'Hola y más']);
});

test('R161: al cerrar la página se envía lo pendiente de cada horario, y no pasa al que está abierto', async () => {
  const calls = fakeApi(({ url, body }) => ({ body: { ...schedule, id: Number(url.split('/').at(-1)), notes: body.notes } }));
  writeNote(4, 'Del otro');
  writeNote(3, 'De este');
  saveNotesOnLeave();
  await settled();
  assert.deepEqual(calls.map(({ url, body }) => [url.at(-1), body.notes]).sort(), [['3', 'De este'], ['4', 'Del otro']]);
  assert.equal(planner.get().schedule.notes, 'De este');
});
