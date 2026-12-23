import { calendarItem, expect, expectAnnounced, guestData, MODES, notice, openPlanner, openResult, REJECTED, row, test, watchRequests } from './support.mjs';

const NAME = 'Cálculo Diferencial';
// 020-81: lunes y miércoles de 7 a 9. 020-82: de 16 a 18. 020-83: de 9 a 11, a la misma hora que Bases de Datos II.
const GROUPS = [[NAME, '020-81'], ['Bases de Datos II', '020-81']];
const REASON = 'Cálculo Diferencial (020-83) (9-11 h) se cruza con Bases de Datos II (020-81) (9-11 h) el lunes';

const picker = (page) => page.getByRole('group', { name: `Grupos de ${NAME}` });
const option = (page, code) => picker(page).getByRole('button', { name: `Grupo ${code}` });
const openTable = async (page) => {
  await page.getByRole('button', { name: `Cambiar grupo de ${NAME}` }).click();
  await expect(picker(page).getByRole('button')).toHaveCount(3);
};
const calendar = (page) => page.getByRole('group', { name: /^Calendario de/ });
/** Lugar y tamaño dentro de la página, sin contar el desplazamiento. */
const frame = (page) => calendar(page).evaluate((element) => {
  const { top, left, width, height } = element.getBoundingClientRect();
  return { top: Math.round(top + window.scrollY), left, width, height };
});
const ghosts = (page, status = 'available') => page.locator(`[data-preview=${status}]`);
const look = (page) => calendarItem(page, new RegExp(`^${NAME}`)).first().evaluate((element) => getComputedStyle(element).backgroundColor);

test.use({ allowed: [REJECTED] });

for (const mode of MODES) {
  test.describe(mode, () => {
    for (const from of ['la tabla', 'la búsqueda', 'el detalle']) {
      test(`R035: cambiar desde ${from} conserva el color y el lugar`, async ({ page, request }) => {
        await openPlanner(page, request, mode, GROUPS);
        const color = await look(page);
        if (from === 'la búsqueda') {
          const card = await openResult(page, NAME);
          await expect(card).toContainText('En el horario, grupo 020-81');
          await card.getByRole('button', { name: `Cambiar ${NAME}, grupo 020-82` }).click();
        } else {
          if (from === 'la tabla') await openTable(page);
          else {
            await calendarItem(page, new RegExp(`^${NAME}`)).first().click();
            await page.getByRole('dialog', { name: NAME }).getByRole('button', { name: 'Cambiar grupo' }).click();
          }
          await expect(option(page, '020-81')).toHaveAttribute('aria-pressed', 'true');
          await option(page, '020-82').click();
          await expect(option(page, '020-82')).toHaveAttribute('aria-pressed', 'true');
        }
        await expect(notice(page, `${NAME}: ahora con el grupo 020-82.`)).toBeVisible();
        await expect(calendarItem(page, new RegExp(`^${NAME}, Grupo 020-82.*Lunes de 16:00 a 18:00`))).toBeVisible();
        expect(await look(page)).toBe(color);
        await page.reload();
        await expect(row(page, NAME)).toContainText('020-82');
        await expect(page.getByRole('table').getByRole('rowheader').first()).toContainText(NAME);
      });
    }

    test('R036: un grupo con cruce dice con qué, qué día y a qué horas, y elegirlo no cambia nada', async ({ page, request }) => {
      await openPlanner(page, request, mode, GROUPS);
      await openTable(page);
      await expect(option(page, '020-82')).toContainText('Compatible');
      const blocked = option(page, '020-83');
      await expect(blocked).toContainText('No se puede');
      await expect(blocked).toContainText(REASON);
      const requests = watchRequests(page);
      await blocked.click({ force: true });
      await expectAnnounced(page, REASON);
      await expect(option(page, '020-81')).toHaveAttribute('aria-pressed', 'true');
      await expect(calendarItem(page, new RegExp(`^${NAME}, Grupo 020-81`))).toHaveCount(2);
      expect(requests).toEqual([]);
    });
  });
}

test('R037: la vista previa sale con el cursor y con el teclado, sin solicitudes ni saltos del calendario', async ({ page, request }) => {
  await openPlanner(page, request, 'cuenta', GROUPS);
  await openTable(page);
  const requests = watchRequests(page);
  const size = await frame(page);
  await option(page, '020-82').hover();
  await expect(ghosts(page)).toHaveCount(2);
  await expect(ghosts(page).first()).toContainText('Grupo 020-82');
  expect(await frame(page)).toEqual(size);
  await option(page, '020-83').hover();
  await expect(ghosts(page)).toHaveCount(0);
  await expect(ghosts(page, 'blocked')).toHaveCount(2);
  await expect(ghosts(page, 'blocked').first()).toContainText('No se puede');
  expect(await frame(page)).toEqual(size);
  await option(page, '020-81').hover();
  await expect(page.locator('[data-preview]')).toHaveCount(0);
  await option(page, '020-82').hover();
  await page.mouse.move(5, 300);
  await expect(page.locator('[data-preview]')).toHaveCount(0);

  await page.getByRole('button', { name: `Cerrar grupos de ${NAME}` }).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  for (let index = 0; index < 3 && !(await ghosts(page).count()); index++) await page.keyboard.press('Tab');
  await expect(option(page, '020-82')).toBeFocused();
  await expect(ghosts(page)).toHaveCount(2);
  await page.keyboard.press('Escape');
  await option(page, '020-82').evaluate((element) => element.blur());
  await expect(page.locator('[data-preview]')).toHaveCount(0);
  expect(requests).toEqual([]);
  expect(await frame(page)).toEqual(size);
});

