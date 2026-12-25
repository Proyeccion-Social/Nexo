import { calendarItem, expect, newPerson, notice, row, test, emailedToken } from './support.mjs';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

/** Avanza con Tab hasta el control indicado, como lo haría una persona sin ratón. */
async function tabTo(page, target, limit = 60) {
  for (let index = 0; index < limit; index++) {
    if (await target.evaluateAll((elements) => elements.includes(document.activeElement))) {
      // El foco se ve: tiene contorno y está dentro de la ventana.
      await expect(target).toBeInViewport();
      expect(await target.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe('none');
      return;
    }
    await page.keyboard.press('Tab');
  }
  throw new Error(`No se llegó con Tab a ${target}`);
}

test('R057: el recorrido principal completo, solo con teclado y con movimiento reducido', async ({ page }) => {
  const main = page.getByRole('main');
  const press = async (target, key = 'Enter') => { await tabTo(page, target); await page.keyboard.press(key); };
  await page.goto('/');
  await press(main.getByRole('link', { name: 'Armar mi horario' }));
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();

  await tabTo(page, page.getByRole('searchbox', { name: 'Buscar' }));
  await page.keyboard.type('Cálculo Diferencial');
  await expect(page.getByRole('article')).toHaveCount(1);
  await press(page.getByRole('article').getByRole('button', { expanded: false }));
  await press(page.getByRole('button', { name: 'Agregar Cálculo Diferencial, grupo 020-81' }));
  await expect(notice(page, 'Cálculo Diferencial agregada.')).toBeVisible();

  await press(page.getByRole('button', { name: 'Bloque personal', exact: true }));
  await expect(page.getByLabel('Nombre')).toBeFocused();
  await page.keyboard.type('Trabajo');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Bloque personal', exact: true })).toBeFocused();
  await press(calendarItem(page, /^Trabajo/), 'ArrowDown');
  await expect(row(page, 'Trabajo')).toContainText('Lun 15:00 a 17:00');

  await press(page.getByRole('button', { name: 'Cambiar grupo de Cálculo Diferencial' }));
  const options = page.getByRole('group', { name: 'Grupos de Cálculo Diferencial' });
  await tabTo(page, options.getByRole('button', { name: 'Grupo 020-83' }));
  await expect(page.locator('[data-preview]')).toHaveCount(2);
  await page.keyboard.press('Enter');
  await expect(row(page, 'Cálculo Diferencial')).toContainText('020-83');
  await expect(options.getByRole('button', { name: 'Grupo 020-83' })).toBeFocused();

  await press(page.getByRole('button', { name: 'Quitar Cálculo Diferencial' }));
  await expect(page.getByRole('table').getByRole('rowheader')).toHaveText(['Trabajo']);
});

test('R057: crear la cuenta, solo con teclado', async ({ page, request, allowed }) => {
  // Al confirmar una cuenta nueva, la API pide la contraseña con un 400 que el navegador anota.
  allowed.push(/status of 400/);
  const person = newPerson();
  await page.goto('/planificador');
  await tabTo(page, page.getByRole('banner').getByRole('button', { name: 'Crear cuenta' }));
  await page.keyboard.press('Enter');
  await page.keyboard.press('End');
  const accept = page.getByRole('checkbox');
  await expect(accept).toBeEnabled();
  await tabTo(page, accept);
  await page.keyboard.press('Space');
  await tabTo(page, page.getByRole('button', { name: 'Continuar' }));
  await page.keyboard.press('Enter');
  for (const [index, value] of [person.email, person.nickname, person.studentCode, person.password].entries()) {
    if (index) await page.keyboard.press('Tab');
    await page.keyboard.type(value);
  }
  await page.keyboard.press('Enter');
  // Antes de enviar se confirma el correo, con el foco ya puesto en el botón.
  await expect(page.getByRole('button', { name: 'Sí, es mi correo' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Entendido' })).toBeFocused();
  await page.keyboard.press('Enter');

  await page.goto(`/verificar#token=${await emailedToken(request, person.email)}`);
  await tabTo(page, page.getByRole('button', { name: 'Confirmar' }));
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Contraseña')).toBeFocused();
  await page.keyboard.type(person.password);
  await page.keyboard.press('Enter');
  await expect(notice(page, 'Correo verificado. Ya iniciaste sesión.')).toBeVisible();
});
