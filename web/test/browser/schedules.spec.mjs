import { calendarItem, expect, notice, openPlanner, REJECTED, test } from './support.mjs';

test('INI-01: abrir, renombrar y eliminar desde la lista', async ({ page, account }) => {
  await account.schedule('Mañana', [['Cálculo Diferencial', '020-81']], [{ label: 'Trabajo', day: 5, startHour: 14, endHour: 16 }]);
  await account.schedule('Tarde');
  await page.goto('/horarios');
  const card = (name) => page.getByRole('article').filter({ has: page.getByRole('heading', { name }) });
  const dialog = page.getByRole('dialog');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Semestre 2027-1']);
  await expect(card('Mañana')).toContainText('4 créditos · 1 materia con grupo · 1 bloque');
  await page.getByRole('button', { name: 'Renombrar Tarde' }).click();
  await dialog.getByLabel('Nombre').fill('Noche');
  await page.keyboard.press('Enter');
  await expect(card('Noche')).toBeVisible();
  await page.getByRole('button', { name: 'Eliminar Noche' }).click();
  await expect(dialog).toContainText('Se borra «Noche»');
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(card('Noche')).toBeVisible();
  await page.getByRole('button', { name: 'Eliminar Noche' }).click();
  await dialog.getByRole('button', { name: 'Eliminar horario' }).click();
  await expect(notice(page, 'Horario eliminado.')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.getByRole('link', { name: 'Editar Mañana en el planificador' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mañana');
  await expect(page).toHaveURL(/\/planificador\/\d+$/);
});

test('R041: un horario de un semestre anterior se ve y se exporta, pero no se cambia', async ({ page, account }) => {
  const { id } = await account.schedule('Pasado', [['Cálculo Diferencial', '020-81']], [{ label: 'Trabajo', day: 5, startHour: 14, endHour: 16 }]);
  await account.call('PATCH', `/schedules/${id}`, { notes: 'Lo que cursé' });
  await account.setup('archive');
  await account.schedule('Actual');
  await page.goto('/horarios');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Semestre 2027-1', 'Semestre 2026-3']);
  await expect(page.getByText('Solo lectura')).toBeVisible();
  const card = page.getByRole('article').filter({ hasText: 'Pasado' });
  await expect(card.getByRole('button')).toHaveCount(0);
  await card.getByRole('link', { name: 'Ver Pasado' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pasado');
  const main = page.getByRole('main');
  await expect(main).toContainText('Semestre 2026-3, solo lectura · 4 créditos');
  await expect(main).toContainText('Lo que cursé');
  await expect(page.getByRole('table')).toContainText('020-81');
  // Los códigos van solo en la hoja que se imprime (R028).
  await expect(page.getByRole('columnheader')).toHaveText(['Color', 'Asignatura', 'Grupo', 'Horario', 'Créditos']);
  await expect(main.getByRole('button')).toHaveCount(4); // Exportar y las tres casillas del calendario.
  await calendarItem(page, /^Cálculo/).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Grupo 020-81');
  await expect(dialog.getByRole('button')).toHaveText(['']); // Solo la de cerrar.
  await page.keyboard.press('Escape');
  await calendarItem(page, /^Trabajo/).press('ArrowRight');
  await expect(calendarItem(page, /^Trabajo.*Viernes/)).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar' }).click();
  await page.getByRole('menuitem', { name: 'Imagen PNG' }).click();
  expect((await download).suggestedFilename()).toBe('Pasado.png');
});

test.describe('horarios que no se pueden abrir', () => {
  test.use({ allowed: [REJECTED] });
  test('uno ajeno, uno inexistente y una dirección mal escrita muestran un mensaje claro', async ({ page, account, browser, request }) => {
    const other = await browser.newContext({ baseURL: test.info().project.use.baseURL });
    const stranger = await openPlanner(await other.newPage(), request, 'cuenta');
    const [{ id }] = await stranger.call('GET', '/schedules');
    await other.close();
    await account.schedule('Mío');
    for (const target of [id, 99999999, 'abc']) {
      await page.goto(`/horarios/${target}`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('No se pudo abrir el horario');
      await expect(page.getByRole('main').getByRole('alert')).toHaveText('Horario no encontrado');
    }
    await page.getByRole('link', { name: 'Mis horarios' }).last().click();
    await expect(page.getByRole('article')).toHaveCount(1);
  });
});

test('sin sesión, «Mis horarios» pide ingresar y luego muestra la lista', async ({ page }) => {
  await page.goto('/horarios');
  await expect(page.getByRole('main')).toContainText('Inicia sesión para ver tus horarios');
  await page.getByRole('main').getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByRole('dialog', { name: 'Ingresar' })).toBeVisible();
});
