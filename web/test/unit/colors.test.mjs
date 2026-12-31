import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { contrast, currentColor, PALETTE, suggestedColor, swatch } from '../../src/format/swatch.ts';

const css = readFileSync(new URL('../../src/ui/tokens.css', import.meta.url), 'utf8');
const start = css.indexOf(':root {');
const roles = Object.fromEntries([...css.slice(start, css.indexOf('\n}', start)).matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]));
/** Valor de un rol en un modo: elige su lado de `light-dark()` y sigue las referencias a la paleta. */
function color(mode, name) {
  const [, light, dark] = /^light-dark\((.+), (.+)\)$/.exec(roles[name]) ?? [null, roles[name], roles[name]];
  const value = mode === 'claro' ? light : dark;
  const reference = /^var\(--([\w-]+)\)$/.exec(value)?.[1];
  return reference ? color(mode, reference) : value;
}

const SURFACES = ['background', 'sunken', 'surface', 'tint'];
const TEXT = [
  ...['text', 'text-soft', 'text-muted', 'link', 'danger'].flatMap((name) => SURFACES.map((surface) => [name, surface])),
  ['text', 'tint-strong'], ['on-primary', 'primary'], ['on-primary', 'primary-hover'], ['on-highlight', 'highlight'], ['on-inverse', 'inverse'],
];
// Bordes de campos y botones, y el anillo de foco.
const EDGES = ['border', 'primary', 'danger'].flatMap((name) => ['background', 'sunken', 'surface'].map((surface) => [name, surface]));

for (const mode of ['claro', 'oscuro']) {
  test(`R057: contraste de texto y de bordes en modo ${mode}`, () => {
    for (const [pairs, minimum] of [[TEXT, 4.5], [EDGES, 3]]) {
      for (const [front, back] of pairs) {
        const ratio = contrast(color(mode, front), color(mode, back));
        assert.ok(ratio >= minimum, `${front} sobre ${back}: ${ratio.toFixed(2)}`);
      }
    }
  });
}

/** La paleta, dos de paletas anteriores y colores propios, con los extremos. */
const SAVED = [...PALETTE.map((option) => option.color), '#3F51B5', '#FFB300', '#000000', '#FFFFFF', '#FF0000', '#00FF00', '#FFFF00', '#808080', '#0000FF', '#767676', '#0B3D2E', '#F0E0FF'];

/** Claridad y los dos ejes de color de OKLab, por cien: la distancia entre dos colores se parece a la que nota el ojo. */
function oklab(hex) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s].map((value) => 100 * value);
}
const apart = (a, b) => Math.hypot(...oklab(a).map((value, index) => value - oklab(b)[index]));
const vivid = (hex) => Math.hypot(...oklab(hex).slice(1));

test('R188: sobre cada tono de la Aurora, puro, se lee todo lo que puede ir encima y se nota el foco', () => {
  for (const mode of ['claro', 'oscuro']) {
    for (const tone of ['sky-1', 'sky-2', 'sky-3']) {
      for (const [names, minimum] of [[['text', 'text-soft', 'text-muted', 'link', 'danger'], 4.5], [['primary'], 3]]) {
        for (const name of names) {
          const ratio = contrast(color(mode, name), color(mode, tone));
          assert.ok(ratio >= minimum, `${name} sobre ${tone} en ${mode}: ${ratio.toFixed(2)}`);
        }
      }
    }
  }
});

test('R183: el punto se distingue de su fondo y el texto se lee también sobre las rayas de un bloque personal', () => {
  for (const value of SAVED) {
    for (const [mode, { background, dot, stripe, text }] of Object.entries(swatch(value))) {
      assert.ok(contrast(dot, background) >= 3, `punto de ${value} en ${mode}: ${contrast(dot, background).toFixed(2)}`);
      assert.ok(contrast(text, stripe) >= 4.5, `rayas de ${value} en ${mode}: ${contrast(text, stripe).toFixed(2)}`);
    }
  }
});

test('R183: en oscuro los colores de la paleta se distinguen entre sí y tienen más color que el gris', () => {
  const backgrounds = PALETTE.map(({ color: value, name }) => [name, swatch(value).dark.background]);
  for (const [index, [name, background]] of backgrounds.entries()) {
    for (const [other, second] of backgrounds.slice(index + 1)) assert.ok(apart(background, second) >= 8, `${name} y ${other}: ${apart(background, second).toFixed(1)}`);
    if (name !== 'Gris') assert.ok(vivid(background) >= 7, `${name}: ${vivid(background).toFixed(1)}`);
  }
  assert.ok(vivid(swatch('#E8E8E8').dark.background) < 1);
});

test('R185: la barra de desplazamiento se distingue mientras se usa', () => {
  for (const mode of ['claro', 'oscuro']) {
    const ratio = contrast(color(mode, 'scroll-thumb-on'), color(mode, 'scroll-track-on'));
    assert.ok(ratio >= 3, `${mode}: ${ratio.toFixed(2)}`);
  }
});

test('el texto se lee sobre cualquier color de horario, en ambos modos', () => {
  for (const value of SAVED) {
    for (const [mode, { background, text }] of Object.entries(swatch(value))) {
      assert.ok(contrast(text, background) >= 4.5, `${value} en ${mode}: ${contrast(text, background).toFixed(2)}`);
    }
  }
});

test('los colores de paletas anteriores tienen equivalente y los propios se conservan', () => {
  assert.equal(currentColor('#3f51b5'), '#CFB9FF');
  assert.equal(currentColor('#123abc'), '#123ABC');
  assert.equal(currentColor('no es un color'), PALETTE[0].color);
});

test('una materia nueva toma un color que el horario no usa', () => {
  const colors = PALETTE.slice(0, 6).map((option) => option.color);
  assert.equal(suggestedColor({ entries: [], ungrouped: [], blocks: [] }), colors[0]);
  assert.equal(suggestedColor({ entries: [{ color: colors[0].toLowerCase() }], ungrouped: [], blocks: [{ color: colors[1] }] }), colors[2]);
  assert.ok(colors.includes(suggestedColor({ entries: colors.map((value) => ({ color: value })), ungrouped: [], blocks: [] })));
});
