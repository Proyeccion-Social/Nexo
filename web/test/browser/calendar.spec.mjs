import {
  newBlock, calendarItem, card, cutTexts, dayButton, expect, expectAnnounced, findProblems, HEAVY_WEEK, hiddenHeight, letter, MODES, notice, openPlanner, openWeek, REAL_WEEK, REJECTED,
  settled, test, watchRequests, openPart } from './support.mjs';

test.use({ allowed: [REJECTED] });

const CALCULUS = ['Cálculo Diferencial', '020-81']; // Lunes y miércoles de 7 a 9.
const TUESDAY_THURSDAY = ['Análisis de Sistemas', '020-82']; // De 9 a 11. Su otro grupo es viernes y sábado.
const block = (day, startHour, endHour) => ({ label: 'Trabajo', day, startHour, endHour });
const WEEK = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const days = (page) => page.locator('[data-calendar] [data-column]');
const day = (page, name) => days(page).filter({ hasText: name });
const line = (page, hour) => page.locator(`[data-calendar] [data-line="${hour}"]`);
/** Las que cambian el horario. Contar cuántos grupos caben también va con POST, pero solo pregunta (R178). */
const changes = (requests) => requests.filter((text) => !/^GET|\/selectable$/.test(text));

test('R042: se ve del primer al último día con algo, con los libres de en medio', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', [TUESDAY_THURSDAY]);
  await expect(days(page)).toHaveText(['Martes', 'Miércoles', 'Jueves']);
  await page.getByRole('button', { name: 'Quitar Análisis de Sistemas' }).click();
  await expect(days(page)).toHaveText(WEEK.slice(0, 5));
});

test('R042: con clases de lunes a sábado se ven seis días, y las horas llegan hasta lo ocupado', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', [CALCULUS, ['Análisis de Sistemas', '020-81']], [block(3, 20, 22), block(3, 6, 7)]);
  await expect(days(page)).toHaveText(WEEK.slice(0, 6));
  await expect(line(page, 6)).toBeVisible();
  await expect(line(page, 21)).toBeVisible();
  await expect(line(page, 5)).toHaveCount(0);
  await expect(line(page, 22)).toHaveCount(0);
});

test('R042: el domingo aparece al ocuparlo y desaparece al dejarlo libre', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', [], [block(5, 8, 10)]);
  await expect(days(page)).toHaveText(['Viernes']);
  await newBlock(page);
  const form = page.getByRole('form', { name: 'Nuevo bloque personal' });
  await form.getByLabel('Nombre').fill('Voluntariado');
  await dayButton(form, 'Lunes').click();
  await dayButton(form, 'Domingo').click();
  await form.getByRole('button', { name: 'Agregar' }).click();
  await expect(calendarItem(page, /^Voluntariado.*Domingo/)).toBeVisible();
  await expect(days(page)).toHaveText(['Viernes', 'Sábado', 'Domingo']);
  await calendarItem(page, /^Voluntariado/).click();
  await page.getByRole('button', { name: 'Eliminar' }).click();
  await expect(days(page)).toHaveText(['Viernes']);
});

test('R042: al abrir una materia se ven los días de todos sus grupos, sin cambiar de tamaño entre uno y otro', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', [TUESDAY_THURSDAY]);
  const name = page.getByRole('button', { name: 'Análisis de Sistemas', exact: true });
  await name.click();
  await expect(days(page)).toHaveText(WEEK.slice(1, 6));
  await settled(page);
  const size = () => page.locator('[data-calendar]').evaluate((element) => {
    const { top, left, width, height } = element.getBoundingClientRect();
    return [top, left, width, height, element.scrollHeight];
  });
  const before = await size();
  const groups = page.getByRole('group', { name: 'Grupos de Análisis de Sistemas' }).getByRole('button');
  await groups.filter({ hasText: '020-81' }).hover();
  await expect(page.locator('[data-preview]')).toHaveCount(2);
  const saturday = await day(page, 'Sábado').boundingBox();
  const last = await page.locator('[data-preview]').last().boundingBox();
  expect(last.x).toBeGreaterThanOrEqual(saturday.x);
  expect(await size()).toEqual(before);
  await groups.filter({ hasText: '020-82' }).hover();
  await expect(page.locator('[data-preview]')).toHaveCount(0);
  expect(await size()).toEqual(before);
  await name.click();
  await expect(days(page)).toHaveText(['Martes', 'Miércoles', 'Jueves']);
});

