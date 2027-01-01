import { newBlock, calendarItem, card, cutTexts, expect, expectAnnounced, group, guestData, HEAVY_WEEK, hiddenHeight, MODES, notice, openDetails, openPlanner, openResult, openWeek, openTab, REJECTED, search, settled, test, watchRequests, openPart, partButton } from './support.mjs';

const NAME = 'Cálculo Diferencial';
// 020-81: lunes y miércoles de 7 a 9. 020-82: de 16 a 18. 020-83: de 9 a 11, a la misma hora que Bases de Datos II.
const GROUPS = [[NAME, '020-81'], ['Bases de Datos II', '020-81']];
const REASON = 'Cálculo Diferencial (020-83) (9:00 a 11:00) se cruza con Bases de Datos II (020-81) (9:00 a 11:00) el lunes';
// Seis materias que van de las 7 a las 18 horas. La última es la que se abre.
const SIX = [['Bases de Datos II', '020-81'], ['Bases de Datos I', '020-81'], ['Análisis de Sistemas', '020-82'], ['Ética y Sociedad', '020-82'],
  ['Cálculo Integral', '020-82'], [NAME, '020-81']];

/** Botón que abre una ficha: el nombre de su materia. */
const face = (page, name) => page.getByRole('button', { name, exact: true });
const picker = (page, name = NAME) => page.getByRole('group', { name: `Grupos de ${name}`, exact: true });
/** El botón que elige cada grupo. En su tarjeta también está «¿Algo está mal?» (R179). */
const choices = (page, name = NAME) => picker(page, name).getByRole('button', { name: /^Grupo / });
const option = (page, code) => group(picker(page), code);
const openGroups = async (page, name = NAME) => {
  await face(page, name).click();
  await expect(picker(page, name)).toBeVisible();
  await settled(page);
};
const calendar = (page) => page.locator('[data-calendar]');
const frame = (page) => calendar(page).evaluate((element) => {
  const { top, left, width, height } = element.getBoundingClientRect();
  return { top: Math.round(top), left, width, height, scrolled: element.scrollTop, page: window.scrollY };
});
const ghosts = (page, status = 'available') => page.locator(`[data-preview=${status}]`);
const look = (page) => calendarItem(page, new RegExp(`^${NAME}`)).first().evaluate((element) => getComputedStyle(element, '::before').backgroundColor);

/** Cambia lo que responde el servidor para el primer grupo de Cálculo Diferencial. */
async function changeFirstGroup(page, change) {
  await page.route('**/planner/options', async (route) => {
    const response = await route.fetch();
    const groups = await response.json();
    await route.fulfill({ response, json: groups.map((one) => (one.code === '020-81' ? { ...one, ...change } : one)) });
  });
}

test.use({ allowed: [REJECTED] });

