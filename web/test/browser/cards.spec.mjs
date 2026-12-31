// La ficha de una materia (R036), los códigos, los cruces de un grupo, el SGA con su nombre completo (R187) y el campo de la carrera (R182).
import { card, expect, expectAccessible, findProblems, group, MODES, openDetails, openPlanner, openResult, openSearch, openTab, search, settled, test } from './support.mjs';

const NAME = 'Cálculo Diferencial';
const GROUPS = [[NAME, '020-81'], ['Bases de Datos II', '020-81']];
const results = (page) => page.getByRole('region', { name: 'Buscar materias' }).or(page.getByRole('tabpanel', { name: 'Buscar materias' })).getByRole('article');
/** Cambia las materias que responde la búsqueda. */
const changeResults = (page, change) => page.route('**/catalog/subjects?*', async (route) => {
  const response = await route.fetch();
  const body = await response.json();
  await route.fulfill({ response, json: { ...body, items: change(body.items) } });
});

for (const mode of MODES) {
  test(`R036, ${mode}: la ficha dice créditos, grupos y cuántos sirven o el elegido, y al cambiar el horario se pregunta una sola vez`, async ({ page, request }) => {
    await openPlanner(page, request, mode, GROUPS);
    await expect(card(page, NAME)).toContainText(/4 créditos·3 grupos.*Grupo 020-81/);
    await expect(card(page, NAME)).not.toContainText(/1001|90001/);
    const found = await openResult(page, NAME);
    await expect(found).toContainText(/4 créditos·3 grupos.*2 te sirven/);
    await search(page, 'Bases de Datos I');
    let asked = 0;
    page.on('request', (one) => { if (one.url().endsWith('/selectable')) asked += 1; });
    const answer = page.waitForResponse((response) => response.url().endsWith('/selectable'));
    await openTab(page, 'Mis materias (2)');
    await card(page, 'Bases de Datos II').getByRole('button', { name: 'Quitar Bases de Datos II' }).click();
    // Las del horario van en la misma petición, de primeras.
    const { candidateIds: subjectIds } = (await answer).request().postDataJSON();
    expect(subjectIds.length).toBeGreaterThan(1);
    expect(new Set(subjectIds).size).toBe(subjectIds.length);
    await settled(page);
    expect(asked).toBe(1);
    await expect(card(page, NAME)).toContainText('3 grupos');
  });
}

test('R036: una materia sin grupo dice cuántos le sirven, y nada salta mientras se cuentan', async ({ page, request }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route('**/selectable', async (route) => { await held; await route.continue(); });
  await openPlanner(page, request, 'invitado', GROUPS);
  await page.getByRole('navigation', { name: 'Partes del planificador' }).getByRole('button', { name: /^Mis materias/ }).click();
  await settled(page);
  const sizes = () => page.getByRole('article').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().height));
  const before = await sizes();
  await expect(card(page, NAME).getByText('3 grupos')).toHaveCount(0);
  release();
  await expect(card(page, NAME).getByText('3 grupos')).toBeVisible();
  expect(await sizes()).toEqual(before);
});

test('R036: a 360 px se lee completa la de nombre más largo, en claro y en oscuro', async ({ page, request }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const { items } = await (await request.get('/api/v1/catalog/subjects?semesterId=1&limit=50')).json().catch(() => ({ items: [] }));
  const long = [...items.map(({ name }) => name), 'Seminario de profundización en investigación y electrotecnología administrativa'].sort((a, b) => b.length - a.length)[0];
  await changeResults(page, (all) => all.map((one, index) => (index ? one : { ...one, name: long, credits: 0 })));
  await openPlanner(page, request, 'invitado', GROUPS);
  await openSearch(page);
  await expect(results(page).first()).toContainText('Créditos sin registrar');
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    expect(await page.evaluate(findProblems)).toEqual([]);
    await expectAccessible(page);
  }
});

