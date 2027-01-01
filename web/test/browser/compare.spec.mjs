// R180: dos horarios guardados, uno al lado del otro.
import { board, createAccount, cutTexts, expect, expectAccessible, findProblems, openPlanner, REJECTED, scheduleTab, settled, test, watchRequests } from './support.mjs';

const MAIN = [['Cálculo Diferencial', '020-81'], ['Bases de Datos I', '020-82'], ['Análisis de Sistemas', '020-82']];
const OTHER = [['Cálculo Diferencial', '020-82'], ['Bases de Datos I', '020-82'], ['Ética y Sociedad', '020-82']];
const WORK = { label: 'Trabajo', day: 7, startHour: 14, endHour: 17 };
const side = (page, name) => page.getByRole('region', { name: new RegExp(`^Horario [12]: ${name}$`) });
const list = (page) => page.getByRole('region', { name: 'Diferencias' });

/** Una cuenta con «Principal» abierto en el planificador y «Tarde». */
async function openBoth(page, request, blocks = []) {
  const account = await openPlanner(page, request, 'cuenta', MAIN, blocks);
  const other = await account.schedule('Tarde', OTHER);
  await page.reload();
  const { id } = (await account.call('GET', '/schedules')).find(({ name }) => name === 'Principal');
  return { account, ids: [id, other.id] };
}
const openComparison = async (page, ids) => {
  await page.goto(`/planificador/comparar/${ids.join('/')}`);
  await expect(list(page)).toBeVisible();
};
/** Días y horas que se leen en el borde de un calendario. */
const axes = (calendar) => calendar.locator('[data-column], [data-line]').allTextContents();

/** Color que se ve en un punto de un elemento, en píxeles desde su esquina. Lo que tiene un estilo puede estar tapado. */
async function seen(page, element, x, y) {
  const image = (await element.screenshot()).toString('base64');
  const sheet = await page.context().newPage();
  const color = await sheet.evaluate(async ([data, left, top]) => {
    const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = new OffscreenCanvas(picture.width, picture.height).getContext('2d');
    canvas.drawImage(picture, 0, 0);
    return [...canvas.getImageData(left, top, 1, 1).data.slice(0, 3)];
  }, [image, x, y]);
  await sheet.close();
  return color;
}

test('R180: lo distinto lleva un borde que se ve, y no solo un texto', async ({ page, request }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const { ids } = await openBoth(page, request);
  await openComparison(page, ids);
  await settled(page);
  const lesson = (name) => board(page, 'Principal').getByRole('button', { name }).first();
  const height = (element) => element.evaluate((one) => Math.round(one.offsetHeight / 2));
  const different = lesson(/^Análisis de Sistemas/);
  const same = lesson(/^Bases de Datos I/);
  expect(Math.max(...await seen(page, different, 1, await height(different)))).toBeLessThan(90);
  expect(Math.min(...await seen(page, same, 1, await height(same)))).toBeGreaterThan(150);
});