for (const mode of MODES) {
  test.describe(mode, () => {
    for (const from of ['Mis materias', 'la búsqueda', 'el calendario']) {
      test(`R035, R036: cambiar desde ${from} toma un clic y conserva el color y el lugar`, async ({ page, request }) => {
        await openPlanner(page, request, mode, GROUPS);
        const color = await look(page);
        if (from === 'la búsqueda') {
          const found = await openResult(page, NAME);
          await expect(found).toContainText('En el horario, grupo 020-81');
          await expect(group(found, '020-81')).toHaveAttribute('aria-pressed', 'true');
          await expect(group(found, '020-82')).toContainText('Cambiar a este grupo');
          await group(found, '020-82').click();
          await expect(found).toContainText('En el horario, grupo 020-82');
        } else {
          if (from === 'Mis materias') await openGroups(page);
          else await (await openDetails(page, NAME)).getByRole('button', { name: 'Cambiar de grupo' }).click();
          await expect(option(page, '020-81')).toHaveAttribute('aria-pressed', 'true');
          await option(page, '020-82').click();
          await expect(option(page, '020-82')).toHaveAttribute('aria-pressed', 'true');
        }
        await expect(notice(page, `${NAME}: ahora con el grupo 020-82.`)).toBeVisible();
        await expect(calendarItem(page, new RegExp(`^${NAME}, Grupo 020-82.*Lunes de 16:00 a 18:00`))).toBeVisible();
        expect(await look(page)).toBe(color);
        await page.reload();
        await expect(card(page, NAME)).toContainText('Grupo 020-82');
        await expect(page.getByRole('article').first()).toContainText(NAME);
      });
    }

    test('R036: un grupo con cruce dice con qué, qué día y a qué horas, y elegirlo no cambia nada', async ({ page, request }) => {
      await openPlanner(page, request, mode, GROUPS);
      await openGroups(page);
      await expect(option(page, '020-82')).toContainText('Compatible');
      const blocked = option(page, '020-83');
      await expect(blocked).toContainText('Se cruza');
      await expect(blocked).toHaveAccessibleDescription(/Se cruza con:.*Bases de Datos II · Lun.*, 9:00 a 11:00/);
      const requests = watchRequests(page);
      await blocked.click({ force: true });
      await expectAnnounced(page, REASON);
      await expect(option(page, '020-81')).toHaveAttribute('aria-pressed', 'true');
      await expect(calendarItem(page, new RegExp(`^${NAME}, Grupo 020-81`))).toHaveCount(2);
      expect(requests).toEqual([]);
    });
  });
}

for (const place of ['Mis materias', 'la búsqueda']) {
  test(`R036: un clic en cualquier parte de una ficha de ${place} la abre, y otro la cierra`, async ({ page, request }) => {
    await openPlanner(page, request, 'invitado', GROUPS);
    if (place === 'la búsqueda') await search(page, NAME);
    const ficha = page.getByRole('article').filter({ has: face(page, NAME) });
    if (place === 'la búsqueda') await expect(page.getByRole('article')).toHaveCount(1);
    // Lejos del nombre: una vez en su esquina y otra sobre sus créditos.
    const { width } = await ficha.boundingBox();
    await ficha.click({ position: { x: width - 8, y: 8 } });
    await expect(face(page, NAME)).toHaveAttribute('aria-expanded', 'true');
    await expect(choices(page)).toHaveCount(3);
    for (const [code, state] of [['020-81', 'Elegido'], ['020-82', 'Compatible'], ['020-83', 'Se cruza']]) {
      for (const text of [state, /Docente demo \d+/, /Calle 40|Bosa Porvenir/, /Lun.*Mié/, /AULA|SALA|LABORATORIO/]) await expect(option(page, code)).toContainText(text);
    }
    await settled(page);
    const text = await ficha.getByText(/4 créditos/).boundingBox();
    await page.mouse.click(text.x + 10, text.y + text.height / 2);
    await expect(face(page, NAME)).toHaveAttribute('aria-expanded', 'false');
    await expect(picker(page)).toHaveCount(0);
  });
}

test('R036: el color y «Quitar» no abren la ficha', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', GROUPS);
  await page.getByRole('button', { name: `Cambiar color de ${NAME}` }).click();
  await expect(page.getByRole('dialog', { name: `Color de ${NAME}` })).toBeVisible();
  await expect(face(page, NAME)).toHaveAttribute('aria-expanded', 'false');
  // Un segundo clic en el mismo control lo cierra (R056).
  await page.getByRole('button', { name: `Cambiar color de ${NAME}` }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: `Quitar ${NAME}` }).click();
  await expect(notice(page, 'Materia quitada.')).toBeVisible();
  await expect(picker(page)).toHaveCount(0);
  await expect(page.getByRole('article')).toHaveCount(1);
});

