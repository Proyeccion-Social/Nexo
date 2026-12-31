// R043: planear desde una pantalla angosta. Con el dedo simulado: partes y barra (D241), semana (D242), ver un grupo y gestos (D243).
import { calendarItem, card, expect, expectAccessible, findProblems, group, guestData, notice, openPart, openPlanner, openResult, openWeek, partButton, REAL_WEEK, search, settled, test } from './support.mjs';

const GROUPS = [['Cálculo Diferencial', '020-81'], ['Bases de Datos I', '020-82']]; // Lun y Mié de 7 a 9; Sáb de 8 a 11.
const SIZES = [[360, 740], [800, 1000], [1023, 768]];
const bar = (page) => page.locator('[data-parts]');
const scrolled = (page) => page.evaluate(() => Math.round(scrollY));
const field = (page) => page.getByRole('searchbox', { name: 'Buscar materias' });
const view = (page, name) => page.getByLabel('Vista del calendario').getByRole('radio', { name });
const day = (page, name) => page.getByLabel('Día', { exact: true }).getByRole('radio', { name });
const panel = (page, name) => page.getByRole('region', { name });
const see = (place, code) => place.getByRole('button', { name: `Ver en mi horario el grupo ${code}` });

/** Dedo de verdad, con el protocolo del navegador: la página recibe los mismos eventos que en un teléfono. */
async function finger(page) {
  const client = await page.context().newCDPSession(page);
  const send = (type, points) => client.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  return {
    down: (x, y) => send('touchStart', [{ x, y }]),
    move: (x, y) => send('touchMove', [{ x, y }]),
    up: () => send('touchEnd', []),
    async slide([x, y], [toX, toY], steps = 8) {
      await this.down(x, y);
      for (let step = 1; step <= steps; step++) await this.move(x + ((toX - x) * step) / steps, y + ((toY - y) * step) / steps);
      // El dedo se detiene antes de soltar: con impulso, el navegador ignora el toque que sigue.
      await page.waitForTimeout(120);
      await this.up();
    },
  };
}
const middle = async (place) => {
  const { x, y, width, height } = await place.boundingBox();
  return [x + width / 2, y + height / 2];
};

