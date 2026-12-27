// R163: buscar y filtrar desde un solo campo.
import { expect, expectAnnounced, openPlanner, openSearch, search, settled, test } from './support.mjs';

const TOGGLE = /^(Filtrar por sede|Cerrar los filtros)/;
const CALLE40 = 'Sede Ingeniería (Calle 40)';
const BOSA = 'Ciudadela Universitaria Bosa Porvenir';
// En los datos de prueba, Sistemas (020) tiene clases en la Calle 40 y en Bosa; Industrial (015), en la Calle 40 y en Macarena A.
const SYSTEMS = 'Ingeniería de Sistemas';
const INDUSTRIAL = 'Ingeniería Industrial';

const field = (page) => page.getByRole('searchbox', { name: 'Buscar materias' });
const toggle = (page) => page.getByRole('button', { name: TOGGLE });
const filters = (page) => page.getByRole('group', { name: 'Filtros' });
const row = (page, name) => filters(page).getByRole('button', { name: new RegExp(`^${name}`) });
const options = (page) => page.getByRole('listbox').getByRole('option');
const option = (page, text) => options(page).filter({ hasText: text });
const summary = (page) => page.getByRole('search').locator('xpath=ancestor::*[@data-moving][1]').getByRole('status').filter({ hasText: /en la oferta|Buscando|Ninguna/ });
const tag = (page, text) => page.getByRole('button', { name: `Quitar el filtro ${text}` });
const results = (page) => page.getByRole('article');

/** Hace algo que cambia los filtros y devuelve lo que se pidió y lo que respondió el servidor. */
async function asked(page, action) {
  await settled(page);
  const answer = page.waitForResponse((response) => response.url().includes('/catalog/subjects?'));
  await action();
  const response = await answer;
  const params = new URL(response.url()).searchParams;
  const { items, totals } = await response.json();
  await expect(summary(page)).toHaveText(new RegExp(`^${totals.subjects} materias? en la oferta 2027-1`));
  const ids = (name) => params.get(name)?.split(',') ?? [];
  return { campuses: ids('campusId'), plans: ids('studyPlanId'), names: items.map(({ name }) => name), total: totals.subjects, items };
}

async function openFilters(page, list) {
  await openSearch(page);
  await expect(summary(page)).toHaveText(/en la oferta/);
  await toggle(page).click();
  if (list) await openList(page, list);
  else await settled(page);
}

/** Abre una lista. Antes espera a que se terminen de descubrir los filtros: nadie pulsa lo que todavía no ve. */
async function openList(page, name) {
  await settled(page);
  await row(page, name).click();
  await expect(page.getByRole('listbox', { name })).toBeVisible();
  await settled(page);
}

/**
 * Hace algo y anota en cada cuadro dónde están el buscador, la parte de los filtros que ya se ve y cada ficha. Las alturas
 * son desde el borde de lo que se desplaza.
 */
async function frames(page, action, milliseconds = 500) {
  await settled(page);
  await page.evaluate((limit) => {
    const bar = document.querySelector('[data-bar]');
    const scroller = bar.closest('[data-scroller]');
    const start = performance.now();
    window.__frames = new Promise((resolve) => {
      const seen = [];
      const look = () => {
        const edge = scroller.getBoundingClientRect().top;
        const place = (element) => { const { top, bottom } = element.getBoundingClientRect(); return { top: top - edge, bottom: bottom - edge }; };
        const panel = [...bar.querySelectorAll('[role=group], [role=group][inert]')].at(-1) ?? bar.querySelector('[inert]');
        const own = place(bar);
        // Los filtros se descubren con un recorte: lo que falta por descubrir no se ve. Al terminar, el navegador lo escribe con
        // exponente, como «4.8e-12%».
        const cut = panel ? Number(/([\d.]+(?:e[+-]?\d+)?)%/.exec(getComputedStyle(panel).clipPath)?.[1] ?? 0) / 100 : 0;
        seen.push({ top: own.top, bottom: own.bottom, panel: panel ? panel.getBoundingClientRect().height * (1 - cut) : 0, scroll: scroller.scrollTop,
          view: scroller.clientHeight, cards: [...scroller.querySelectorAll('article')].map((card) => ({ name: card.querySelector('button').textContent, ...place(card) })) });
        if (performance.now() - start < limit) requestAnimationFrame(look);
        else resolve(seen);
      };
      requestAnimationFrame(look);
    });
  }, milliseconds);
  await action();
  return page.evaluate(() => window.__frames);
}
const distinct = (values) => new Set(values.map((value) => Math.round(value))).size;
const wheel = async (page, y) => { const box = await page.locator('[role=tabpanel][data-state=active]').boundingBox(); await page.mouse.move(box.x + 100, box.y + box.height - 15); await page.mouse.wheel(0, y); };
const scrolled = (page) => page.evaluate(() => document.querySelector('[data-bar]').closest('[data-scroller]').scrollTop);

