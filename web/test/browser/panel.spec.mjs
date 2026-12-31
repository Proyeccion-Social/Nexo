import { blockButton, board, calendarItem, card, expect, expectAccessible, findProblems, newBlock, openPart, openPlanner, openSearch, openTab, openWeek, REAL_WEEK, scheduleTab,
  settled, test } from './support.mjs';

const CALCULUS = ['Cálculo Diferencial', '020-81']; // Lunes y miércoles de 7 a 9.
const LONG = ['Dos', 'Tres', 'Cuatro', 'Cinco'].map((name) => `${name}, un horario con nombre larguísimo para este semestre`.padEnd(60, 'x').slice(0, 60));
const button = (page, name) => page.getByRole('main').getByRole('button', { name, exact: true });
const box = (locator) => locator.evaluate((element) => { const { left, top, right, bottom, width, height } = element.getBoundingClientRect(); return { left, top, right, bottom, width, height }; });
const css = (locator, pseudo, ...names) => locator.evaluate((element, [part, keys]) => { const style = getComputedStyle(element, part); return keys.map((key) => style[key]); }, [pseudo, names]);

test.describe('R183: el bloque de una clase', () => {
  test('una materia lleva esquinas redondas y su punto; un bloque personal, rayas y borde punteado, también en gris', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado', [CALCULUS], [{ label: 'Trabajo', day: 2, startHour: 9, endHour: 11 }]);
    const [subject, block] = [calendarItem(page, /^Cálculo/).first(), calendarItem(page, /^Trabajo/)];
    for (const item of [subject, block]) expect(await css(item, null, 'borderTopLeftRadius', 'borderBottomRightRadius', 'borderLeftWidth')).toEqual(['10px', '10px', '0px']);
    expect(await css(subject, '::before', 'borderLeftStyle', 'backgroundImage')).toEqual(['none', 'none']);
    expect(await css(block, '::before', 'borderLeftStyle', 'borderLeftWidth')).toEqual(['dashed', '1px']);
    expect((await css(block, '::before', 'backgroundImage'))[0]).toContain('repeating-linear-gradient');
    expect(await css(subject.locator('strong'), '::before', 'display', 'borderTopLeftRadius')).toEqual(['inline-block', '50%']);
    expect(await css(block.locator('strong'), '::before', 'display')).toEqual(['none']);
  });

  test('en la semana de un celular tiene la misma forma, y la lista de siglas distingue los bloques', async ({ page, request }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await openPlanner(page, request, 'invitado', [CALCULUS], [{ label: 'Trabajo', day: 2, startHour: 9, endHour: 11 }]);
    await page.getByRole('radio', { name: 'Semana' }).click();
    const subject = calendarItem(page, /^Cálculo/).first();
    await expect(subject).toHaveText('CD');
    expect(await css(subject, null, 'borderTopLeftRadius', 'borderLeftWidth')).toEqual(['10px', '0px']);
    expect(await css(calendarItem(page, /^Trabajo/), '::before', 'borderLeftStyle')).toEqual(['dashed']);
    const legend = page.getByRole('list', { name: 'Siglas del calendario' }).locator('b');
    expect(await css(legend.first(), '::before', 'width', 'borderTopLeftRadius')).toEqual(['8px', '50%']);
    expect(await css(legend.last(), null, 'borderLeftStyle')).toEqual(['dashed']);
  });
});

