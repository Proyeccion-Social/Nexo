// R163: los filtros nuevos. R176: la búsqueda en la dirección. R182: «¿Qué estudias?».
import { dayButton, expect, expectAccessible, expectAnnounced, group, MODES, notice, openPlanner, openResult, openSearch, search, settled, test } from './support.mjs';

const SYSTEMS = 'Ingeniería de Sistemas';
const filters = (page) => page.getByRole('group', { name: 'Filtros' });
const toggle = (page) => page.getByRole('button', { name: /^(Filtrar por sede|Cerrar los filtros)/ });
const row = (page, name) => filters(page).getByRole('button', { name: new RegExp(`^${name}`) });
const pick = (page, name) => filters(page).getByRole('button', { name, exact: true });
const option = (page, text) => page.getByRole('listbox').getByRole('option').filter({ hasText: text });
const tag = (page, text) => page.getByRole('button', { name: `Quitar el filtro ${text}`, exact: true });
const summary = (page) => page.getByRole('status').filter({ hasText: /en la oferta|Ninguna materia/ });
const results = (page) => page.getByRole('article');
const params = (page) => Object.fromEntries(new URL(page.url()).searchParams);
const code = (groups) => groups.flatMap(({ sessions }) => sessions);

/** Hace algo que busca y devuelve lo que se pidió y lo que respondió el servidor, ya en pantalla. */
async function asked(page, action) {
  await settled(page);
  const answer = page.waitForResponse((response) => response.url().includes('/catalog/subjects?'));
  await action();
  const response = await answer;
  const { items, totals } = await response.json();
  await expect(summary(page)).toHaveText(totals.subjects ? new RegExp(`^${totals.subjects} materias? en la oferta`) : /^Ninguna/);
  return { items, totals, sent: Object.fromEntries(new URL(response.url()).searchParams) };
}
async function openFilters(page, { more = false } = {}) {
  await openSearch(page);
  await expect(summary(page)).toHaveText(/en la oferta/);
  await toggle(page).click();
  await settled(page);
  if (more) await row(page, 'Más filtros').click();
}
async function choosePlan(page, text) {
  await settled(page);
  await row(page, 'Plan de estudios').click();
  await settled(page);
  await page.keyboard.type(text);
  const answer = await asked(page, () => option(page, text).first().click());
  await row(page, 'Plan de estudios').click();
  return answer;
}

for (const mode of MODES) {
  test(`${mode}: «que quepan en mi horario» deja solo lo que cabe, y cambia con el horario sin volver al comienzo`, async ({ page, request }) => {
    // Cálculo va lunes y miércoles de 7 a 9, y el trabajo tapa el resto del miércoles: seis materias se quedan sin ningún grupo.
    await openPlanner(page, request, mode, [['Cálculo Diferencial', '020-81']], [{ label: 'Trabajo', day: 3, startHour: 9, endHour: 22 }]);
    await openFilters(page);
    const fits = filters(page).getByRole('checkbox', { name: 'Que quepan en mi horario' });
    const { items, totals, sent } = await asked(page, () => fits.check());
    expect(sent.onlyCompatible).toBe('true');
    expect(totals.subjects).toBe(34);
    const offered = code(items.filter(({ name }) => name !== 'Cálculo Diferencial').flatMap(({ groups }) => groups));
    expect(offered.filter(({ day, startHour, endHour }) => (day === 1 && startHour < 9 && endHour > 7) || (day === 3 && endHour > 7))).toEqual([]);
    await filters(page).getByRole('button', { name: /^Cerrar/ }).click();
    await expect(tag(page, 'Que quepan en mi horario')).toBeVisible();
    const place = () => page.evaluate(() => document.querySelector('[data-bar]').closest('[data-scroller]').scrollTop);
    await results(page).nth(9).scrollIntoViewIfNeeded();
    await settled(page);
    const before = await place();
    expect(before).toBeGreaterThan(200);
    const again = page.waitForResponse((response) => response.url().includes('/catalog/subjects?') && response.url().includes('limit=50'));
    await results(page).nth(9).getByRole('button', { name: /^Agregar/ }).click();
    await again;
    await settled(page);
    expect(await place()).toBeGreaterThan(before - 150);
    await asked(page, () => tag(page, 'Que quepan en mi horario').click());
    await expect(summary(page)).toHaveText(/^40 materias/);
  });
}

