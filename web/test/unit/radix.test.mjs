// D182 de la feature 15: la CSP bloquea las hojas de estilo que algunas piezas de Radix insertan en la página.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../../src/', import.meta.url));
const ALLOWED = new Set(['Popover', 'DropdownMenu', 'ToggleGroup', 'Toast', 'Tabs']);
const ADVICE = 'La CSP bloquea los estilos que inserta. Para algo modal, usa ui/Dialog.tsx (D182 de la feature 15).';

/** Usos de Radix que insertan estilos, o que no se han comprobado con la CSP. */
function violations(path, text) {
  const found = [];
  for (const [, names] of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]radix-ui['"]/g)) {
    for (const [part, alias = part] of names.split(',').map((name) => name.trim().split(/\s+as\s+/)).filter(([name]) => name)) {
      if (!ALLOWED.has(part)) found.push(`${path}: ${part} de Radix. ${ADVICE}`);
      for (const [root] of text.matchAll(new RegExp(`<${alias}\\.Root\\b(?:=>|[^>])*>`, 'g'))) {
        // El menú es modal si no se dice lo contrario; el panel, solo si se pide.
        const modal = /\smodal(?!=\{false\})/.test(root) || (part === 'DropdownMenu' && !/\smodal=\{false\}/.test(root));
        if (modal) found.push(`${path}: ${part} modal de Radix. ${ADVICE}`);
      }
    }
  }
  if (/import\s*\*\s*as\s+\w+\s*from\s*['"]radix-ui/.test(text)) found.push(`${path}: importa Radix por nombre.`);
  return found;
}

test('R141: la interfaz solo usa las piezas de Radix que funcionan con la CSP', () => {
  const files = readdirSync(SRC, { recursive: true }).filter((path) => /\.tsx?$/.test(path));
  assert.ok(files.length > 40);
  assert.deepEqual(files.flatMap((path) => violations(relative(SRC, join(SRC, path)), readFileSync(join(SRC, path), 'utf8'))), []);
});

test('la revisión detecta las piezas y los modos que insertan estilos', () => {
  const check = (part, body = '') => violations('x.tsx', `import { ${part} } from 'radix-ui';\n${body}`).length;
  for (const part of ['Select', 'Dialog', 'ScrollArea', 'AlertDialog as Alert']) assert.equal(check(part), 1, part);
  assert.equal(check('DropdownMenu', '<DropdownMenu.Root>'), 1);
  assert.equal(check('DropdownMenu as Menu', '<Menu.Root onOpenChange={(open) => set(open)} modal>'), 1);
  assert.equal(check('DropdownMenu', '<DropdownMenu.Root modal={false}>'), 0);
  assert.equal(check('Popover', '<Popover.Root open={open} modal={true}>'), 1);
  assert.equal(check('Popover', '<Popover.Root open={open} onOpenChange={(next) => { if (!next) close(); }}>'), 0);
});