test.describe('R184: el horario como panel', () => {
  // El alto es el de develop antes de esta feature, medido con la misma semana.
  for (const [width, height, before] of [[1024, 768, 565], [1280, 800, 617], [1366, 650, 467], [1366, 768, 585], [1920, 1080, 897]]) {
    test(`a ${width} por ${height} tiene espacio a los cuatro lados y conserva su alto`, async ({ page, request }) => {
      await page.setViewportSize({ width, height });
      await openWeek(page, request, REAL_WEEK);
      const calendar = page.locator('[data-calendar]');
      const panel = await box(calendar.locator('..'));
      const column = await box(page.getByRole('complementary', { name: 'Materias y bloques personales' }));
      const header = await box(page.getByRole('banner'));
      expect(panel.left - column.right).toBeGreaterThanOrEqual(4);
      expect(width - panel.right).toBeGreaterThanOrEqual(12);
      expect(height - panel.bottom).toBeGreaterThanOrEqual(8);
      expect(panel.top - header.bottom).toBeGreaterThanOrEqual(8);
      expect(await css(calendar.locator('..'), null, 'borderTopRightRadius', 'borderBottomLeftRadius')).toEqual(['14px', '14px']);
      expect(await calendar.evaluate((element) => element.clientHeight)).toBeGreaterThanOrEqual(before - 4);
    });
  }

  test('el buscador solo lleva fondo cuando pasan materias por debajo', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado');
    await openSearch(page);
    await expect(page.getByRole('article')).toHaveCount(30);
    const bar = page.getByRole('search');
    expect(await css(bar, null, 'backgroundColor')).toEqual(['rgba(0, 0, 0, 0)']);
    const { left, bottom } = await box(bar);
    await page.mouse.move(left + 100, bottom + 200);
    await page.mouse.wheel(0, 900);
    await page.waitForTimeout(200);
    await page.mouse.wheel(0, -300);
    await expect.poll(() => css(bar, null, 'backgroundColor')).toEqual(['rgb(255, 255, 255)']);
    await expect(bar).toBeInViewport({ ratio: 1 });
    await page.mouse.wheel(0, -2000);
    await expect.poll(() => css(bar, null, 'backgroundColor')).toEqual(['rgba(0, 0, 0, 0)']);
  });
});