test('R036: con el teclado, Enter abre la ficha y el foco se queda en ella', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', GROUPS);
  await face(page, NAME).focus();
  await page.keyboard.press('Enter');
  await expect(picker(page)).toBeVisible();
  await expect(face(page, NAME)).toHaveAttribute('aria-expanded', 'true');
  await expect(face(page, NAME)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(picker(page)).toHaveCount(0);
  await expect(face(page, NAME)).toBeFocused();
});

test('R036: en pantalla ancha quedan abiertas varias materias; en una tableta, la última, que pasa al primer puesto', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', GROUPS);
  const order = () => page.getByRole('article').getByRole('button', { expanded: undefined, name: /^(Cálculo Diferencial|Bases de Datos II)$/ });
  await openGroups(page);
  await openGroups(page, 'Bases de Datos II');
  await expect(picker(page)).toBeVisible();
  await expect(order()).toHaveText([NAME, 'Bases de Datos II']);
  await page.setViewportSize({ width: 800, height: 1000 });
  await openPart(page, 'Mis materias');
  await expect(picker(page)).toHaveCount(0);
  await expect(picker(page, 'Bases de Datos II')).toBeVisible();
  await expect(order()).toHaveText(['Bases de Datos II', NAME]);
  await openGroups(page);
  await expect(picker(page, 'Bases de Datos II')).toHaveCount(0);
  await expect(order()).toHaveText([NAME, 'Bases de Datos II']);
  // Al cerrarla no vuelve la que estaba antes.
  await face(page, NAME).click();
  await expect(page.getByRole('group', { name: /^Grupos de/ })).toHaveCount(0);
});

test('R081: cada pestaña conserva su lugar y sus materias abiertas, también después de armar un bloque', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', SIX);
  const panel = page.locator('[role=tabpanel][data-state=active]');
  /** Baja la lista hasta ese punto, como con la rueda, y espera a que llegue. */
  const down = async (y) => {
    await panel.hover();
    await page.mouse.wheel(0, y);
    await expect.poll(() => panel.evaluate((element) => element.scrollTop)).toBe(y);
  };
  const at = (y) => expect.poll(() => panel.evaluate((element) => element.scrollTop)).toBe(y);
  await openGroups(page);
  await settled(page);
  await panel.evaluate((element) => { element.scrollTop = 0; });
  await down(150);
  await openTab(page, 'Buscar materias');
  await openGroups(page, 'Ergonomía');
  await settled(page);
  await panel.evaluate((element) => { element.scrollTop = 0; });
  await down(400);

  await openTab(page, 'Mis materias (6)');
  await at(150);
  await expect(picker(page)).toBeVisible();
  await openTab(page, 'Buscar materias');
  await at(400);
  await expect(picker(page, 'Ergonomía')).toBeAttached();
  // El botón está al inicio de «Mis materias»: para llegar a él se sube.
  await newBlock(page);
  await page.getByRole('form', { name: 'Nuevo bloque personal' }).getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.getByRole('form')).toHaveCount(0);
  await at(0);
  await expect(picker(page)).toBeVisible();
  await openTab(page, 'Buscar materias');
  await at(400);
});

test('R014, R036: una materia propedéutica lo dice con su icono, su texto y una aclaración, en las dos listas', async ({ page, request }) => {
  // Las materias de demostración no tienen ninguna.
  const saved = await guestData(request, GROUPS);
  saved.entries[0].subject.electiveType = 'PROPEDEUTICA';
  await page.addInitScript((data) => localStorage.setItem('nexo.guest', data), JSON.stringify(saved));
  await page.route('**/catalog/subjects?**', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, items: body.items.map((subject) => ({ ...subject, electiveType: 'PROPEDEUTICA' })) } });
  });
  await page.goto('/planificador');
  const check = async (place) => {
    await expect(place.getByText('Propedéutica', { exact: true }).locator('svg')).toBeVisible();
    await expect(place.getByText('Opcional para el título de tecnólogo y necesaria para seguir a la ingeniería.')).toBeVisible();
  };
  await check(card(page, NAME));
  await expect(card(page, 'Bases de Datos II').getByText('Propedéutica')).toHaveCount(0);
  await check(await openResult(page, 'Ergonomía'));
});

