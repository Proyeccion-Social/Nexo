import { expect, test } from './support.mjs';

const DARK = 'rgb(18, 18, 20)';
const LIGHT = 'rgb(255, 255, 255)';
const background = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test.describe('primera pintura', () => {
  test.use({ allowed: [/Failed to load resource/] });
  for (const [saved, system, expected] of [['dark', 'light', DARK], ['light', 'dark', LIGHT], [null, 'dark', DARK], [null, 'light', LIGHT]]) {
    test(`R056: guardado ${saved ?? 'nada'} y sistema ${system}, sin mostrar antes el otro modo`, async ({ page }) => {
      // Sin la aplicación, solo queda lo que se pinta antes de que cargue.
      await page.route('**/assets/*.js', (route) => route.abort());
      await page.emulateMedia({ colorScheme: system });
      await page.addInitScript((value) => { if (value) localStorage.setItem('nexo.theme', value); }, saved);
      await page.goto('/');
      expect(await background(page)).toBe(expected);
    });
  }
});

test('R056: el modo elegido se recuerda; mientras no se elija, sigue al sistema', async ({ page }) => {
  await page.goto('/');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => background(page)).toBe(DARK);
  await page.getByRole('button', { name: 'Usar modo claro' }).click();
  expect(await background(page)).toBe(LIGHT);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Usar modo oscuro' })).toBeVisible();
  expect(await background(page)).toBe(LIGHT);
});

for (const [theme, zone, expected, text] of [['dark', 'light', LIGHT, 'rgb(26, 26, 26)'], ['light', 'dark', DARK, 'rgb(244, 244, 244)']]) {
  test(`R056: una zona en modo ${zone} dentro de la página en modo ${theme}`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('nexo.theme', value), theme);
    await page.goto('/');
    const outside = await background(page);
    const colors = await page.evaluate((mode) => {
      const box = document.createElement('div');
      box.dataset.mode = mode;
      const link = box.appendChild(document.createElement('a'));
      document.body.append(box);
      return [getComputedStyle(box).backgroundColor, getComputedStyle(box).color, getComputedStyle(link).color];
    }, zone);
    // El enlace toma su propio rol: también debe ser el del modo de la zona.
    expect(colors).toEqual([expected, text, zone === 'light' ? 'rgb(108, 65, 204)' : 'rgb(183, 151, 255)']);
    expect(await background(page)).toBe(outside);
  });
}

test('R056: lo que se imprime desde otra vista sale en claro, aunque se esté en modo oscuro', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('nexo.theme', 'dark'));
  await page.goto('/terminos');
  await page.emulateMedia({ media: 'print' });
  expect(await background(page)).toBe(LIGHT);
  expect(await page.evaluate(() => getComputedStyle(document.body).color)).toBe('rgb(26, 26, 26)');
});

test('R060: la tipografía es propia y nada se pide a otro origen', async ({ page, baseURL }) => {
  const origins = new Set();
  page.on('request', (request) => origins.add(new URL(request.url()).origin));
  await page.goto('/');
  await page.getByRole('link', { name: 'Armar mi horario' }).click();
  await expect(page.getByRole('article').first()).toBeVisible();
  expect([...origins]).toEqual([new URL(baseURL).origin]);
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].map(({ family, status }) => `${family}: ${status}`);
  });
  expect(fonts).toEqual([expect.stringMatching(/^"?Archivo Variable"?: loaded$/)]);
});