test('R036: las que se llaman igual dicen su carrera, y si es la misma, el código; también si una llega en otra página', async ({ page, request }) => {
  const systems = { code: '020', name: 'Ingeniería de Sistemas', faculty: 'Ingeniería' };
  const industrial = { ...systems, code: '015', name: 'Ingeniería Industrial' };
  const as = (one, name, project) => ({ ...one, name, groups: one.groups.map((group) => ({ ...group, project })) });
  let pages = 0;
  let release;
  const second = new Promise((resolve) => { release = resolve; });
  await page.route('**/catalog/subjects?*', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    pages += 1;
    if (pages > 1) await second;
    const items = body.items.map((one, index) => {
      if (pages > 1) return index ? one : as(one, 'etica', systems);
      return [as(one, 'Física', systems), as(one, 'FISICA', industrial), as(one, 'Ética', systems)][index] ?? one;
    });
    await route.fulfill({ response, json: { ...body, items } });
  });
  await openPlanner(page, request, 'invitado');
  await openSearch(page);
  await expect(results(page).nth(0)).toContainText('La ofrece Ingeniería de Sistemas');
  await expect(results(page).nth(0)).not.toContainText('Cód.');
  await expect(results(page).nth(1)).toContainText('La ofrece Ingeniería Industrial');
  await expect(results(page).nth(2)).not.toContainText('La ofrece');
  release();
  await results(page).last().scrollIntoViewIfNeeded();
  await expect(results(page).nth(2)).toContainText(/La ofrece Ingeniería de Sistemas · Cód\. \d+/);
});

test('R036: dos días con la misma materia y un bloque personal son dos renglones, y nada más se pinta de rojo', async ({ page, request }) => {
  const block = { label: 'Trabajo', day: 5, startHour: 9, endHour: 11, color: '#E8E8E8' };
  await openPlanner(page, request, 'cuenta', GROUPS, [block]);
  // En la cuenta y como invitado cambia la ruta, no la respuesta.
  await page.route(/\/(planner\/options|subjects\/\d+\/groups)/, async (route) => {
    const response = await route.fetch();
    const json = (await response.json()).map((one) => (one.code !== '020-83' ? one : { ...one, conflicts: [...one.conflicts, { day: 5,
      first: { ...one.conflicts[0].first, day: 5 }, second: { kind: 'block', id: null, label: 'Trabajo', day: 5, startHour: 9, endHour: 11 } }] }));
    await route.fulfill({ response, json });
  });
  await card(page, NAME).getByRole('button', { name: NAME, exact: true }).click();
  const option = group(page, '020-83');
  await expect(option).toContainText('Se cruza');
  const lines = option.locator('..').getByRole('list').getByRole('listitem');
  await expect(lines).toHaveText([/^Bases de Datos II · Lun y Mié, 9:00 a 11:00$/, /^Trabajo · Vie, 9:00 a 11:00$/]);
  await expect(option).toHaveAccessibleDescription(/Se cruza con:.*Bases de Datos II.*Trabajo/);
  await expectAccessible(page);
  const red = await option.locator('..').evaluate((element) => {
    const danger = document.createElement('i');
    danger.style.color = 'var(--danger)';
    document.body.append(danger);
    const color = getComputedStyle(danger).color;
    danger.remove();
    return [element, ...element.querySelectorAll('*')].filter((one) => { const { color: text, borderTopColor, borderTopWidth } = getComputedStyle(one);
      return [...one.childNodes].some((node) => node.nodeType === 3 && node.data.trim()) && text === color || (parseFloat(borderTopWidth) > 0 && borderTopColor === color); })
      .map(({ textContent }) => textContent);
  });
  expect(new Set(red)).toEqual(new Set(['Se cruza']));
});