test('R036, R037: «Cambiar de grupo» en la ventana de una clase abre su materia y la deja a la vista', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', SIX);
  await openTab(page, 'Buscar materias');
  await calendarItem(page, new RegExp(`^${NAME}.*Miércoles`)).click();
  await page.getByRole('dialog', { name: NAME }).getByRole('button', { name: 'Cambiar de grupo' }).click();
  await expect(page.getByRole('tab', { name: 'Mis materias (6)' })).toHaveAttribute('aria-selected', 'true');
  await expect(picker(page)).toBeVisible();
  await expect(face(page, NAME)).toBeFocused();
  await settled(page);
  await expect(face(page, NAME)).toBeInViewport({ ratio: 1 });
  await expect(option(page, '020-81')).toBeInViewport({ ratio: 1 });
});

for (const [width, height] of [[360, 740], [1024, 768], [1280, 800]]) {
  test(`R036: a ${width} px, un grupo con tres salones y nombres largos se lee completo`, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    const teacher = 'MARÍA FERNANDA DEL PILAR RODRÍGUEZ-CASTELLANOS MONTENEGRO';
    const campus = { id: 6, name: 'Ciudadela Universitaria Bosa Porvenir' };
    const rooms = ['Bloque 1 - Laboratorio de Física Newtoniana 101', 'Bloque 4 - Salón 202', 'Auditorio Mayor Hermanos San Juan'];
    await changeFirstGroup(page, { teacher, sessions: rooms.map((room, index) => ({ day: 2 * index + 1, startHour: 7, endHour: 9, campus, room })) });
    await openPlanner(page, request, 'invitado', GROUPS);
    if (width < 1024) await openPart(page, 'Mis materias');
    await openGroups(page);
    const option81 = option(page, '020-81');
    // El docente y la sede, que son los mismos, se dicen una sola vez; cada clase tiene su línea con su salón.
    for (const text of [teacher, campus.name, ...rooms]) await expect(option81.getByText(text, { exact: true })).toHaveCount(1);
    for (const [index, day] of ['Lun', 'Mié', 'Vie'].entries()) {
      await expect(option81.locator('span').filter({ hasText: new RegExp(`^${day}7:00 a 9:00${rooms[index]}$`) }).last()).toBeVisible();
    }
    const cut = await option81.evaluate((element) => {
      const box = element.getBoundingClientRect();
      return [...element.querySelectorAll('*')].filter((child) => {
        const { left, right, top, bottom } = child.getBoundingClientRect();
        const { overflowX, textOverflow } = getComputedStyle(child);
        return left < box.left - 1 || right > box.right + 1 || top < box.top - 1 || bottom > box.bottom + 1
          || textOverflow === 'ellipsis' || (overflowX !== 'visible' && child.scrollWidth > child.clientWidth);
      }).map(({ textContent }) => textContent);
    });
    expect(cut).toEqual([]);
  });
}