test('días y franja: todas las clases del grupo, y lo explica', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  await openFilters(page, { more: true });
  await expect(filters(page)).toContainText('Todas las clases del grupo deben ser en esos días.');
  await asked(page, () => dayButton(filters(page), 'Martes').click());
  await asked(page, () => dayButton(filters(page), 'Jueves').click());
  const { items, sent } = await asked(page, () => filters(page).getByRole('button', { name: /^Mañana/ }).click());
  expect([sent.days, sent.bands]).toEqual(['2,4', 'MANANA']);
  expect(items.length).toBeGreaterThan(0);
  for (const { day, startHour, endHour } of code(items.flatMap(({ groups }) => groups))) expect([[2, 4].includes(day), startHour >= 6, endHour <= 12]).toEqual([true, true, true]);
  await expect(dayButton(filters(page), 'Martes')).toHaveAttribute('aria-pressed', 'true');
  for (const name of ['Martes', 'Jueves', 'Mañana']) await expect(tag(page, name)).toBeVisible();
  // Con el teclado se quita igual.
  await dayButton(filters(page), 'Martes').focus();
  expect((await asked(page, () => page.keyboard.press('Space'))).sent.days).toBe('4');
  await expect(dayButton(filters(page), 'Martes')).toBeFocused();
});

test('docente sin tildes, número de grupo y dos facultades; cada uno con su etiqueta', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  await openFilters(page, { more: true });
  const teacher = (await asked(page, () => filters(page).getByRole('textbox', { name: 'Grupo' }).fill('81'))).items[0].groups[0].teacher;
  await expect(tag(page, 'Grupo: 81')).toBeVisible();
  await asked(page, () => tag(page, 'Grupo: 81').click());
  const part = teacher.split(' ')[0].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const { items } = await asked(page, () => filters(page).getByRole('textbox', { name: 'Docente' }).fill(part));
  expect(items.length).toBeGreaterThan(0);
  for (const { teacher: name } of items.flatMap(({ groups }) => groups)) expect(name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()).toContain(part);
  await asked(page, () => tag(page, `Docente: ${part}`).click());
  await row(page, 'Facultad').click();
  await settled(page);
  await asked(page, () => option(page, /^Facultad de Ingeniería$/).click());
  await expect(page.getByRole('listbox')).toBeVisible();
  const { sent } = await asked(page, () => option(page, 'Facultad Tecnológica').click());
  expect(sent.faculty.split(',').sort()).toEqual(['Facultad Tecnológica', 'Facultad de Ingeniería']);
  await expect(tag(page, 'Facultad de Ingeniería')).toBeVisible();
  await expect(tag(page, 'Facultad Tecnológica')).toBeVisible();
});

test('el tipo pide un plan; con él se marcan varios, y al quitar el plan se quita y se avisa', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  await openFilters(page, { more: true });
  await expect(pick(page, 'Electiva intrínseca')).toBeDisabled();
  await expect(filters(page)).toContainText('Primero elige un plan de estudios');
  await choosePlan(page, 'plan 335');
  await asked(page, () => pick(page, 'Electiva intrínseca').click());
  const { items, sent } = await asked(page, () => pick(page, 'Electiva extrínseca').click());
  expect(sent.type).toBe('INTRINSECA,EXTRINSECA');
  expect([...new Set(items.map(({ electiveType }) => electiveType))].sort()).toEqual(['EXTRINSECA', 'INTRINSECA']);
  const none = await asked(page, () => page.getByRole('button', { name: /^Quitar el filtro 020/ }).click());
  expect([none.sent.type, none.sent.studyPlanId]).toEqual([undefined, undefined]);
  await expectAnnounced(page, 'También se quitó el tipo de materia');
  await expect(pick(page, 'Electiva intrínseca')).toBeDisabled();
});

