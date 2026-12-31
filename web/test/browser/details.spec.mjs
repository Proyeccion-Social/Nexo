// La ventana de una clase (R037) y lo que avisa de reportes y prerrequisitos (R179).
import { calendarItem, card, expect, expectAccessible, findProblems, group, HEAVY_WEEK, MODES, notice, openDetails, openPlanner, openTab, openWeek, settled, test, watchRequests } from './support.mjs';

const NAME = 'Cálculo Diferencial';
const GROUPS = [[NAME, '020-81'], ['Análisis de Sistemas', '020-81'], ['Bases de Datos I', '020-81']];
const details = (page, name = NAME) => page.getByRole('dialog', { name, exact: true });
const action = (page, name) => details(page).getByRole('button', { name });
const changes = (requests) => requests.filter((text) => !/^GET|validate|options/.test(text));

for (const mode of MODES) {
  test.describe(mode, () => {
    test('R037: con Enter se ve todo de la materia y del grupo, y Escape devuelve el foco a la clase', async ({ page, request }) => {
      await openPlanner(page, request, mode, GROUPS);
      const requests = watchRequests(page);
      const item = calendarItem(page, /^Cálculo Diferencial.*Miércoles/);
      await item.press('Enter');
      for (const text of ['Cód. 1001 · SNIES 90001001 · 4 créditos', 'Grupo 020-81', 'Lo ofrece Ingeniería de Sistemas', 'Docente demo', 'Sede Ingeniería (Calle 40)',
        'Lun7:00 a 9:00', 'Mié7:00 a 9:00', 'SABIO CALDAS']) await expect(details(page)).toContainText(text);
      await page.keyboard.press('Escape');
      await expect(details(page)).toHaveCount(0);
      await expect(item).toBeFocused();
      for (const leave of [() => details(page).getByRole('button', { name: 'Cerrar' }).click(), () => page.getByText('10 de 21 créditos').click(), () => item.click()]) {
        await item.click();
        await expect(details(page)).toBeVisible();
        await settled(page);
        await leave();
        await expect(details(page)).toHaveCount(0);
        await expect(item).toBeFocused();
      }
      expect(changes(requests)).toEqual([]);
    });

    test('R037, R038: sacar del calendario deja la materia sin grupo, y el aviso lo deshace', async ({ page, request }) => {
      await openPlanner(page, request, mode, GROUPS);
      await openDetails(page, NAME);
      await expect(details(page)).toContainText('La materia sigue en «Mis materias», sin grupo.');
      await action(page, 'Sacar del calendario').click();
      await expect(calendarItem(page, /^Cálculo/)).toHaveCount(0);
      await expect(page.getByRole('group', { name: /^Calendario de/ })).toBeFocused();
      await expect(card(page, NAME)).toContainText('Sin grupo');
      await notice(page, 'salió del calendario').getByRole('button', { name: 'Deshacer' }).click();
      await expect(calendarItem(page, /^Cálculo/)).toHaveCount(2);
      await expect(card(page, NAME)).toContainText('Grupo 020-81');
    });

    test('R037, R038: quitar no pide confirmación, y al deshacer vuelve con su grupo, su color y su puesto', async ({ page, request }) => {
      await openPlanner(page, request, mode, GROUPS);
      const shade = () => calendarItem(page, /^Cálculo/).first().evaluate((element) => getComputedStyle(element, '::before').backgroundColor);
      const color = await shade();
      await openDetails(page, NAME);
      await action(page, 'Quitar materia').click();
      await expect(card(page, NAME)).toHaveCount(0);
      await expect(page.getByText('6 de 21 créditos')).toBeVisible();
      await notice(page, 'Materia quitada.').getByRole('button', { name: 'Deshacer' }).click();
      await expect(page.getByRole('article').first()).toContainText(NAME);
      await expect(card(page, NAME)).toContainText('Grupo 020-81');
      await expect(page.getByText('10 de 21 créditos')).toBeVisible();
      expect(await shade()).toBe(color);
    });
  });
}

