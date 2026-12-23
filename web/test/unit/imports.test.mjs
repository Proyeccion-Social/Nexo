import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../../src');

/** Qué carpetas puede usar cada una, además de la propia (D039). */
const ALLOWED = {
  api: [], state: ['api', 'guest'], guest: ['api'], format: ['api'], ui: ['format'],
  views: ['api', 'state', 'guest', 'format', 'ui'], '.': ['api', 'state', 'ui', 'views'],
};
// La API importa sus paquetes con otros nombres; aquí solo valen estos.
const PACKAGES = new Set(['react', 'react-dom', 'react-dom/client', 'react-router', 'radix-ui', 'lucide-react']);

/** Lista los imports que incumplen las reglas. `read` permite probar la propia regla. */
function violations(files) {
  const found = [];
  for (const { path, text } of files) {
    const folder = path.includes('/') ? path.split('/')[0] : '.';
    for (const [statement, target] of text.matchAll(/(?:import|export)\b[^;'"]*?from\s*'([^']+)'|import\s*\(?\s*'([^']+)'/g)
      .map((match) => [match[0], match[1] ?? match[2]])) {
      if (!target.startsWith('.')) {
        if (!PACKAGES.has(target)) found.push(`${path} usa el paquete ${target}`);
        continue;
      }
      const imported = relative(SRC, resolve(SRC, dirname(path), target)).replaceAll('\\', '/');
      const other = imported.startsWith('..') ? '..' : imported.includes('/') ? imported.split('/')[0] : '.';
      if (other !== folder && !ALLOWED[folder]?.includes(other)) found.push(`${path} no puede importar ${target}`);
      if (folder === 'format' && other === 'api' && !statement.startsWith('import type')) found.push(`${path} solo puede importar tipos de api`);
    }
  }
  return found;
}

const files = readdirSync(SRC, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
  .map((entry) => join(entry.parentPath, entry.name))
  .map((path) => ({ path: relative(SRC, path).replaceAll('\\', '/'), text: readFileSync(path, 'utf8') }));

test('cada carpeta de web/src importa solo lo que le corresponde, y nada de la API', () => {
  assert.ok(files.length > 40);
  assert.deepEqual(violations(files), []);
});

test('la revisión detecta cada tipo de import prohibido', () => {
  const check = (path, text) => violations([{ path, text }]).length;
  assert.equal(check('api/x.ts', "import { a } from '../../../src/planner/domain/schedule.ts';"), 1);
  assert.equal(check('ui/x.tsx', "import { a } from '../state/session.ts';"), 1);
  assert.equal(check('format/x.ts', "import { api } from '../api/client.ts';"), 1);
  assert.equal(check('format/x.ts', "import type { User } from '../api/types.ts';"), 0);
  assert.equal(check('views/x.tsx', "const a = lazy(() => import('../../../src/app.ts'));"), 1);
  assert.equal(check('views/x.tsx', "import { Injectable } from '@nestjs/common';"), 1);
});

test('los topes del invitado aparecen en un solo archivo', () => {
  const withLimits = files.filter(({ text }) => /\b(?:MAX_\w+|\w*[Ll]imit\w*)\s*=\s*(?:21|5)\b/.test(text)).map(({ path }) => path);
  assert.deepEqual(withLimits, ['guest/limits.ts']);
  const literal = files.filter(({ path, text }) => path !== 'guest/limits.ts' && /[<>=]=?\s*(?:21|5)\b(?!\s*[%.])/.test(text.replace(/=>\s*/g, ''))).map(({ path }) => path);
  assert.deepEqual(literal, []);
});