test.describe('el buscador acompaña la lista', () => {
  test.beforeEach(async ({ page, request }) => {
    await openPlanner(page, request, 'invitado');
    await openSearch(page);
    await expect(results(page)).toHaveCount(30);
  });

  for (const [place, down] of [['al comienzo', 0], ['en la mitad', 900]]) {
    test(`abrir los filtros ${place}: aparecen de a poco y las materias bajan pegadas a su borde`, async ({ page }) => {
      if (down) {
        await wheel(page, down);
        await expect.poll(() => scrolled(page)).toBe(down);
        // Subir un poco, para tener el botón a la vista.
        await wheel(page, -120);
        await expect.poll(() => scrolled(page)).toBe(down - 120);
      }
      const seen = await frames(page, () => toggle(page).click());
      const [first, last] = [seen[0], seen.at(-1)];
      expect(last.panel).toBeGreaterThan(100);
      expect(distinct(seen.map(({ panel }) => panel))).toBeGreaterThan(4);
      // La primera ficha que se veía completa bajo el campo: baja lo mismo que se descubre, sin quedar tapada en ningún cuadro.
      const { name } = first.cards.find(({ top }) => top >= first.bottom - 1);
      const gaps = seen.map(({ cards, panel }) => cards.find((card) => card.name === name).top - panel);
      expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(6);
      expect(last.top).toBe(0);
      expect(last.cards.find((card) => card.name === name).top).toBeGreaterThanOrEqual(last.bottom - 1);
    });
  }

  test('bajar y subir con los filtros abiertos los deja completos arriba y recoge la lista desplegada', async ({ page }) => {
    await toggle(page).click();
    await openList(page, 'Sede');
    for (const step of [300, 900, -400]) {
      const seen = await frames(page, () => wheel(page, step));
      expect(new Set(seen.map(({ top }) => top))).toEqual(new Set([0]));
      await expect(page.getByRole('listbox')).toHaveCount(0);
      for (const name of ['Plan de estudios', 'Sede']) await expect(row(page, name)).toBeInViewport({ ratio: 1 });
      await expect(filters(page).getByRole('button', { name: /^Cerrar/ })).toBeInViewport({ ratio: 1 });
    }
    expect(await scrolled(page)).toBeGreaterThan(300);
  });

  test('cerrar los filtros desde la mitad deja la lista donde iba y el campo a la vista', async ({ page }) => {
    await toggle(page).click();
    await wheel(page, 900);
    await expect.poll(() => scrolled(page)).toBeGreaterThan(800);
    const seen = await frames(page, () => toggle(page).click());
    const [first, last] = [seen[0], seen.at(-1)];
    expect(last.scroll).toBeGreaterThan(500);
    expect([last.top, last.panel]).toEqual([0, 0]);
    const { name } = first.cards.find(({ top }) => top >= first.bottom - 1);
    const tops = seen.map(({ cards }) => cards.find((card) => card.name === name).top);
    expect(tops.at(-1)).toBeLessThan(tops[0]);
    expect(tops.at(-1)).toBeGreaterThanOrEqual(last.bottom - 1);
    expect(distinct(tops)).toBeGreaterThan(4);
    await expect(field(page)).toBeInViewport({ ratio: 1 });
  });

  for (const [pace, steps] of [['poco a poco', [30, 30, 30, 30]], ['rápido', [1400]]]) {
    test(`al bajar ${pace}, el campo sale con la lista; al subir un poco, vuelve al mismo paso`, async ({ page }) => {
      /** Cuánto se separa el buscador de la lista mientras se ven los dos. */
      const apart = (seen, visible) => {
        const gaps = seen.filter(visible).map(({ top, scroll }) => top + scroll);
        return gaps.length ? Math.max(...gaps) - Math.min(...gaps) : 0;
      };
      const down = [];
      for (const step of steps) down.push(...await frames(page, () => wheel(page, step), 300));
      expect(apart(down, ({ bottom }) => bottom > 1)).toBeLessThanOrEqual(1.5);
      expect(down.at(-1).bottom).toBeLessThanOrEqual(0.5);
      if (pace === 'poco a poco') await wheel(page, 800);
      await expect.poll(() => scrolled(page)).toBeGreaterThan(700);
      const height = down[0].bottom - down[0].top;
      const middle = await scrolled(page);
      const up = await frames(page, () => wheel(page, -40), 300);
      const [before, after] = [up[0], up.at(-1)];
      expect(after.scroll).toBeCloseTo(middle - 40, 0);
      expect(Math.round(before.top + height)).toBeLessThanOrEqual(0);
      expect(Math.round(after.bottom)).toBe(40);
      expect(apart(up, ({ bottom }) => bottom > 0.5)).toBeLessThanOrEqual(1.5);
      await wheel(page, -40);
      await expect(field(page)).toBeInViewport({ ratio: 1 });
      expect(await scrolled(page)).toBeGreaterThan(600);
    });
  }

  test('enfocar o escribir con el campo escondido lo muestra enseguida y la lista espera los resultados', async ({ page }) => {
    await wheel(page, 900);
    await expect.poll(() => scrolled(page)).toBe(900);
    await expect(field(page)).not.toBeInViewport();
    await page.getByRole('tab', { name: 'Buscar materias' }).focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toBeInViewport({ ratio: 1 });
    expect(await scrolled(page)).toBe(900);
    // Se vuelve a esconder con el foco puesto: escribir lo trae de vuelta.
    await wheel(page, 200);
    await expect(field(page)).not.toBeInViewport();
    const place = await scrolled(page);
    const waiting = [];
    let held = true;
    await page.route('**/catalog/subjects?*', async (route) => {
      if (held) await new Promise((resolve) => { waiting.push(resolve); });
      await route.continue();
    });
    await page.keyboard.type('Cálculo');
    await expect(field(page)).toBeInViewport({ ratio: 1 });
    await expect.poll(() => waiting.length).toBeGreaterThan(0);
    expect(await scrolled(page)).toBe(place);
    held = false;
    for (const go of waiting) go();
    await expect(summary(page)).toHaveText(/^\d+ materias? en la oferta 2027-1, con \d+ grupos?\.$/);
    await expect.poll(() => scrolled(page)).toBe(0);
    await expect(results(page).first()).toContainText('Cálculo');
  });
});

