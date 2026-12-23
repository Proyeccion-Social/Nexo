import { addSubject, calendarItem, expect, guestData, MODES, notice, openPlanner, openResult, REJECTED, row, test, watchRequests } from './support.mjs';

const CALCULUS = ['Cálculo Diferencial', '020-81'];
const FULL = [['Análisis de Sistemas', '020-81'], ['Arquitectura de Computadores', '020-81'], ['Bases de Datos I', '020-81'],
  ['Bases de Datos II', '020-81'], ['Computación Gráfica', '020-82'], ['Contabilidad General', '015-82'], ['Cátedra Democracia y Ciudadanía', '020-82'],
  ['Cátedra Francisco José de Caldas', '020-81'], ['Seminario de Ingeniería', '020-82']]; // 21 créditos.
const WORK = { label: 'Trabajo', day: 5, startHour: 14, endHour: 16 };

const credits = (page, count) => expect(page.getByText(`${count} de 21 créditos`)).toBeVisible();
const swatch = (page, name) => page.getByRole('button', { name: `Cambiar color de ${name}` });
const shade = (locator) => locator.evaluate((element) => getComputedStyle(element).backgroundColor);
const pickColor = async (page, name, color) => {
  await swatch(page, name).click();
  await page.getByRole('button', { name: color, exact: true }).click();
  await expect(notice(page, 'Color cambiado.')).toBeVisible();
};

test('busca por nombre, código y SNIES, con resaltado; filtra por sede y plan', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  const box = page.getByRole('searchbox', { name: 'Buscar' });
  for (const [query, subject, mark] of [['calculo dif', 'Cálculo Diferencial', 'Cálculo'], ['1001', 'Cálculo Diferencial', null], ['90001033', 'Bases de Datos I', null]]) {
    await box.fill(query);
    await expect(page.getByRole('article')).toHaveCount(1);
    await expect(page.getByRole('article')).toContainText(subject);
    if (mark) await expect(page.getByRole('article').first().locator('mark').first()).toHaveText(mark);
  }
  await box.fill('zzzz');
  await expect(page.getByText('Sin resultados.')).toBeVisible();
  await box.fill('');

  const campus = page.getByRole('combobox', { name: 'Sede' });
  await campus.click();
  await campus.pressSequentially('macarena a');
  let answer = page.waitForResponse((response) => response.url().includes('campusId='));
  await page.getByRole('option', { name: 'Sede Macarena A' }).click();
  await expect(page.getByRole('article')).toHaveCount((await (await answer).json()).items.length);
  await expect(page.getByRole('article').filter({ hasText: 'Contabilidad General' })).toBeVisible();
  await expect(page.getByRole('article').filter({ hasText: 'Análisis de Sistemas' })).toHaveCount(0);
  const plan = page.getByRole('combobox', { name: 'Plan de estudios' });
  await plan.click();
  await plan.pressSequentially('020');
  answer = page.waitForResponse((response) => response.url().includes('studyPlanId='));
  await page.getByRole('option').first().click();
  await expect(page.getByRole('article')).toHaveCount((await (await answer).json()).items.length);
});

