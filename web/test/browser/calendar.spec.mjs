import { calendarItem, expect, expectAnnounced, notice, openPlanner, REJECTED, row, test, watchRequests } from './support.mjs';

test.use({ allowed: [REJECTED] });

const CALCULUS = ['Cálculo Diferencial', '020-81']; // Lunes y miércoles de 7 a 9.
const block = (day, startHour, endHour) => ({ label: 'Trabajo', day, startHour, endHour });
const day = (page, name) => page.locator('[data-calendar]').getByText(name, { exact: true });
const changes = (requests) => requests.filter((text) => !text.startsWith('GET'));

test('R042: el domingo aparece solo si algo lo ocupa', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  for (const name of ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']) await expect(day(page, name)).toBeVisible();
  await expect(day(page, 'Domingo')).toHaveCount(0);
  await page.getByRole('button', { name: 'Bloque personal' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo bloque personal' });
  await dialog.getByLabel('Nombre').fill('Voluntariado');
  await dialog.getByLabel('Día').selectOption('Domingo');
  await dialog.getByLabel('Inicio').selectOption('5:00');
  await dialog.getByLabel('Fin').selectOption('20:00');
  await dialog.getByRole('button', { name: 'Agregar' }).click();
  await expect(day(page, 'Domingo')).toBeVisible();
  // Y las horas se amplían a lo ocupado.
  await expect(day(page, '5:00')).toBeVisible();
  await expect(day(page, '19:00')).toBeVisible();
  await calendarItem(page, /^Voluntariado/).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(day(page, 'Domingo')).toHaveCount(0);
  await expect(day(page, '19:00')).toHaveCount(0);
});

for (const mode of ['invitado', 'cuenta']) {
  test(`R055: con flechas se envía solo el destino final (${mode})`, async ({ page, request }) => {
    await openPlanner(page, request, mode, [], [block(1, 14, 16)]);
    const requests = watchRequests(page);
    const item = calendarItem(page, /^Trabajo/);
    await item.focus();
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown']) await page.keyboard.press(key);
    await expectAnnounced(page, 'Trabajo: Jueves de 15:00 a 17:00.');
    expect(changes(requests)).toHaveLength(1);
    await expect(row(page, 'Trabajo')).toContainText('Jue 15:00 a 17:00');
    await expect(item).toBeFocused();
    await page.reload();
    await expect(calendarItem(page, /^Trabajo.*Jueves de 15:00 a 17:00/)).toBeVisible();
  });

  test(`R055: un destino con cruce lo devuelve a su lugar y se anuncia (${mode})`, async ({ page, request }) => {
    await openPlanner(page, request, mode, [CALCULUS], [block(2, 7, 9)]);
    const item = calendarItem(page, /^Trabajo/);
    await item.focus();
    await page.keyboard.press('ArrowLeft');
    await expectAnnounced(page, /se cruza con .* el lunes/);
    await expect(calendarItem(page, /^Trabajo.*Martes de 7:00 a 9:00/)).toBeVisible();
    await expect(row(page, 'Trabajo')).toContainText('Mar 7:00 a 9:00');
    await expect(item).toBeFocused();
  });
}

async function dragTo(page, item, dayName, hourText) {
  const from = await item.boundingBox();
  const column = await day(page, dayName).boundingBox();
  const line = await day(page, hourText).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + 8);
  await page.mouse.down();
  await page.mouse.move(column.x + column.width / 2, line.y + 12, { steps: 8 });
  await page.mouse.up();
}

test('R055: con el ratón se arrastra un bloque; soltarlo no abre su detalle', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', [CALCULUS], [block(1, 14, 16)]);
  await dragTo(page, calendarItem(page, /^Trabajo/), 'Viernes', '9:00');
  await expect(calendarItem(page, /^Trabajo.*Viernes de 9:00 a 11:00/)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await dragTo(page, calendarItem(page, /^Trabajo/), 'Miércoles', '8:00');
  await expect(notice(page, /se cruza con/)).toBeVisible();
  await expect(calendarItem(page, /^Trabajo.*Viernes de 9:00 a 11:00/)).toBeVisible();
});

test('un grupo no se mueve, ni con el ratón ni con el teclado', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', [CALCULUS]);
  const requests = watchRequests(page);
  const item = calendarItem(page, /^Cálculo Diferencial.*Lunes/);
  await item.focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(600);
  await dragTo(page, item, 'Viernes', '14:00');
  await expect(calendarItem(page, /^Cálculo Diferencial/)).toHaveCount(2);
  await expect(item).toHaveAccessibleName(/Lunes de 7:00 a 9:00/);
  expect(changes(requests)).toEqual([]);
});

test('doble clic en una hora vacía crea un bloque ahí', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  const column = await day(page, 'Jueves').boundingBox();
  const line = await day(page, '10:00').boundingBox();
  await page.mouse.dblclick(column.x + column.width / 2, line.y + 14);
  const dialog = page.getByRole('dialog', { name: 'Nuevo bloque personal' });
  await expect(dialog.getByLabel('Día')).toHaveValue('4');
  await expect(dialog.getByLabel('Inicio')).toHaveValue('10');
});

test('a 360 px se ve un día y se puede elegir cualquiera', async ({ page, request }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openPlanner(page, request, 'invitado', [CALCULUS], [block(7, 8, 10)]);
  const days = page.getByRole('radio');
  await expect(days).toHaveCount(7);
  await expect(page.getByRole('radio', { name: 'Lunes' })).toBeChecked();
  await expect(calendarItem(page, /^Cálculo Diferencial/)).toHaveCount(1);
  for (const [name, count] of [['Martes', 0], ['Miércoles', 1], ['Domingo', 1]]) {
    await page.getByRole('radio', { name }).click();
    await expect(calendarItem(page, /./)).toHaveCount(count);
  }
  // Mover el bloque a otro día lleva la vista a ese día.
  await calendarItem(page, /^Trabajo/).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('radio', { name: 'Sábado' })).toBeChecked();
  await expect(calendarItem(page, /^Trabajo.*Sábado/)).toBeFocused();
});