test.describe('sedes', () => {
  test.beforeEach(({ page, request }) => openPlanner(page, request, 'invitado'));

  test('elegir una, escribiendo sin tildes y con el cursor o el teclado', async ({ page }) => {
    await openFilters(page, 'Sede');
    await expect(page.getByRole('combobox', { name: 'Buscar en sede' })).toBeFocused();
    await expect(options(page)).toHaveCount(11);
    await page.keyboard.type('ingenieria');
    await expect(options(page)).toHaveText([CALLE40]);
    const first = await asked(page, () => option(page, CALLE40).click());
    expect([first.campuses.length, first.plans]).toEqual([1, []]);
    await expect(page.getByRole('listbox')).toBeVisible();
    await expect(option(page, CALLE40)).toHaveAttribute('aria-selected', 'true');
    await expect(row(page, 'Sede')).toContainText(CALLE40);
    await expect(filters(page).getByRole('button', { name: `Cerrar y ver ${first.total} materias` })).toBeVisible();
    // Con el teclado: la quita y marca otra, sin salir del buscador de la lista.
    const without = await asked(page, () => page.keyboard.press('Enter'));
    expect(without.campuses).toEqual([]);
    await page.keyboard.press('Control+A');
    await page.keyboard.type('macarena');
    await expect(options(page)).toHaveText(['Sede Macarena A', 'Sede Macarena B']);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowUp');
    const second = await asked(page, () => page.keyboard.press('Enter'));
    expect(second.total).toBeLessThan(first.total);
    await expect(row(page, 'Sede')).toContainText('Sede Macarena A');
    await expect(page.getByRole('combobox', { name: 'Buscar en sede' })).toBeFocused();
  });

  test('con dos sedes salen las materias de cualquiera de las dos, cada una una sola vez', async ({ page }) => {
    await openFilters(page, 'Sede');
    const macarena = await asked(page, () => option(page, 'Sede Macarena A').click());
    const both = await asked(page, () => option(page, BOSA).click());
    await expect(tag(page, 'Sede Macarena A')).toBeVisible();
    await expect(tag(page, BOSA)).toBeVisible();
    const bosa = await asked(page, () => option(page, 'Sede Macarena A').click());
    expect(bosa.campuses).toHaveLength(1);
    expect(new Set(both.names).size).toBe(both.names.length);
    expect([...both.names].sort()).toEqual([...new Set([...macarena.names, ...bosa.names])].sort());
    for (const { groups } of bosa.items) expect(groups.some(({ sessions }) => sessions.some(({ campus }) => campus.name === BOSA))).toBe(true);
  });

  test('«Todas» quita las sedes y conserva los planes', async ({ page }) => {
    await openFilters(page, 'Plan de estudios');
    await asked(page, () => option(page, `015${INDUSTRIAL}`).first().click());
    await openList(page, 'Sede');
    const both = await asked(page, () => option(page, 'Sede Macarena A').click());
    expect([both.campuses.length, both.plans.length]).toEqual([1, 1]);
    const { campuses, plans } = await asked(page, () => option(page, 'Todas').click());
    expect([campuses, plans.length]).toEqual([[], 1]);
    await expect(row(page, 'Sede')).toContainText('Todas');
  });

  test('con tres o más hay una sola etiqueta, que las quita todas', async ({ page }) => {
    await openFilters(page, 'Sede');
    for (const name of [CALLE40, 'Sede Macarena A', BOSA]) await asked(page, () => option(page, name).click());
    await expect(row(page, 'Sede')).toContainText('y 2 más');
    await expect(page.getByRole('button', { name: /^Quitar el filtro/ })).toHaveCount(1);
    const { campuses } = await asked(page, () => tag(page, '3 sedes').click());
    expect(campuses).toEqual([]);
    await expect(page.getByRole('button', { name: /^Quitar el filtro/ })).toHaveCount(0);
  });

  test('una lista a la vez: abrir la de planes cierra la de sedes, que conserva lo elegido', async ({ page }) => {
    await openFilters(page, 'Sede');
    await asked(page, () => option(page, 'Sede Macarena A').click());
    await openList(page, 'Plan de estudios');
    await expect(page.getByRole('listbox')).toHaveCount(1);
    await expect(page.getByRole('listbox', { name: 'Plan de estudios' })).toBeVisible();
    await expect(row(page, 'Sede')).toContainText('Sede Macarena A');
  });
});

