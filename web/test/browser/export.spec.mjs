import { readFile } from 'node:fs/promises';
import { expect, notice, openPlanner, test } from './support.mjs';

const GROUPS = [['Cálculo Diferencial', '020-81'], ['Bases de Datos II', '020-81']];
const SUNDAY = { label: 'Voluntariado', day: 7, startHour: 8, endHour: 10 };

async function exportAs(page, name) {
  const waiting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar' }).click();
  await page.getByRole('menuitem', { name: `Imagen ${name}` }).click();
  const download = await waiting;
  await expect(notice(page, `Imagen ${name} descargada.`)).toBeVisible();
  return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
}

/**
 * Medidas y colores de la imagen, leídos por el propio navegador. En una página en blanco: la política de la
 * aplicación no admite imágenes `data:`, y solo esta lectura las necesita.
 */
const inspect = async (page, bytes, type) => {
  const blank = await page.context().newPage();
  const result = await blank.evaluate(async ({ data, mime }) => {
  const image = new Image();
  image.src = `data:${mime};base64,${data}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  const at = (x, y) => [...context.getImageData(x, y, 1, 1).data].slice(0, 3).map((value) => Math.round(value / 8));
  // Líneas verticales de la cuadrícula, en una franja sin clases: una por día y la del borde.
  const line = context.getImageData(0, 150 + 9 * 60 + 30, image.width, 1).data;
  let columns = 0;
  for (let x = 1; x < image.width; x++) if (line[x * 4] < 245 && line[(x - 1) * 4] >= 245) columns++;
  return { width: image.width, height: image.height, corner: at(2, 2), columns };
}, { data: bytes.toString('base64'), mime: type });
  await blank.close();
  return result;
};

for (const colorScheme of ['light', 'dark']) {
  test(`R028: PNG y JPG reales, iguales y con fondo blanco (modo ${colorScheme})`, async ({ page, request }) => {
    await page.emulateMedia({ colorScheme });
    await openPlanner(page, request, 'invitado', GROUPS);
    const png = await exportAs(page, 'PNG');
    const jpg = await exportAs(page, 'JPG');
    expect([png.name, jpg.name]).toEqual(['Horario_de_invitado.png', 'Horario_de_invitado.jpg']);
    expect(png.bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(jpg.bytes.subarray(0, 3).toString('hex')).toBe('ffd8ff');
    const [a, b] = [await inspect(page, png.bytes, 'image/png'), await inspect(page, jpg.bytes, 'image/jpeg')];
    expect(a).toMatchObject({ corner: [32, 32, 32], columns: 7 });
    expect([b.width, b.height, b.corner]).toEqual([a.width, a.height, a.corner]);
  });
}

test('R042: con domingo, la imagen y la impresión tienen siete días', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', GROUPS, [SUNDAY]);
  const { bytes } = await exportAs(page, 'PNG');
  expect((await inspect(page, bytes, 'image/png')).columns).toBe(8);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('[data-calendar]').getByText('Domingo', { exact: true })).toBeVisible();
});

for (const [size, colorScheme] of [[{ width: 1280, height: 800 }, 'dark'], [{ width: 360, height: 740 }, 'light']]) {
  test(`R028: se imprime solo el horario, en una hoja carta horizontal (desde ${size.width} px, ${colorScheme})`, async ({ page, request }) => {
    await page.setViewportSize(size);
    await page.emulateMedia({ colorScheme });
    await openPlanner(page, request, 'invitado', GROUPS, [SUNDAY]);
    const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1');
    expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
    const [, width, height] = pdf.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
    expect([Math.round(width), Math.round(height)]).toEqual([792, 612]);
    await page.emulateMedia({ media: 'print', colorScheme });
    for (const part of [page.getByRole('banner'), page.getByRole('contentinfo'), page.getByRole('searchbox'), page.getByLabel('Notas'),
      page.getByRole('button', { name: 'Exportar' })]) await expect(part).toBeHidden();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText('Nexo no es un sistema oficial. Confirma en el SGA.')).toBeVisible();
    await expect(page.locator('[data-calendar]').getByText('Sábado', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(255, 255, 255)');
  });
}

test('R028: «PDF» e «Imprimir» abren el cuadro de impresión del navegador', async ({ page, request }) => {
  await page.addInitScript(() => { window.print = () => { document.title = 'imprimiendo'; }; });
  await openPlanner(page, request, 'invitado', GROUPS);
  for (const name of ['PDF', 'Imprimir']) {
    await page.evaluate(() => { document.title = ''; });
    await page.getByRole('button', { name: 'Exportar' }).click();
    await page.getByRole('menuitem', { name }).click();
    await expect(page).toHaveTitle('imprimiendo');
  }
});
