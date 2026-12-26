import { calendarItem, card, dayButton, expect, MODES, notice, openPlanner, openTab, REJECTED, test, watchRequests } from './support.mjs';

const CALCULUS = ['Cálculo Diferencial', '020-81']; // Lunes y miércoles de 7 a 9.
const LATE_CALCULUS = ['Cálculo Diferencial', '020-82']; // Lunes y miércoles de 16 a 18.
const gym = (day, startHour, endHour, changes = {}) => ({ label: 'Gym', day, startHour, endHour, ...changes });
const GYM = [gym(1, 6, 8), gym(2, 20, 22), gym(3, 14, 16)];

const create = (page) => page.getByRole('button', { name: 'Bloque personal', exact: true }).click();
const form = (page, name = 'Nuevo bloque personal') => page.getByRole('form', { name });
const editing = (page) => form(page, 'Editar bloque personal');
/** Marca o desmarca un día. */
const mark = (place, day) => dayButton(place, day).click();
/** Cambia el inicio; el fin se corre con él. */
const start = (place, day, hour) => place.getByLabel(`Inicio del ${day}`, { exact: true }).selectOption(`${hour}:00`);
const hours = (place, day) => Promise.all(['Inicio', 'Fin'].map((end) => place.getByLabel(`${end} del ${day}`, { exact: true }).inputValue()));
const drafts = (page) => page.locator('[data-preview]');
const days = (page) => page.locator('[data-calendar] [data-column]');
const changes = (requests) => requests.filter((text) => !text.startsWith('GET') && !text.endsWith('/validate'));