test.describe('R039: pestañas unidas al panel', () => {
  for (const width of [1024, 1280, 1440]) {
    test(`a ${width} px, con cinco nombres de 60 letras, las opciones van en la pestaña abierta y no tapan su nombre`, async ({ page, request }) => {
      await page.setViewportSize({ width, height: 800 });
      const account = await openPlanner(page, request, 'cuenta', [CALCULUS]);
      for (const name of LONG) await account.schedule(name);
      await page.reload();
      for (const name of [LONG[3], LONG[0], 'Principal']) {
        await scheduleTab(page, name).click();
        await expect(scheduleTab(page, name)).toHaveAttribute('aria-selected', 'true');
        await settled(page);
        const options = button(page, `Opciones de «${name}»`);
        const [tab, text, own, panel] = [await box(scheduleTab(page, name)), await box(scheduleTab(page, name).locator('span')), await box(options), await box(page.locator('[data-calendar]').locator('..'))];
        expect(own.left).toBeGreaterThanOrEqual(text.right);
        expect(own.right).toBeLessThanOrEqual(tab.right);
        expect(own.top).toBeGreaterThanOrEqual(tab.top);
        // La pestaña y el panel son una sola pieza.
        expect(Math.abs(tab.bottom - panel.top - 1)).toBeLessThanOrEqual(0.6);
      }
      await expectAccessible(page);
    });
  }

  test('hay tantas pestañas como horarios, y las opciones son un botón aparte que va después', async ({ page, request }) => {
    const account = await openPlanner(page, request, 'cuenta', [CALCULUS]);
    for (const name of LONG.slice(0, 2)) await account.schedule(name);
    await page.reload();
    const list = page.getByRole('tablist', { name: 'Horarios' });
    await expect(list.getByRole('tab')).toHaveCount(3);
    await expect(list.getByRole('button')).toHaveCount(0);
    await scheduleTab(page, 'Principal').focus();
    await page.keyboard.press('Tab');
    await expect(button(page, 'Opciones de «Principal»')).toBeFocused();
    await expect(page.getByText('Opciones de «Principal»', { exact: true })).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(button(page, 'Nuevo horario')).toBeFocused();
  });

  test('si la pestaña abierta se desplaza fuera de la vista, sus opciones también, y al enfocarlas vuelve', async ({ page, request }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    const account = await openPlanner(page, request, 'cuenta', [CALCULUS]);
    for (const name of LONG) await account.schedule(name);
    await page.reload();
    await scheduleTab(page, LONG[3]).click();
    const options = button(page, `Opciones de «${LONG[3]}»`);
    await expect(options).toBeInViewport({ ratio: 1 });
    const strip = page.getByRole('tablist', { name: 'Horarios' });
    await expect.poll(() => strip.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
    await strip.evaluate((element) => { element.scrollLeft = 0; });
    await expect(options).toHaveCSS('opacity', '0');
    await options.focus();
    await expect(options).toHaveCSS('opacity', '1');
    await expect(scheduleTab(page, LONG[3])).toBeInViewport({ ratio: 0.95 });
  });

  test('«Nuevo horario» se lee desde 1280 px; más angosto es su icono y el nombre sale al enfocarlo', async ({ page, request }) => {
    await openPlanner(page, request, 'cuenta');
    const text = button(page, 'Nuevo horario').getByText('Nuevo horario');
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(text).toBeVisible();
    await page.setViewportSize({ width: 1024, height: 800 });
    await expect(text).toBeHidden();
    await button(page, 'Nuevo horario').hover();
    await expect(text).toBeVisible();
    await page.mouse.move(5, 400);
    await expect(text).toBeHidden();
    await button(page, 'Opciones de «Principal»').focus();
    await page.keyboard.press('Tab');
    await expect(text).toBeVisible();
  });
});

test('R038: «Deshacer» muestra su nombre con el cursor y el foco, sin mover ni tapar lo de al lado', async ({ page, request }) => {
  await openPlanner(page, request, 'cuenta', [CALCULUS]);
  await card(page, CALCULUS[0]).getByRole('button', { name: /^Quitar/ }).click();
  await expect(calendarItem(page, /./)).toHaveCount(0);
  const names = ['Deshacer', 'Rehacer', 'Comparar', 'Exportar'];
  const places = () => Promise.all(names.map((name) => box(button(page, name))));
  await page.mouse.move(5, 500);
  const before = await places();
  expect(before[0].width).toBe(40);
  for (const name of ['Deshacer', 'Rehacer']) {
    const text = button(page, name).getByText(name);
    await expect(text).toBeHidden();
    await button(page, name).hover();
    await expect(text).toBeVisible();
    expect(await places()).toEqual(before);
    await page.mouse.move(5, 500);
    await expect(text).toBeHidden();
  }
  // El nombre de «Rehacer» queda encima de «Deshacer», que se puede pulsar a través de él.
  await button(page, 'Deshacer').focus();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Rehacer')).toBeFocused();
  await expect(button(page, 'Rehacer').getByText('Rehacer')).toBeVisible();
  await button(page, 'Deshacer').click();
  await expect(calendarItem(page, /^Cálculo/)).toHaveCount(2);
});

for (const mode of ['invitado', 'cuenta']) {
  for (const width of [390, 800, 1280]) {
    test(`R162: «Bloques personales» va primero, con cuántas actividades hay y su botón, a ${width} px (${mode})`, async ({ page, request }) => {
      await page.setViewportSize({ width, height: 800 });
      await openPlanner(page, request, mode);
      await newBlock(page);
      await page.keyboard.press('Escape');
      await expect(blockButton(page)).toBeFocused();
      await settled(page);
      const place = page.getByRole('heading', { name: 'Bloques personales' }).locator('..');
      await expect(place.locator('b')).toHaveText('0');
      await expect(page.getByRole('button', { name: /bloque personal/i })).toHaveCount(1);
      const first = await box(place);
      for (const other of await page.getByRole('article').or(page.getByText('Aún no tienes materias.')).all()) expect((await box(other)).top).toBeGreaterThan(first.bottom);
      expect(await page.evaluate(findProblems)).toEqual([]);
    });
  }
}

test('R162: la cantidad es de actividades, no de días', async ({ page, request }) => {
  const block = (label, day) => ({ label, day, startHour: 6, endHour: 7 });
  await openPlanner(page, request, 'invitado', [CALCULUS], [block('Gym', 1), block('Gym', 2), block('Gym', 3), block('Trabajo', 4)]);
  await openTab(page, 'Mis materias (1)');
  await expect(page.getByRole('heading', { name: 'Bloques personales' }).locator('..').locator('b')).toHaveText('2');
});

for (const width of [360, 390, 768]) {
  test(`R038, R039, R184: a ${width} px los botones del horario muestran su nombre y miden 44 px o más`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 800 });
    const account = await openPlanner(page, request, 'cuenta', [CALCULUS]);
    await account.schedule('Segundo');
    await page.reload();
    await openPart(page, 'Horario');
    for (const name of ['Horarios', 'Deshacer', 'Rehacer', 'Exportar']) {
      const { width: wide, height } = await box(button(page, name));
      expect(Math.min(wide, height), name).toBeGreaterThanOrEqual(44);
    }
    for (const name of ['Deshacer', 'Rehacer']) await expect(button(page, name).getByText(name)).toBeVisible();
    await button(page, 'Horarios').click();
    await expect(page.getByRole('menuitem', { name: /^Nuevo horario/ })).toContainText('Tienes 2 de 5');
    await page.keyboard.press('Escape');
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme });
      expect(await page.evaluate(findProblems)).toEqual([]);
      await expectAccessible(page);
    }
    await openPart(page, 'Mis materias');
    const { width: wide, height } = await box(blockButton(page));
    expect(Math.min(wide, height)).toBeGreaterThanOrEqual(44);
  });
}