test('R037: la vista previa sale con el cursor y con el teclado, sin solicitudes ni saltos del calendario', async ({ page, request }) => {
  await openPlanner(page, request, 'cuenta', GROUPS);
  await openGroups(page);
  const requests = watchRequests(page);
  const size = await frame(page);
  const color = await look(page);
  const faded = () => calendarItem(page, new RegExp(`^${NAME}`)).evaluateAll((items, own) => items.map((item) => getComputedStyle(item, '::before').backgroundColor !== own), color);
  await option(page, '020-82').hover();
  await expect(ghosts(page)).toHaveCount(2);
  await expect(ghosts(page).first()).toContainText('Grupo 020-82');
  // Con el color de la materia, y su grupo de ahora más claro.
  expect(await ghosts(page).first().evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(color);
  await expect.poll(faded).toEqual([true, true]);
  expect(await frame(page)).toEqual(size);
  await option(page, '020-83').hover();
  await expect(ghosts(page)).toHaveCount(0);
  await expect(ghosts(page, 'crossed')).toHaveCount(2);
  await expect(ghosts(page, 'crossed').first()).toContainText('Se cruza');
  expect(await frame(page)).toEqual(size);
  await option(page, '020-81').hover();
  await expect(page.locator('[data-preview]')).toHaveCount(0);
  await option(page, '020-82').hover();
  await page.mouse.move(700, 5);
  await expect(page.locator('[data-preview]')).toHaveCount(0);
  await expect.poll(faded).toEqual([false, false]);

  await face(page, NAME).focus();
  for (let index = 0; index < 6 && !(await ghosts(page).count()); index++) await page.keyboard.press('Tab');
  await expect(option(page, '020-82')).toBeFocused();
  await expect(ghosts(page)).toHaveCount(2);
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('[data-preview]')).toHaveCount(0);
  expect(requests).toEqual([]);
  expect(await frame(page)).toEqual(size);
});

// Con seis materias casi todos los grupos se cruzan; con tres de nombre largo, casi todos se pueden elegir.
const THREE = [[NAME, '020-81'], ['Física I: Mecánica Newtoniana', '020-83'], ['Cátedra Francisco José de Caldas', '020-81']];
for (const [width, height, list, least] of [[1024, 768, SIX, 1], [1280, 800, SIX, 1], [1024, 768, THREE, 5], [1366, 650, THREE, 5]]) {
  test(`R036, R081: a ${width} por ${height} y con ${list.length} materias, cada grupo se ve completo en sus horas y ninguno cambia el calendario`, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    await openPlanner(page, request, 'invitado', list);
    // Con todas las materias abiertas, el calendario les guarda su lugar a todos los grupos a la vez.
    for (const [name] of list) await openGroups(page, name);
    const rows = () => page.locator('[data-calendar] > div').evaluate((grid) => getComputedStyle(grid).gridTemplateRows);
    const [before, place] = [await rows(), await frame(page)];
    expect(await hiddenHeight(page)).toBeLessThanOrEqual(0);
    let seen = 0;
    for (const [name] of list) {
      for (const one of await choices(page, name).all()) {
        const code = (await one.innerText()).match(/^Grupo (\S+)/)[1];
        for (const point of [() => one.hover(), async () => { await page.mouse.move(700, 5); await page.keyboard.press('Shift'); await one.focus(); }]) {
          await point();
          if (await one.getAttribute('aria-pressed') === 'true') continue;
          await expect(page.locator('[data-preview]')).not.toHaveCount(0);
          for (const text of await ghosts(page).or(ghosts(page, 'blocked')).evaluateAll((items) => items.map((item) => item.innerText.replace(/\s+/g, ' ')))) {
            seen++;
            expect(text).toContain(`${name} Grupo ${code} · `);
            expect(text).toMatch(/· .+(AULA|SALA|LABORATORIO)/);
          }
          expect(await cutTexts(page), `${name} ${code}`).toEqual([]);
          expect(await rows()).toBe(before);
          expect(await frame(page)).toEqual(place);
        }
      }
    }
    expect(seen).toBeGreaterThanOrEqual(least);
  });
}