test('R037: los colores se prueban en el calendario antes de aplicarlos, y al cerrar no queda ninguno', async ({ page, request }) => {
  await openPlanner(page, request, 'cuenta', GROUPS);
  const requests = watchRequests(page);
  const look = () => calendarItem(page, /^Cálculo/).last().evaluate((element) => getComputedStyle(element, '::before').backgroundColor);
  const before = await look();
  await openDetails(page, NAME);
  await action(page, 'Color').click();
  await action(page, 'Verde').hover();
  await expect.poll(look).not.toBe(before);
  const green = await look();
  await page.keyboard.press('Escape');
  await expect.poll(look).toBe(before);
  expect(changes(requests)).toEqual([]);
  await openDetails(page, NAME);
  await action(page, 'Color').click();
  await action(page, 'Verde').click();
  await expect(notice(page, 'Color cambiado.')).toBeVisible();
  await expect.poll(look).toBe(green);
  // Se sigue en la ventana, por si se quiere hacer algo más.
  await expect(action(page, 'Cambiar de grupo')).toBeVisible();
});

test('R037, R179: «¿Algo está mal?» lleva la materia, el grupo y la clase, y después se ve que hay un reporte', async ({ page, request }) => {
  const account = await openPlanner(page, request, 'cuenta', GROUPS);
  await calendarItem(page, /^Análisis de Sistemas.*Sábado/).click();
  const window = details(page, 'Análisis de Sistemas');
  await window.getByRole('button', { name: '¿Algo está mal?' }).click();
  const form = page.getByRole('dialog', { name: 'Reportar un problema' });
  for (const text of ['Análisis de Sistemas', 'Grupo 020-81', 'Sáb 11:00 a 13:00']) await expect(form).toContainText(text);
  await form.getByLabel('¿Qué quieres reportar?').selectOption({ index: 1 });
  await form.getByLabel('Descripción').fill('El sábado no hay clase en ese salón.');
  const sent = page.waitForRequest((one) => one.method() === 'POST' && one.url().endsWith('/reports'));
  await form.getByRole('button', { name: 'Enviar reporte' }).click();
  expect((await sent).postDataJSON().session).toEqual({ day: 6, startHour: 11 });
  await expect(notice(page, 'Reporte enviado.')).toBeVisible();

  // El reporte de horario, visto por otra persona.
  const [{ id }] = await account.call('GET', '/schedules');
  const { entries } = await account.call('GET', `/schedules/${id}`);
  const { group: { id: groupId } } = entries.find(({ subject }) => subject.name === NAME);
  await account.report('El horario del lunes no es ese, empieza más tarde.', 'ERROR_HORARIO', { groupId });
  await page.reload();
  await openDetails(page, NAME);
  await expect(details(page)).toContainText('Hay un reporte en revisión');
  await expect(details(page)).not.toContainText('empieza más tarde');
});

test('R179: los prerrequisitos salen con un plan elegido, dicen de cuál son, y sin datos no se afirma nada', async ({ page, request }) => {
  const plan = (id, name, number) => ({ id, code: '020', name, number });
  await page.route('**/prerequisites?*', (route) => {
    const ids = new URL(route.request().url()).searchParams.get('studyPlanId').split(',');
    // De los dos planes, solo el primero los tiene registrados.
    return route.fulfill({ json: [{ studyPlan: plan(Number(ids[0]), 'Carrera de prueba', 300), prerequisites: [{ id: 7, internalCode: '1002', name: 'Programación Básica' }] }] });
  });
  await openPlanner(page, request, 'invitado', GROUPS);
  await openDetails(page, NAME);
  await expect(details(page)).not.toContainText(/prerrequisito/i);
  await page.keyboard.press('Escape');
  await openTab(page, 'Buscar materias');
  await page.getByRole('button', { name: /^Filtrar por sede/ }).click();
  await page.getByRole('group', { name: 'Filtros' }).getByRole('button', { name: /^Plan de estudios/ }).click();
  await settled(page);
  // La primera opción es «todos».
  for (const index of [1, 2]) await page.getByRole('option').nth(index).click();
  await page.keyboard.press('Escape');
  await openDetails(page, NAME);
  await expect(details(page).getByRole('heading', { name: 'Prerrequisitos' })).toBeVisible();
  await expect(details(page)).toContainText('Programación Básica');
  await expect(details(page)).toContainText('020 · Carrera de prueba, plan 300');
  await expect(details(page)).toContainText('Nexo no comprueba si ya los aprobaste.');
});