test('R042: con las flechas un bloque llega a un día oculto, conserva el foco y puede volver', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', [CALCULUS], [block(3, 14, 16)]);
  await expect(days(page)).toHaveText(WEEK.slice(0, 3));
  const item = calendarItem(page, /^Trabajo/);
  await item.focus();
  for (const count of [4, 5, 6, 7]) {
    await page.keyboard.press('ArrowRight');
    await expect(days(page)).toHaveText(WEEK.slice(0, count));
    await expect(item).toBeFocused();
  }
  await expect(notice(page, 'Trabajo: Domingo de 14:00 a 16:00.')).toBeVisible();
  for (let index = 0; index < 5; index++) await page.keyboard.press('ArrowLeft');
  await expect(notice(page, 'Trabajo: Martes de 14:00 a 16:00.')).toBeVisible();
  await expect(days(page)).toHaveText(WEEK.slice(0, 3));
  await expect(item).toBeFocused();
});

for (const mode of MODES) {
  test(`R055: con flechas se envía solo el destino final (${mode})`, async ({ page, request }) => {
    await openPlanner(page, request, mode, [], [block(1, 14, 16)]);
    const requests = watchRequests(page);
    const item = calendarItem(page, /^Trabajo/);
    await item.focus();
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown']) await page.keyboard.press(key);
    await expectAnnounced(page, 'Trabajo: Jueves de 15:00 a 17:00.');
    expect(changes(requests)).toHaveLength(1);
    await expect(card(page, 'Trabajo')).toContainText('Jue 15:00 a 17:00');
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
    await expect(card(page, 'Trabajo')).toContainText('Mar 7:00 a 9:00');
    await expect(item).toBeFocused();
  });
}

/**
 * Arrastra un bloque hasta un día. Los siete días aparecen al empezar, así que el destino se busca con el bloque ya tomado.
 * Sin `hour` solo se mueve de lado. Con siete días las horas pueden medir otra cosa: se lleva desde donde quedó el bloque.
 */
async function drag(page, item, dayName, hour) {
  await settled(page);
  const from = await item.boundingBox();
  const start = { x: from.x + from.width / 2, y: from.y + 8 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 10, start.y, { steps: 3 });
  await expect(days(page)).toHaveText(WEEK);
  const column = await day(page, dayName).boundingBox();
  const y = hour === undefined ? start.y : start.y + (await line(page, hour).boundingBox()).y - (await item.boundingBox()).y;
  await page.mouse.move(column.x + column.width / 2, y, { steps: 8 });
  return () => page.mouse.up();
}

test('R042: al arrastrar se ven los siete días, y soltar en uno oculto conserva la hora', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', [CALCULUS], [block(3, 14, 16)]);
  const item = calendarItem(page, /^Trabajo/);
  const drop = await drag(page, item, 'Sábado');
  await drop();
  await expect(calendarItem(page, /^Trabajo.*Sábado de 14:00 a 16:00/)).toBeVisible();
  await expect(days(page)).toHaveText(WEEK.slice(0, 6));
  await expect(card(page, 'Trabajo')).toContainText('Sáb 14:00 a 16:00');
  await (await drag(page, item, 'Lunes'))();
  await expect(calendarItem(page, /^Trabajo.*Lunes de 14:00 a 16:00/)).toBeVisible();
  await expect(days(page)).toHaveText(WEEK.slice(0, 3));
});

test('R055: con el ratón se arrastra un bloque; soltarlo no abre su formulario', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', [CALCULUS], [block(1, 14, 16)]);
  const item = calendarItem(page, /^Trabajo/);
  await (await drag(page, item, 'Viernes', 9))();
  await expect(calendarItem(page, /^Trabajo.*Viernes de 9:00 a 11:00/)).toBeVisible();
  await expect(page.getByRole('form', { name: 'Editar bloque personal' })).toHaveCount(0);
  await expect(notice(page, 'Trabajo: Viernes de 9:00 a 11:00.')).toBeVisible();
  await (await drag(page, item, 'Miércoles', 8))();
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
  const from = await item.boundingBox();
  await page.mouse.move(from.x + 20, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(from.x + 300, from.y + 200, { steps: 6 });
  await expect(days(page)).toHaveText(WEEK.slice(0, 3));
  await page.mouse.up();
  await expect(calendarItem(page, /^Cálculo Diferencial/)).toHaveCount(2);
  await expect(item).toHaveAccessibleName(/Lunes de 7:00 a 9:00/);
  expect(changes(requests)).toEqual([]);
});

test('doble clic en una hora vacía propone un bloque ahí', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  const column = await day(page, 'Jueves').boundingBox();
  const row = await line(page, 10).boundingBox();
  await page.mouse.dblclick(column.x + column.width / 2, row.y + 14);
  const form = page.getByRole('form', { name: 'Nuevo bloque personal' });
  await expect(dayButton(form, 'Jueves')).toHaveAttribute('aria-pressed', 'true');
  await expect(form.getByLabel('Inicio del jueves')).toHaveValue('10');
  await expect(form.getByLabel('Fin del jueves')).toHaveValue('11');
});