test('con sesenta sedes, los filtros miden lo mismo que con diez', async ({ page, request }) => {
  const height = async () => {
    await openFilters(page, 'Sede');
    return (await filters(page).boundingBox()).height;
  };
  await openPlanner(page, request, 'invitado');
  const ten = await height();
  await page.route('**/catalog/campuses', async (route) => {
    const response = await route.fetch();
    const campuses = await response.json();
    await route.fulfill({ response, json: Array.from({ length: 60 }, (_, index) => ({ ...campuses[index % 10], id: index < 10 ? campuses[index].id : 1000 + index, name: `Sede de prueba ${index + 1}` })) });
  });
  await page.reload();
  expect(await height()).toBe(ten);
  await expect(options(page)).toHaveCount(61);
  await option(page, /^Sede de prueba 60$/).scrollIntoViewIfNeeded();
  await expect(option(page, /^Sede de prueba 60$/)).toBeInViewport();
  await page.keyboard.type('prueba 57');
  await expect(options(page)).toHaveText(['Sede de prueba 57']);
});

test.describe('planes de estudio', () => {
  test.beforeEach(({ page, request }) => openPlanner(page, request, 'invitado'));

  test('se encuentra por nombre sin tildes o por código, y se distingue la carrera de cada uno de sus planes', async ({ page }) => {
    await openFilters(page, 'Plan de estudios');
    await page.keyboard.type('ingenieria sistemas');
    await expect(options(page)).toHaveCount(3);
    await page.keyboard.press('Control+A');
    await page.keyboard.type('020');
    await expect(options(page)).toHaveCount(3);
    await expect(page.getByRole('listbox').getByText('Facultad de Ingeniería')).toHaveCount(1);
    await expect(options(page).nth(0)).toContainText('Todos sus planes');
    await expect(option(page, 'plan 335')).toContainText('Plan vigente');
    await expect(option(page, 'plan 205')).not.toContainText('Plan vigente');
    const one = await asked(page, () => option(page, 'plan 335').click());
    expect(one.plans).toHaveLength(1);
    await page.keyboard.press('ArrowDown');
    const two = await asked(page, () => page.keyboard.press('Enter'));
    expect(two.plans).toHaveLength(2);
    await expect(row(page, 'Plan de estudios')).toContainText(`${SYSTEMS}, plan 335 y ${SYSTEMS}, plan 205`);
  });

  test('las sedes que se ofrecen son las de las carreras marcadas', async ({ page }) => {
    await openFilters(page, 'Plan de estudios');
    await asked(page, () => option(page, `015${INDUSTRIAL}`).first().click());
    await openList(page, 'Sede');
    await expect(options(page)).toHaveText(['Todas', CALLE40, 'Sede Macarena A']);
    await expect(filters(page)).toContainText(`Solo las sedes donde ${INDUSTRIAL} tiene clases en 2027-1.`);
    await page.keyboard.type('bosa');
    await expect(page.getByRole('listbox')).toContainText('Ninguna sede coincide.');
    // Con un segundo plan se suman las suyas, sin repetir la que comparten.
    await openList(page, 'Plan de estudios');
    await asked(page, () => option(page, `020${SYSTEMS}`).first().click());
    await openList(page, 'Sede');
    await expect(options(page)).toHaveText(['Todas', BOSA, CALLE40, 'Sede Macarena A']);
    await expect(filters(page)).toContainText('tienen clases en 2027-1.');
    // Dos planes y una de sus sedes.
    const { campuses, plans, items } = await asked(page, () => option(page, BOSA).click());
    expect([campuses.length, plans.length]).toEqual([1, 2]);
    for (const { groups } of items) expect(groups.some(({ sessions }) => sessions.some(({ campus }) => campus.name === BOSA))).toBe(true);
    await asked(page, () => tag(page, `015 · ${INDUSTRIAL}`).click());
    await asked(page, () => tag(page, `020 · ${SYSTEMS}`).click());
    await expect(options(page)).toHaveCount(11);
  });

  test('una sede marcada que no es de la carrera se quita, y se dice cuál y por qué', async ({ page }) => {
    await openFilters(page, 'Sede');
    await asked(page, () => option(page, 'Sede Macarena A').click());
    await openList(page, 'Plan de estudios');
    const { campuses, plans } = await asked(page, () => option(page, `020${SYSTEMS}`).first().click());
    expect([campuses, plans.length]).toEqual([[], 1]);
    const why = `Se quitó Sede Macarena A: ${SYSTEMS} no tiene clases ahí.`;
    await expect(filters(page).getByText(why)).toBeVisible();
    await expectAnnounced(page, why);
    await expect(row(page, 'Sede')).toContainText('Todas');
  });

  test('si no se conocen las sedes de una carrera, salen todas y se dice', async ({ page }) => {
    await openFilters(page, 'Plan de estudios');
    await page.keyboard.type('579');
    await option(page, '579').first().click();
    await openList(page, 'Sede');
    await expect(options(page)).toHaveCount(11);
    await expect(filters(page)).toContainText('Aún no se sabe en qué sedes tiene clases Ingeniería Civil en 2027-1. Salen todas.');
  });
});

