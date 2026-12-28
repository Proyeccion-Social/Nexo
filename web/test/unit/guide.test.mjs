import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { looksFor } from '../../src/views/schedule/measure.ts';

const path = (name) => fileURLToPath(new URL(`../../${name}`, import.meta.url));
const read = (name) => readFileSync(path(name), 'utf8').replaceAll('\r\n', '\n');
const guide = read('GUIA-VISUAL.md');
const code = readdirSync(path('src'), { recursive: true }).filter((name) => /\.tsx?$/.test(name)).map((name) => read(`src/${name}`)).join('\n');
const components = readdirSync(path('src/ui')).filter((name) => name.endsWith('.tsx')).map((name) => name.replace('.tsx', ''));

/** Valores de tokens.css por nombre, con las referencias resueltas: [claro, oscuro], o uno solo si no cambia. */
function tokens(css) {
  const found = new Map([...css.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map(([, name, value]) => [name, value.trim()]));
  const resolve = (value) => value.replace(/var\((--[\w-]+)\)/g, (_, name) => found.get(name));
  return new Map([...found].map(([name, value]) => {
    const both = resolve(value).match(/^light-dark\((#\w+),\s*(#\w+)\)$/);
    return [name, both ? [both[1], both[2]] : [resolve(value)]];
  }));
}

/** Lo que la guía dice distinto del código. */
function differences(text, css, source, names) {
  const values = tokens(css);
  const problems = [];
  const listed = new Set();
  for (const [, name, ...cells] of text.matchAll(/^\| `([\w-]+)` \| `([^`]+)` \|(?: `([^`]+)` \|)?/gm)) {
    listed.add(name);
    const given = cells.filter(Boolean);
    const constant = source.match(new RegExp(`const ${name} = (\\d+);`));
    const real = name.startsWith('--') ? values.get(name) : constant && [`${constant[1]}ms`];
    if (!real) problems.push(`${name} está en la guía y no en el código`);
    // Un color que no cambia de modo se escribe dos veces en la tabla.
    else if (given.some((value, index) => value !== (real[index] ?? real[0]))) problems.push(`${name}: la guía dice ${given.join(' y ')}, y el código ${real.join(' y ')}`);
  }
  // Los demás no son para usarse directamente: la paleta de la que salen los roles, la letra, la curva y las sombras.
  for (const name of values.keys()) {
    if (/^--(background|sunken|surface|text|line|border|primary|on|link|tint|danger|highlight|inverse|size|radius|time|sky|scroll)(-|$)/.test(name) && !listed.has(name)) problems.push(`falta ${name} en la guía`);
  }
  const headings = [...text.matchAll(/^### (.+)$/gm)].flatMap(([, title]) => title.split(' y '));
  for (const name of names) if (!headings.includes(name)) problems.push(`falta el componente ${name} en la guía`);
  for (const name of headings) if (!names.includes(name)) problems.push(`el componente ${name} está en la guía y no en src/ui`);
  return problems;
}

test('R164: la guía visual dice lo mismo que el código y describe cada componente', () => {
  assert.deepEqual(differences(guide, read('src/ui/tokens.css'), code, components), []);
});

test('R164: si un valor cambia o falta un componente, se dice cuál', () => {
  const css = read('src/ui/tokens.css');
  const check = (text, styles = css, source = code, names = components) => differences(text, styles, source, names);
  assert.deepEqual(check(guide, css.replace('--radius: 10px', '--radius: 12px')), ['--radius: la guía dice 10px, y el código 12px']);
  assert.deepEqual(check(guide, css.replace('--size-text: 14px', '--size-text: 15px')), ['--size-text: la guía dice 14px, y el código 15px']);
  assert.deepEqual(check(guide, css.replace('--time-move: 200ms', '--time-move: 250ms')), ['--time-move: la guía dice 200ms, y el código 250ms']);
  assert.deepEqual(check(guide, css.replace('--purple-450: #9f74ff', '--purple-450: #9f74fe')), ['--primary: la guía dice #8751ff y #9f74ff, y el código #8751ff y #9f74fe']);
  assert.deepEqual(check(guide, css, code.replace('PATIENCE_MS = 300', 'PATIENCE_MS = 500')), ['PATIENCE_MS: la guía dice 300ms, y el código 500ms']);
  assert.deepEqual(check(guide, css, code, [...components, 'Tabs']), ['falta el componente Tabs en la guía']);
  assert.deepEqual(check(guide.replace(/^\| `--danger`.*\n/m, '')), ['falta --danger en la guía']);
});

/** Lo que la guía dice distinto de las letras y los anchos que prueba el calendario. */
function calendarDifferences(text, looks) {
  const [letters, stretches] = text.slice(text.indexOf('#### La letra del calendario')).split('\n## ')[0].split(/\n\n(?=El ancho de la letra)/)
    .map((part) => [...part.matchAll(/^\| ([^|`]+) \|(.*`.*)\|$/gm)].map(([, name, rest]) => [name, [...rest.matchAll(/`([\d.]+)%?`/g)].map(([, value]) => Number(value))]));
  const problems = [];
  // Una letra sale dos veces, una por cada forma de poner el texto, así que se compara el orden completo.
  const [given, real] = [letters.flatMap(([, sizes]) => sizes), looks(140, 0).map(({ size }) => size)];
  if (String(given) !== String(real)) problems.push(`letras del calendario: la guía dice ${given.join(' ')}, y el código ${real.join(' ')}`);
  for (const [name, [lines, flow]] of stretches) {
    // «140 px o más» y «De 95 a 139 px» empiezan en su número; «Menos de 95 px», justo debajo.
    const edges = name.match(/\d+/g).map(Number);
    const columns = name.startsWith('Menos') ? [edges[0] - 1] : edges;
    for (const column of columns) {
      const options = looks(column, 0);
      const now = [options.find((look) => !look.flow).stretch, options.find((look) => look.flow).stretch];
      if (now[0] !== lines || now[1] !== flow) problems.push(`columna de ${column} px: la guía dice ${lines} y ${flow}, y el código ${now.join(' y ')}`);
    }
  }
  if (letters.length !== 3 || stretches.length !== 3) problems.push('la guía perdió filas de la letra del calendario');
  return problems;
}

test('R164, R081: la guía dice las letras y los anchos que usa el calendario', () => {
  assert.deepEqual(calendarDifferences(guide, looksFor), []);
  const more = (column, smallest) => looksFor(column, smallest).map((look) => (look.size === 13 ? { ...look, size: 14 } : look));
  assert.deepEqual(calendarDifferences(guide, more), ['letras del calendario: la guía dice 13 12.5 12 12 11.5 11 10.5 10 9.5 9, y el código 14 12.5 12 12 11.5 11 10.5 10 9.5 9']);
  assert.deepEqual(calendarDifferences(guide, (column, smallest) => looksFor(column - 1, smallest)),
    ['columna de 140 px: la guía dice 87.5 y 75, y el código 75 y 75', 'columna de 95 px: la guía dice 75 y 75, y el código 62.5 y 62.5']);
});

test('R164: los archivos que nombra la guía existen', () => {
  const named = [...guide.matchAll(/(?:`|\]\()((?:src|test)\/[\w./-]+\.\w+)/g)].map(([, name]) => name);
  assert.ok(named.length > 8);
  assert.deepEqual(named.filter((name) => !existsSync(path(name))), []);
});

test('R164: los estilos no escriben a mano un color ni un tamaño que ya tiene nombre', () => {
  const sizes = [...tokens(read('src/ui/tokens.css'))].filter(([name]) => name.startsWith('--size-')).map(([, [value]]) => value);
  const loose = readdirSync(path('src'), { recursive: true }).filter((name) => name.endsWith('.css') && !name.endsWith('tokens.css'))
    .flatMap((name) => [...read(`src/${name}`).matchAll(/font-size: ([\d.]+px)/g)].filter(([, size]) => sizes.includes(size)).map(([rule]) => `${name}: ${rule}`));
  assert.deepEqual(loose, []);
});

test('R164: el README enlaza la guía', () => {
  assert.ok(read('../README.md').includes('](web/GUIA-VISUAL.md)'));
});

test('R164: ningún componente le cambia el valor a un color, un tamaño u otro valor de tokens.css', () => {
  const shared = tokens(read('src/ui/tokens.css'));
  const files = readdirSync(path('src'), { recursive: true }).filter((name) => /\.(css|tsx?)$/.test(name) && !name.endsWith('tokens.css'));
  // En una hoja de estilo se define con «--nombre:»; en el código, con el nombre entre comillas.
  const changed = files.flatMap((name) => [...read(`src/${name}`).matchAll(/(?:^|[\s;{])(--[\w-]+)\s*:|'(--[\w-]+)'(?=\s*[:,\]])/gm)]
    .map(([, inStyle, inCode]) => inStyle ?? inCode).filter((value) => shared.has(value)).map((value) => `${name}: ${value}`));
  assert.deepEqual(changed, []);
});