test.describe('la primera visita', () => {
  test.use({ firstVisit: true });
  test('R182: el campo de la carrera muestra la mano cerrado y el cursor de texto al escribir; los demás no cambian', async ({ page }) => {
  await page.goto('/planificador');
  const field = page.getByRole('combobox', { name: '¿Qué estudias?' });
  const cursor = (place) => place.evaluate((element) => getComputedStyle(element).cursor);
  expect(await cursor(field)).toBe('pointer');
  await field.click();
  expect(await cursor(field)).toBe('text');
  await page.keyboard.press('Escape');
  expect(await cursor(field)).toBe('pointer');
  expect(await cursor(page.getByRole('searchbox', { name: 'Buscar materias' }))).toBe('text');
  await page.getByRole('button', { name: /^Filtrar por sede/ }).click();
  await page.getByRole('button', { name: /^Más filtros/ }).click();
  expect(await cursor(page.getByRole('textbox', { name: 'Docente' }))).toBe('text');
  });
});

for (const width of [1366, 390]) {
  test(`R037: a ${width} px, los botones de la clase van juntos, y «Sacar del calendario» se explica adentro`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 844 });
    await openPlanner(page, request, 'invitado', GROUPS);
    if (width < 1024) await page.getByRole('navigation', { name: 'Partes del planificador' }).getByRole('button', { name: 'Horario' }).click();
    const details = await openDetails(page, NAME);
    const release = details.getByRole('button', { name: 'Sacar del calendario', exact: true });
    await expect(release).toHaveAccessibleDescription('La materia sigue en «Mis materias», sin grupo.');
    expect(await release.locator('..').evaluate((box) => [...box.childNodes].map(({ nodeName }) => nodeName))).toEqual(Array(5).fill('BUTTON'));
    expect(await page.evaluate(findProblems)).toEqual([]);
    await expect(details).toContainText('Cód. 1001 · SNIES 90001001');
    await expectAccessible(page);
  });
}

test.describe('R187: el SGA con su nombre completo la primera vez', () => {
  /** Lo que rodea la primera vez que se dice «SGA» en la página. null si no se dice. */
  const first = (page) => page.evaluate(() => {
    const text = document.body.innerText;
    const at = text.indexOf('SGA');
    return at < 0 ? null : text.slice(Math.max(0, at - 30), at + 4);
  });
  for (const notice of ['con el aviso', 'sin el aviso']) {
    test(`en todas las vistas, ${notice}`, async ({ page, request }) => {
      if (notice === 'sin el aviso') await page.addInitScript(() => localStorage.setItem('nexo.notice', 'closed'));
      await openPlanner(page, request, 'cuenta', GROUPS);
      for (const path of ['/', '/planificador', '/horarios', '/guia', '/terminos', '/cuenta', '/mis-reportes', '/verificar', '/recuperar', '/no-existe']) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await settled(page);
        expect(await first(page), path).toBe('Sistema de Gestión Académica (SGA)');
      }
    });
  }

  test('en los términos del registro y en el aviso de créditos', async ({ page, request }) => {
    await page.addInitScript(() => localStorage.setItem('nexo.notice', 'closed'));
    await page.goto('/');
    await page.getByRole('banner').getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page.getByRole('dialog')).toContainText('verifica siempre en el Sistema de Gestión Académica (SGA) oficial');
    await changeResults(page, (all) => all.map((one) => ({ ...one, credits: 0 })));
    await openPlanner(page, request, 'invitado');
    await (await openResult(page, NAME)).getByRole('button', { name: `Agregar ${NAME}` }).click();
    await expect(page.getByText('1 materia sin créditos registrados')).toBeVisible();
    expect(await first(page)).toBe('Sistema de Gestión Académica (SGA)');
  });

  test('la guía dice qué es', async ({ page }) => {
    await page.goto('/guia');
    await expect(page.getByRole('main')).toContainText('El Sistema de Gestión Académica (SGA) es la página oficial de la Universidad Distrital donde se inscriben las asignaturas.');
    await expect(page.getByRole('main')).toContainText('no es un sistema oficial');
  });
});