for (const mode of MODES) {
  test.describe(`R162 (${mode})`, () => {
    test('un bloque en varios días con horas distintas es una sola ficha', async ({ page, request }) => {
      await openPlanner(page, request, mode);
      await create(page);
      const place = form(page);
      await expect(place.getByLabel('Nombre')).toBeFocused();
      await page.keyboard.type('Gym');
      await start(place, 'lunes', 6);
      expect(await hours(place, 'lunes')).toEqual(['6', '8']);
      // Cada día nuevo toma las últimas horas puestas.
      await mark(place, 'Martes');
      expect(await hours(place, 'martes')).toEqual(['6', '8']);
      await start(place, 'martes', 20);
      await mark(place, 'Miércoles');
      expect(await hours(place, 'miércoles')).toEqual(['20', '22']);
      await start(place, 'miércoles', 14);
      await expect(place).toContainText('3 veces por semana, 6 horas en total.');
      await expect(drafts(page)).toHaveCount(3);
      await place.getByRole('button', { name: 'Verde' }).click();
      await place.getByRole('button', { name: 'Agregar' }).click();
      await expect(notice(page, 'Gym agregado 3 veces en la semana.')).toBeVisible();
      await expect(form(page)).toHaveCount(0);
      for (const slot of ['Lunes de 6:00 a 8:00', 'Martes de 20:00 a 22:00', 'Miércoles de 14:00 a 16:00']) {
        await expect(calendarItem(page, new RegExp(`^Gym.*${slot}`))).toBeVisible();
      }
      expect(new Set(await calendarItem(page, /^Gym/).evaluateAll((items) => items.map((item) => getComputedStyle(item).backgroundColor))).size).toBe(1);
      await openTab(page, /^Mis materias/);
      await expect(page.getByRole('article')).toHaveCount(1);
      for (const line of ['Lun 6:00 a 8:00', 'Mar 20:00 a 22:00', 'Mié 14:00 a 16:00']) await expect(card(page, 'Gym')).toContainText(line);
    });

    test('con el nombre basta: queda un solo bloque en el día propuesto', async ({ page, request }) => {
      await openPlanner(page, request, mode, [], [gym(1, 13, 15)]);
      await create(page);
      const place = form(page);
      await place.getByRole('button', { name: 'Agregar' }).click();
      await expect(place.getByRole('alert')).toHaveText('Escribe un nombre.');
      await place.getByLabel('Nombre').fill('Trabajo');
      await page.keyboard.press('Enter');
      // El lunes a las 14 está ocupado: se propuso el martes.
      await expect(notice(page, 'Trabajo agregado.')).toBeVisible();
      await expect(calendarItem(page, /^Trabajo/)).toHaveCount(1);
      await expect(calendarItem(page, /^Trabajo.*Martes de 14:00 a 16:00/)).toBeVisible();
    });

    test('editar cambia el nombre en todos sus días, quita el que se desmarca y agrega el nuevo', async ({ page, request }) => {
      await openPlanner(page, request, mode, [LATE_CALCULUS], [...GYM, { label: 'Trabajo', day: 5, startHour: 14, endHour: 16 }]);
      await calendarItem(page, /^Gym.*Martes/).click();
      const place = editing(page);
      await expect(place.getByRole('button', { pressed: true, name: /^(Lun|Mar|Mié|Jue|Vie|Sáb|Dom), / })).toHaveCount(3);
      await place.getByLabel('Nombre').fill('Natación');
      await mark(place, 'Martes');
      await mark(place, 'Jueves');
      await start(place, 'jueves', 17);
      await place.getByRole('button', { name: 'Guardar' }).click();
      await expect(notice(page, 'Natación: cambios guardados.')).toBeVisible();
      await expect(calendarItem(page, /^Gym/)).toHaveCount(0);
      await expect(calendarItem(page, /^Natación/)).toHaveCount(3);
      await page.reload();
      for (const line of ['Lun 6:00 a 8:00', 'Mié 14:00 a 16:00', 'Jue 17:00 a 19:00']) await expect(card(page, 'Natación')).toContainText(line);
      await expect(card(page, 'Natación')).not.toContainText('Mar ');
    });

    test('eliminar borra todos sus días y nada más; mover uno no mueve los demás', async ({ page, request }) => {
      await openPlanner(page, request, mode, [LATE_CALCULUS], [...GYM, { label: 'Trabajo', day: 5, startHour: 14, endHour: 16 }]);
      await calendarItem(page, /^Gym.*Lunes/).focus();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      await expect(notice(page, 'Gym: Lunes de 9:00 a 11:00.')).toBeVisible();
      for (const line of ['Lun 9:00 a 11:00', 'Mar 20:00 a 22:00', 'Mié 14:00 a 16:00']) await expect(card(page, 'Gym')).toContainText(line);
      await page.getByRole('button', { name: 'Editar Gym' }).click();
      await editing(page).getByRole('button', { name: 'Eliminar' }).click();
      await expect(notice(page, 'Gym eliminado.')).toBeVisible();
      await expect(calendarItem(page, /^Gym/)).toHaveCount(0);
      await expect(calendarItem(page, /^Cálculo Diferencial/)).toHaveCount(2);
      await expect(calendarItem(page, /^Trabajo.*Viernes de 14:00 a 16:00/)).toBeVisible();
    });
  });

  test.describe(`R162, cruces (${mode})`, () => {
    test.use({ allowed: [REJECTED] });
    test('si una hora se cruza no se agrega ninguna, se dice con qué y lo escrito se conserva', async ({ page, request }) => {
      await openPlanner(page, request, mode, [CALCULUS]);
      const requests = watchRequests(page);
      await create(page);
      const place = form(page);
      await place.getByLabel('Nombre').fill('Gym');
      await start(place, 'lunes', 10);
      await mark(place, 'Martes');
      await mark(place, 'Miércoles');
      await start(place, 'miércoles', 8);
      const problem = 'Se cruza con Cálculo Diferencial (020-81), de 7:00 a 9:00.';
      await expect(place.getByText(problem)).toBeVisible();
      await expect(page.locator('[data-preview=crossed]')).toHaveCount(1);
      await place.getByRole('button', { name: 'Agregar' }).click();
      await expect(place.getByRole('alert')).toHaveText('No se agregó nada: cambia la hora del miércoles.');
      const field = place.getByLabel('Inicio del miércoles');
      await expect(field).toBeFocused();
      await expect(field).toHaveAccessibleDescription(problem);
      await expect(place.getByLabel('Nombre')).toHaveValue('Gym');
      expect(await hours(place, 'lunes')).toEqual(['10', '12']);
      expect(changes(requests)).toEqual([]);
      await expect(calendarItem(page, /^Gym/)).toHaveCount(0);
      await start(place, 'miércoles', 9);
      await expect(place.getByText(problem)).toHaveCount(0);
      await place.getByRole('button', { name: 'Agregar' }).click();
      await expect(calendarItem(page, /^Gym/)).toHaveCount(3);
    });
  });
}

test('R162: las mismas horas en todos los días con un clic, y otra hora el mismo día', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  await create(page);
  const place = form(page);
  await place.getByLabel('Nombre').fill('Gym');
  await start(place, 'lunes', 6);
  await mark(place, 'Miércoles');
  await start(place, 'miércoles', 14);
  await place.getByRole('button', { name: 'Usar 6:00 a 8:00 en los 2 días' }).click();
  expect(await hours(place, 'miércoles')).toEqual(['6', '8']);
  await expect(place.getByRole('button', { name: /^Usar/ })).toHaveCount(0);
  await place.getByRole('button', { name: 'Otra hora el lunes' }).click();
  expect(await hours(place, 'lunes, otra hora')).toEqual(['10', '12']);
  await start(place, 'lunes, otra hora', 7);
  // Se dice en las dos: cualquiera se puede cambiar.
  await expect(place.getByText('Se cruza con otra hora de este mismo bloque.')).toHaveCount(2);
  await place.getByRole('button', { name: 'Agregar' }).click();
  await expect(place.getByRole('alert')).toHaveText('No se agregó nada: cambia la hora del lunes.');
  await start(place, 'lunes, otra hora', 18);
  await place.getByRole('button', { name: 'Agregar' }).click();
  await expect(calendarItem(page, /^Gym.*Lunes/)).toHaveCount(2);
  await expect(calendarItem(page, /^Gym/)).toHaveCount(3);
});