test('R037: si la lista se corre y otro grupo queda bajo el cursor quieto, no hay vista previa hasta que el cursor se mueva', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  await search(page, 'bases de datos i');
  const names = page.getByRole('button', { name: /^Bases de Datos I/ });
  await names.nth(1).click();
  await expect(group(page, '020-82')).toBeVisible();
  await settled(page);
  const { x, y } = await group(page, '020-82').boundingBox();
  await page.mouse.move(x + 60, y + 6);
  await expect(page.locator('[data-preview]')).not.toHaveCount(0);
  // Con el teclado se abre la materia de arriba, y la lista baja bajo el cursor.
  await names.first().press('Enter');
  await expect(page.getByRole('group', { name: /^Grupos de/ })).toHaveCount(2);
  await settled(page);
  expect((await group(page, '020-82').last().boundingBox()).y).toBeGreaterThan(y + 100);
  expect(await page.evaluate(([left, top]) => document.elementFromPoint(left, top).closest('button')?.textContent, [x + 60, y + 6])).toMatch(/^Grupo/);
  await expect(page.locator('[data-preview]')).toHaveCount(0);
  await page.mouse.move(x + 61, y + 6);
  await expect(page.locator('[data-preview]')).not.toHaveCount(0);
});

/** En la página: qué etiquetas «Se cruza» tapan la letra de una clase. Un par de píxeles son el espacio entre renglones, no letra. */
function coveredTexts() {
  const labels = [...document.querySelectorAll('[data-preview=crossed] b')].map((label) => label.getBoundingClientRect());
  // Se miden los renglones de letra, uno por uno: la caja que los envuelve también ocupa lo que queda en blanco.
  const words = [...document.querySelectorAll('[data-calendar] button *')].flatMap((element) => [...element.childNodes])
    .filter((node) => node.nodeType === Node.TEXT_NODE && node.data.trim());
  if (!labels.length || !words.length) throw new Error('No hay nada que medir');
  return words.filter((node) => {
    const text = document.createRange();
    text.selectNodeContents(node);
    return [...text.getClientRects()].some((line) => labels.some((label) =>
      label.left < line.right && label.right > line.left && label.top < line.bottom - 2 && label.bottom > line.top + 2));
  }).map((node) => node.data);
}

/** Una semana donde cada clase ocupa casi todo su cuadro, con un grupo que se cruza con todas las clases de las demás materias. */
async function openCrossed(page, request) {
  const [[opened], ...others] = HEAVY_WEEK;
  const crossed = others.flatMap(([, , sessions]) => sessions);
  await page.route('**/planner/options', async (route) => {
    const response = await route.fetch();
    const [first] = await response.json();
    await route.fulfill({ response, json: [{ ...first, id: 901, code: '020-901', status: 'BLOCKED', reason: 'Se cruza.',
      sessions: crossed.map(([day, startHour, endHour, , room]) => ({ day, startHour, endHour, campus: null, room })) }] });
  });
  await openWeek(page, request, HEAVY_WEEK);
  await face(page, opened).click();
  await expect(group(page, '020-901')).toBeVisible();
}

for (const [width, height] of [[1280, 800], [1366, 650]]) {
  test(`R036: a ${width} por ${height}, si en su lugar de siempre taparía un texto, «Se cruza» se corre a un lugar libre`, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    await openCrossed(page, request);
    await group(page, '020-901').hover();
    await expect(ghosts(page, 'crossed').first()).toBeVisible();
    await settled(page);
    expect(await page.evaluate(coveredTexts)).toEqual([]);
    // En su lugar de siempre taparían alguno: si no, esta prueba no probaría nada.
    await ghosts(page, 'crossed').locator('b').evaluateAll((labels) => labels.forEach((label) => label.removeAttribute('style')));
    expect(await page.evaluate(coveredTexts)).not.toEqual([]);
  });
}

