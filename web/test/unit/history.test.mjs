import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import './browser-globals.mjs';
import { forgetAccountHistory, forgetHistory, history, record, stepsOf } from '../../src/state/history.ts';

/** Horario cuya única materia dice en qué paso va. */
const at = (version, id = 3) => ({ id, version, entries: [{ groupId: version }], ungrouped: [], blocks: [] });
const steps = (schedule) => {
  const { undo, redo } = stepsOf(history.get(), schedule);
  return [undo, redo].map((list) => list.map(({ entries }) => entries[0].groupId));
};

beforeEach(() => {
  sessionStorage.clear();
  history.set({ of: {} });
});

test('R038: se deshace del último al primero, y un cambio nuevo borra lo que se podía rehacer', () => {
  record(at(0), at(1), 'change');
  record(at(1), at(2), 'change');
  assert.deepEqual(steps(at(2)), [[0, 1], []]);
  record(at(2), at(3), 'undo');
  assert.deepEqual(steps(at(3)), [[0], [2]]);
  record(at(3), at(4), 'redo');
  assert.deepEqual(steps(at(4)), [[0, 3], []]);
  record(at(4), at(5), 'undo');
  record(at(5), at(6), 'change');
  assert.deepEqual(steps(at(6)), [[0, 5], []]);
});

test('R038: se guardan 50 cambios por horario, y cada horario tiene los suyos', () => {
  for (let version = 0; version < 51; version += 1) record(at(version), at(version + 1), 'change');
  const [undo] = steps(at(51));
  assert.deepEqual([undo.length, undo[0], undo.at(-1)], [50, 1, 50]);
  record(at(0, 4), at(1, 4), 'change');
  assert.deepEqual([steps(at(1, 4)), steps(at(51))[0].length], [[[0], []], 50]);
});

test('R038: si el horario cambió en otra ventana no hay nada que deshacer', () => {
  record(at(0), at(1), 'change');
  assert.deepEqual(steps(at(2)), [[], []]);
  // Un cambio de aquí que trae uno de allá: deshacerlo borraría los dos.
  record(at(1), at(3), 'change');
  assert.deepEqual(steps(at(3)), [[], []]);
  record(at(3), at(4), 'change');
  assert.deepEqual(steps(at(4)), [[3], []]);
});

test('lo que no cambia el contenido no se anota', () => {
  record(at(1), at(1), 'change');
  assert.deepEqual(history.get().of, {});
});

test('R038: queda en esta pestaña del navegador, y al salir de la cuenta solo se conserva lo del invitado', () => {
  record(at(0), at(1), 'change');
  record(at(0, 4), at(1, 4), 'change');
  record(at(0, 'guest'), at(1, 'guest'), 'change');
  const stored = () => Object.keys(JSON.parse(sessionStorage.getItem('nexo.history')));
  forgetHistory(4);
  assert.deepEqual(stored(), ['3', 'guest']);
  forgetAccountHistory();
  assert.deepEqual(stored(), ['guest']);
});

test('si no cabe en el navegador, se sigue pudiendo deshacer sin recargar', () => {
  const { setItem } = Object.getPrototypeOf(sessionStorage);
  sessionStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  try {
    record(at(0), at(1), 'change');
  } finally {
    sessionStorage.setItem = setItem;
  }
  assert.deepEqual([steps(at(1)), sessionStorage.getItem('nexo.history')], [[[0], []], null]);
});