test('R037: desde la búsqueda también se ve cómo quedaría una materia nueva', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', GROUPS);
  const card = await openResult(page, 'Ergonomía');
  await card.getByRole('button', { name: 'Agregar Ergonomía, grupo 015-83' }).hover();
  await expect(ghosts(page)).toHaveCount(1);
  await card.getByRole('button', { name: 'Agregar Ergonomía, grupo 015-83' }).click();
  await expect(notice(page, 'Ergonomía agregada.')).toBeVisible();
  await expect(page.locator('[data-preview]')).toHaveCount(0);
});

for (const [width, height] of [[768, 1024], [1280, 720], [1440, 900]]) {
  test(`R037: a ${width} px los grupos quedan bajo el calendario, a la vista y sin que nada los tape`, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    await openPlanner(page, request, 'invitado', [['Bases de Datos I', '020-81'], ['Análisis de Sistemas', '020-81'], ...GROUPS]);
    await openTable(page);
    // La última materia pasa a la primera fila mientras está abierta.
    await expect(page.getByRole('table').getByRole('rowheader').first()).toContainText(NAME);
    const board = await calendar(page).boundingBox();
    const list = await picker(page).boundingBox();
    expect(list.y).toBeGreaterThan(board.y + board.height);
    expect(list.y - board.y - board.height).toBeLessThan(180);
    // El calendario entero y el comienzo de los grupos, con su estado, caben a la vez.
    expect(board.y).toBeGreaterThanOrEqual(0);
    expect(list.y + 60).toBeLessThanOrEqual(height);
    const scrolled = await page.evaluate(() => {
      const start = window.scrollY;
      window.scrollTo(0, document.body.scrollHeight);
      return window.scrollY - start;
    });
    const moved = await calendar(page).boundingBox();
    expect(Math.round(board.y - moved.y)).toBe(Math.round(scrolled));
    for (const part of [option(page, '020-82'), page.getByLabel('Notas'), page.getByRole('contentinfo').getByRole('link')]) {
      await part.scrollIntoViewIfNeeded();
      expect(await part.evaluate((element) => {
        const { left, top, width: w, height: h } = element.getBoundingClientRect();
        return element.contains(document.elementFromPoint(left + w / 2, top + h / 2));
      })).toBe(true);
    }
  });
}

// Con cuatro materias. A 1024 px las columnas son angostas y las clases más altas, así que caben dos de los tres grupos.
for (const [width, height, codes] of [[1024, 768, ['020-81', '020-82']], [1280, 720, ['020-81', '020-82', '020-83']]]) {
  test(`R037: a ${width} px se ven completos el calendario con sus salones y ${codes.length} grupos, aunque el docente tenga un nombre largo`, async ({ page, request }) => {
    const teacher = 'MARÍA FERNANDA RODRÍGUEZ CASTELLANOS';
    const saved = await guestData(request, [['Bases de Datos I', '020-81'], ['Análisis de Sistemas', '020-81'], ...GROUPS]);
    for (const { group } of saved.entries) group.teacher = teacher;
    await page.addInitScript((data) => localStorage.setItem('nexo.guest', data), JSON.stringify(saved));
    // El mismo nombre en los grupos que responde la API.
    await page.route('**/planner/options', async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replaceAll(/"teacher":"[^"]*"/g, `"teacher":"${teacher}"`);
      await route.fulfill({ response, body });
    });
    await page.setViewportSize({ width, height });
    await openPlanner(page, request, 'invitado', GROUPS);
    await expect(row(page, NAME)).toContainText(teacher);
    await openTable(page);
    await expect(calendar(page)).toBeInViewport({ ratio: 1 });
    // `innerText` solo trae el texto que se muestra, y un texto cortado mide más que su clase.
    const classes = await calendar(page).getByRole('button').evaluateAll((items) => items.map((item) => (
      { room: /Salón \d+/.test(item.innerText), whole: item.scrollHeight <= item.clientHeight })));
    expect(classes).toEqual(Array(8).fill({ room: true, whole: true }));
    for (const code of codes) {
      await expect(option(page, code)).toContainText(teacher);
      await expect(option(page, code)).toBeInViewport({ ratio: 1 });
    }
  });
}

test.describe('pantalla táctil', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('R035: se cambia de grupo con un toque', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado', GROUPS);
    await page.getByRole('button', { name: `Cambiar grupo de ${NAME}` }).tap();
    await option(page, '020-82').tap();
    await expect(notice(page, `${NAME}: ahora con el grupo 020-82.`)).toBeVisible();
    await expect(page.locator('[data-preview]')).toHaveCount(0);
  });

  test('en el celular se busca en una hoja y se vuelve al horario', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado');
    await page.getByRole('button', { name: 'Buscar materias' }).last().tap();
    const sheet = page.getByRole('dialog', { name: 'Oferta 2027-1' });
    await openResult(page, 'Ergonomía');
    await sheet.getByRole('button', { name: 'Agregar Ergonomía, grupo 015-83' }).tap();
    await expect(sheet.getByText('2 de 21 créditos')).toBeVisible();
    await sheet.getByRole('button', { name: 'Ver mi horario' }).tap();
    await expect(row(page, 'Ergonomía')).toBeVisible();
  });
});