test('«Más filtros» se abre solo si hay uno puesto adentro, y «Limpiar» los quita todos', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  await openFilters(page);
  await expect(row(page, 'Más filtros')).toHaveAttribute('aria-expanded', 'false');
  await row(page, 'Más filtros').click();
  await asked(page, () => dayButton(filters(page), 'Lunes').click());
  await filters(page).getByRole('button', { name: /^Cerrar/ }).click();
  await toggle(page).click();
  await expect(row(page, 'Más filtros')).toHaveAttribute('aria-expanded', 'true');
  await asked(page, () => filters(page).getByRole('button', { name: 'Limpiar' }).click());
  await expect(page.getByRole('button', { name: /^Quitar el filtro/ })).toHaveCount(0);
  await expect.poll(() => new URL(page.url()).search).toBe('');
});

for (const [width, height] of [[360, 740], [800, 900], [1366, 768]]) {
  test(`a ${width} px se llega a todos los filtros sin correr la página a los lados, y son accesibles`, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    await openPlanner(page, request, 'invitado');
    await openFilters(page, { more: true });
    const close = filters(page).getByRole('button', { name: /^Cerrar/ });
    for (const target of [dayButton(filters(page), 'Domingo'), filters(page).getByRole('button', { name: /^Noche/ }), pick(page, 'Propedéutica'),
      filters(page).getByRole('textbox', { name: 'Docente' }), filters(page).getByRole('textbox', { name: 'Grupo' }), row(page, 'Facultad')]) {
      await target.scrollIntoViewIfNeeded();
      await expect(target).toBeInViewport({ ratio: 1 });
      await expect(close).toBeInViewport({ ratio: 1 });
    }
    // La última lista se abre a la vista, aunque esté al final.
    await row(page, 'Facultad').click();
    await settled(page);
    await expect(page.getByRole('combobox', { name: /^Buscar en facultad/ })).toBeInViewport({ ratio: 1 });
    await expect(option(page, 'Todas')).toBeInViewport({ ratio: 1 });
    expect(await filters(page).evaluate((element) => [element, ...element.querySelectorAll('div')].filter((one) => one.scrollWidth > one.clientWidth + 1 && getComputedStyle(one).overflowX !== 'visible').length)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await expectAccessible(page);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(filters(page)).toHaveCount(0);
    await expect(toggle(page)).toBeFocused();
  });
}