for (const [width, height] of SIZES) {
  test.describe(`a ${width} px`, () => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width, height } });

    test('R043: se ve una parte a la vez, y cada una queda como estaba', async ({ page, request }) => {
      await openPlanner(page, request, 'invitado', GROUPS);
      await search(page, 'a');
      const cards = page.getByRole('article').filter({ hasText: /\d créditos?/ });
      await cards.nth(6).getByRole('button').first().tap();
      await expect(page.getByRole('group', { name: /^Grupos de/ })).toBeVisible();
      await settled(page);
      await page.evaluate(() => scrollBy(0, 150));
      const [at, open] = [await scrolled(page), await page.getByRole('group', { name: /^Grupos de/ }).getAttribute('aria-label')];
      expect(at).toBeGreaterThan(150);
      await partButton(page, 'Horario').tap();
      await expect(partButton(page, 'Horario')).toHaveAttribute('aria-current', 'true');
      await expect(calendarItem(page, /^Cálculo/).first()).toBeVisible();
      await expect(field(page)).toBeHidden();
      await expect(card(page, 'Cálculo Diferencial')).toBeHidden();
      await partButton(page, 'Mis materias').tap();
      await expect(card(page, 'Cálculo Diferencial')).toBeVisible();
      await expect(page.getByRole('group', { name: /^Calendario de/ })).toHaveCount(0);
      await partButton(page, 'Buscar').tap();
      await expect(field(page)).toHaveValue('a');
      await expect(page.getByRole('group', { name: open })).toBeVisible();
      await settled(page);
      expect(await scrolled(page)).toBe(at);
    });

    test('R043: la barra no tapa el final de ninguna parte, ni el pie, ni un aviso', async ({ page, request }) => {
      await openPlanner(page, request, 'invitado', GROUPS);
      for (const name of ['Horario', 'Mis materias', 'Buscar']) {
        await openPart(page, name);
        // En la búsqueda llegan más materias al acercarse al final.
        await expect.poll(() => page.evaluate(() => {
          scrollTo(0, document.documentElement.scrollHeight);
          return innerHeight + scrollY >= document.documentElement.scrollHeight - 1;
        })).toBe(true);
        await settled(page);
        await expect(async () => {
          await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
          const { y: top } = await bar(page).boundingBox();
          const footer = page.getByRole('contentinfo');
          for (const line of [footer.locator('p').first(), footer.getByRole('button').first(), footer.getByRole('link').first()]) {
            const box = await line.boundingBox();
            expect(box.y + box.height).toBeLessThanOrEqual(top);
          }
          const main = await page.getByRole('main').boundingBox();
          expect(main.y + main.height).toBeLessThanOrEqual(top);
        }).toPass({ timeout: 5000 });
      }
      await page.getByRole('button', { name: /^Agregar / }).last().tap();
      const said = notice(page, 'agregada');
      await expect(said).toBeVisible();
      await settled(page);
      const [toast, { y: top }] = [await said.boundingBox(), await bar(page).boundingBox()];
      expect(toast.y + toast.height).toBeLessThanOrEqual(top);
    });

    test('R043: todo lo que se toca mide 44 px o más, y la barra sigue abajo', async ({ page, request }) => {
      await openPlanner(page, request, 'invitado', GROUPS, [{ label: 'Trabajo', day: 3, startHour: 14, endHour: 17 }]);
      const small = (within = 'main') => page.evaluate((place) => {
        const found = [];
        for (const control of document.querySelectorAll(`${place} :is(button, a, input, select, textarea, [role=option]), [data-parts] button`)) {
          if (!control.checkVisibility({ visibilityProperty: true }) || control.closest('.sr-only')) continue;
          control.scrollIntoView({ block: 'center' });
          // La zona que responde puede ser mayor que lo que se ve: se prueba a 21 px del centro, hacia cada lado.
          const holder = control.matches('input') ? control.closest('label, [role=search]') ?? control : control;
          const { left, top, width, height } = holder.getBoundingClientRect();
          if (width >= 43.5 && height >= 43.5) continue;
          const [x, y] = [left + width / 2, top + height / 2];
          const missed = [[-21, 0], [21, 0], [0, -21], [0, 21]].filter(([dx, dy]) => !holder.contains(document.elementFromPoint(x + dx, y + dy)));
          if (missed.length) found.push(`${control.getAttribute('aria-label') ?? control.textContent} ${Math.round(width)}x${Math.round(height)}`);
        }
        return [...new Set(found)];
      }, within);
      expect(await small(), 'horario').toEqual([]);
      await openPart(page, 'Mis materias');
      await page.getByRole('button', { name: 'Cálculo Diferencial', exact: true }).tap();
      await expect(page.getByRole('group', { name: 'Grupos de Cálculo Diferencial' })).toBeVisible();
      await settled(page);
      expect(await small(), 'mis materias').toEqual([]);
      const found = await openResult(page, 'Arquitectura de Computadores');
      await expect(see(found, '020-83')).toBeVisible();
      await settled(page);
      expect(await small(), 'buscar').toEqual([]);
      await page.getByRole('button', { name: /^Filtrar por sede/ }).tap();
      await page.getByRole('button', { name: /^Más filtros/ }).tap();
      await settled(page);
      expect(await small('[role=search]'), 'filtros').toEqual([]);
      const { y, height: tall } = await bar(page).boundingBox();
      expect(Math.round(y + tall)).toBe(height);
    });

    test('R040, R043: los créditos siguen a la vista en las tres partes', async ({ page, request }) => {
      await openPlanner(page, request, 'invitado', GROUPS);
      for (const name of ['Buscar', 'Horario', 'Mis materias']) {
        await openPart(page, name);
        await page.evaluate(() => scrollTo(0, 600));
        await expect(bar(page).getByText('7/21 créditos')).toBeInViewport({ ratio: 1 });
        await expect(page.getByRole('status').filter({ hasText: 'Créditos: 7 de 21.' })).toHaveCount(1);
      }
    });

    test('R043: ver un grupo en el horario, volver a la lista donde estaba y elegirlo', async ({ page, request }) => {
      await openPlanner(page, request, 'invitado', GROUPS);
      const found = await openResult(page, 'Arquitectura de Computadores');
      await see(found, '020-83').evaluate((button) => button.scrollIntoView({ block: 'center' }));
      await settled(page);
      const at = await scrolled(page);
      await see(found, '020-83').tap();
      const held = panel(page, 'Arquitectura de Computadores, grupo 020-83');
      await expect(held).toBeVisible();
      // Punteado, y por encima del panel.
      const ghost = page.locator('[data-preview=available]').first();
      await expect(ghost).toBeVisible();
      await settled(page);
      const [box, { y: top }] = [await ghost.boundingBox(), await bar(page).boundingBox()];
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(top);
      await held.getByRole('button', { name: 'Volver' }).tap();
      await expect(page.locator('[data-preview]')).toHaveCount(0);
      await expect(see(found, '020-83')).toBeFocused();
      expect(await scrolled(page)).toBe(at);
      await expect(partButton(page, 'Mis materias')).toHaveText('Mis materias (2)');
      await see(found, '020-83').tap();
      await held.getByRole('button', { name: 'Elegir este grupo' }).tap();
      await expect(notice(page, 'Arquitectura de Computadores agregada.')).toBeVisible();
      await expect(held).toHaveCount(0);
      await expect(partButton(page, 'Horario')).toBeFocused();
      await expect(calendarItem(page, /^Arquitectura de Computadores/).first()).toBeVisible();
    });

    test('R043: un grupo que se cruza dice con qué, y no se puede elegir', async ({ page, request }) => {
      await openPlanner(page, request, 'invitado', GROUPS);
      const found = await openResult(page, 'Arquitectura de Computadores');
      await expect(found.getByText('Se cruza', { exact: true }).first()).toBeVisible();
      await see(found, '020-81').tap();
      const held = panel(page, 'Arquitectura de Computadores, grupo 020-81');
      await expect(held).toContainText(/Se cruza con:Cálculo Diferencial · Lun/);
      await expect(page.locator('[data-preview=crossed]').first()).toBeVisible();
      await expect(held.getByRole('button')).toHaveText(['Volver']);
      await page.keyboard.press('Escape');
      await expect(held).toHaveCount(0);
      await expect(found).toBeVisible();
    });

    test('R043: mantener presionado un grupo lo muestra en el horario y no lo elige; moverse es desplazar', async ({ page, request }) => {
      await openPlanner(page, request, 'invitado', GROUPS);
      const found = await openResult(page, 'Arquitectura de Computadores');
      const option = group(found, '020-83');
      await option.evaluate((button) => button.scrollIntoView({ block: 'center' }));
      await settled(page);
      const touch = await finger(page);
      const [x, y] = await middle(option);
      const held = panel(page, 'Arquitectura de Computadores, grupo 020-83');
      // Un dedo que se corre 14 px no está presionando.
      await touch.down(x, y);
      await touch.move(x + 14, y);
      await page.waitForTimeout(700);
      await expect(held).toHaveCount(0);
      await touch.move(x + 14, y - 40);
      await touch.up();
      await page.waitForTimeout(100);
      await expect(partButton(page, 'Mis materias')).toHaveText('Mis materias (2)');
      const again = await middle(option);
      await touch.down(...again);
      await expect(held).toBeVisible();
      await touch.up();
      await page.waitForTimeout(300);
      await expect(held).toBeVisible();
      await expect(partButton(page, 'Mis materias')).toHaveCount(0);
      expect(await page.evaluate(() => String(getSelection()))).toBe('');
      await held.getByRole('button', { name: 'Volver' }).tap();
      await expect(partButton(page, 'Mis materias')).toHaveText('Mis materias (2)');
      await expect(option).toBeVisible();
    });

    test('R043: deslizar pasa de día, sin salirse de los visibles, y los botones siguen sirviendo', async ({ page, request }) => {
      await openPlanner(page, request, 'invitado', GROUPS, [{ label: 'Trabajo', day: 2, startHour: 7, endHour: 9 }]);
      await view(page, 'Día').tap();
      await day(page, 'Lunes').tap();
      const touch = await finger(page);
      const line = page.locator('[data-line="8"]');
      await line.scrollIntoViewIfNeeded();
      const [, y] = await middle(line);
      const left = () => touch.slide([width - 80, y], [width - 200, y + 10]);
      const right = () => touch.slide([80, y], [200, y - 10]);
      await right();
      await expect(day(page, 'Lunes')).toBeChecked();
      await left();
      await expect(day(page, 'Martes')).toBeChecked();
      // Sobre un bloque personal, el dedo mueve el bloque y no el día.
      await expect(calendarItem(page, /^Trabajo/)).toBeVisible();
      await left();
      await expect(day(page, 'Martes')).toBeChecked();
      await day(page, 'Miércoles').tap();
      await right();
      await expect(day(page, 'Martes')).toBeChecked();
      await day(page, 'Miércoles').tap();
      // Corto, más vertical que horizontal, o desde el borde: no cuenta.
      await touch.slide([width - 80, y], [width - 120, y]);
      await touch.slide([width - 80, y], [width - 140, y + 90]);
      await touch.slide([10, y], [160, y]);
      await expect(day(page, 'Miércoles')).toBeChecked();
      await day(page, 'Sábado').tap();
      await page.evaluate(() => scrollTo(0, 0));
      await line.scrollIntoViewIfNeeded();
      await left();
      await expect(day(page, 'Sábado')).toBeChecked();
    });

    test('R042, R043: un bloque personal se arrastra con el dedo', async ({ page, request }) => {
      await openPlanner(page, request, 'invitado', GROUPS, [{ label: 'Trabajo', day: 1, startHour: 10, endHour: 12 }]);
      await view(page, 'Día').tap();
      await day(page, 'Lunes').tap();
      const block = calendarItem(page, /^Trabajo/);
      await page.locator('[data-line="13"]').scrollIntoViewIfNeeded();
      await block.scrollIntoViewIfNeeded();
      await settled(page);
      const [x] = await middle(block);
      const [ten, eleven] = [await page.locator('[data-line="10"]').boundingBox(), await page.locator('[data-line="11"]').boundingBox()];
      const touch = await finger(page);
      await touch.slide([x, ten.y + 15], [x, ten.y + 15 + (eleven.y - ten.y)], 12);
      await expect(calendarItem(page, /^Trabajo.*Lunes de 11:00 a 13:00/)).toBeVisible();
    });

    test('R043, R057: las partes, la semana y el panel cumplen en claro y en oscuro', async ({ page, request }) => {
      test.slow();
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openPlanner(page, request, 'invitado', GROUPS);
      const check = async (what) => {
        expect(await page.evaluate(findProblems), what).toEqual([]);
        for (const colorScheme of ['light', 'dark']) {
          await page.emulateMedia({ colorScheme });
          await expectAccessible(page);
        }
      };
      for (const name of ['Día', 'Semana']) {
        await view(page, name).tap();
        await expect(calendarItem(page, /^Cálculo/).first()).toBeVisible();
        await check(name);
      }
      await openPart(page, 'Mis materias');
      await check('mis materias');
      // Un texto que quepa en el campo: el nombre completo se acorta con «…» a 360 px.
      await search(page, 'Arquitectura');
      const name = page.getByRole('button', { name: 'Arquitectura de Computadores', exact: true });
      await name.tap();
      const found = page.getByRole('article').filter({ has: name });
      await check('buscar');
      await expect(found.getByText('Se cruza', { exact: true }).first()).toBeVisible();
      for (const code of ['020-83', '020-81']) {
        await see(found, code).tap();
        await expect(page.locator('[data-preview]').first()).toBeVisible();
        await check(`ver el grupo ${code}`);
        await page.getByRole('button', { name: 'Volver' }).tap();
      }
    });
  });
}