for (const width of [1024, 1366]) {
  test(`R180: cada hora queda a la misma altura en los dos calendarios, a ${width} px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 768 });
    const { ids } = await openBoth(page, request, [WORK]);
    await openComparison(page, ids);
    await settled(page);
    const lines = (name) => board(page, name).locator('[data-line]').evaluateAll((all) => all.map((line) => Math.round(line.getBoundingClientRect().top)));
    await expect.poll(async () => {
      const [first, second] = [await lines('Principal'), await lines('Tarde')];
      return first.length === second.length ? Math.max(...first.map((top, row) => Math.abs(top - second[row]))) : Infinity;
    }).toBeLessThanOrEqual(1);
  });
}

for (const width of [1024, 1366]) {
  test(`R180: se ven los dos calendarios completos, con los mismos días y horas y sus diferencias, a ${width} px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 768 });
    await openBoth(page, request, [WORK]);
    await page.getByRole('button', { name: 'Comparar', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Comparar horarios');
    await expect(side(page, 'Principal')).toContainText('10 de 21 créditos');
    await expect(side(page, 'Tarde')).toContainText('9 de 21 créditos');
    await settled(page);
    const [one, two] = await Promise.all(['Principal', 'Tarde'].map((name) => board(page, name).boundingBox()));
    expect(two.x).toBeGreaterThanOrEqual(one.x + one.width);
    expect(two.y).toBe(one.y);
    for (const { y, height } of [one, two]) expect(y + height).toBeLessThanOrEqual(768);
    // El bloque del domingo solo está en uno, y las clases de la tarde en el otro.
    const days = await axes(board(page, 'Principal'));
    expect(days).toEqual(await axes(board(page, 'Tarde')));
    expect(days).toEqual(expect.arrayContaining(['Lunes', 'Domingo', '7:00', '17:00']));
    // En los calendarios y en la lista.
    await expect(board(page, 'Principal').getByRole('button', { name: /^Cálculo Diferencial.*Otro grupo/ })).toHaveCount(2);
    await expect(board(page, 'Tarde').getByRole('button', { name: /^Cálculo Diferencial.*Otro grupo/ })).toHaveCount(2);
    await expect(board(page, 'Principal').getByRole('button', { name: /^Análisis de Sistemas.*Solo aquí/ })).toHaveCount(2);
    await expect(board(page, 'Tarde').getByRole('button', { name: /^Ética y Sociedad.*Solo aquí/ })).toHaveCount(2);
    await expect(page.getByRole('button', { name: /^Bases de Datos I.*(Otro grupo|Solo aquí)/ })).toHaveCount(0);
    await expect(list(page).getByRole('listitem')).toHaveText([
      'Cálculo DiferencialGrupo 020-81 en «Principal» y grupo 020-82 en «Tarde».',
      'Análisis de SistemasSolo en «Principal», grupo 020-82.', 'Ética y SociedadSolo en «Tarde», grupo 020-82.']);
    expect(await cutTexts(page.locator('main section').first())).toEqual([]);
  });
}

test('R180: se cambia cuáles se comparan, y el que ya está en un lado no se ofrece en el otro', async ({ page, request }) => {
  const { account, ids } = await openBoth(page, request);
  const third = await account.schedule('Noche', [MAIN[0]]);
  await openComparison(page, ids);
  const second = page.getByRole('combobox', { name: 'Horario 2' });
  await expect(second.getByRole('option')).toHaveText(['Tarde', 'Noche']);
  await second.selectOption('Noche');
  await expect(board(page, 'Noche')).toBeVisible();
  await expect(page).toHaveURL(`/planificador/comparar/${ids[0]}/${third.id}`);
  await expect(list(page).getByRole('listitem')).toHaveCount(2);
});

test('R180: una copia sin cambios no tiene diferencias', async ({ page, request }) => {
  const { account, ids: [id] } = await openBoth(page, request);
  const copy = await account.call('POST', `/schedules/${id}/duplicate`, { name: 'Copia' });
  await openComparison(page, [id, copy.id]);
  await expect(list(page)).toContainText('No hay diferencias');
  await expect(list(page).getByRole('listitem')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Otro grupo|Solo aquí/ })).toHaveCount(0);
});

