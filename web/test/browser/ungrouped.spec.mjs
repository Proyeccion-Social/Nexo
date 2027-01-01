// Materias sin grupo (R175, R170) y el contador de créditos (R040).
import { readFile } from 'node:fs/promises';
import { calendarItem, card, createAccount, expect, expectAccessible, expectAnnounced, findProblems, group, groupId, MODES, notice, openPlanner, openSearch, openTab, search, settled, test, openPart } from './support.mjs';

const NAME = 'Cálculo Diferencial';
const CALCULUS = [NAME, '020-81'];
const add = (page, name) => page.getByRole('button', { name: `Agregar ${name}`, exact: true }).click();
const found = (page, name) => page.getByRole('article').filter({ has: page.getByRole('button', { name, exact: true }) });
const face = (page, name) => card(page, name).getByRole('button', { name, exact: true });
const shade = (page, name) => page.getByRole('button', { name: `Cambiar color de ${name}` }).evaluate((element) => getComputedStyle(element).backgroundColor);
const credits = (page, count) => expect(page.getByText(new RegExp(`^${count}( de |/)21 créditos`)).filter({ visible: true })).toBeVisible();

for (const mode of MODES) {
  test.describe(mode, () => {
    test('R175: se agrega sin grupo, el calendario no cambia, y el grupo se elige después con un clic y el mismo color', async ({ page, request }) => {
      await openPlanner(page, request, mode);
      await search(page, NAME);
      await add(page, NAME);
      await expect(notice(page, `${NAME} agregada sin grupo. Elígelo en «Mis materias».`)).toBeVisible();
      await expect(calendarItem(page, /./)).toHaveCount(0);
      // La que ya está no se ofrece otra vez.
      await expect(found(page, NAME)).toContainText('En el horario, sin grupo');
      await expect(page.getByRole('button', { name: `Agregar ${NAME}`, exact: true })).toHaveCount(0);
      await openTab(page, 'Mis materias (1)');
      await expect(card(page, NAME)).toContainText('Sin grupo');
      await credits(page, 0);
      await expect(page.getByText('1 materia sin grupo que sumaría 4')).toBeVisible();
      const color = await shade(page, NAME);
      await face(page, NAME).click();
      await group(card(page, NAME), '020-81').click();
      await expect(calendarItem(page, /^Cálculo/)).toHaveCount(2);
      expect(await shade(page, NAME)).toBe(color);
      await credits(page, 4);
      await openTab(page, 'Buscar materias');
      await expect(found(page, NAME)).toContainText('En el horario, grupo 020-81');
    });

    test('R175: sacar del calendario desde la ficha conserva el color y el puesto, y sigue así al recargar', async ({ page, request }) => {
      await openPlanner(page, request, mode, [CALCULUS, ['Ergonomía', '015-81']]);
      const color = await shade(page, NAME);
      await face(page, NAME).click();
      await card(page, NAME).getByRole('button', { name: 'Sacar del calendario' }).click();
      await expect(notice(page, `${NAME} salió del calendario. Sigue en «Mis materias», sin grupo.`)).toBeVisible();
      await expect(calendarItem(page, /^Cálculo/)).toHaveCount(0);
      await credits(page, 2);
      await page.reload();
      await expect(page.getByRole('article').first()).toContainText(NAME);
      await expect(card(page, NAME)).toContainText('Sin grupo');
      expect(await shade(page, NAME)).toBe(color);
      await page.getByRole('button', { name: `Quitar ${NAME}` }).click();
      await expect(card(page, NAME)).toHaveCount(0);
    });

    test('R175: con un solo grupo posible entra con ese, y sin ninguno se dice', async ({ page, request }) => {
      // El sábado de 8 a 11 está ocupado: a Álgebra Lineal solo le queda el otro grupo.
      await openPlanner(page, request, mode, [['Bases de Datos I', '020-82']]);
      await search(page, 'Álgebra Lineal');
      await add(page, 'Álgebra Lineal');
      const told = notice(page, 'Álgebra Lineal agregada con el grupo 020-81, el único que se puede elegir.');
      await expect(told).toBeVisible();
      await expect(calendarItem(page, /^Álgebra Lineal/)).toHaveCount(2);
      // Ya no queda ninguna de las dos franjas.
      await search(page, 'Contabilidad General');
      await add(page, 'Contabilidad General');
      await expect(notice(page, 'Contabilidad General agregada sin grupo: ninguno cabe todavía en tu horario.')).toBeVisible();
      await openTab(page, 'Mis materias (3)');
      await expect(card(page, 'Contabilidad General')).toContainText('Sin grupo');
      await page.getByRole('button', { name: 'Deshacer', exact: true }).first().click();
      await expect(card(page, 'Contabilidad General')).toHaveCount(0);
    });
  });
}