test('R042, R081: a 360 px se ve un día y se elige entre los del horario', async ({ page, request }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openPlanner(page, request, 'invitado', [TUESDAY_THURSDAY]);
  const shownDays = page.getByLabel('Día', { exact: true }).getByRole('radio');
  await expect(shownDays).toHaveCount(3);
  for (const [name, count] of [['Miércoles', 0], ['Jueves', 1], ['Martes', 1]]) {
    await page.getByRole('radio', { name }).click();
    await expect(page.getByRole('radio', { name })).toBeChecked();
    await expect(calendarItem(page, /./)).toHaveCount(count);
  }
});

test('R042: a 360 px, mover un bloque a otro día lleva la vista a ese día, aunque no se viera', async ({ page, request }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openPlanner(page, request, 'invitado', [CALCULUS], [block(3, 14, 16)]);
  const shownDays = page.getByLabel('Día', { exact: true }).getByRole('radio');
  await expect(shownDays).toHaveCount(3);
  await page.getByRole('radio', { name: 'Miércoles' }).click();
  await calendarItem(page, /^Trabajo/).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Jueves' })).toBeChecked();
  await expect(calendarItem(page, /^Trabajo.*Jueves/)).toBeFocused();
  await expect(shownDays).toHaveCount(4);
});

/** Todo se ve: la semana entera, cada texto completo y ninguna palabra partida si cabe en su columna. */
async function expectWhole(page, about = '') {
  // Al llegar la letra de Nexo, las clases se deslizan a su lugar.
  await settled(page);
  expect(await hiddenHeight(page), about).toBeLessThanOrEqual(0);
  expect(await cutTexts(page), about).toEqual([]);
  expect(await page.evaluate(findProblems), about).toEqual([]);
}
/** Las clases seguidas de un grupo son una sola: cuántas quedan de una semana. */
const joined = (week) => week.flatMap(([, , sessions]) => sessions.filter(([day, start], index) => !(index && sessions[index - 1][0] === day && sessions[index - 1][2] === start))).length;
const SCREENS = [[1280, 800], [1366, 650]];

for (const [width, height] of SCREENS) {
  test(`R081: a ${width} por ${height}, seis materias con los salones del PDF se ven completas y con letra de 12 px o más`, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    await openWeek(page, request, REAL_WEEK);
    await expect(calendarItem(page, /./)).toHaveCount(joined(REAL_WEEK));
    await expect(days(page)).toHaveCount(6);
    await expectWhole(page);
    expect(await letter(page)).toBeGreaterThanOrEqual(12);
    // Cada clase muestra lo mismo que lee un lector de pantalla: nombre, grupo, sede y salón.
    const missing = await calendarItem(page, /./).evaluateAll((items) => items.flatMap((item) => {
      const plain = (text) => text.replace(/\s+/g, ' ');
      const shown = plain(item.innerText);
      return item.ariaLabel.split(', ').slice(0, -1).filter((text) => !shown.includes(plain(text)));
    }));
    expect(missing).toEqual([]);
  });

  test(`R081: a ${width} por ${height}, la semana sigue completa con cualquiera de sus materias abierta, con grupos de 6 a 22`, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    // Los otros grupos de cada materia van de las 6 a las 22 horas.
    const other = (code, day, startHour, room) => ({ code, teacher: 'DOCENTE UNO', id: Number(code.slice(4)), status: 'AVAILABLE', reason: null,
      sessions: [{ day, startHour, endHour: startHour + 2, campus: { id: 1, name: 'Sede Ingeniería (Calle 40)' }, room }] });
    await page.route('**/planner/options', async (route) => {
      const response = await route.fetch();
      const [mine] = await response.json();
      await route.fulfill({ response, json: [mine, other('020-901', 1, 6, 'SABIO CALDAS LABORATORIO DE FOTOGRAMETRIA DIGITAL'), other('020-902', 3, 20, 'SABIO CALDAS SALA DE INFORMATICA 503')] });
    });
    await openWeek(page, request, REAL_WEEK);
    for (const [name] of REAL_WEEK) {
      const face = page.getByRole('button', { name, exact: true });
      await face.click();
      await expect(line(page, 6)).toBeVisible();
      await expect(line(page, 21)).toBeVisible();
      await settled(page);
      await expectWhole(page, name);
      await face.click();
      await expect(line(page, 21)).toHaveCount(0);
      await settled(page);
    }
  });
}

