import { addSubject, calendarItem, card, expect, group, guestData, MODES, notice, openPlanner, openResult, openSearch, openTab, REJECTED, scheduleAction, scheduleTab, settled, test, watchRequests } from './support.mjs';

const CALCULUS = ['Cálculo Diferencial', '020-81'];
const FULL = [['Análisis de Sistemas', '020-81'], ['Arquitectura de Computadores', '020-81'], ['Bases de Datos I', '020-81'],
  ['Bases de Datos II', '020-81'], ['Computación Gráfica', '020-82'], ['Contabilidad General', '015-82'], ['Cátedra Democracia y Ciudadanía', '020-82'],
  ['Cátedra Francisco José de Caldas', '020-81'], ['Seminario de Ingeniería', '020-82']]; // 21 créditos.
const WORK = { label: 'Trabajo', day: 5, startHour: 14, endHour: 16 };

const credits = (page, count) => expect(page.getByText(`${count} de 21 créditos`)).toBeVisible();
const swatch = (page, name) => page.getByRole('button', { name: `Cambiar color de ${name}` });
const shade = (locator) => locator.evaluate((element) => getComputedStyle(element).backgroundColor);
/** Color con el que se ven en el calendario todas las clases de una materia. Falla si no es el mismo en todas. */
const look = async (page, name) => {
  const shades = new Set(await calendarItem(page, new RegExp(`^${name}`)).evaluateAll((items) => items.map((item) => getComputedStyle(item, '::before').backgroundColor)));
  expect(shades.size).toBe(1);
  return [...shades][0];
};
const pickColor = async (page, name, color) => {
  await swatch(page, name).click();
  await page.getByRole('button', { name: color, exact: true }).click();
  await expect(notice(page, 'Color cambiado.')).toBeVisible();
};
const changes = (requests) => requests.filter((text) => !text.startsWith('GET'));

test('busca por nombre, código y SNIES, con resaltado', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  const box = await openSearch(page);
  const found = page.getByRole('article');
  for (const [query, subject, mark] of [['calculo dif', 'Cálculo Diferencial', 'Cálculo'], ['1001', 'Cálculo Diferencial', null], ['90001033', 'Bases de Datos I', null]]) {
    await box.fill(query);
    await expect(found).toHaveCount(1);
    await expect(found).toContainText(subject);
    // Los códigos sirven para encontrarla, pero la ficha no los muestra (R036).
    await expect(found).toContainText(/\d créditos?·\d+ grupos?/);
    await expect(found).not.toContainText(/Cód|SNIES|1001|90001/);
    if (mark) await expect(found.first().locator('mark').first()).toHaveText(mark);
  }
  await box.fill('zzzz');
  await expect(page.getByText('Ninguna materia coincide con «zzzz». Prueba con otro nombre o código.')).toBeVisible();
  await page.getByRole('button', { name: 'Borrar la búsqueda' }).click();
  await expect(box).toBeFocused();
  await expect(found).toHaveCount(30);
});

