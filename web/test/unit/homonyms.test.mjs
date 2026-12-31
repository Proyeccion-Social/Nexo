import assert from 'node:assert/strict';
import test from 'node:test';
import { homonyms } from '../../src/format/homonyms.ts';

const career = (code, name) => ({ code, name, faculty: 'Ingeniería' });
const [systems, industrial, civil, cadastral] = [career('020', 'Ingeniería de Sistemas'), career('015', 'Ingeniería Industrial'), career('180', 'Ingeniería Civil'), career('025', 'Ingeniería Catastral')];
const subject = (id, name, internalCode, ...projects) => ({ id, name, internalCode, projects });

test('R036: una materia que no se repite no dice nada', () => {
  assert.equal(homonyms([subject(1, 'Física', '3', systems), subject(2, 'Química', '4', systems)]).size, 0);
  // La misma dos veces en la lista no es un homónimo.
  assert.equal(homonyms([subject(1, 'Física', '3', systems), subject(1, 'Física', '3', systems)]).size, 0);
});

test('R036: con distinta carrera basta la carrera, y con la misma también va el código', () => {
  assert.deepEqual([...homonyms([subject(1, 'Física', '3', systems), subject(2, 'Física', '9', industrial)])],
    [[1, 'La ofrece Ingeniería de Sistemas'], [2, 'La ofrece Ingeniería Industrial']]);
  assert.deepEqual([...homonyms([subject(1, 'Física', '3', systems), subject(2, 'Física', '9', systems)])],
    [[1, 'La ofrece Ingeniería de Sistemas · Cód. 3'], [2, 'La ofrece Ingeniería de Sistemas · Cód. 9']]);
});

test('R036: de tres iguales, solo dicen el código las que comparten carrera', () => {
  const told = homonyms([subject(1, 'Física', '3', systems), subject(2, 'Física', '9', industrial, systems), subject(3, 'Física', '7', civil)]);
  assert.match(told.get(1), /Cód\. 3$/);
  assert.equal(told.get(2), 'La ofrece Ingeniería de Sistemas e Ingeniería Industrial · Cód. 9');
  assert.equal(told.get(3), 'La ofrece Ingeniería Civil');
});

test('R036: las mayúsculas, las tildes y los espacios no las hacen distintas', () => {
  const told = homonyms([subject(1, 'Cálculo Diferencial', '1', systems), subject(2, 'CALCULO  diferencial', '25941', systems)]);
  assert.match(told.get(1), /Cód\. 1$/);
  assert.match(told.get(2), /Cód\. 25941$/);
});

test('R036: si no se sabe la carrera de una, las dos dicen el código; y muchas carreras se resumen', () => {
  assert.deepEqual([...homonyms([subject(1, 'Física', '3', null), subject(2, 'Física', '9', systems)])],
    [[1, 'Cód. 3'], [2, 'La ofrece Ingeniería de Sistemas · Cód. 9']]);
  assert.match(homonyms([subject(1, 'Física', '3', systems, civil, cadastral, systems), subject(2, 'Física', '9', industrial)]).get(1),
    /^La ofrece Ingeniería Catastral, Ingeniería Civil y otras$/);
});

test('R036: la que llega en otra página hace que la primera también se distinga', () => {
  const first = [subject(1, 'Física', '3', systems)];
  assert.equal(homonyms(first).size, 0);
  assert.deepEqual([...homonyms([...first, subject(2, 'Física', '9', systems)]).keys()], [1, 2]);
});
