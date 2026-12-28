// Siglas de la semana del celular (R043, D242).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { initials } from '../../src/format/initials.ts';

/** Una materia del archivo: código interno, SNIES, nombre y créditos. */
const NAME = /^ *\('\d+', '\d+', '((?:[^']|'')+)', \d+\)/gm;

test('R043: las iniciales sin palabras cortas, y con los números', () => {
  assert.deepEqual(initials(['Bases de Datos II', 'Cálculo Diferencial', 'Ética y Ciudadanía', 'Física 3', 'TRANSMISION DISTRIBUCION DE ENERGIA', 'Trabajo']),
    ['BDII', 'CD', 'ÉC', 'F3', 'TDE', 'T']);
});

test('R043: las que coinciden suman letras de la primera palabra, y al final un número', () => {
  assert.deepEqual(initials(['Cálculo Diferencial', 'Circuitos Digitales']), ['CáD', 'CiD']);
  // Con la primera palabra igual, más letras no sirven.
  assert.deepEqual(initials(['Taller Uno', 'Taller Unido', 'Cálculo']), ['TU', 'TU-2', 'C']);
  assert.deepEqual(initials(['Gimnasio', 'Gimnasio', 'Gimnasio']), ['G', 'G-2', 'G-3']);
});

test('R043: ninguna sigla queda vacía, aunque el nombre no tenga palabras', () => {
  assert.deepEqual(initials(['De la', '...', 'I']).map(Boolean), [true, true, true]);
  assert.deepEqual(initials([]), []);
});

test('R043: con todos los nombres de la oferta de prueba, ninguna se repite', () => {
  const sql = readFileSync(new URL('../../../test/fixtures/demo_catalog.sql', import.meta.url), 'utf8');
  const names = [...new Set([...sql.matchAll(NAME)].map(([, name]) => name.replaceAll("''", "'")))];
  assert.ok(names.length >= 40, `solo se leyeron ${names.length} nombres`);
  const found = initials(names);
  assert.equal(new Set(found).size, names.length);
  assert.ok(found.every((one) => one && one.length <= 10), found.join(' '));
});