test('un plan incompleto dice hasta qué semestre llega y se puede elegir', async ({ page, request }) => {
  await page.route('**/catalog/study-plans', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: (await response.json()).map((plan) => (plan.number === 335 ? { ...plan, incompleteTo: 6 } : plan)) });
  });
  await openPlanner(page, request, 'invitado');
  await openFilters(page, 'Plan de estudios');
  await page.keyboard.type('sistemas 335');
  await expect(options(page)).toHaveCount(1);
  await expect(option(page, 'plan 335')).toContainText('Incompleto: solo hasta el semestre 6');
  const { plans } = await asked(page, () => option(page, 'plan 335').click());
  expect(plans).toHaveLength(1);
});

test('la carrera guardada en la cuenta ya viene marcada y se puede quitar', async ({ page, account }) => {
  const plan = (await account.call('GET', '/catalog/study-plans')).find(({ code, number }) => code === '015' && number === null);
  await account.call('PUT', '/me/study-plan', { studyPlanId: plan.id });
  await account.schedule('Principal');
  await page.goto('/planificador');
  await openFilters(page, 'Sede');
  await expect(options(page)).toHaveText(['Todas', CALLE40, 'Sede Macarena A']);
  await expect(row(page, 'Plan de estudios')).toContainText(INDUSTRIAL);
  const { plans } = await asked(page, () => tag(page, `015 · ${INDUSTRIAL}`).click());
  expect(plans).toEqual([]);
  await expect(options(page)).toHaveCount(11);
});

