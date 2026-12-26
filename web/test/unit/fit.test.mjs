import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shareHeight } from '../../src/format/fit.ts';

const sum = (list) => list.reduce((total, value) => total + value, 0);
/** Alto que le tocó a una clase. */
const given = ({ heights }, { from, to }) => sum(heights.slice(from, to));
const near = (actual, expected, margin = 0.05) => assert.ok(Math.abs(actual - expected) <= margin, `${actual} no es ${expected}`);
const hours = (count, least = 16) => Array(count).fill(least);

test('R081: sin clases, o con clases a las que les sobra, todas las horas miden lo mismo', () => {
  for (const spans of [[], [{ from: 1, to: 3, need: 60 }], [{ from: 0, to: 1, need: 40 }, { from: 0, to: 1, need: 10 }]]) {
    const { heights, fits } = shareHeight(hours(10), spans, 500);
    assert.equal(fits, true);
    for (const height of heights) near(height, 50);
  }
});

test('R081: ninguna clase queda con menos de lo que necesita, ni una hora por debajo de su mínimo', () => {
  const least = [16, 14, 16, 16, 16, 14, 16, 16];
  const spans = [{ from: 0, to: 2, need: 110 }, { from: 2, to: 3, need: 70 }, { from: 2, to: 4, need: 80 }, { from: 3, to: 5, need: 95 }, { from: 6, to: 8, need: 60 }];
  for (const room of [349, 400, 480, 700]) {
    const rows = shareHeight(least, spans, room);
    assert.equal(rows.fits, true, `en ${room}`);
    near(sum(rows.heights), room);
    for (const span of spans) assert.ok(given(rows, span) >= span.need - 0.01, `${JSON.stringify(span)} en ${room}: ${given(rows, span)}`);
    rows.heights.forEach((height, row) => assert.ok(height >= least[row] - 0.01));
  }
});

test('R081: una clase larga usa el alto que ya pidió otra a las mismas horas', () => {
  // La de dos horas necesita 100 y la segunda hora ya pide 80 para la otra: juntas siguen siendo 100, y no 180.
  const spans = [{ from: 0, to: 2, need: 100 }, { from: 1, to: 2, need: 80 }];
  const { heights, fits } = shareHeight(hours(3), spans, 116);
  assert.equal(fits, true);
  near(heights[0] + heights[1], 100);
  assert.ok(heights[1] >= 80);
  assert.equal(shareHeight(hours(3), spans, 115).fits, false);
});

test('R081: si no cabe, lo dice y entrega lo mínimo que necesita cada hora', () => {
  const spans = [{ from: 0, to: 1, need: 90 }, { from: 2, to: 4, need: 120 }];
  const { heights, fits } = shareHeight(hours(4), spans, 225);
  assert.equal(fits, false);
  near(sum(heights), 226);
  assert.ok(sum(heights.slice(2, 4)) >= 120);
  assert.equal(shareHeight(hours(4), spans, 226).fits, true, 'justo lo que necesita sí cabe');
});

test('R081: lo que sobra va primero a lo que cada clase quisiera, y después a emparejar', () => {
  const span = { from: 0, to: 1, need: 30, wish: 90 };
  assert.equal(shareHeight(hours(4), [span], 78).fits, true, 'para caber basta con lo que necesita');
  near(given(shareHeight(hours(4), [span], 108), span), 60, 0.2);
  near(given(shareHeight(hours(4), [span], 138), span), 90, 0.2);
  // Con de sobra para todos, vuelven a medir lo mismo.
  for (const height of shareHeight(hours(4), [span], 400).heights) near(height, 100);
});

test('R081: una sola clase muy llena no deja a las demás horas en lo mínimo', () => {
  const { heights } = shareHeight(hours(10), [{ from: 4, to: 5, need: 140 }], 500);
  near(heights[4], 140);
  heights.forEach((height, row) => { if (row !== 4) near(height, 40, 6); });
});