test('R180: ver una clase no ofrece cambiar nada, y comparar no modifica ningún horario', async ({ page, request }) => {
  const { account, ids } = await openBoth(page, request, [WORK]);
  const before = await Promise.all(ids.map((id) => account.call('GET', `/schedules/${id}`)));
  await openComparison(page, ids);
  const sent = watchRequests(page);
  await board(page, 'Tarde').getByRole('button', { name: /^Cálculo Diferencial/ }).first().click();
  const details = page.getByRole('dialog', { name: 'Cálculo Diferencial' });
  await expect(details).toContainText('020-82');
  await expect(details.getByRole('button')).toHaveText(['']);
  await expect(details.getByRole('button', { name: 'Cerrar' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(details).toHaveCount(0);
  await board(page, 'Principal').getByRole('button', { name: /^Trabajo/ }).click();
  await expect(page.getByRole('dialog', { name: 'Trabajo' }).getByRole('button', { name: /Guardar|Eliminar|Quitar/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Ni doble clic ni flechas: es de solo lectura.
  await board(page, 'Principal').getByRole('button', { name: /^Trabajo/ }).press('ArrowUp');
  await page.waitForTimeout(600);
  expect(sent.filter((one) => !one.startsWith('GET'))).toEqual([]);
  expect(await Promise.all(ids.map((id) => account.call('GET', `/schedules/${id}`)))).toEqual(before);
});

test('R180: «Seguir con este» abre ese horario en el planificador y el otro sigue igual', async ({ page, request }) => {
  const { account, ids } = await openBoth(page, request);
  await openComparison(page, ids);
  await page.getByRole('button', { name: 'Seguir con este: Tarde' }).click();
  await expect(page).toHaveURL(`/planificador/${ids[1]}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tarde');
  await expect(scheduleTab(page, 'Principal')).toBeVisible();
  expect((await account.call('GET', `/schedules/${ids[0]}`)).entries).toHaveLength(3);
});

test('R180: Atrás y «Volver al planificador» dejan el horario que estaba abierto', async ({ page, request }) => {
  const { account, ids } = await openBoth(page, request);
  await account.schedule('Noche');
  await page.goto(`/planificador/${ids[1]}`);
  for (const back of [() => page.goBack(), () => page.getByRole('link', { name: 'Volver al planificador' }).click()]) {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tarde');
    await page.getByRole('button', { name: 'Comparar', exact: true }).click();
    await expect(list(page)).toBeVisible();
    // Lo que se compara no llena el historial.
    await page.getByRole('combobox', { name: 'Horario 2' }).selectOption('Principal');
    await expect(board(page, 'Principal')).toBeVisible();
    await back();
    await expect(page).toHaveURL(`/planificador/${ids[1]}`);
  }
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tarde');
});

test('R180: con un solo horario se explica que hacen falta dos y se ofrece duplicarlo', async ({ page, request }) => {
  const account = await openPlanner(page, request, 'cuenta', [MAIN[0]]);
  await page.getByRole('button', { name: 'Comparar', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('dos horarios');
  await expectAccessible(page);
  await dialog.getByRole('button', { name: /Duplicar/ }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(async () => (await account.call('GET', '/schedules')).length).toBe(2);
  await page.getByRole('button', { name: 'Comparar', exact: true }).click();
  await expect(list(page)).toContainText('No hay diferencias');
});

test.describe('en el celular', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 740 } });
  test('R180: la semana de los dos, una debajo de la otra, con siete días y sin desplazamiento horizontal', async ({ page, request }) => {
    await openBoth(page, request, [WORK]);
    await page.getByRole('button', { name: /^Horarios/ }).tap();
    await page.getByRole('menuitem', { name: 'Comparar horarios' }).tap();
    await expect(list(page)).toBeVisible();
    await settled(page);
    const [one, two] = await Promise.all(['Principal', 'Tarde'].map((name) => board(page, name).boundingBox()));
    expect(two.y).toBeGreaterThan(one.y + one.height);
    expect((await axes(board(page, 'Tarde'))).slice(0, 7)).toEqual(['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']);
    expect(await page.evaluate(findProblems)).toEqual([]);
    for (const name of ['Principal', 'Tarde']) {
      expect(await board(page, name).getByRole('button').evaluateAll((all) => all.filter((item) => item.scrollWidth > item.clientWidth || item.scrollHeight > item.clientHeight).map((item) => item.innerText))).toEqual([]);
    }
  });
});

for (const [width, height] of [[360, 740], [1024, 768], [1366, 768]]) {
  test(`R180, R057: comparar cumple en claro y en oscuro, a ${width} px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    const { ids } = await openBoth(page, request, [WORK]);
    await openComparison(page, ids);
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme });
      expect(await page.evaluate(findProblems), colorScheme).toEqual([]);
      await expectAccessible(page);
    }
  });
}

test.describe('rechazos', () => {
  test.use({ allowed: [REJECTED] });
  test('R180: sin sesión se pide ingresar, y un horario de otra persona no se muestra', async ({ page, request, playwright, baseURL }) => {
    await page.goto('/planificador/comparar/1/2');
    await expect(page.getByRole('main')).toContainText('Inicia sesión para comparar');
    const own = await openPlanner(page, request, 'cuenta', [MAIN[0]]);
    const context = await playwright.request.newContext({ baseURL });
    const stranger = await createAccount(request, context);
    const theirs = await stranger.schedule('Ajeno', [MAIN[1]]);
    const [{ id }] = await own.call('GET', '/schedules');
    await page.goto(`/planificador/comparar/${id}/${theirs.id}`);
    await expect(page.getByRole('main').getByRole('alert')).toBeVisible();
    await expect(page.getByRole('main')).not.toContainText('Ajeno');
    await context.dispose();
  });
});
