import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../src/', import.meta.url));
const styles = readdirSync(root, { recursive: true }).filter((name) => name.endsWith('.css')).map((name) => [name, readFileSync(root + name, 'utf8')]);
/** Lo que se puede animar sin recalcular la página en cada cuadro, y los colores. */
const ALLOWED = ['transform', 'opacity', 'clip-path', 'color', 'background-color', 'border-color', 'none'];

test('R058: las transiciones solo cambian transform, opacity, clip-path o un color', () => {
  let seen = 0;
  for (const [name, css] of styles) {
    for (const [, value] of css.matchAll(/[\s;{]transition:\s*([^;}]+)/g)) {
      // Una curva lleva comas adentro.
      for (const one of value.replace(/\([^()]*\)/g, '').split(',')) {
        const [property] = one.trim().split(/\s/);
        assert.ok(ALLOWED.includes(property), `${name}: ${property}`);
        seen++;
      }
    }
    assert.doesNotMatch(css, /transition-property|animation[^;]*infinite/, name);
  }
  assert.ok(seen > 8);
});

test('R188: la Aurora no se mueve ni usa filtros', () => {
  const rules = styles.flatMap(([, css]) => [...css.matchAll(/[^{}]*data-sky[^{}]*\{([^}]*)\}/g)].map(([, body]) => body));
  assert.ok(rules.some((body) => body.includes('radial-gradient')));
  for (const body of rules) assert.doesNotMatch(body, /animation|transition|filter|url\(/);
});