for (const [width, height] of [[1024, 768], [1366, 768], [1920, 1080]]) {
  test(`R037: a ${width} px la ventana queda completa en las cuatro esquinas del calendario y con textos largos`, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    await openWeek(page, request, HEAVY_WEEK);
    const names = await calendarItem(page, /./).evaluateAll((items) => {
      const boxes = items.map((item) => ({ label: item.getAttribute('aria-label'), box: item.getBoundingClientRect() }));
      const corner = (x, y) => boxes.reduce((best, one) => (x * one.box.x * 3 + y * one.box.y > x * best.box.x * 3 + y * best.box.y ? one : best)).label;
      return [...new Set([corner(-1, -1), corner(-1, 1), corner(1, -1), corner(1, 1)])];
    });
    expect(names.length).toBeGreaterThanOrEqual(3);
    for (const name of names) {
      await calendarItem(page, name).click();
      const panel = page.getByRole('dialog');
      await expect(panel).toBeVisible();
      await settled(page);
      const box = await panel.boundingBox();
      expect([box.x >= 0, box.y >= 0, box.x + box.width <= width, box.y + box.height <= height], name).toEqual([true, true, true, true]);
      expect(await page.evaluate(findProblems), name).toEqual([]);
      // Si es más alta que la pantalla, lo último se alcanza bajando dentro de ella.
      await panel.getByRole('button', { name: '¿Algo está mal?' }).scrollIntoViewIfNeeded();
      await expect(panel.getByRole('button', { name: '¿Algo está mal?' })).toBeInViewport();
      await page.keyboard.press('Escape');
      await expect(panel).toHaveCount(0);
    }
  });
}

for (const [scheme, width] of [['light', 1366], ['dark', 1024], ['light', 360], ['dark', 360]]) {
  test(`R037, R057: la ventana es accesible a ${width} px (${scheme}), y en el celular es una hoja`, async ({ page, request }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width, height: 740 });
    await openPlanner(page, request, 'cuenta', GROUPS);
    await openDetails(page, NAME);
    await expectAccessible(page);
    expect(await page.evaluate(findProblems)).toEqual([]);
    expect(await page.evaluate(() => document.querySelector('dialog[open]') !== null)).toBe(width < 1024);
    await action(page, 'Color').click();
    await expectAccessible(page);
    await page.keyboard.press('Escape');
    await openDetails(page, NAME);
    await action(page, 'Cambiar de grupo').click();
    await expect(group(card(page, NAME), '020-82')).toBeInViewport();
  });
}

test('R037: en un horario de otro semestre se ven los datos de una clase, y nada que cambie el horario', async ({ page, account }) => {
  const { id } = await account.schedule('Pasado', [GROUPS[0]]);
  await account.setup('archive');
  await page.goto(`/horarios/${id}`);
  await calendarItem(page, /^Cálculo Diferencial.*Miércoles/).click();
  await expect(details(page)).toContainText('Grupo 020-81');
  await expect(details(page)).toContainText('SABIO CALDAS');
  await expect(details(page).getByRole('button')).toHaveCount(1);
  await expect(details(page).getByRole('button', { name: 'Cerrar' })).toBeVisible();
});