test('R175, R044: dos materias sin grupo de un invitado siguen al recargar y al entrar a la cuenta, con su color', async ({ page, request }) => {
  const account = await createAccount(request);
  await openPlanner(page, request, 'invitado');
  for (const name of [NAME, 'Ergonomía']) {
    await search(page, name);
    await add(page, name);
    await expect(notice(page, `${name} agregada`)).toBeVisible();
  }
  await page.reload();
  await openTab(page, 'Mis materias (2)');
  const colors = [await shade(page, NAME), await shade(page, 'Ergonomía')];
  await page.getByRole('main').getByRole('button', { name: 'Guardar horario' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Correo institucional').fill(account.email);
  await dialog.getByLabel('Contraseña', { exact: true }).fill(account.password);
  await dialog.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await expect(notice(page, 'El horario que armaste quedó guardado en tu cuenta.')).toBeVisible();
  for (const name of [NAME, 'Ergonomía']) await expect(card(page, name)).toContainText('Sin grupo');
  expect([await shade(page, NAME), await shade(page, 'Ergonomía')]).toEqual(colors);
});

test('R175: la imagen y la hoja impresa son iguales con materias sin grupo y sin ellas', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', [CALCULUS]);
  const output = async () => {
    const waiting = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Imagen PNG' }).click();
    const image = (await readFile(await (await waiting).path())).toString('base64');
    await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
    const sheet = await page.locator('[data-print]').innerHTML();
    await page.evaluate(() => dispatchEvent(new Event('afterprint')));
    return { image, sheet };
  };
  const before = await output();
  await search(page, 'Ergonomía');
  await add(page, 'Ergonomía');
  await expect(page.getByText('1 materia sin grupo que sumaría 2')).toBeVisible();
  const after = await output();
  expect(after.sheet).toBe(before.sheet);
  expect(after.image === before.image).toBe(true);
});

test('R175, R041: en un horario de otro semestre se ven las materias que quedaron sin grupo', async ({ page, account }) => {
  const { id } = await account.schedule('Pasado', [CALCULUS]);
  const { subject } = (await account.call('GET', `/schedules/${id}`)).entries[0];
  await account.call('DELETE', `/schedules/${id}/subjects/${subject.id}/group`);
  await account.setup('archive');
  await page.goto(`/horarios/${id}`);
  await expect(page.getByRole('heading', { name: 'Materias sin grupo' })).toBeVisible();
  await expect(page.getByRole('main')).toContainText(`${NAME} · 4 créditos`);
});

const FULL = [['Análisis de Sistemas', '020-81'], ['Arquitectura de Computadores', '020-81'], ['Bases de Datos I', '020-81'], ['Bases de Datos II', '020-81'],
  ['Computación Gráfica', '020-82'], ['Contabilidad General', '015-82']]; // 18 créditos.
const ONES = [['Cátedra Democracia y Ciudadanía', '020-82'], ['Cátedra Francisco José de Caldas', '020-81'], ['Seminario de Ingeniería', '020-82']];

for (const [width, height] of [[360, 740], [1024, 768], [1366, 768]]) {
  for (const colorScheme of ['light', 'dark']) {
    test(`R040, R057: normal, cerca, completo y excedido se dicen con texto y color, a ${width} px (${colorScheme})`, async ({ page, request }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height });
      const account = await openPlanner(page, request, 'cuenta', FULL.slice(0, 5));
      const meter = page.locator('[data-status]').filter({ visible: true }).first();
      const fill = () => meter.evaluate((element) => getComputedStyle(element).getPropertyValue('--state'));
      const look = async (count, text) => {
        await credits(page, count);
        await expect(meter).toContainText(text);
        await expect(page.getByRole('status').filter({ hasText: `Créditos: ${count} de 21. ${text}.` })).toHaveCount(1);
        await expectAccessible(page);
        expect(await page.evaluate(findProblems)).toEqual([]);
        return fill();
      };
      const colors = [await look(15, 'Dentro del límite')];
      const [{ id }] = await account.call('GET', '/schedules');
      const put = async (list) => { for (const [name, code] of list) await account.call('POST', `/schedules/${id}/groups`, { groupId: await groupId(request, name, code) }); };
      await put(FULL.slice(5));
      await page.reload();
      colors.push(await look(18, 'Cerca del límite'));
      await put(ONES);
      await page.reload();
      colors.push(await look(21, 'Llegaste al máximo'));
      // Lo que pasa cuando un administrador registra más créditos. Aquí se responde así para no cambiar la oferta de las otras pruebas.
      await page.route(/\/schedules\/\d+$/, async (route) => {
        const response = await route.fetch();
        const body = await response.json();
        await route.fulfill({ response, json: { ...body, totalCredits: 23, credits: { ...body.credits, status: 'EXCEEDED' } } });
      });
      await page.reload();
      colors.push(await look(23, 'Te pasaste del máximo'));
      if (width < 1024) await openPart(page, 'Mis materias');
      await expect(card(page, 'Seminario de Ingeniería')).toBeVisible();
      expect(new Set(colors).size).toBe(4);
    });
  }
  test(`R040: los créditos siguen a la vista al recorrer las materias y la búsqueda, a ${width} px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    await openPlanner(page, request, 'invitado', FULL);
    const seen = () => page.getByText(/^18( de |\/)21 créditos/).evaluateAll((all) => all.some((one) => {
      const box = one.getBoundingClientRect();
      const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return box.top >= 0 && box.bottom <= innerHeight && (one === top || one.contains(top) || top?.contains(one));
    }));
    if (width < 1024) await openPart(page, 'Mis materias');
    await page.getByRole('textbox', { name: 'Notas' }).scrollIntoViewIfNeeded();
    expect(await seen()).toBe(true);
    await openSearch(page);
    await page.getByRole('article').last().scrollIntoViewIfNeeded();
    await settled(page);
    expect(await seen()).toBe(true);
  });
}

test.describe('sin conexión', () => {
  test.use({ allowed: [/ERR_INTERNET_DISCONNECTED/] });
  test('R040, R170: un invitado puede quitar una materia, y el contador no inventa en qué estado queda', async ({ page, request, context }) => {
    await openPlanner(page, request, 'invitado', FULL);
    const meter = page.locator('[data-status]').first();
    await expect(meter).toContainText('Cerca del límite');
    await context.setOffline(true);
    await page.getByRole('button', { name: 'Quitar Bases de Datos I', exact: true }).click();
    await expect(card(page, 'Bases de Datos I')).toHaveCount(0);
    await credits(page, 15);
    await expect(page.getByText(/Dentro del límite|Cerca del límite|Llegaste al máximo|Te pasaste/)).toHaveCount(0);
  });
});

test('R040, R058: el número cambia por pasos y solo se anuncia el valor final', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado', FULL.slice(0, 4));
  await search(page, 'Computación Gráfica');
  await found(page, 'Computación Gráfica').getByRole('button', { name: 'Computación Gráfica', exact: true }).click();
  const steps = page.evaluate(() => new Promise((resolve) => {
    const seen = { shown: new Set(), said: new Set() };
    const look = () => {
      seen.shown.add(document.querySelector('[data-status] b').textContent);
      seen.said.add(document.querySelector('[data-status] [role=status]').textContent);
    };
    const observer = new MutationObserver(look);
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    setTimeout(() => { observer.disconnect(); resolve({ shown: [...seen.shown], said: [...seen.said] }); }, 2500);
  }));
  const announced = expectAnnounced(page, 'Créditos: 15 de 21.');
  await group(found(page, 'Computación Gráfica'), '020-82').click();
  await announced;
  const { shown, said } = await steps;
  expect(shown).toEqual(expect.arrayContaining(['13 de 21 créditos', '14 de 21 créditos', '15 de 21 créditos']));
  expect(said.filter((text) => /1[34] de/.test(text))).toEqual([]);
});