test.describe('R176: la dirección', () => {
  test('recargar deja el mismo texto, los mismos filtros y los mismos resultados', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado');
    await openFilters(page, { more: true });
    await asked(page, () => dayButton(filters(page), 'Lunes').click());
    await asked(page, () => dayButton(filters(page), 'Miércoles').click());
    await row(page, 'Sede').click();
    await settled(page);
    await asked(page, () => option(page, 'Calle 40').click());
    await search(page, 'calculo');
    await expect.poll(() => params(page)).toMatchObject({ q: 'calculo', dias: '1,3' });
    await expect(summary(page)).toHaveText(/^\d+ materias? en la oferta/);
    // La lista anterior se desvanece: las fichas que se comparan son las que quedan.
    await expect(results(page).filter({ hasNotText: /c[aá]lculo/i })).toHaveCount(0);
    await settled(page);
    const names = await results(page).allInnerTexts();
    const address = page.url();
    await page.reload();
    await openSearch(page);
    await expect(page.getByRole('searchbox', { name: 'Buscar materias' })).toHaveValue('calculo');
    for (const name of ['Lunes', 'Miércoles']) await expect(tag(page, name)).toBeVisible();
    await expect.poll(() => results(page).allInnerTexts()).toEqual(names);
    expect(page.url()).toBe(address);
  });

  test('quien abre el enlace ve la misma búsqueda, y «que quepan» usa su propio horario', async ({ page, request, browser }) => {
    await openPlanner(page, request, 'cuenta', [['Cálculo Diferencial', '020-81']]);
    await openFilters(page);
    await asked(page, () => filters(page).getByRole('checkbox').check());
    await choosePlan(page, 'plan 335');
    await expect.poll(() => params(page)).toEqual({ plan: '020-335', caben: 'si' });
    const context = await browser.newContext();
    const other = await context.newPage();
    const sent = other.waitForRequest((one) => one.url().includes('/catalog/subjects?'));
    await other.goto(page.url());
    const { searchParams } = new URL((await sent).url());
    expect([searchParams.get('scheduleId'), searchParams.has('studyPlanId')]).toEqual([null, true]);
    await expect(tag(other, 'Que quepan en mi horario')).toBeVisible();
    await expect(tag(other, `020 · ${SYSTEMS}, plan 335`)).toBeVisible();
    await expect(other.getByRole('heading', { level: 1 })).toHaveText('Horario de invitado');
    // Con un plan en la dirección no se pregunta, y abrir el enlace no cambia la carrera de quien lo abre.
    await expect(other.getByText('¿Qué estudias?')).toHaveCount(0);
    expect(await other.evaluate(() => localStorage.getItem('nexo.career'))).toBeNull();
    await context.close();
  });

  test('Atrás desde la guía vuelve con el filtro, y un filtro no agrega pasos', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado');
    const steps = await page.evaluate(() => history.length);
    await openFilters(page, { more: true });
    await asked(page, () => dayButton(filters(page), 'Viernes').click());
    await asked(page, () => dayButton(filters(page), 'Sábado').click());
    await expect.poll(() => params(page)).toEqual({ dias: '5,6' });
    expect(await page.evaluate(() => history.length)).toBe(steps);
    await page.getByRole('link', { name: 'Guía de inscripción' }).click();
    await expect(page).toHaveURL(/\/guia$/);
    await page.goBack();
    await expect(page).toHaveURL(/dias=5,6/);
    await expect(tag(page, 'Viernes')).toBeVisible();
    // El enlace de la cabecera no trae búsqueda: se conserva la que había.
    await page.getByRole('link', { name: 'Planificador' }).first().click();
    await expect(page).toHaveURL(/dias=5,6/);
  });

  test('lo que ya no existe se ignora y se avisa, y el resto funciona', async ({ page }) => {
    await page.goto('/planificador?q=bases&sede=9999&plan=020,999&dias=1,3,9&franja=siempre');
    await expect(notice(page, 'se ignoraron: plan 999, sede 9999, día 9 y franja siempre')).toBeVisible();
    await expect(page.getByRole('searchbox', { name: 'Buscar materias' })).toHaveValue('bases');
    await expect(tag(page, `020 · ${SYSTEMS}`)).toBeVisible();
    await expect(tag(page, 'Lunes')).toBeVisible();
    await expect(results(page).first()).toBeVisible();
    await expect.poll(() => params(page)).toEqual({ q: 'bases', plan: '020', dias: '1,3' });
  });

  test('cambiar de horario conserva la búsqueda en la dirección', async ({ page, account }) => {
    const [first, second] = [await account.schedule('Uno'), await account.schedule('Dos')];
    await page.goto(`/planificador/${first.id}?dias=1`);
    await page.getByRole('tablist', { name: 'Horarios' }).getByRole('tab', { name: 'Dos', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/planificador/${second.id}\\?dias=1$`));
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/planificador/${first.id}\\?dias=1$`));
    await openSearch(page);
    await expect(tag(page, 'Lunes')).toBeVisible();
  });
});