test.describe('semana en el celular', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 740 } });

  for (const [days, week] of [[6, REAL_WEEK], [7, [...REAL_WEEK, ['CATEDRA DE CONTEXTO', '020-1', [[7, 8, 10, 'Edificio Calle 34', 'AULA 101']]]]]]) {
    test(`R043: ${days} días sin desplazamiento horizontal, con siglas distintas y su lista`, async ({ page, request }) => {
      await openWeek(page, request, week);
      await view(page, 'Semana').tap();
      await expect(page.locator('[data-column]')).toHaveCount(days);
      const legend = page.getByRole('list', { name: 'Siglas del calendario' }).getByRole('listitem');
      await expect(legend).toHaveCount(week.length);
      const short = await legend.evaluateAll((items) => items.map((item) => [...item.children].map(({ textContent }) => textContent)));
      expect(new Set(short.map(([one]) => one)).size).toBe(week.length);
      expect(short.map(([, name]) => name)).toEqual(expect.arrayContaining(week.map(([name]) => name)));
      for (const [one, name] of short) {
        const own = calendarItem(page, new RegExp(`^${name}`));
        const legendColor = await legend.filter({ hasText: name }).locator('b').evaluate((element) => getComputedStyle(element).backgroundColor);
        for (const item of await own.all()) {
          // Se ve la sigla, y se anuncia el nombre completo con su día y su hora.
          expect(await item.innerText()).toBe(one);
          await expect(item).toHaveAccessibleName(new RegExp(`^${name}, .*(Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo) de \\d+:00 a \\d+:00, ${one}$`));
          expect(await item.evaluate((element) => getComputedStyle(element, '::before').backgroundColor)).toBe(legendColor);
        }
      }
      expect(await page.evaluate(findProblems)).toEqual([]);
      const hours = await page.locator('[data-line]').evaluateAll((lines) => lines.map((line) => line.getBoundingClientRect().height));
      expect(Math.min(...hours)).toBeGreaterThanOrEqual(44);
      await expectAccessible(page);
    });
  }

  test('R043: dos materias con las mismas iniciales reciben siglas distintas', async ({ page, request }) => {
    await openWeek(page, request, [['CALCULO DIFERENCIAL', '1', [[1, 7, 9, null, 'AULA 1']]], ['CIRCUITOS DIGITALES', '2', [[2, 7, 9, null, 'AULA 2']]]]);
    await view(page, 'Semana').tap();
    await expect(page.getByRole('list', { name: 'Siglas del calendario' }).locator('b')).toHaveText(['CaD', 'CiD']);
  });

  test('R037, R043: tocar una clase abre su hoja con el salón y todo lo demás', async ({ page, request }) => {
    await openWeek(page, request, REAL_WEEK);
    await view(page, 'Semana').tap();
    await calendarItem(page, /^GENERACION CONVENCIONAL.*Martes/).tap();
    const sheet = page.getByRole('dialog', { name: 'GENERACION CONVENCIONAL', exact: true });
    for (const text of ['AULA 201', 'AULA 301']) await expect(sheet).toContainText(text);
  });

  test('R043: se recuerda si se eligió el día o la semana', async ({ page, request }) => {
    await openPlanner(page, request, 'invitado', GROUPS);
    await expect(view(page, 'Día')).toBeChecked();
    await view(page, 'Semana').tap();
    await expect(page.locator('[data-column]')).toHaveCount(6);
    await page.reload();
    await expect(view(page, 'Semana')).toBeChecked();
    await expect(page.locator('[data-column]')).toHaveCount(6);
  });
});