test('R081: con siete materias de 6 a 22, a 1366 por 650, la semana se ve completa aunque la letra sea más pequeña', async ({ page, request }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await openWeek(page, request, HEAVY_WEEK);
  await expect(calendarItem(page, /./)).toHaveCount(joined(HEAVY_WEEK));
  await expect(line(page, 6)).toBeVisible();
  await expect(line(page, 21)).toBeVisible();
  await expectWhole(page);
  expect(await letter(page)).toBeGreaterThanOrEqual(9);
});

for (const [name, week] of [['liviana', REAL_WEEK.slice(0, 2)], ['cargada', HEAVY_WEEK]]) {
  test(`R081: en una semana ${name} se ven el marco y las líneas de los días y de las horas`, async ({ page, request }) => {
    await page.setViewportSize({ width: 1366, height: 650 });
    await openWeek(page, request, week);
    const widths = await page.locator('[data-calendar] > *').evaluate((grid) => {
      const { borderTopWidth, borderLeftWidth } = getComputedStyle(grid);
      const cells = [...grid.querySelectorAll('[data-column]')].map((day) => getComputedStyle(day).borderLeftWidth);
      const hours = [...grid.querySelectorAll('[data-line]')].map((hour) => getComputedStyle(hour).borderTopWidth);
      return [...new Set([borderTopWidth, borderLeftWidth, ...cells, ...hours])];
    });
    expect(widths).toEqual(['1px']);
  });
}

test('R081: una semana que cabe usa la letra normal, y sus horas miden lo mismo', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openWeek(page, request, REAL_WEEK.slice(1, 3));
  expect(await letter(page)).toBe(13);
  const heights = await page.locator('[data-calendar] [data-line]').evaluateAll((lines) => lines.map((element) => element.getBoundingClientRect().height));
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
  await expectWhole(page);
});

for (const width of [1280, 768, 360]) {
  test(`R081: a ${width} px, dos clases seguidas con salones distintos son un solo cuadro, con el nombre una vez`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 800 });
    await openWeek(page, request, [['FISICA NEWTONIANA', '007-749', [[1, 6, 7, 'Edificio Calle 34', 'AULA 202'], [1, 7, 8, null, 'POR ASIGNAR'], [1, 9, 10, 'Edificio Calle 34', 'AULA 202']]]]);
    // La de las 9 va aparte: hay una hora libre en medio.
    await expect(calendarItem(page, /./)).toHaveCount(2);
    const first = calendarItem(page, /Lunes de 6:00 a 8:00$/);
    expect((await first.innerText()).replace(/\s+/g, ' ')).toMatch(/^FISICA NEWTONIANA Grupo 007-749 · Calle 34 6:00 AULA 202 7:00 POR ASIGNAR$/);
    await expect(first).toHaveAccessibleName(/^FISICA NEWTONIANA, Grupo\s007-749 · Calle\s34, 6:00 AULA\s202, 7:00 POR ASIGNAR, Lunes de 6:00 a 8:00$/);
    // Ocupa las dos horas.
    const [six, box] = [await page.locator('[data-line="6"]').boundingBox(), await first.boundingBox()];
    expect(box.height).toBeGreaterThan(1.5 * six.height);
    // La ficha sigue con una línea por clase.
    if (width < 1024) await openPart(page, 'Mis materias');
    await expect(card(page, 'FISICA NEWTONIANA')).toContainText('Lun 7:00 a 8:00');
    expect(await page.evaluate(findProblems)).toEqual([]);
  });
}

test('R081: al cambiar el tamaño de la ventana, la semana se vuelve a acomodar', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openWeek(page, request, HEAVY_WEEK);
  const first = await letter(page);
  const sizes = {};
  for (const [width, height] of [[1366, 650], [1920, 1080], [1024, 768], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => hiddenHeight(page)).toBeLessThanOrEqual(0);
    await expect.poll(() => cutTexts(page)).toEqual([]);
    sizes[width] = await letter(page);
  }
  expect(sizes[1920]).toBeGreaterThan(sizes[1366]);
  expect(sizes[1280]).toBe(first);
});

test('R081: con una letra mínima fijada en el navegador, la semana se acomoda a esa letra y no corta nada', async ({ playwright, channel, baseURL, request }) => {
  const browser = await playwright.chromium.launch({ channel, args: ['--blink-settings=minimumFontSize=14'] });
  try {
    const page = await browser.newPage({ baseURL, viewport: { width: 1280, height: 800 } });
    await openWeek(page, request, REAL_WEEK);
    expect(await letter(page)).toBe(14);
    await expectWhole(page);
    // Con mucho más, ya no cabe con ninguna letra: se desplaza el calendario y los textos siguen completos.
    await page.setViewportSize({ width: 1024, height: 500 });
    await expect.poll(() => hiddenHeight(page)).toBeGreaterThan(0);
    expect(await cutTexts(page)).toEqual([]);
  } finally {
    await browser.close();
  }
});