test.describe('R182: «¿Qué estudias?»', () => {
  test.use({ firstVisit: true });
  const question = (page) => page.getByRole('combobox', { name: '¿Qué estudias?' });

  for (const [width, height] of [[360, 740], [1366, 768]]) {
    test(`a ${width} px: responder filtra por la carrera, y al volver sigue marcada y se puede quitar`, async ({ page, request }) => {
      await page.setViewportSize({ width, height });
      await openPlanner(page, request, 'invitado');
      await openSearch(page);
      await expect(question(page)).toBeVisible();
      await expectAccessible(page);
      await question(page).fill('ingenieria de sist');
      const { sent } = await asked(page, () => page.getByRole('option', { name: SYSTEMS }).click());
      expect(sent.studyPlanId).toBeTruthy();
      await expect(question(page)).toHaveCount(0);
      await expect(page.getByRole('searchbox', { name: 'Buscar materias' })).toBeFocused();
      await expect(tag(page, `020 · ${SYSTEMS}`)).toBeVisible();
      // Vuelve otro día, sin la dirección de antes.
      await page.goto('/planificador');
      await openSearch(page);
      await expect(tag(page, `020 · ${SYSTEMS}`)).toBeVisible();
      // La búsqueda de la llegada tiene que haber terminado, para no confundirla con la de quitar el plan.
      await expect(summary(page)).toHaveText(/en la oferta/);
      await asked(page, () => tag(page, `020 · ${SYSTEMS}`).click());
      await page.goto('/planificador');
      await openSearch(page);
      await expect(summary(page)).toHaveText(/^40 materias/);
      await expect(question(page)).toHaveCount(0);
    });
  }

  for (const [width, height] of [[360, 740], [1366, 768]]) {
    test(`a ${width} px, con la pregunta encima, los botones de los filtros quedan a la vista`, async ({ page, request }) => {
      await page.setViewportSize({ width, height });
      await openPlanner(page, request, 'invitado');
      await openFilters(page, { more: true });
      await settled(page);
      await expect(filters(page).getByRole('button', { name: /^Cerrar/ })).toBeInViewport({ ratio: 1 });
      await expect(row(page, 'Plan de estudios')).toBeInViewport({ ratio: 1 });
    });
  }

  test('«Ahora no» no vuelve a preguntar; ignorarla deja buscar y agregar', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado');
    await expect(question(page)).toBeVisible();
    await group(await openResult(page, 'Cálculo Diferencial'), '020-81').click();
    await expect(page.getByRole('tab', { name: 'Mis materias (1)' })).toBeVisible();
    await expect(question(page)).toBeVisible();
    await page.getByRole('button', { name: 'Ahora no' }).click();
    await expect(page.getByRole('searchbox', { name: 'Buscar materias' })).toBeFocused();
    await page.goto('/planificador');
    await openSearch(page);
    await expect(summary(page)).toHaveText(/^40 materias/);
    await expect(question(page)).toHaveCount(0);
  });

  test('con cuenta queda guardada en ella, se dice, y está al entrar desde otro equipo', async ({ page, account, browser }) => {
    await account.schedule('Principal');
    await page.goto('/planificador');
    await question(page).fill('industrial');
    await page.getByRole('option', { name: 'Ingeniería Industrial (015)' }).click();
    await expect(notice(page, 'Tu carrera quedó guardada en tu cuenta.')).toBeVisible();
    expect((await account.call('GET', '/me/study-plan')).studyPlan).toMatchObject({ code: '015', number: null });
    // Otro navegador con la misma sesión, que no recuerda nada.
    const context = await browser.newContext({ storageState: { cookies: await page.context().cookies(), origins: [] } });
    await context.addInitScript(() => localStorage.setItem('nexo.session', '1'));
    const other = await context.newPage();
    await other.goto('/planificador');
    await expect(tag(other, '015 · Ingeniería Industrial')).toBeVisible();
    await expect(question(other)).toHaveCount(0);
    await context.close();
  });

  test('si no se puede guardar en la cuenta se dice por qué, y el filtro queda puesto', async ({ page, account, allowed }) => {
    allowed.push(/status of 503/);
    await account.schedule('Principal');
    await page.route('**/me/study-plan', (route) => (route.request().method() === 'PUT' ? route.fulfill({ status: 503, json: { message: 'Servicio no disponible.' } }) : route.continue()));
    await page.goto('/planificador');
    await question(page).fill('industrial');
    await page.getByRole('option', { name: 'Ingeniería Industrial (015)' }).click();
    await expect(notice(page, 'No se pudo guardar tu carrera en la cuenta')).toBeVisible();
    await expect(tag(page, '015 · Ingeniería Industrial')).toBeVisible();
  });
});