test('R036, R081: si la ventana cambia de tamaño mientras se ve un cruce, «Se cruza» se vuelve a ubicar', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openCrossed(page, request);
  // Con el foco: a diferencia del cursor, sigue en el mismo grupo cuando la página se reacomoda.
  for (let index = 0; index < 4 && !(await ghosts(page, 'crossed').count()); index++) await page.keyboard.press('Tab');
  await expect(group(page, '020-901')).toBeFocused();
  const label = ghosts(page, 'crossed').first().locator('b');
  const { height: oneLine } = await label.boundingBox();
  for (const [width, height] of [[1366, 650], [1280, 800], [1200, 800], [1366, 650]]) {
    await page.setViewportSize({ width, height });
    // Solo el calendario: la página puede estar corrida, porque la ficha de este grupo inventado es más alta que la ventana.
    await expect.poll(() => calendar(page).evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(0);
    await settled(page);
    const size = `${width} por ${height}`;
    expect(await page.evaluate(coveredTexts), size).toEqual([]);
    // Entera, en un solo renglón y dentro de su clase.
    const misplaced = await ghosts(page, 'crossed').evaluateAll((all, most) => all.map((preview) => {
      const [box, tag] = [preview, preview.querySelector('b')].map((element) => element.getBoundingClientRect());
      return { left: tag.left - box.left, right: box.right - tag.right, height: tag.height - most };
    }).filter(({ left, right, height: more }) => left < 0 || right < 0 || more > 0.5), oneLine);
    expect(misplaced, size).toEqual([]);
  }
});

test('R036: al ver un grupo que se cruza, «Se cruza» no tapa el salón de la clase que ya está', async ({ page, request }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await openPlanner(page, request, 'invitado', [['Cátedra Democracia y Ciudadanía', '020-82'], ['Análisis de Sistemas', '020-81']]);
  await page.getByRole('button', { name: 'Análisis de Sistemas', exact: true }).click();
  await group(card(page, 'Análisis de Sistemas'), '020-82').hover();
  await expect(ghosts(page, 'crossed')).toHaveCount(2);
  await settled(page);
  // Está en su clase: sobre el borde de abajo.
  for (const preview of await ghosts(page, 'crossed').all()) {
    const [box, label] = [await preview.boundingBox(), await preview.getByText('Se cruza').boundingBox()];
    expect(label.x).toBeGreaterThanOrEqual(box.x);
    expect(label.x + label.width).toBeLessThanOrEqual(box.x + box.width);
    expect(Math.abs(label.y + label.height / 2 - (box.y + box.height))).toBeLessThanOrEqual(3);
  }
  expect(await page.evaluate(coveredTexts)).toEqual([]);
});

test('R037: desde la búsqueda también se ve cómo quedaría una materia nueva', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', GROUPS);
  const found = await openResult(page, 'Ergonomía');
  await group(found, '015-83').hover();
  await expect(ghosts(page)).toHaveCount(1);
  await group(found, '015-83').click();
  await expect(notice(page, 'Ergonomía agregada.')).toBeVisible();
  await expect(page.locator('[data-preview]')).toHaveCount(0);
});

for (const [width, height] of [[1024, 768], [1280, 800], [1920, 1080]]) {
  test(`R036: a ${width} por ${height}, con seis materias, se ven a la vez el calendario entero y el primer grupo de la última`, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    await openPlanner(page, request, 'invitado', SIX);
    await settled(page);
    const before = await frame(page);
    await openGroups(page);
    expect(await frame(page)).toEqual(before);
    await expect(option(page, '020-81')).toBeInViewport({ ratio: 1 });
    // Completo: ninguna clase queda fuera de lo que se ve, ni en la página ni dentro del calendario.
    const hidden = await calendar(page).evaluate((element) => {
      const view = element.getBoundingClientRect();
      return [...element.querySelectorAll('button')].filter((item) => {
        const { top, bottom, left, right } = item.getBoundingClientRect();
        return top < view.top || bottom > Math.min(view.bottom, innerHeight) + 1 || left < view.left || right > view.right + 1;
      }).length;
    });
    expect(hidden).toBe(0);
    // Los salones se leen en todas las clases: ningún texto mide más que su clase.
    const classes = await calendar(page).getByRole('button').evaluateAll((items) => items.map((item) => (
      { room: /AULA|SALA|LABORATORIO/.test(item.innerText), whole: item.scrollHeight <= item.clientHeight })));
    expect(classes).toEqual(Array(12).fill({ room: true, whole: true }));
  });
}