test('R043: a 800 px, la semana muestra cada clase completa', async ({ page, request }) => {
  await page.setViewportSize({ width: 800, height: 1000 });
  await openWeek(page, request, REAL_WEEK);
  await expect(view(page, 'Semana')).toBeChecked();
  const item = calendarItem(page, /^ELECTRONICA ANALOGICA.*Lunes/);
  expect((await item.innerText()).replace(/\s+/g, ' ')).toBe('ELECTRONICA ANALOGICA Grupo 007-745 · Calle 40 SABIO CALDAS SALA DE INFORMATICA 506');
  const cut = await page.getByRole('group', { name: /^Calendario de/ }).getByRole('button')
    .evaluateAll((items) => items.filter((one) => one.scrollHeight > one.clientHeight + 1 || one.scrollWidth > one.clientWidth + 1).map((one) => one.innerText));
  expect(cut).toEqual([]);
  expect(await page.evaluate(findProblems)).toEqual([]);
});

test('R043: con el horario vacío se abre «Buscar», y con materias, «Horario»', async ({ page, request }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openPlanner(page, request, 'invitado');
  await expect(partButton(page, 'Buscar')).toHaveAttribute('aria-current', 'true');
  await expect(field(page)).toBeVisible();
  await page.evaluate((data) => localStorage.setItem('nexo.guest', data), JSON.stringify(await guestData(request, GROUPS)));
  await page.reload();
  await expect(partButton(page, 'Horario')).toHaveAttribute('aria-current', 'true');
  await expect(calendarItem(page, /^Cálculo/).first()).toBeVisible();
});

