import { expect, expectAccessible, notice, test } from './support.mjs';

test.beforeEach(async ({ page }) => {
  await page.goto('/_componentes');
  await expect(page.getByRole('heading', { level: 1, name: 'Componentes' })).toBeVisible();
});

const inDialog = (page) => page.evaluate(() => Boolean(document.activeElement.closest('dialog')));

for (const [opener, title] of [['Abrir diálogo', 'Diálogo'], ['Abrir hoja', 'Hoja']]) {
  test(`R057: ${title}: el foco entra, no se sale, y Escape lo devuelve al botón`, async ({ page }) => {
    const button = page.getByRole('button', { name: opener });
    await button.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: title });
    await expect(dialog).toBeVisible();
    expect(await inDialog(page)).toBe(true);
    for (let index = 0; index < 12; index++) {
      await page.keyboard.press('Tab');
      // Al dar la vuelta, el navegador puede pasar por su propia barra; nunca por la página de atrás.
      expect(await page.evaluate(() => document.activeElement === document.body || Boolean(document.activeElement.closest('dialog')))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
  });
}

test('R057: un clic fuera cierra el diálogo, y dentro no', async ({ page }) => {
  await page.getByRole('button', { name: 'Abrir diálogo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Diálogo' });
  await dialog.getByRole('heading').click();
  await expect(dialog).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(dialog).toBeHidden();
});

test('R057: combobox completo con teclado, también dentro de un diálogo', async ({ page }) => {
  // La página también tiene un <select> nativo, con sus propias opciones.
  const options = page.getByRole('listbox').getByRole('option');
  async function choose(input) {
    await input.focus();
    await page.keyboard.press('ArrowDown');
    await expect(options).toHaveCount(5);
    await page.keyboard.type('macarena');
    await expect(options).toHaveText(['Macarena A', 'Macarena B']);
    await page.keyboard.press('ArrowDown');
    const active = await input.getAttribute('aria-activedescendant');
    await expect(page.locator(`[id="${active}"]`)).toHaveText('Macarena B');
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue('Macarena B');
    await expect(input).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    await expect(options).toHaveCount(0);
    await expect(input).toHaveValue('Macarena B');
  }
  await choose(page.getByRole('combobox', { name: 'Sede' }));
  await page.getByRole('button', { name: 'Abrir diálogo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Diálogo' });
  await dialog.getByRole('combobox').click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.getByRole('option', { name: 'Vivero' }).click();
  await expect(dialog.getByRole('combobox')).toHaveValue('Vivero');
});

test('R057: popover y menú: el foco entra y vuelve; el menú se recorre con flechas', async ({ page }) => {
  const popover = page.getByRole('button', { name: 'Abrir popover' });
  await popover.press('Enter');
  await expect(page.getByRole('button', { name: 'Listo' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(popover).toBeFocused();
  const menu = page.getByRole('button', { name: 'Abrir menú de muestra' });
  await menu.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Primera' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Segunda' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(notice(page, 'Elegiste la segunda.')).toBeVisible();
  await expect(menu).toBeFocused();
});

test('R057: el aviso se anuncia, también con un diálogo abierto, y se puede cerrar', async ({ page }) => {
  await page.getByRole('button', { name: 'Mostrar aviso' }).click();
  await expect(page.locator('[role="status"]', { hasText: 'Materia agregada.' }).first()).toBeAttached();
  await page.getByRole('button', { name: 'Cerrar aviso' }).last().click();
  await expect(notice(page, 'Materia agregada.')).toBeHidden();
  await page.getByRole('button', { name: 'Abrir diálogo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Diálogo' });
  await dialog.getByRole('button', { name: 'Mostrar problema' }).click();
  await expect(dialog.getByRole('listitem').filter({ hasText: 'Se cruza con Cálculo.' })).toBeVisible();
  await expect(dialog.getByRole('status').filter({ hasText: 'Se cruza con Cálculo.' })).toBeAttached();
});

for (const mode of ['light', 'dark']) {
  test(`R057: axe sin errores en modo ${mode}, con y sin diálogo`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Mostrar problema' }).click();
    await page.getByRole('button', { name: 'Abrir menú de muestra' }).click();
    await expectAccessible(page);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Abrir diálogo' }).click();
    await page.getByRole('dialog').getByRole('combobox').click();
    await expectAccessible(page);
  });
}

test('R056: con movimiento reducido no hay animaciones ni transiciones', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: 'Abrir hoja' }).click();
  const moving = await page.evaluate(() => [...document.querySelectorAll('*')].filter((element) => {
    const { animationName, transitionProperty, transitionDuration } = getComputedStyle(element);
    return animationName !== 'none' || (transitionProperty !== 'none' && transitionDuration !== '0s');
  }).map((element) => element.outerHTML.slice(0, 80)));
  expect(moving).toEqual([]);
});
