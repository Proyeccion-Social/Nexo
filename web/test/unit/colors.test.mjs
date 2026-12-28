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

test('el texto se lee sobre cualquier color de horario, en ambos modos', () => {
  const saved = [...PALETTE.map((option) => option.color), '#3F51B5', '#FFB300', '#000000', '#FFFFFF', '#FF0000', '#808080', '#0000FF', '#767676'];
  for (const value of saved) {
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