test('R043: al pasar de 800 a 1280 px y volver no se pierde la búsqueda, lo abierto ni la parte', async ({ page, request }) => {
  await page.setViewportSize({ width: 800, height: 1000 });
  await openPlanner(page, request, 'invitado', GROUPS);
  await openPart(page, 'Mis materias');
  await page.getByRole('button', { name: 'Bases de Datos I', exact: true }).click();
  await openResult(page, 'Arquitectura de Computadores');
  const open = page.getByRole('group', { name: 'Grupos de Arquitectura de Computadores' });
  await expect(open).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole('tab', { name: 'Buscar materias' })).toHaveAttribute('aria-selected', 'true');
  await expect(field(page)).toHaveValue('Arquitectura de Computadores');
  await expect(open).toBeVisible();
  await expect(bar(page)).toHaveCount(0);
  await page.getByRole('tab', { name: /^Mis materias/ }).click();
  await expect(page.getByRole('group', { name: 'Grupos de Bases de Datos I' })).toBeVisible();
  await page.setViewportSize({ width: 800, height: 1000 });
  await expect(partButton(page, 'Mis materias')).toHaveAttribute('aria-current', 'true');
  await expect(page.getByRole('group', { name: 'Grupos de Bases de Datos I' })).toBeVisible();
  await openPart(page, 'Buscar');
  await expect(field(page)).toHaveValue('Arquitectura de Computadores');
  await expect(open).toBeVisible();
});
