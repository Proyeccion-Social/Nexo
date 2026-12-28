import { readFile } from 'node:fs/promises';
import { card, expect, group, notice, openPlanner, openWeek, test } from './support.mjs';

// Cálculo y Bases de Datos: lunes y miércoles, de 7 a 11.
const GROUPS = [['Cálculo Diferencial', '020-81'], ['Bases de Datos II', '020-81']];
const SUNDAY = { label: 'Voluntariado', day: 7, startHour: 8, endHour: 10 };
// El --background de tokens.css.
const DARK = 'rgb(18, 18, 20)';
const WHITE = 'rgb(255, 255, 255)';

const openMenu = async (page, option) => {
  await page.getByRole('button', { name: 'Exportar' }).click();
  await page.getByRole('menuitem', { name: option }).click();
};

async function exportAs(page, name) {
  const waiting = page.waitForEvent('download');
  await openMenu(page, `Imagen ${name}`);
  const download = await waiting;
  await expect(notice(page, `Imagen ${name} descargada.`)).toBeVisible();
  return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
}

/**
 * Corre `read` en una página en blanco. La política de la aplicación no admite imágenes `data:`, y solo estas lecturas las
 * necesitan: así la aplicación sigue con su política completa.
 */
async function onBlankPage(page, read, data) {
  const blank = await page.context().newPage();
  const result = await blank.evaluate(read, data);
  await blank.close();
  return result;
}

/** Fondo de la interfaz en ese modo, que es el que deben tener el archivo y la hoja. */
const backgroundOf = (page, mode) => page.evaluate((value) => {
  const probe = document.createElement('span');
  probe.dataset.mode = value;
  probe.style.color = 'var(--background)';
  document.body.append(probe);
  const { color } = getComputedStyle(probe);
  probe.remove();
  return color;
}, mode);

/**
 * Compara dos imágenes leídas por el propio navegador. De la primera trae las medidas, el fondo, cuántos días tiene y cuánto
 * contrasta con el fondo el texto del título; de las dos, cuánto se diferencian sus colores en promedio, de 0 a 255.
 */