test('R162: mientras se arma se ve en el calendario, también en un día oculto, y al cancelar todo vuelve', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', [CALCULUS]);
  await expect(days(page)).toHaveText(['Lunes', 'Martes', 'Miércoles']);
  await create(page);
  const place = form(page);
  await mark(place, 'Lunes');
  await mark(place, 'Domingo');
  await expect(days(page)).toHaveText(['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']);
  await expect(drafts(page)).toHaveCount(1);
  await expect(drafts(page)).toContainText('Bloque nuevo');
  await expect(drafts(page)).toBeInViewport({ ratio: 1 });
  await place.getByLabel('Nombre').fill('Voluntariado');
  await expect(drafts(page)).toContainText('Voluntariado');
  await page.keyboard.press('Escape');
  await expect(place).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Bloque personal', exact: true })).toBeFocused();
  await expect(drafts(page)).toHaveCount(0);
  await expect(days(page)).toHaveText(['Lunes', 'Martes', 'Miércoles']);
});

test.describe('R162: fallas al guardar', () => {
  test.use({ allowed: [/status of 500/] });
  const failure = { status: 500, json: { message: 'Falla de prueba.' } };
  for (const undone of [true, false]) {
    test(undone ? 'si el servidor falla a la mitad, se deshace lo guardado' : 'si tampoco se puede deshacer, se dice qué días quedaron', async ({ page, request }) => {
      const account = await openPlanner(page, request, 'cuenta');
      let sent = 0;
      await page.route(/\/blocks(\/\d+)?$/, (route) => {
        const method = route.request().method();
        if ((method === 'POST' && ++sent === 3) || (method === 'DELETE' && !undone)) return route.fulfill(failure);
        return route.continue();
      });
      await create(page);
      const place = form(page);
      await place.getByLabel('Nombre').fill('Gym');
      for (const day of ['Martes', 'Miércoles']) await mark(place, day);
      await place.getByRole('button', { name: 'Agregar' }).click();
      await expect(place.getByRole('alert')).toHaveText(undone ? 'Falla de prueba.'
        : 'Falla de prueba. No se pudo deshacer todo: el cambio quedó hecho en lunes y martes.');
      await expect(place.getByLabel('Nombre')).toHaveValue('Gym');
      const [{ id }] = await account.call('GET', '/schedules');
      const { blocks } = await account.call('GET', `/schedules/${id}`);
      expect(blocks.map(({ day }) => day)).toEqual(undone ? [] : [1, 2]);
      // Lo que se ve es lo que hay en el servidor.
      await expect(calendarItem(page, /^Gym/)).toHaveCount(blocks.length);
    });
  }
});

test.describe('en el celular', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 740 } });
  test('R162: se crea un bloque en varios días sin desplazamiento horizontal', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado', [], [gym(2, 6, 8), gym(4, 6, 8)]);
    await page.getByRole('radio', { name: 'Miércoles' }).check({ force: true });
    await page.getByRole('button', { name: 'Bloque personal', exact: true }).tap();
    const sheet = page.getByRole('dialog', { name: 'Nuevo bloque personal' });
    // R042: se propone el día que se está viendo.
    const day = (name) => dayButton(sheet, name);
    await expect(day('Miércoles')).toHaveAttribute('aria-pressed', 'true');
    await sheet.getByLabel('Nombre').fill('Trabajo');
    for (const name of ['Lunes', 'Martes', 'Jueves', 'Viernes', 'Sábado', 'Domingo']) await day(name).tap();
    await start(sheet, 'domingo', 9);
    await sheet.getByLabel('Fin del domingo').selectOption('12:00');
    for (const part of [page.locator('html'), sheet]) expect(await part.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
    await sheet.getByRole('button', { name: 'Agregar' }).tap();
    await expect(sheet).toHaveCount(0);
    await expect(card(page, 'Trabajo')).toContainText('Lun, Mar, Mié, Jue, Vie y Sáb 14:00 a 16:00');
    await expect(card(page, 'Trabajo')).toContainText('Dom 9:00 a 12:00');
    // Se ve el primer día de lo que se guardó.
    await expect(calendarItem(page, /^Trabajo.*Lunes/)).toBeVisible();
  });
});