for (const mode of MODES) {
  test.describe(mode, () => {
    test('agregar, recolorear, escribir notas y quitar; todo sigue ahí al recargar', async ({ page, request }) => {
      await openPlanner(page, request, mode);
      await expect(page.getByText('Tu horario está vacío.')).toBeVisible();
      await addSubject(page, ...CALCULUS);
      await credits(page, 4);
      await expect(calendarItem(page, /^Cálculo Diferencial/)).toHaveCount(2);
      const before = await shade(swatch(page, 'Cálculo Diferencial'));
      await pickColor(page, 'Cálculo Diferencial', 'Amarillo');
      const after = await shade(swatch(page, 'Cálculo Diferencial'));
      expect(after).not.toBe(before);
      expect(await shade(calendarItem(page, /^Cálculo Diferencial/).first())).toBe(after);
      await page.getByLabel('Notas').fill('Revisar cupos');
      await page.getByRole('button', { name: 'Guardar notas' }).click();
      await expect(notice(page, 'Notas guardadas.')).toBeVisible();
      await page.reload();
      await credits(page, 4);
      await expect(page.getByLabel('Notas')).toHaveValue('Revisar cupos');
      expect(await shade(swatch(page, 'Cálculo Diferencial'))).toBe(after);
      await page.getByRole('button', { name: 'Quitar Cálculo Diferencial' }).click();
      await credits(page, 0);
      await expect(calendarItem(page, /./)).toHaveCount(0);
      await page.reload();
      await expect(page.getByText('Tu horario está vacío.')).toBeVisible();
    });

    test('bloques: crear, editar, recolorear y eliminar', async ({ page, request }) => {
      await openPlanner(page, request, mode);
      await page.getByRole('button', { name: 'Bloque personal' }).click();
      const dialog = page.getByRole('dialog');
      const add = dialog.getByRole('button', { name: 'Agregar' });
      await dialog.getByLabel('Nombre').fill('Trabajo');
      await dialog.getByLabel('Inicio').selectOption('10:00');
      await dialog.getByLabel('Fin').selectOption('9:00');
      await add.click();
      await expect(dialog.getByRole('alert')).toHaveText('La hora de inicio debe ser menor que la de fin.');
      await dialog.getByLabel('Fin').selectOption('12:00');
      await add.click();
      await expect(notice(page, 'Bloque agregado.')).toBeVisible();
      await expect(calendarItem(page, /^Trabajo.*Lunes de 10:00 a 12:00/)).toBeVisible();
      await page.getByRole('button', { name: 'Editar Trabajo' }).click();
      await dialog.getByLabel('Nombre').fill('Monitoría');
      await dialog.getByLabel('Día').selectOption('Martes');
      await dialog.getByRole('button', { name: 'Verde' }).click();
      await dialog.getByRole('button', { name: 'Guardar' }).click();
      await expect(calendarItem(page, /^Monitoría.*Martes de 10:00 a 12:00/)).toBeVisible();
      await pickColor(page, 'Monitoría', 'Morado');
      await page.reload();
      await calendarItem(page, /^Monitoría/).click();
      await dialog.getByRole('button', { name: 'Eliminar' }).click();
      await expect(calendarItem(page, /./)).toHaveCount(0);
    });

    test.describe('rechazos', () => {
      test.use({ allowed: [REJECTED] });

      test('cruce y tope: el grupo dice el motivo, y elegirlo no cambia el horario', async ({ page, request }) => {
        await openPlanner(page, request, mode, FULL);
        await credits(page, 21);
        const requests = watchRequests(page);
        for (const [subject, code, reason] of [['Ergonomía', '015-83', 'El horario suma 23 créditos y el máximo por semestre es 21'],
          ['Cálculo Integral', '020-83', /Cálculo Integral \(9-11 h\) se cruza con .* el lunes|El horario suma/]]) {
          const card = await openResult(page, subject);
          const button = card.getByRole('button', { name: `Agregar ${subject}, grupo ${code}` });
          await expect(card.getByText(reason).first()).toBeVisible();
          await expect(button).toHaveAttribute('aria-disabled', 'true');
          await button.click({ force: true });
          await expect(notice(page, reason)).toBeVisible();
        }
        await credits(page, 21);
        await expect(page.getByRole('table').getByRole('rowheader')).toHaveCount(FULL.length);
        expect(requests.filter((text) => /groups$|validate/.test(text) && text.startsWith('POST'))).toEqual([]);
      });

      test('lo que rechaza el servidor muestra el motivo y no cambia el horario', async ({ page, request }) => {
        const account = await openPlanner(page, request, mode);
        const card = await openResult(page, 'Cálculo Diferencial');
        await expect(card.getByRole('button', { name: /grupo 020-82/ })).toBeEnabled();
        // Mientras tanto, otra pestaña agrega la misma materia.
        if (account) {
          const [{ id }] = await account.call('GET', '/schedules');
          const options = await account.call('GET', `/schedules/${id}/subjects/1/groups`);
          await account.call('POST', `/schedules/${id}/groups`, { groupId: options[0].id });
        } else {
          const data = JSON.stringify(await guestData(request, [CALCULUS]));
          await page.evaluate((text) => localStorage.setItem('nexo.guest', text), data);
        }
        await card.getByRole('button', { name: /grupo 020-82/ }).click();
        await expect(notice(page, /Cálculo Diferencial ya está en el horario/)).toBeVisible();
        await expect(page.getByText('Tu horario está vacío.')).toBeVisible();
        // Un bloque que se cruza deja el error dentro del diálogo, sin perder lo escrito.
        await page.reload();
        await page.getByRole('button', { name: 'Bloque personal' }).click();
        const dialog = page.getByRole('dialog');
        await dialog.getByLabel('Nombre').fill('Trabajo');
        await dialog.getByLabel('Inicio').selectOption('0:00');
        await dialog.getByLabel('Fin').selectOption('24:00');
        await dialog.getByRole('button', { name: 'Agregar' }).click();
        await expect(dialog.getByRole('alert')).toContainText('se cruza con');
        await expect(dialog.getByLabel('Nombre')).toHaveValue('Trabajo');
      });
    });
  });
}