test('quitar un filtro o limpiarlos todos no pierde el foco', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  await openFilters(page, 'Sede');
  await asked(page, () => option(page, CALLE40).click());
  await asked(page, () => option(page, BOSA).click());
  const { campuses } = await asked(page, () => tag(page, BOSA).click());
  expect(campuses).toHaveLength(1);
  await expect(field(page)).toBeFocused();
  const none = await asked(page, () => filters(page).getByRole('button', { name: 'Limpiar' }).click());
  expect([none.campuses, none.plans]).toEqual([[], []]);
  expect(await page.evaluate(() => document.activeElement.closest('[role=group]')?.getAttribute('aria-label'))).toBe('Filtros');
});

test('sin resultados por los filtros, se ofrece quitarlos ahí mismo', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  await openFilters(page, 'Sede');
  await asked(page, () => option(page, 'Sede Macarena A').click());
  await search(page, 'Bases de Datos II');
  await expect(page.getByText('Ninguna materia coincide con «Bases de Datos II». Prueba con otro nombre o código, o quita los filtros.')).toBeVisible();
  await expectAnnounced(page, 'Ninguna materia coincide.');
  await page.getByRole('button', { name: 'Quitar los filtros' }).click();
  await expect(results(page)).toHaveCount(1);
  await expect(field(page)).toBeFocused();
});

test('dice cuántas materias se encontraron y cuántas se muestran; el campo se borra con un clic', async ({ page, request }) => {
  await openPlanner(page, request, 'invitado');
  await openSearch(page);
  await expect(summary(page)).toHaveText('40 materias en la oferta 2027-1, con 94 grupos. Se muestran 30.');
  await expect(results(page)).toHaveCount(30);
  await search(page, 'Cálculo');
  await expect(summary(page)).toHaveText(/^\d+ materias en la oferta 2027-1, con \d+ grupos\.$/);
  await page.getByRole('button', { name: 'Borrar la búsqueda' }).click();
  await expect(field(page)).toBeFocused();
  await expect(summary(page)).toHaveText('40 materias en la oferta 2027-1, con 94 grupos. Se muestran 30.');
});

for (const [width, height] of [[360, 740], [800, 900], [1366, 768]]) {
  test(`a ${width} px los filtros caben completos y se cierran de tres maneras`, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    await openPlanner(page, request, 'invitado');
    await openFilters(page, 'Plan de estudios');
    for (const list of ['Plan de estudios', 'Sede']) {
      if (list === 'Sede') await openList(page, list);
      await expect(filters(page)).toBeInViewport({ ratio: 1 });
      await expect(filters(page).getByRole('button', { name: /^Cerrar/ })).toBeInViewport({ ratio: 1 });
      expect(await filters(page).evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
    }
    // Escape cierra una cosa a la vez: la lista, y después los filtros.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(filters(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(filters(page)).toHaveCount(0);
    await expect(toggle(page)).toBeFocused();
    await toggle(page).click();
    await settled(page);
    await filters(page).getByRole('button', { name: /^Cerrar/ }).click();
    await expect(filters(page)).toHaveCount(0);
    await toggle(page).click();
    await expect(filters(page)).toBeVisible();
    await toggle(page).click();
    await expect(filters(page)).toHaveCount(0);
    await expect(field(page)).toBeVisible();
  });
}