for (const mode of MODES) {
  test.describe(mode, () => {
    test('agregar, recolorear, escribir notas y quitar; todo sigue ahí al recargar', async ({ page, request }) => {
      await openPlanner(page, request, mode);
      await addSubject(page, ...CALCULUS);
      await credits(page, 4);
      await expect(calendarItem(page, /^Cálculo Diferencial/)).toHaveCount(2);
      await openTab(page, 'Mis materias (1)');
      const before = await shade(swatch(page, 'Cálculo Diferencial'));
      await pickColor(page, 'Cálculo Diferencial', 'Amarillo');
      const after = await shade(swatch(page, 'Cálculo Diferencial'));
      expect(after).not.toBe(before);
      expect(await look(page, 'Cálculo Diferencial')).toBe(after);
      await page.getByLabel('Notas').fill('Revisar cupos');
      await expect(page.getByText('Guardado', { exact: true })).toBeVisible();
      await page.reload();
      await credits(page, 4);
      await expect(page.getByRole('tab', { name: 'Mis materias (1)' })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByLabel('Notas')).toHaveValue('Revisar cupos');
      expect(await shade(swatch(page, 'Cálculo Diferencial'))).toBe(after);
      await page.getByRole('button', { name: 'Quitar Cálculo Diferencial' }).click();
      await credits(page, 0);
      await expect(calendarItem(page, /./)).toHaveCount(0);
      await expect(page.getByText('Aún no tienes materias.')).toBeVisible();
      await page.reload();
      // R081: sin nada en el horario, lo primero es buscar.
      await expect(page.getByRole('tab', { name: 'Buscar materias' })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('tab', { name: 'Mis materias (0)' })).toBeVisible();
    });

    test.describe('rechazos', () => {
      test.use({ allowed: [REJECTED] });

      test('cruce y tope: el grupo dice el motivo, y elegirlo no cambia el horario', async ({ page, request }) => {
        await openPlanner(page, request, mode, FULL);
        await credits(page, 21);
        const requests = watchRequests(page);
        for (const [subject, code, reason] of [['Ergonomía', '015-83', 'El horario suma 23 créditos y el máximo por semestre es 21'],
          ['Cálculo Integral', '020-83', /Cálculo Integral \(9:00 a 11:00\) se cruza con .* el lunes|El horario suma/]]) {
          const button = group(await openResult(page, subject), code);
          // Con qué se cruza va en renglones, y no en el texto del botón.
          if (await button.getByText('Se cruza', { exact: true }).count()) await expect(button).toHaveAccessibleDescription(/^Se cruza con:/);
          else for (const text of ['No se puede', reason]) await expect(button).toContainText(text);
          await expect(button).toHaveAttribute('aria-disabled', 'true');
          // `force` no espera a que la ficha termine de abrirse.
          await settled(page);
          await button.click({ force: true });
          await expect(notice(page, reason)).toBeVisible();
        }
        await credits(page, 21);
        await expect(page.getByRole('tab', { name: `Mis materias (${FULL.length})` })).toBeVisible();
        expect(requests.filter((text) => /groups$|validate/.test(text) && text.startsWith('POST'))).toEqual([]);
      });

      test('lo que rechaza el servidor muestra el motivo y no cambia el horario', async ({ page, request }) => {
        const account = await openPlanner(page, request, mode);
        const found = await openResult(page, 'Cálculo Diferencial');
        await expect(group(found, '020-82')).toContainText('Compatible');
        // Mientras tanto, otra pestaña agrega la misma materia.
        if (account) {
          const [{ id }] = await account.call('GET', '/schedules');
          const options = await account.call('GET', `/schedules/${id}/subjects/1/groups`);
          await account.call('POST', `/schedules/${id}/groups`, { groupId: options[0].id });
        } else {
          const data = JSON.stringify(await guestData(request, [CALCULUS]));
          await page.evaluate((text) => localStorage.setItem('nexo.guest', text), data);
        }
        await group(found, '020-82').click();
        await expect(notice(page, /Cálculo Diferencial ya está en el horario/)).toBeVisible();
        await credits(page, 0);
        await expect(calendarItem(page, /./)).toHaveCount(0);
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
  await expect(page.getByText('1 materia sin créditos registrados: confirma el límite en el Sistema de Gestión Académica (SGA).')).toBeVisible();
  await openTab(page, 'Mis materias (1)');
  await expect(card(page, 'Cálculo Diferencial')).toContainText('Créditos sin registrar');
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
  await openTab(page, 'Mis materias (0)');
  await expect(page.getByRole('textbox', { name: 'Notas', exact: true })).toHaveValue('Con notas');
  for (const name of ['Dos', 'Tres', 'Cuatro']) await account.schedule(name);
  await page.reload();
  const create = page.getByRole('button', { name: 'Nuevo horario' });
  await create.click();
  await expect(dialog.getByLabel('Nombre')).toHaveValue('Horario 5');
  await page.keyboard.press('Enter');
  await expect(title).toHaveText('Horario 5');
  // Con cinco, el botón sigue ahí y explica por qué no se puede.
  await create.click();
  await expect(notice(page, 'Ya tienes 5 horarios en este semestre, que es el máximo. Elimina uno para crear otro.')).toBeVisible();
  await expect(dialog).toHaveCount(0);

  await scheduleTab(page, 'Tres').click();
  await expect(title).toHaveText('Tres');
  await scheduleAction(page, 'Renombrar');
  await dialog.getByLabel('Nombre').fill('Plan B');
  await page.keyboard.press('Enter');
  await expect(title).toHaveText('Plan B');
  await page.reload();
  await expect(title).toHaveText('Plan B');
  await scheduleAction(page, 'Eliminar');
  await expect(dialog).toContainText('Se borra «Plan B»');
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Eliminar horario' }).click();
  await expect(title).not.toHaveText('Plan B');
  expect((await account.call('GET', '/schedules')).map(({ name }) => name).sort()).toEqual(['Cuatro', 'Dos', 'Horario 5', 'Primero']);
});

test.describe('con la API caída', () => {
  test.use({ allowed: [/Failed to load resource/] });
  test('el invitado puede quitar, recolorear y escribir notas; agregar explica el problema', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado', [CALCULUS], [WORK]);
    const found = await openResult(page, 'Ergonomía');
    await expect(group(found, '015-81')).toContainText('Compatible');
    await page.route('**/api/**', (route) => route.abort());
    await group(found, '015-81').click();
    await expect(notice(page, /conexión/)).toBeVisible();
    // La vista previa no cambia el alto del calendario: si lo hiciera, la página se correría bajo el cursor.
    const height = () => page.locator('[data-calendar]').evaluate((element) => element.offsetHeight);
    const before = await height();
    await group(found, '015-81').hover();
    await expect(page.locator('[data-preview]')).toHaveCount(2);
    expect(await height()).toBe(before);

    await openTab(page, 'Mis materias (1)');
    await pickColor(page, 'Cálculo Diferencial', 'Verde');
    await page.getByLabel('Notas').fill('Sin red');
    await expect(page.getByText('Guardado', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Quitar Cálculo Diferencial' }).click();
    await expect(notice(page, 'Materia quitada.')).toBeVisible();
    await page.getByRole('button', { name: 'Editar Trabajo' }).click();
    await page.getByRole('button', { name: 'Eliminar' }).click();
    await expect(notice(page, 'Trabajo eliminado.')).toBeVisible();
    await expect(calendarItem(page, /./)).toHaveCount(0);
    await expect(page.getByLabel('Notas')).toHaveValue('Sin red');
  });
});

test.describe('R160: color con vista previa', () => {
  const NAME = 'Cálculo Diferencial';
  const popover = (page) => page.getByRole('dialog', { name: `Color de ${NAME}` });

  test('un color de la paleta se ve en el calendario con el cursor y con el teclado, y se va al retirarlos', async ({ page, request }) => {
    await openPlanner(page, request, 'cuenta', [CALCULUS], [{ ...WORK, color: '#ABEBC6' }]);
    const requests = watchRequests(page);
    const original = await look(page, NAME);
    await swatch(page, NAME).click();
    // Los que ya se usan dicen quién los usa.
    const green = popover(page).getByRole('button', { name: 'Verde, ya lo usa Trabajo' });
    await green.hover();
    await expect.poll(() => look(page, NAME)).toBe(await shade(green));
    await popover(page).getByText('Con punto: ya está en uso.').hover();
    await expect.poll(() => look(page, NAME)).toBe(original);
    const yellow = popover(page).getByRole('button', { name: 'Amarillo' });
    for (let index = 0; index < 8 && !(await yellow.evaluate((element) => element === document.activeElement)); index++) await page.keyboard.press('Tab');
    await expect(yellow).toBeFocused();
    await expect.poll(() => look(page, NAME)).toBe(await shade(yellow));
    expect(changes(requests)).toEqual([]);
    const picked = await shade(yellow);
    await page.keyboard.press('Enter');
    await expect(notice(page, 'Color cambiado.')).toBeVisible();
    await expect(popover(page)).toHaveCount(0);
    await expect(swatch(page, NAME)).toBeFocused();
    expect(changes(requests)).toHaveLength(1);
    expect(await look(page, NAME)).toBe(picked);
  });

  test('«Otro color»: el calendario cambia mientras se elige, junto al anterior, y queda al confirmarlo', async ({ page, request }) => {
    await openPlanner(page, request, 'cuenta', [CALCULUS]);
    const requests = watchRequests(page);
    const original = await look(page, NAME);
    await swatch(page, NAME).click();
    await popover(page).getByRole('button', { name: 'Otro color' }).click();
    const samples = () => popover(page).locator('div').filter({ hasText: /^AntesNuevo$/ }).last().locator('span > span').evaluateAll((dots) =>
      dots.map((dot) => getComputedStyle(dot).backgroundColor));
    await popover(page).getByRole('slider', { name: 'Tono' }).fill('120');
    const shades = popover(page).getByRole('slider', { name: 'Intensidad' });
    await shades.focus();
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown']) await page.keyboard.press(key);
    await expect.poll(async () => (await samples())[1]).toBe(await look(page, NAME));
    const chosen = await look(page, NAME);
    expect([(await samples())[0], chosen === original]).toEqual([original, false]);
    // También con el cursor.
    const area = await shades.boundingBox();
    await page.mouse.click(area.x + area.width * 0.8, area.y + area.height * 0.3);
    await expect.poll(() => look(page, NAME)).not.toBe(chosen);
    const last = await look(page, NAME);
    expect(changes(requests)).toEqual([]);
    await popover(page).getByRole('button', { name: 'Usar este color' }).click();
    await expect(notice(page, 'Color cambiado.')).toBeVisible();
    await page.reload();
    await expect(calendarItem(page, /./)).toHaveCount(2);
    expect(await look(page, NAME)).toBe(last);
  });

  test('cancelar, Escape y un clic afuera vuelven al color anterior sin guardar nada', async ({ page, request }) => {
    await openPlanner(page, request, 'cuenta', [CALCULUS]);
    const requests = watchRequests(page);
    const original = await look(page, NAME);
    for (const leave of [() => popover(page).getByRole('button', { name: 'Cancelar' }).click(), () => page.keyboard.press('Escape'),
      () => page.getByText('4 de 21 créditos').click()]) {
      await swatch(page, NAME).click();
      await popover(page).getByRole('button', { name: 'Otro color' }).click();
      await popover(page).getByRole('slider', { name: 'Tono' }).fill('20');
      await expect.poll(() => look(page, NAME)).not.toBe(original);
      await leave();
      await expect(popover(page)).toHaveCount(0);
      await expect.poll(() => look(page, NAME)).toBe(original);
    }
    expect(changes(requests)).toEqual([]);
  });
});

test.describe('R161: esperas, errores y notas', () => {
  test.use({ allowed: [/status of 500/] });
  const failure = { status: 500, json: { message: 'Falla de prueba.' } };

  test('una búsqueda lenta dice que está buscando y conserva los resultados anteriores', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado');
    const found = page.getByRole('article');
    await expect(found).toHaveCount(30);
    await page.route(/subjects\?.*q=ergo/, async (route) => {
      await new Promise((resolve) => { setTimeout(resolve, 1200); });
      await route.continue();
    });
    await (await openSearch(page)).fill('ergo');
    await expect(page.getByText('Buscando…')).toBeVisible();
    await expect(found).toHaveCount(30);
    await expect(found).toHaveCount(1);
    await expect(page.getByText('Buscando…')).toHaveCount(0);
  });

  test('una vista que tarda en descargarse dice que está cargando', async ({ page }) => {
    await page.goto('/');
    await page.route('**/assets/*.js', async (route) => {
      await new Promise((resolve) => { setTimeout(resolve, 1200); });
      await route.continue();
    });
    await page.getByRole('navigation').getByRole('link', { name: 'Guía de inscripción' }).click();
    await expect(page.getByText('Cargando…')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Guía de inscripción');
    await expect(page.getByText('Cargando…')).toHaveCount(0);
  });

  for (const mode of MODES) {
    test(`una nota se guarda al cambiar de vista y sigue ahí al volver (${mode})`, async ({ page, request }) => {
      await openPlanner(page, request, mode, [CALCULUS]);
      await page.getByLabel('Notas').pressSequentially('Hablar con la coordinación');
      await page.getByRole('navigation').getByRole('link', { name: 'Guía de inscripción' }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Guía de inscripción');
      await page.getByRole('navigation').getByRole('link', { name: 'Planificador' }).click();
      await expect(page.getByLabel('Notas')).toHaveValue('Hablar con la coordinación');
      await page.reload();
      await expect(page.getByLabel('Notas')).toHaveValue('Hablar con la coordinación');
    });
  }

  test('una nota que no se pudo guardar dice por qué, conserva el texto y se puede reintentar', async ({ page, request }) => {
    await openPlanner(page, request, 'cuenta', [CALCULUS]);
    const saving = (url) => /\/schedules\/\d+$/.test(url.pathname);
    await page.route(saving, (route) => (route.request().method() === 'PATCH' ? route.fulfill(failure) : route.continue()));
    await page.getByLabel('Notas').fill('No me pierdas');
    await expect(page.getByRole('alert').filter({ hasText: 'No se guardó: Falla de prueba. Lo que escribiste sigue aquí.' })).toBeVisible();
    await expect(page.getByLabel('Notas')).toHaveValue('No me pierdas');
    await page.unroute(saving);
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByText('Guardado', { exact: true })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.reload();
    await expect(page.getByLabel('Notas')).toHaveValue('No me pierdas');
  });

  for (const [width, height] of [[1024, 768], [1280, 800], [1920, 1080]]) {
    test(`a ${width} px un aviso no tapa la columna ni el calendario`, async ({ page, request }) => {
      await page.setViewportSize({ width, height });
      await openPlanner(page, request, 'invitado', FULL);
      await pickColor(page, 'Análisis de Sistemas', 'Amarillo');
      // El aviso termina de entrar y la columna de acortarse.
      await settled(page);
      const toast = await notice(page, 'Color cambiado.').boundingBox();
      for (const part of [page.getByRole('tabpanel', { name: /^Mis materias/ }), page.locator('[data-calendar]')]) {
        const box = await part.boundingBox();
        const apart = toast.x >= box.x + box.width || toast.x + toast.width <= box.x || toast.y >= box.y + box.height || toast.y + toast.height <= box.y;
        expect(apart, JSON.stringify({ toast, box })).toBe(true);
      }
    });
  }
});