test('R072: una materia sin créditos avisa que hay que confirmar el límite', async ({ page, request }) => {
  await page.route('**/catalog/subjects?*', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, items: body.items.map((subject) => ({ ...subject, credits: 0 })) } });
  });
  await openPlanner(page, request, 'invitado');
  await expect(page.getByRole('article').first()).toContainText('Créditos sin registrar');
  await addSubject(page, ...CALCULUS);
  await expect(page.getByText('1 materia sin créditos registrados: confirma el límite en el SGA.')).toBeVisible();
  await expect(row(page, 'Cálculo Diferencial')).toContainText('Sin registrar');
});

test('con cuenta: crear hasta cinco horarios, cambiar, renombrar y eliminar', async ({ page, account }) => {
  await page.goto('/planificador');
  await page.getByRole('button', { name: 'Crear mi primer horario' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nombre').fill('Primero');
  await dialog.getByLabel('Notas (opcional)').fill('Con notas');
  await dialog.getByRole('button', { name: 'Crear' }).click();
  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toHaveText('Primero');
  await expect(page.getByLabel('Notas')).toHaveValue('Con notas');
  for (const name of ['Dos', 'Tres', 'Cuatro']) await account.schedule(name);
  await page.reload();
  await page.getByRole('button', { name: 'Nuevo' }).click();
  await expect(dialog.getByLabel('Nombre')).toHaveValue('Horario 5');
  await page.keyboard.press('Enter');
  await expect(title).toHaveText('Horario 5');
  await expect(page.getByText('5 de 5 horarios')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nuevo' })).toBeDisabled();

  await page.getByRole('button', { name: 'Cambiar', exact: true }).click();
  await page.getByRole('menuitem', { name: /^Tres/ }).click();
  await expect(title).toHaveText('Tres');
  await page.getByRole('button', { name: 'Renombrar horario' }).click();
  await dialog.getByLabel('Nombre').fill('Plan B');
  await page.keyboard.press('Enter');
  await expect(title).toHaveText('Plan B');
  await page.reload();
  await expect(title).toHaveText('Plan B');
  await page.getByRole('button', { name: 'Eliminar horario' }).click();
  await expect(dialog).toContainText('Se borra «Plan B»');
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Eliminar horario' }).click();
  await expect(title).not.toHaveText('Plan B');
  await expect(page.getByText('4 de 5 horarios')).toBeVisible();
  expect((await account.call('GET', '/schedules')).map(({ name }) => name).sort()).toEqual(['Cuatro', 'Dos', 'Horario 5', 'Primero']);
});

test.describe('con la API caída', () => {
  test.use({ allowed: [/Failed to load resource/] });
  test('el invitado puede quitar, recolorear y escribir notas; agregar explica el problema', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado', [CALCULUS], [WORK]);
    const card = await openResult(page, 'Ergonomía');
    await expect(card.getByRole('button', { name: /^Agregar/ }).first()).toBeEnabled();
    await page.route('**/api/**', (route) => route.abort());
    await pickColor(page, 'Cálculo Diferencial', 'Verde');
    await page.getByLabel('Notas').fill('Sin red');
    await page.getByRole('button', { name: 'Guardar notas' }).click();
    await expect(notice(page, 'Notas guardadas.')).toBeVisible();
    await card.getByRole('button', { name: /^Agregar/ }).first().click();
    await expect(notice(page, /conexión/)).toBeVisible();
    // La vista previa no cambia el alto del calendario: si lo hiciera, la página se correría bajo el cursor.
    const height = () => page.getByRole('group', { name: /^Calendario de/ }).evaluate((element) => element.offsetHeight);
    const before = await height();
    await card.getByRole('button', { name: /^Agregar/ }).first().hover();
    await expect(page.locator('[data-preview]')).toHaveCount(2);
    expect(await height()).toBe(before);
    await page.getByRole('button', { name: 'Quitar Cálculo Diferencial' }).click();
    await expect(notice(page, 'Materia quitada.')).toBeVisible();
    await page.getByRole('button', { name: 'Editar Trabajo' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.getByText('Tu horario está vacío.')).toBeVisible();
    await expect(page.getByLabel('Notas')).toHaveValue('Sin red');
  });
});