const inspect = (page, png, jpg) => onBlankPage(page, async (files) => {
  const [a, b] = await Promise.all(files.map(async ({ data, type }) => {
    const image = new Image();
    image.src = `data:${type};base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [image.width, image.height];
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    return { width: image.width, height: image.height, context, data: context.getImageData(0, 0, image.width, image.height).data };
  }));
  const pixel = ({ context }, x, y) => [...context.getImageData(x, y, 1, 1).data].slice(0, 3);
  const corner = pixel(a, 2, 2);
  const luminance = (color) => color.map((value) => value / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
  const contrast = (one, two) => { const [low, high] = [luminance(one), luminance(two)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05); };
  // Líneas verticales de la cuadrícula en la última hora, donde no hay clases: una por día y la del borde.
  const line = a.context.getImageData(0, a.height - 60 - 8, a.width, 1).data;
  const drawn = (x) => Math.abs(line[x * 4] - corner[0]) > 8;
  let columns = 0;
  for (let x = 1; x < a.width; x++) if (drawn(x) && !drawn(x - 1)) columns++;
  let title = 1;
  for (let y = 26; y < 56; y++) for (let x = 20; x < 200; x++) title = Math.max(title, contrast(pixel(a, x, y), corner));
  let difference = 0;
  for (let index = 0; index < a.data.length; index++) difference += Math.abs(a.data[index] - (b.data[index] ?? 255));
  return { size: [a.width, a.height], other: [b.width, b.height], corner: `rgb(${corner.join(', ')})`, columns, title, difference: difference / a.data.length };
}, [{ data: png.toString('base64'), type: 'image/png' }, { data: jpg.toString('base64'), type: 'image/jpeg' }]);

for (const [mode, background] of [['light', WHITE], ['dark', DARK]]) {
  test(`R028: PNG y JPG reales, iguales y en el modo que se usa (${mode})`, async ({ page, request }) => {
    await page.emulateMedia({ colorScheme: mode });
    await openPlanner(page, request, 'invitado', GROUPS);
    expect(await backgroundOf(page, mode)).toBe(background);
    const png = await exportAs(page, 'PNG');
    const jpg = await exportAs(page, 'JPG');
    expect([png.name, jpg.name]).toEqual(['Horario_de_invitado.png', 'Horario_de_invitado.jpg']);
    expect(png.bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(jpg.bytes.subarray(0, 3).toString('hex')).toBe('ffd8ff');
    const seen = await inspect(page, png.bytes, jpg.bytes);
    // De lunes a miércoles: tres días y el borde.
    expect(seen).toMatchObject({ corner: background, columns: 4, other: seen.size });
    expect(seen.title).toBeGreaterThanOrEqual(7);
    expect(seen.difference).toBeLessThan(2);
  });
}

test('R042: la imagen y la impresión tienen los mismos días que el calendario', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', GROUPS, [SUNDAY]);
  const { bytes } = await exportAs(page, 'PNG');
  expect((await inspect(page, bytes, bytes)).columns).toBe(8);
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await expect(page.locator('[data-print] [data-column]')).toHaveCount(7);
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  await expect(page.locator('[data-print]')).toHaveCount(0);
});

test('R042, R028: con una materia abierta, la imagen y la impresión llevan solo los días y las clases del horario', async ({ page, request }) => {
  // De martes a jueves; su otro grupo es viernes y sábado.
  await openPlanner(page, request, 'invitado', [['Análisis de Sistemas', '020-82']]);
  const mine = card(page, 'Análisis de Sistemas');
  await mine.getByRole('button', { name: 'Análisis de Sistemas', exact: true }).click();
  await group(mine, '020-81').hover();
  await expect(page.locator('[data-preview]')).toHaveCount(2);
  await expect(page.locator('[data-calendar] [data-column]')).toHaveCount(5);
  const { bytes } = await exportAs(page, 'PNG');
  expect((await inspect(page, bytes, bytes)).columns).toBe(4);
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  const sheet = page.locator('[data-print]');
  await expect(sheet.locator('[data-column]')).toHaveCount(3);
  await expect(sheet).not.toContainText('020-81');
});

test('R028, R081: en la imagen y en la hoja, dos clases seguidas son un solo cuadro con el salón de cada hora', async ({ page, request }) => {
  const C34 = 'Edificio Calle 34';
  // Anota lo que se escribe en la imagen: de un PNG ya no se puede leer el texto.
  await page.addInitScript(() => {
    const { fillText } = CanvasRenderingContext2D.prototype;
    window.written = [];
    CanvasRenderingContext2D.prototype.fillText = function write(text, ...rest) { window.written.push(text); return fillText.call(this, text, ...rest); };
  });
  await openWeek(page, request, [['FISICA NEWTONIANA', '007-749', [[1, 14, 15, C34, 'AULA 202'], [1, 15, 16, null, 'POR ASIGNAR']]]]);
  await exportAs(page, 'PNG');
  const drawn = (await page.evaluate(() => window.written.join(' '))).replace(/\s+/g, ' ');
  expect(drawn).toContain('FISICA NEWTONIANA Grupo 007-749 · Calle 34 14:00 AULA 202 15:00 POR ASIGNAR');
  expect(drawn.match(/FISICA NEWTONIANA/g)).toHaveLength(1);
  expect(drawn).toContain('Confirma la información en el Sistema de Gestión Académica (SGA).');
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  const sheet = page.locator('[data-print]');
  // En el calendario va una vez, y en la tabla otra, que sigue con una línea por clase.
  const boxes = sheet.locator('[aria-hidden] strong').filter({ hasText: 'FISICA NEWTONIANA' });
  await expect(boxes).toHaveCount(1);
  await expect(boxes.locator('..')).toHaveText(/^FISICA NEWTONIANA Grupo\s007-749 · Calle\s34 14:00 AULA\s202 15:00 POR ASIGNAR$/);
  for (const text of [/14:00 a 15:00/, /15:00 a 16:00/]) await expect(sheet.locator('table')).toContainText(text);
});

/** La hoja como sale en papel: cuántas páginas, de qué tamaño y qué hay dentro. */
async function printed(page) {
  const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1');
  const [, width, height] = pdf.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
  return { pages: pdf.match(/\/Type\s*\/Page\b/g).length, size: [Math.round(width), Math.round(height)] };
}

/** Muestra en pantalla lo que se imprime, del tamaño de una hoja carta a 96 puntos por pulgada, y devuelve los colores de su borde. */
async function sheetEdges(page, colorScheme) {
  await page.setViewportSize({ width: 1056, height: 816 });
  await page.emulateMedia({ media: 'print', colorScheme });
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  const sheet = page.getByRole('region', { name: 'Hoja para imprimir' });
  await expect(sheet).toBeVisible();
  const shot = (await page.screenshot()).toString('base64');
  return onBlankPage(page, async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [image.width, image.height];
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const strip = (x, y, width, height) => context.getImageData(x, y, width, height).data;
    const colors = new Set();
    for (const part of [strip(0, 0, canvas.width, 1), strip(0, canvas.height - 1, canvas.width, 1), strip(0, 0, 1, canvas.height), strip(canvas.width - 1, 0, 1, canvas.height)]) {
      for (let index = 0; index < part.length; index += 4) colors.add(`rgb(${part[index]}, ${part[index + 1]}, ${part[index + 2]})`);
    }
    return [...colors];
  }, shot);
}

for (const [size, mode, background] of [[{ width: 1280, height: 800 }, 'dark', DARK], [{ width: 360, height: 740 }, 'light', WHITE]]) {
  test(`R028: el PDF es una hoja carta horizontal, en el modo que se usa y sin marco (desde ${size.width} px, ${mode})`, async ({ page, request }) => {
    await page.addInitScript(() => { window.print = () => { window.asked = (window.asked ?? 0) + 1; }; });
    await page.setViewportSize(size);
    await page.emulateMedia({ colorScheme: mode });
    await openPlanner(page, request, 'invitado', GROUPS, [SUNDAY]);
    await openMenu(page, 'PDF');
    await expect.poll(() => page.evaluate(() => window.asked)).toBe(1);
    expect(await sheetEdges(page, mode)).toEqual([background]);
    // Solo el horario: el calendario arriba y la tabla debajo, con los códigos completos.
    const sheet = page.getByRole('region', { name: 'Hoja para imprimir' });
    await expect(sheet.getByRole('heading', { level: 1 })).toHaveText('Horario de invitado');
    await expect(sheet).toContainText('Nexo no es un sistema oficial. Confirma en el Sistema de Gestión Académica (SGA).');
    for (const part of [page.getByRole('banner'), page.getByRole('contentinfo'), page.getByRole('searchbox'), page.getByLabel('Notas'),
      page.getByRole('button', { name: 'Exportar' })]) await expect(part.first()).toBeHidden();
    const [board, table] = [await sheet.locator('div:has(> [data-column])').boundingBox(), await sheet.getByRole('table').boundingBox()];
    expect(table.y).toBeGreaterThanOrEqual(board.y + board.height);
    expect(table.y + table.height).toBeLessThanOrEqual(816);
    for (const [name, code] of GROUPS) await expect(sheet.getByRole('row').filter({ hasText: name })).toContainText(code);
    await expect(sheet.getByRole('columnheader', { name: 'Códigos' })).toBeVisible();
    for (const [name] of GROUPS) await expect(sheet.getByRole('row').filter({ hasText: name })).toContainText(/\d+ \/ 9000\d+/);
    await expect(sheet.getByRole('row').filter({ hasText: 'Voluntariado' })).toBeVisible();
    // Ningún texto recortado, salvo los que son solo para el lector de pantalla, que miden 1 px a propósito.
    expect(await sheet.evaluate((element) => [...element.querySelectorAll('*')].filter((child) => child.clientWidth > 1).filter((child) => getComputedStyle(child).textOverflow === 'ellipsis'
      || (getComputedStyle(child).overflowX !== 'visible' && child.scrollWidth > child.clientWidth)).map(({ textContent }) => textContent))).toEqual([]);
    expect(await printed(page)).toEqual({ pages: 1, size: [792, 612] });
  });
}

test('R028: con todos los bloques que se admiten sigue en otra hoja, sin partir ningún renglón', async ({ page, request }) => {
  const blocks = Array.from({ length: 30 }, (_, index) => ({ label: `Actividad extracurricular número ${index + 1}`, day: index < 15 ? 6 : 7,
    startHour: 6 + (index % 15), endHour: 7 + (index % 15) }));
  await openPlanner(page, request, 'invitado', GROUPS, blocks);
  await sheetEdges(page, 'light');
  const rows = page.getByRole('region', { name: 'Hoja para imprimir' }).getByRole('table').locator('tbody tr');
  await expect(rows).toHaveCount(32);
  expect(new Set(await rows.evaluateAll((all) => all.map((row) => getComputedStyle(row).breakInside)))).toEqual(new Set(['avoid']));
  // Al final, con la hoja ya puesta: la primera vez se descarga, y sin esperarla se mediría la página.
  expect(await printed(page)).toEqual({ pages: 2, size: [792, 612] });
});

test('R028: «Imprimir» propone siempre el claro; el oscuro avisa que gasta tinta y no se recuerda', async ({ page, request }) => {
  await page.addInitScript(() => { window.print = () => { window.asked = (window.asked ?? 0) + 1; }; });
  await page.emulateMedia({ colorScheme: 'dark' });
  await openPlanner(page, request, 'invitado', GROUPS);
  const dialog = page.getByRole('dialog', { name: 'Imprimir horario' });
  const [light, dark] = [dialog.getByRole('radio', { name: /^En claro/ }), dialog.getByRole('radio', { name: /^En oscuro/ })];
  const confirm = async (times) => {
    await dialog.getByRole('button', { name: 'Imprimir' }).click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.asked)).toBe(times);
    await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
    const mode = await page.locator('[data-print]').getAttribute('data-mode');
    await page.evaluate(() => dispatchEvent(new Event('afterprint')));
    return mode;
  };
  await openMenu(page, 'Imprimir');
  await expect(light).toBeChecked();
  await expect(dialog).toContainText('Recomendado');
  expect(await confirm(1)).toBe('light');
  // La interfaz sigue como estaba.
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(DARK);

  await openMenu(page, 'Imprimir');
  await dark.check();
  await expect(dialog.getByText('El fondo negro cubre toda la hoja y gasta mucha tinta.')).toBeVisible();
  expect(await confirm(2)).toBe('dark');
  await openMenu(page, 'Imprimir');
  await expect(light).toBeChecked();
  await page.keyboard.press('Escape');
  // Con Ctrl + P nadie eligió: también en claro.
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await expect(page.locator('[data-print]')).toHaveAttribute('data-mode', 'light');
});
