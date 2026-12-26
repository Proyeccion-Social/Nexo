// Código de los grupos que el PDF trae sin él o repetido, y cómo se reconocen al volver a cargar (R169, D195).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recognize, withCodes } from '../dist/offer/group-codes.js';

/** `hours` es una lista de [día, desde, hasta, salón]. */
const group = (code, hours, subject = '900') => ({ subject, career: '167', code, teacher: 'X',
  sessions: hours.map(([day, startHour, endHour, room = 'AULA 1']) => ({ day, startHour, endHour, campus: null, room })) });
const codes = (...groups) => withCodes(groups).map(({ code }) => code);
const known = (id, code, hours) => ({ id, ...group(code, hours) });

test('R169: el código que falta sale de las horas, sin importar el salón ni si la clase está partida', () => {
  const [code] = codes(group(null, [[1, 6, 8]]));
  assert.match(code, /^167-S[0-9a-f]{6}$/);
  assert.deepEqual(codes(group(null, [[1, 6, 8, 'AULA 2']])), [code]);
  assert.deepEqual(codes(group(null, [[1, 6, 7, 'AULA 2'], [1, 7, 8, 'POR ASIGNAR']])), [code]);
  assert.notDeepEqual(codes(group(null, [[1, 6, 9]])), [code]);
  assert.notDeepEqual(codes(group(null, [[2, 6, 8]])), [code]);
});

test('R169: el código que se repite en una materia se completa en todos menos uno, y no depende del orden', () => {
  const [a, b, other] = [group('167-1', [[1, 6, 8]]), group('167-1', [[3, 6, 8]]), group('167-1', [[3, 6, 8]], '901')];
  const result = codes(a, b, other);
  assert.deepEqual(result.map((code) => code.replace(/~[0-9a-f]{6}$/, '~')), ['167-1', '167-1~', '167-1']);
  assert.deepEqual(codes(other, b, a), result);
});

test('R169: dos grupos sin código con las mismas horas se distinguen por el salón', () => {
  const twins = [group(null, [[1, 6, 8, 'AULA 1']]), group(null, [[1, 6, 8, 'AULA 2']])];
  const result = codes(...twins);
  assert.equal(new Set(result).size, 2);
  assert.deepEqual(codes(...twins.toReversed()), result);
  assert.ok(result.includes(codes(twins[0])[0]), 'uno conserva el código que tendría solo');
});

test('R169: un grupo que ya estaba con otro código se reconoce por sus horas', () => {
  const [offered] = withCodes([group(null, [[1, 6, 7, 'AULA 1'], [1, 7, 8, 'POR ASIGNAR']])]);
  assert.deepEqual(recognize([offered], [known(5, '167-Sabcdef', [[1, 6, 8]]), known(6, '167-S123456', [[2, 6, 8]])]).renames, [{ id: 5, code: offered.code }]);
  assert.deepEqual(recognize([offered], [known(5, offered.code, [[1, 6, 8]])]).renames, [], 'ya tenía el suyo');
  // Otra materia, otra carrera o un código de la universidad no son el mismo grupo.
  assert.deepEqual(recognize([offered], [{ ...known(5, '167-Sabcdef', [[1, 6, 8]]), subject: '901' }, known(6, '168-Sabcdef', [[1, 6, 8]]), known(7, '167-9', [[1, 6, 8]])]).renames, []);
});

test('R169: si hay dos con las mismas horas o cambiaron las horas, no se adivina cuál era', () => {
  const [offered] = withCodes([group(null, [[1, 6, 8]])]);
  assert.deepEqual(recognize([offered], [known(5, '167-Sabcdef', [[1, 6, 8]]), known(6, '167-S123456', [[1, 6, 8]])]).renames, []);
  assert.deepEqual(recognize([offered], [known(5, '167-Sabcdef', [[1, 6, 9]])]).renames, []);
});

test('R169: dos grupos con el código repetido pueden intercambiarlo', () => {
  const offered = withCodes([group('167-1', [[1, 6, 8]]), group('167-1', [[3, 6, 8]])]);
  const { renames, groups } = recognize(offered, [known(5, '167-1~abcdef', [[1, 6, 8]]), known(6, '167-1', [[3, 6, 8]])]);
  assert.deepEqual(renames.toSorted((a, b) => a.id - b.id), [{ id: 5, code: '167-1' }, { id: 6, code: offered[1].code }]);
  assert.deepEqual(groups, offered);
});

test('R169: al subir solo una parte de los PDF, un grupo no le quita el código a otro que no viene', () => {
  const offered = withCodes([group('167-1', [[3, 6, 8]])]);
  const { renames, groups } = recognize(offered, [known(5, '167-1', [[1, 6, 8]]), known(6, '167-1~abcdef', [[3, 6, 8]])]);
  assert.deepEqual(renames, []);
  assert.deepEqual(groups.map(({ code }) => code), ['167-1~abcdef']);
});

test('R169: si un grupo no puede cambiar de código, tampoco cambia el que esperaba el suyo', () => {
  // El 6 toma el código del 5, el 5 el del 7, y el 7 no viene en los archivos.
  const offered = [group('167-1~aaaaaa', [[1, 6, 8]]), group('167-1~bbbbbb', [[3, 6, 8]])];
  for (const order of [[5, 6, 7], [7, 6, 5]]) {
    const all = { 5: known(5, '167-1~bbbbbb', [[1, 6, 8]]), 6: known(6, '167-1', [[3, 6, 8]]), 7: known(7, '167-1~aaaaaa', [[5, 6, 8]]) };
    const { renames, groups } = recognize(order[0] === 5 ? offered : offered.toReversed(), order.map((id) => all[id]));
    assert.deepEqual(renames, []);
    assert.deepEqual(groups.map(({ code }) => code).sort(), ['167-1', '167-1~bbbbbb']);
  }
});