test.describe('R163: la casilla circular', () => {
  const fits = (page) => page.getByRole('checkbox', { name: 'Que quepan en mi horario' });
  const open = async (page, request) => {
    await openPlanner(page, request, 'invitado', [CALCULUS]);
    await openSearch(page);
    await page.getByRole('button', { name: /^Filtrar por sede/ }).click();
  };

  test('se marca con la barra espaciadora, desde su texto y con el cursor, y se rellena', async ({ page, request }) => {
    await open(page, request);
    await fits(page).focus();
    await page.keyboard.press('Space');
    await expect(fits(page)).toBeChecked();
    await expect.poll(() => css(fits(page), '::before', 'transform')).toEqual(['none']);
    await page.getByText('Que quepan en mi horario', { exact: true }).first().click();
    await expect(fits(page)).not.toBeChecked();
    await expect.poll(() => css(fits(page), '::before', 'transform')).toEqual(['matrix(0, 0, 0, 0, 0, 0)']);
    await fits(page).click();
    await expect(fits(page)).toBeChecked();
    expect(await css(fits(page), null, 'borderTopLeftRadius', 'appearance')).toEqual(['50%', 'none']);
  });

  test('con movimiento reducido cambia de una vez, y con colores forzados es la del sistema', async ({ page, request }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, request);
    expect(await css(fits(page), '::before', 'transitionProperty')).toEqual(['none']);
    await page.emulateMedia({ forcedColors: 'active' });
    expect(await css(fits(page), null, 'appearance')).toEqual(['auto']);
  });
});

test.describe('R185: barras de desplazamiento', () => {
  const strong = 'rgb(138, 127, 163) rgb(243, 237, 255)';
  const soft = 'rgb(201, 195, 214) rgba(255, 255, 255, 0)';

  test('se marcan al desplazar o con el cursor encima, se atenúan después y nada se vuelve a dibujar', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado');
    await openSearch(page);
    await expect(page.getByRole('article')).toHaveCount(30);
    const zone = page.locator('[data-scroller][data-state=active]');
    await page.mouse.move(900, 30);
    await expect(zone).toHaveCSS('scrollbar-color', soft);
    await expect(zone).toHaveCSS('scrollbar-width', 'thin');
    // Lo único que puede cambiar al desplazar es lo que acompaña al buscador, que va por fuera de React.
    await zone.evaluate((element) => {
      window.changes = [];
      new MutationObserver((all) => window.changes.push(...all.map(({ type, attributeName }) => attributeName ?? type)))
        .observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
      element.scrollTop = 200;
    });
    await expect(zone).toHaveAttribute('data-scrolling', '');
    await expect(zone).toHaveCSS('scrollbar-color', strong);
    const started = Date.now();
    await expect(zone).not.toHaveAttribute('data-scrolling', '');
    expect(Date.now() - started).toBeGreaterThan(500);
    await expect(zone).toHaveCSS('scrollbar-color', soft);
    expect(await page.evaluate(() => window.changes.filter((name) => !['data-scrolling', 'data-over', 'style'].includes(name)))).toEqual([]);
    await zone.hover();
    await expect(zone).toHaveCSS('scrollbar-color', strong);
    await page.emulateMedia({ forcedColors: 'active' });
    await expect(zone).toHaveCSS('scrollbar-color', 'auto');
  });

  test('también de lado, en la tira de horarios', async ({ page, request }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    const account = await openPlanner(page, request, 'cuenta');
    for (const name of LONG) await account.schedule(name);
    await page.reload();
    // Con un nombre largo abierto no caben las cinco, y la tira se desplaza hasta él.
    await scheduleTab(page, LONG[3]).click();
    const strip = page.getByRole('tablist', { name: 'Horarios' });
    await expect.poll(() => strip.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
    await page.mouse.move(5, 500);
    await expect(strip).toHaveCSS('scrollbar-color', soft);
    await strip.evaluate((element) => { element.scrollLeft = 0; });
    await expect(strip).toHaveCSS('scrollbar-color', strong);
    await expect(strip).toHaveCSS('scrollbar-color', soft);
  });
});