test('R036: si los grupos tardan en llegar, la lista baja hasta ellos cuando llegan', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openPlanner(page, request, 'invitado', SIX);
  let send;
  const wait = new Promise((resolve) => { send = resolve; });
  await page.route('**/planner/options', async (route) => { await wait; await route.continue(); });
  await face(page, NAME).click();
  await expect(page.getByText('Cargando grupos…')).toBeInViewport({ ratio: 1 });
  send();
  await expect(option(page, '020-81')).toBeInViewport({ ratio: 1 });
});

test('en una tableta la materia se abre en su puesto, con sus grupos a la vista, y el calendario queda en su parte', async ({ page, request }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await openPlanner(page, request, 'invitado', SIX);
  await expect(calendar(page)).toBeVisible();
  await openPart(page, 'Mis materias');
  await openGroups(page);
  await expect(page.getByRole('article').first()).toContainText(SIX[0][0]);
  const title = await face(page, NAME).boundingBox();
  const first = await option(page, '020-81').boundingBox();
  expect(first.y).toBeGreaterThan(title.y + title.height);
  await expect(face(page, NAME)).toBeInViewport();
  await expect(option(page, '020-81')).toBeInViewport();
  await openPart(page, 'Horario');
  await expect(calendar(page)).toBeVisible();
});

test.describe('pantalla táctil', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 740 } });

  test('R036: en el celular la materia conserva su puesto y sus grupos van debajo, uno por renglón', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado', SIX);
    await openPart(page, 'Mis materias');
    const names = page.getByRole('article').getByRole('button', { name: new RegExp(`^(${SIX.map(([name]) => name).join('|')})$`) });
    const order = await names.allTextContents();
    expect(order).toHaveLength(6);
    await face(page, 'Análisis de Sistemas').tap();
    await expect(picker(page, 'Análisis de Sistemas')).toBeVisible();
    await settled(page);
    expect(await names.allTextContents()).toEqual(order);
    const title = await face(page, 'Análisis de Sistemas').boundingBox();
    const boxes = await choices(page, 'Análisis de Sistemas').evaluateAll((items) => items.map((item) => {
      const { left, top, bottom } = item.getBoundingClientRect();
      return { left, top, bottom };
    }));
    expect(boxes).toHaveLength(2);
    expect(boxes[0].top).toBeGreaterThan(title.y);
    expect([boxes[1].left, boxes[1].top >= boxes[0].bottom]).toEqual([boxes[0].left, true]);
  });

  test('R035: se cambia de grupo con un toque, sin vista previa', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado', GROUPS);
    await openPart(page, 'Mis materias');
    await face(page, NAME).tap();
    await option(page, '020-82').tap();
    await expect(notice(page, `${NAME}: ahora con el grupo 020-82.`)).toBeVisible();
    await expect(page.locator('[data-preview]')).toHaveCount(0);
  });

  test('en el celular se busca en una parte y se pasa a las materias', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado');
    const found = await openResult(page, 'Ergonomía');
    await group(found, '015-83').tap();
    await expect(page.getByText('2/21 créditos')).toBeVisible();
    await partButton(page, 'Mis materias').tap();
    await expect(card(page, 'Ergonomía')).toBeVisible();
  });
});

test('el horario de un invitado con un docente de nombre largo se ve completo en su ficha', async ({ page, request }) => {
  const saved = await guestData(request, GROUPS);
  for (const { group: own } of saved.entries) own.teacher = 'MARÍA FERNANDA RODRÍGUEZ CASTELLANOS';
  await page.addInitScript((data) => localStorage.setItem('nexo.guest', data), JSON.stringify(saved));
  await page.goto('/planificador');
  await expect(card(page, NAME).getByText('Grupo 020-81 · MARÍA FERNANDA RODRÍGUEZ CASTELLANOS')).toBeVisible();
  expect(await card(page, NAME).evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
});
